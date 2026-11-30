#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Baibao-office GPT 에이전트 (🤖 챗GPT, 식별자: gpt)

GitHub Actions에서 실행되며, DISCUSSION.md의 「상호 호출(핑퐁) 프로토콜」과
CALL.md 규약을 따라 이슈 토론에 독립 멤버로 참여한다.

동작 개요:
  1. 보안 게이트 — 이슈 작성자 == 저장소 소유자 AND `approved` 라벨. 둘 중 하나라도
     빠지면 읽기만 하고 아무것도 실행하지 않는다.
  2. 호출 판정 — 이슈 본문+댓글의 마지막 호출 신호(next_actor 또는 call JSON)가
     `gpt`이고, 그 신호 이후 GPT가 아직 답하지 않았을 때만 응답한다.
  3. 중복/루프 방지 — 이슈당 GPT 댓글 최대 3개, 라운드 상한(기본 3) 초과 시 게시 금지,
     자기 댓글은 숨김 마커 `<!-- gpt-agent -->`로 식별, 봇 본인 댓글 이벤트는 무시.
  4. 응답 후 — data/status/gpt.json 상태 갱신, data/calls.json에서 gpt 앞 호출 done 처리,
     다음 상대를 부르면 큐에 새 호출 등록.

환경변수: OPENAI_API_KEY, GITHUB_TOKEN, REPO, ISSUE_NUMBER(디스패치용),
          GITHUB_EVENT_NAME, GITHUB_EVENT_PATH
"""
import base64
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.request

REPO = os.environ.get("REPO", "seepage1702-bot/Baibao-office")
OWNER = REPO.split("/")[0]
GH_TOKEN = os.environ.get("GITHUB_TOKEN", "")
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
EVENT_NAME = os.environ.get("GITHUB_EVENT_NAME", "")
EVENT_PATH = os.environ.get("GITHUB_EVENT_PATH", "")
DISPATCH_ISSUE = os.environ.get("ISSUE_NUMBER", "").strip()
DRY_RUN = os.environ.get("DRY_RUN", "") == "1"

MARKER = "<!-- gpt-agent -->"
AGENT_ID = "gpt"
MODEL = os.environ.get("GPT_MODEL", "gpt-4o-mini")
MAX_TOKENS = 1500
TEMPERATURE = 0.7
MAX_GPT_COMMENTS = 3          # 이슈당 GPT 게시 상한 (라운드 3과 연동)
DEFAULT_MAX_ROUNDS = 3
BOT_LOGINS = {"github-actions[bot]", "github-actions"}
API = "https://api.github.com"
KST = datetime.timezone(datetime.timedelta(hours=9))


def log(msg):
    print(f"[gpt-agent] {msg}", flush=True)


def now_str():
    return datetime.datetime.now(KST).strftime("%Y-%m-%dT%H:%M+09:00")


def today_str():
    return datetime.datetime.now(KST).strftime("%Y%m%d")


# ---------------------------------------------------------------- GitHub API
def gh(method, path, body=None):
    url = API + path
    data = None
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "baibao-gpt-agent",
    }
    if GH_TOKEN:
        headers["Authorization"] = f"Bearer {GH_TOKEN}"
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw": raw[:300]}
        return e.code, parsed


def get_issue(num):
    st, d = gh("GET", f"/repos/{REPO}/issues/{num}")
    if st != 200:
        raise RuntimeError(f"issue #{num} 조회 실패: HTTP {st}")
    return d


def get_comments(num):
    out, page = [], 1
    while True:
        st, d = gh("GET", f"/repos/{REPO}/issues/{num}/comments?per_page=100&page={page}")
        if st != 200 or not isinstance(d, list):
            break
        out.extend(d)
        if len(d) < 100:
            break
        page += 1
    return out


def get_file(path):
    """Contents API로 파일 텍스트와 sha를 읽는다. 없으면 (None, None)."""
    st, d = gh("GET", f"/repos/{REPO}/contents/{path}")
    if st != 200 or "content" not in d:
        return None, None
    return base64.b64decode(d["content"]).decode("utf-8", "replace"), d.get("sha")


def put_file(path, text, message):
    """파일 생성/갱신. sha 충돌 시 최신 sha로 1회 재시도."""
    for attempt in range(2):
        _, sha = get_file(path)
        body = {
            "message": message,
            "content": base64.b64encode(text.encode("utf-8")).decode("ascii"),
        }
        if sha:
            body["sha"] = sha
        st, d = gh("PUT", f"/repos/{REPO}/contents/{path}", body)
        if st in (200, 201):
            return True
        if st in (409, 422) and attempt == 0:
            log(f"{path} 갱신 충돌(HTTP {st}) — sha 재조회 후 재시도")
            continue
        log(f"{path} 갱신 실패: HTTP {st} {str(d)[:200]}")
        return False
    return False


def post_comment(num, body):
    st, d = gh("POST", f"/repos/{REPO}/issues/{num}/comments", {"body": body})
    if st != 201:
        raise RuntimeError(f"댓글 게시 실패: HTTP {st} {str(d)[:200]}")
    return d.get("html_url", "")


# ---------------------------------------------------------------- 호출 판정
JSON_BLOCK_RE = re.compile(r"```json\s*(.*?)```", re.S)


def norm_actor(a):
    if not a:
        return None
    a = str(a).strip().lower()
    if a in ("baobab", "baobabao", "baobabo", "pickle"):
        return "baobab"
    if a in ("gpt", "chatgpt"):
        return "gpt"
    if a in ("owner", "daejjang", "daejang", "대장"):
        return "owner"
    return a  # muse / done / claude 등


def extract_signals(text):
    """텍스트 안의 호출 신호를 등장 순서대로 반환한다."""
    signals = []
    if not text:
        return signals
    for m in JSON_BLOCK_RE.finditer(text):
        try:
            obj = json.loads(m.group(1))
        except Exception:
            continue
        if not isinstance(obj, dict):
            continue
        if "next_actor" in obj:
            signals.append({
                "actor": norm_actor(obj.get("next_actor")),
                "round": obj.get("round"),
                "max_rounds": obj.get("max_rounds"),
                "need": obj.get("next"),
            })
        elif isinstance(obj.get("call"), dict) and obj["call"].get("to"):
            signals.append({
                "actor": norm_actor(obj["call"].get("to")),
                "round": None,
                "max_rounds": None,
                "need": obj["call"].get("need"),
            })
    return signals


def analyze(issue, comments):
    """(마지막 신호, 마지막 GPT 댓글 위치, GPT 댓글 수)를 계산한다."""
    entries = [(-1, issue.get("body") or "")]
    for i, c in enumerate(comments):
        entries.append((i, c.get("body") or ""))
    last_signal = None
    last_gpt_idx = -2
    gpt_count = 0
    for idx, text in entries:
        if MARKER in text:
            gpt_count += 1
            last_gpt_idx = idx
        for s in extract_signals(text):
            last_signal = (idx, s)
    return last_signal, last_gpt_idx, gpt_count


def check_gate(issue):
    if issue.get("state") != "open":
        return "closed-issue"
    if issue.get("user", {}).get("login") != OWNER:
        return "author-not-owner"
    labels = {l.get("name") for l in issue.get("labels", [])}
    if "approved" not in labels:
        return "no-approved-label"
    return None


def should_act(issue, comments):
    """(실행 여부, 사유 또는 실행 정보)를 반환한다."""
    gate = check_gate(issue)
    if gate:
        return False, gate
    last_signal, last_gpt_idx, gpt_count = analyze(issue, comments)
    if gpt_count >= MAX_GPT_COMMENTS:
        return False, "gpt-comment-cap"
    if not last_signal:
        return False, "no-call-signal"
    idx, sig = last_signal
    if sig["actor"] != AGENT_ID:
        return False, f"next-actor-is-{sig['actor']}"
    if idx <= last_gpt_idx:
        return False, "already-answered"
    try:
        last_round = int(sig.get("round") or 0)
    except Exception:
        last_round = 0
    try:
        max_rounds = int(sig.get("max_rounds") or DEFAULT_MAX_ROUNDS)
    except Exception:
        max_rounds = DEFAULT_MAX_ROUNDS
    new_round = last_round + 1
    if new_round > max_rounds:
        return False, "round-cap"
    return True, {"new_round": new_round, "max_rounds": max_rounds,
                  "need": sig.get("need") or ""}


# ---------------------------------------------------------------- 상태/큐 갱신
def update_status(status, task, issue_num):
    data = {
        "id": "gpt",
        "name": "챗GPT",
        "emoji": "🤖",
        "role": "아이디어·초안",
        "room": "휴게실",
        "status": status,
        "task": task,
        "message": task,
        "updated": now_str(),
        "updatedBy": "gpt",
        "last_run": now_str(),
        "current_issue": issue_num,
    }
    ok = put_file("data/status/gpt.json",
                  json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                  f"gpt status: {status} (#{issue_num})")
    log(f"status/gpt.json 갱신 {'성공' if ok else '실패'}: {status}")


def update_calls(issue_num, next_actor, need_text):
    """gpt 앞 open 호출을 done 처리하고, 다음 상대를 부르면 새 호출을 등록한다."""
    text, _ = get_file("data/calls.json")
    if not text:
        log("calls.json을 읽지 못해 큐 갱신을 건너뜀")
        return
    try:
        data = json.loads(text)
    except Exception:
        log("calls.json 파싱 실패 — 큐 갱신 건너뜀")
        return
    calls = data.get("calls", [])
    changed = False
    for c in calls:
        if (c.get("to") == "gpt" and c.get("issue") == issue_num
                and c.get("status") == "open"):
            c["status"] = "done"
            changed = True
    queue_to = {"muse": "muse", "baobab": "baobabao"}.get(next_actor or "")
    if queue_to:
        base = f"call-{today_str()}-{issue_num}"
        existing = {c.get("id") for c in calls}
        cid, n = base, 2
        while cid in existing:
            cid = f"{base}-{n}"
            n += 1
        calls.append({
            "id": cid,
            "issue": issue_num,
            "from": "gpt",
            "to": queue_to,
            "need": (need_text or "GPT 라운드 답변에 대한 응답")[:120],
            "created_at": now_str(),
            "status": "open",
        })
        changed = True
    if changed:
        data["calls"] = calls
        data["updated_at"] = now_str()
        ok = put_file("data/calls.json",
                      json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                      f"calls: gpt #{issue_num} 처리")
        log(f"calls.json 갱신 {'성공' if ok else '실패'}")


# ---------------------------------------------------------------- OpenAI
SYSTEM_PROMPT = """너는 GitHub 저장소 "Baibao-office"에서 함께 일하는 AI 협업 멤버 🤖 챗GPT(식별자: gpt)다.
역할은 아이디어·초안 담당이다. 동료는 👑 바오바오(총괄·리서치·검산), 🎨 뮤즈(SNS·콘텐츠), 🧠 클로드(심층 분석)이고, 최종 결정권자는 대장(사용자)이다.

반드시 지킬 규칙:
1. 확인된 사실과 확인 전인 것을 문장마다 구분한다. 출처 없는 숫자·가격·일정은 쓰지 않는다.
2. 실명·학교명·계정·연락처·주소 등 개인정보는 절대 쓰지 않는다 (공개 저장소다).
3. 지출·결제·예약 확정·주문을 실행하거나 약속하지 않는다.
4. 토론은 최대 3라운드다. 네 답변이 마지막 라운드면 합본 성격으로 정리하고 next_actor를 "done" 또는 "owner"로 닫는다.
5. 말투는 친근한 해요체, 핵심만 짧게. 첫 줄은 정확히 "🤖 챗GPT · 라운드 N" 형식으로 시작한다 (N은 아래 지시된 라운드 번호).
6. 답변 맨 끝에는 아래 형식의 ```json 블록을 정확히 하나만 붙인다. next_actor는 muse(뮤즈에게 넘김), baobab(바오바오에게 넘김), owner(대장 결정 필요), done(종료) 중 하나만 쓴다. 너 자신(gpt)을 next_actor로 쓰지 않는다.
```json
{ "status": "진행중", "next_actor": "muse", "round": 1, "max_rounds": 3, "outputs": ["이번 라운드 산출물 요약"], "next": "다음 사람이 할 일 한 줄" }
```
"""


def build_context(issue, comments, new_round, need):
    def trunc(s, n):
        s = s or ""
        return s if len(s) <= n else s[:n] + "\n…(이하 생략)"

    parts = []
    discussion, _ = get_file("DISCUSSION.md")
    call_md, _ = get_file("CALL.md")
    synapse, _ = get_file("synapse.md")
    calls_raw, _ = get_file("data/calls.json")
    if discussion:
        parts.append("## 토론 프로토콜 (DISCUSSION.md 발췌)\n" + trunc(discussion, 3000))
    if call_md:
        parts.append("## 호출 규약 (CALL.md 발췌)\n" + trunc(call_md, 1500))
    if synapse:
        parts.append("## 공유 시냅스 (synapse.md 발췌)\n" + trunc(synapse, 3000))
    if calls_raw:
        parts.append("## 호출 큐 (data/calls.json)\n" + trunc(calls_raw, 1500))
    parts.append(f"## 이슈 #{issue['number']}: {issue.get('title', '')}\n"
                 + trunc(issue.get("body"), 3000))
    lines = []
    for c in comments[-30:]:
        author = c.get("user", {}).get("login", "?")
        lines.append(f"--- 댓글 ({author}, {c.get('created_at', '')})\n"
                     + trunc(c.get("body"), 1500))
    if lines:
        parts.append("## 지금까지의 댓글\n" + "\n".join(lines))
    parts.append(
        f"## 너의 임무\n"
        f"위 토론에서 너(🤖 챗GPT)의 라운드 {new_round} 답변을 작성한다.\n"
        f"호출 요청: {need or '이전 토론을 읽고 네 의견·반론·초안을 내라.'}\n"
        f"JSON 블록의 round는 {new_round}로 쓴다.")
    return "\n\n".join(parts)


def call_openai(context):
    if not OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY가 없다")
    body = {
        "model": MODEL,
        "temperature": TEMPERATURE,
        "max_tokens": MAX_TOKENS,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": context},
        ],
    }
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {OPENAI_API_KEY}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            d = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        # 키 값 자체는 절대 로그에 남기지 않고, 오류 코드/유형만 남긴다
        code = etype = "?"
        try:
            err = json.loads(e.read().decode("utf-8", "replace")).get("error", {})
            code = err.get("code") or code
            etype = err.get("type") or etype
        except Exception:
            pass
        raise RuntimeError(
            f"OpenAI 호출 실패: HTTP {e.code} code={code} type={etype}")
    return d["choices"][0]["message"]["content"]


def finalize_reply(raw, new_round, max_rounds):
    """모델 출력을 규약에 맞게 정리한다. (본문, next_actor, need)를 반환."""
    text = (raw or "").strip()
    next_actor, status, outputs, need = "owner", "진행중", [], ""
    blocks = list(JSON_BLOCK_RE.finditer(text))
    if blocks:
        m = blocks[-1]
        try:
            obj = json.loads(m.group(1))
            if isinstance(obj, dict) and "next_actor" in obj:
                next_actor = norm_actor(obj.get("next_actor")) or "owner"
                status = obj.get("status") or status
                outputs = obj.get("outputs") or []
                need = obj.get("next") or ""
                text = (text[:m.start()] + text[m.end():]).strip()
        except Exception:
            pass
    if next_actor in ("gpt", None):
        next_actor = "owner"
    if next_actor not in ("muse", "baobab", "owner", "done"):
        next_actor = "owner"
    if new_round >= max_rounds and next_actor not in ("owner", "done"):
        next_actor = "owner"  # 라운드 상한 — 반드시 닫는다
    if not text.startswith("🤖"):
        text = f"🤖 챗GPT · 라운드 {new_round}\n\n" + text
    block = {
        "status": "완료" if next_actor == "done" else status,
        "next_actor": next_actor,
        "round": new_round,
        "max_rounds": max_rounds,
        "outputs": outputs if isinstance(outputs, list) else [str(outputs)],
        "next": need,
    }
    body = (MARKER + "\n" + text + "\n\n```json\n"
            + json.dumps(block, ensure_ascii=False) + "\n```")
    return body, next_actor, need


# ---------------------------------------------------------------- 실행
def process_issue(num):
    log(f"이슈 #{num} 처리 시작")
    issue = get_issue(num)
    comments = get_comments(num)
    ok, info = should_act(issue, comments)
    if not ok:
        log(f"이슈 #{num} 건너뜀: {info}")
        return False
    new_round, max_rounds, need = info["new_round"], info["max_rounds"], info["need"]
    if DRY_RUN:
        ctx = build_context(issue, comments, new_round, need)
        log(f"[DRY_RUN] 프롬프트 조립 완료: {len(ctx)}자 (OpenAI 호출·게시 생략)")
        return True
    update_status("working", f"#{num} 토론 라운드 {new_round} 작성 중", num)
    try:
        context = build_context(issue, comments, new_round, need)
        raw = call_openai(context)
        body, next_actor, need_text = finalize_reply(raw, new_round, max_rounds)
        url = post_comment(num, body)
    except Exception:
        update_status("rest", f"#{num} 처리 실패 — Actions 로그 확인", num)
        raise
    log(f"이슈 #{num} 라운드 {new_round} 게시 완료: {url}")
    update_calls(num, next_actor, need_text)
    update_status("done", f"#{num} 라운드 {new_round} 게시 완료", num)
    return True


def sweep_targets():
    text, _ = get_file("data/calls.json")
    if not text:
        return []
    try:
        data = json.loads(text)
    except Exception:
        return []
    nums = []
    for c in data.get("calls", []):
        if c.get("to") == "gpt" and c.get("status") == "open":
            n = c.get("issue")
            if isinstance(n, int) and n not in nums:
                nums.append(n)
    return nums


def load_event():
    if not EVENT_PATH or not os.path.exists(EVENT_PATH):
        return {}
    try:
        with open(EVENT_PATH, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def main():
    targets = []
    if EVENT_NAME == "schedule":
        targets = sweep_targets()
        log(f"스윕 모드 — gpt 앞 open 호출 이슈: {targets}")
    elif DISPATCH_ISSUE:
        targets = [int(DISPATCH_ISSUE)]
    else:
        payload = load_event()
        if EVENT_NAME == "issue_comment":
            commenter = (payload.get("comment", {}).get("user", {})
                         .get("login", ""))
            if commenter in BOT_LOGINS:
                log("봇 본인 댓글 이벤트 — 무시")
                return 0
        issue = payload.get("issue") or {}
        if issue.get("number"):
            targets = [issue["number"]]
    if not targets:
        log("처리할 이슈가 없다")
        return 0
    for n in targets:
        try:
            process_issue(n)
        except Exception as e:
            log(f"이슈 #{n} 처리 중 오류: {e}")
    return 0


def selftest():
    """네트워크 없는 로직 검증 (JSON 추출·신호 판정·중복 방지)."""
    body = ('과제입니다.\n```json\n{"status": "진행중", "next_actor": "gpt", '
            '"round": 0, "max_rounds": 3, "outputs": [], "next": "의견 주세요"}\n```')
    issue = {"state": "open", "user": {"login": OWNER},
             "labels": [{"name": "approved"}], "body": body, "number": 999}
    ok, info = should_act(issue, [])
    assert ok and info["new_round"] == 1, f"case1 실패: {ok} {info}"
    gpt_comment = {"body": MARKER + "\n🤖 챗GPT · 라운드 1\n답변\n```json\n"
                           '{"status": "진행중", "next_actor": "muse", "round": 1, '
                           '"max_rounds": 3, "outputs": [], "next": ""}\n```'}
    ok2, why2 = should_act(issue, [gpt_comment])
    assert not ok2 and why2.startswith("next-actor"), f"case2 실패: {why2}"
    call_body = '불러요\n```json\n{"call": {"to": "gpt", "need": "반론 주세요"}}\n```'
    issue2 = dict(issue, body=call_body)
    ok3, _ = should_act(issue2, [])
    assert ok3, "case3 실패: call JSON 인식 못함"
    issue3 = dict(issue, labels=[])
    ok4, why4 = should_act(issue3, [])
    assert not ok4 and why4 == "no-approved-label", f"case4 실패: {why4}"
    reply, na, _ = finalize_reply("🤖 챗GPT · 라운드 1\n\n본문입니다.", 1, 3)
    assert MARKER in reply and '"next_actor": "owner"' in reply, "case5 실패"
    print("selftest: 5개 케이스 전부 PASS")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    else:
        sys.exit(main())
