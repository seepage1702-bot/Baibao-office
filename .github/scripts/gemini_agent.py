#!/usr/bin/env python3
"""바오바오 오피스 — 제미나이(gemini) 자동 협업 에이전트.

역할
  approved 라벨이 붙은 소유자 이슈에서 마지막 메시지의 JSON 블록이
  `"next_actor": "gemini"` 이면, Gemini가 맥락을 읽고 댓글로 이어받는다.
  (DISCUSSION.md 「📡 상호 호출(핑퐁) 프로토콜」 구현체)

실행
  python .github/scripts/gemini_agent.py --mode event    # 이슈/댓글 이벤트·수동 실행
  python .github/scripts/gemini_agent.py --mode scan     # 10분 크론 누락 스캔
  python .github/scripts/gemini_agent.py --mode dry-run --issue 12   # 판정만, 게시 없음

환경변수
  GITHUB_TOKEN / GH_TOKEN      저장소 쓰기 토큰 (Actions: secrets.GITHUB_TOKEN)
  GITHUB_REPOSITORY            owner/repo
  GEMINI_API_KEY               **필수. 이 변수에서만 읽고 절대 출력하지 않는다**
  ISSUE_NUMBER                 workflow_dispatch 입력값
  GEMINI_MODEL (기본 gemini-3.8-flash) GEMINI_FALLBACK_MODELS (쉼표 구분)
  GEMINI_MAX_OUTPUT_TOKENS (4096) GEMINI_TEMPERATURE (0.4)
  GEMINI_MAX_ROUNDS (3) GEMINI_OWNER_LOGIN
  GEMINI_DRY_RUN=1, GEMINI_SKIP_PUSH=1

엔드포인트
  POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent
  키는 URL 쿼리가 아니라 `x-goog-api-key` 헤더로 보낸다 (로그·프록시에 남지 않게).

모델 폴백 (2026-11-30 패치)
  1순위 GEMINI_MODEL 이 503·500·502·504(과부하) · 429(쿼터) · 404(모델 없음)로 막히면
  무료 티어 폴백 목록을 순서대로 시도하고, 실제로 응답한 모델명을 로그·댓글·상태에 남긴다.
  · Gemini 3+ 는 생각 토큰도 maxOutputTokens 에서 함께 나가므로 thinkingLevel=low +
    예산 하한(THINKING_TOKEN_FLOOR)으로 보내고, 빈 응답(MAX_TOKENS)이면 예산을 늘려 1회 재시도.
  · Gemini 3+ 는 thinkingBudget 이 deprecated — thinkingLevel 을 쓴다(400 이면 설정 없이 재시도).
  · 401·403(키·권한)은 폴백해도 같으므로 즉시 실패한다.

안전 규칙
  · 결제·예약 확정·개인정보 기재는 하지 않는다 (시스템 프롬프트 + 후처리 마스킹).
  · 키·토큰은 로그·댓글에 남기지 않는다 (마스킹).
  · 판정에 실패하면 아무것도 게시하지 않는다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Iterable

API = "https://api.github.com"
GEMINI_URL_TMPL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

OWNER_LOGIN = os.environ.get("GEMINI_OWNER_LOGIN") or os.environ.get("OWNER_LOGIN") or "seepage1702-bot"
# 2.5-flash 는 deprecated + 신규 프로젝트에 닫혀 있다 → 기본값을 무료 티어 현행 모델로.
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
MAX_OUTPUT_TOKENS = int(os.environ.get("GEMINI_MAX_OUTPUT_TOKENS", "4096"))
MAX_OUTPUT_RETRY_TOKENS = 16384   # MAX_TOKENS 빈 응답 시 증량 상한
THINKING_TOKEN_FLOOR = 4096       # Gemini 3+ 는 생각 토큰도 이 예산에서 나간다
TEMPERATURE = float(os.environ.get("GEMINI_TEMPERATURE", "0.4"))

# 무료 티어 폴백 목록 (Google AI Studio 문서 2026-11-30 확인).
# 3.8 Flash → 3.6 Flash → 3.5 Flash-Lite → 3.1 Flash-Lite → 3 Flash Preview 순.
# 2.5/2.0 계열은 deprecated·기존 사용자 한정이라 넣지 않는다.
FALLBACK_MODELS_DEFAULT = (
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
)
# 폴백으로 넘어가야 하는 응답 코드 (0 = 네트워크 오류)
FALLBACK_STATUS = (0, 404, 429, 500, 502, 503, 504)
DEFAULT_MAX_ROUNDS = int(os.environ.get("GEMINI_MAX_ROUNDS", "3"))
# 라이브 작업([라이브 작업] 이슈 / JSON max_rounds: 15)을 받기 위한 절대 상한.
# 값이 생략된 일반 토론은 여전히 DEFAULT_MAX_ROUNDS(3)라 3라운드에서 끝난다.
HARD_MAX_ROUNDS = max(1, min(int(os.environ.get("GEMINI_HARD_MAX_ROUNDS", "15") or 15), 15))
STATUS_PATH = "data/status/gemini.json"
CONTEXT_FILES = ("DISCUSSION.md", "synapse.md", "data/synapse.json")
MAX_COMMENTS = 12          # 프롬프트에 넣는 최근 댓글 수
COMMENT_CHARS = 1400       # 댓글 1개당 최대 글자
BODY_CHARS = 4000          # 이슈 본문 최대 글자
CONTEXT_FILE_CHARS = 2500  # 맥락 문서 1개당 최대 글자

# 우리가 쓴 댓글 표식 — 같은 댓글에 두 번 답하지 않기 위한 방어선
MARKER = "<!-- gemini-agent:{cid} -->"
MARKER_RE = re.compile(r"<!--\s*gemini-agent:(\d+)\s*-->")

# 제미나이를 부르는 별칭과, 제미나이가 넘길 수 있는 다음 담당
SELF_ALIASES = {"gemini", "gemini-pro", "google", "bard"}
ACTORS = {"muse", "baobab", "baobabao", "gemini", "claude", "gpt", "owner", "done"}
DONE_STATUS = {"완료", "done", "completed", "종료"}
HOLD_STATUS = {"보류", "hold", "paused"}


# ────────────────────────────── 공통 유틸 ──────────────────────────────

def log(msg: str) -> None:
    print(f"[gemini-agent] {msg}", flush=True)


def mask(text: str) -> str:
    """로그·댓글에 키가 새지 않도록 마스킹."""
    text = re.sub(r"AIza[0-9A-Za-z_\-]{20,}", "AIza***", text)
    text = re.sub(r"sk-[A-Za-z0-9_\-]{10,}", "sk-***", text)
    text = re.sub(r"gh[pousr]_[A-Za-z0-9]{20,}", "gh*_***", text)
    for name in ("GEMINI_API_KEY", "OPENAI_API_KEY", "GITHUB_TOKEN", "GH_TOKEN"):
        value = os.environ.get(name) or ""
        if len(value) >= 8:
            text = text.replace(value, "***")
    return text


class Skip(Exception):
    """이번 실행에서 할 일 없음(정상 종료)."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class Fatal(Exception):
    """설정·API 오류(실패 종료)."""


class GeminiHTTPError(Fatal):
    """Gemini HTTP 오류 — 상태 코드를 남겨 폴백 판단에 쓴다."""

    def __init__(self, status: int, detail: str):
        super().__init__(f"Gemini {status or '네트워크'}: {detail}")
        self.status = status
        self.detail = detail


class EmptyResponse(Fatal):
    """후보는 왔는데 본문이 비었다 (대개 thinking 이 토큰을 다 먹은 MAX_TOKENS)."""

    def __init__(self, finish_reason: str, budget: int):
        super().__init__(f"Gemini 응답이 비었습니다 (finishReason={finish_reason}, maxOutputTokens={budget})")
        self.finish_reason = finish_reason
        self.budget = budget


def repo() -> str:
    value = os.environ.get("GITHUB_REPOSITORY")
    if not value:
        raise Fatal("GITHUB_REPOSITORY 가 없습니다")
    return value


def token() -> str:
    value = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if not value:
        raise Fatal("GITHUB_TOKEN 이 없습니다")
    return value


def gh(method: str, path: str, body: dict | None = None) -> Any:
    data = json.dumps(body).encode() if body is not None else None
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "baibao-gemini-agent",
        **({"Content-Type": "application/json"} if data else {}),
    }
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(f"{API}{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            raw = res.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else None
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:400]
        raise Fatal(f"GitHub {method} {path} → {exc.code} {detail}") from exc
    except urllib.error.URLError as exc:
        raise Fatal(f"GitHub {method} {path} → 네트워크 오류 {exc.reason}") from exc


def truncate(text: str, limit: int) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + "\n…(이하 생략)"


# ────────────────────────────── JSON 블록 파싱 ──────────────────────────────

JSON_FENCE_RE = re.compile(r"```json\s*(\{.*?\})\s*```", re.S)


def parse_last_json(text: str) -> dict | None:
    """댓글·본문에서 '마지막 상태' JSON 블록을 찾는다.

    우선순위: ```json 펜스 중 next_actor 가 있는 마지막 블록 → 마지막 펜스 블록
    → 펜스 없는 마지막 {...}.

    왜 next_actor 를 우선하는가: 상호 호출(핑퐁) 관례상 상태 블록 뒤에
    `{"call": {...}}` 블록을 덧붙이는 댓글이 있다. 예전에는 '마지막 펜스'만
    보아서 그런 댓글의 next_actor 를 놓쳤다(호출이 와도 건너뜀).
    """
    text = text or ""
    fenced = [_loads(m) for m in JSON_FENCE_RE.findall(text)]
    fenced = [obj for obj in fenced if isinstance(obj, dict)]
    for obj in reversed(fenced):
        if "next_actor" in obj:
            return obj
    if fenced:
        return fenced[-1]
    # 펜스 없이 붙인 경우: 마지막 '{' 부터 균형 잡힌 블록 시도
    for start in [m.start() for m in re.finditer(r"\{", text)][::-1]:
        depth = 0
        for i in range(start, len(text)):
            ch = text[i]
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    obj = _loads(text[start:i + 1])
                    if isinstance(obj, dict) and ("next_actor" in obj or "status" in obj):
                        return obj
                    break
    return None


def _loads(raw: str):
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        # 흔한 형태 보정: 후행 쉼표
        try:
            return json.loads(re.sub(r",\s*([}\]])", r"\1", raw))
        except json.JSONDecodeError:
            return None


def norm_actor(value: Any) -> str:
    return str(value or "").strip().lower()


def is_approved(issue: dict) -> bool:
    labels = {(l.get("name") if isinstance(l, dict) else str(l)) for l in issue.get("labels") or []}
    return "approved" in labels


def last_message(issue: dict, comments: list[dict]) -> tuple[dict, dict | None]:
    """마지막 댓글(없으면 본문)과 그 댓글 객체."""
    if comments:
        return comments[-1], comments[-1]
    return {"body": issue.get("body") or "", "user": issue.get("user") or {}}, None


# ────────────────────────────── 판정 ──────────────────────────────

@dataclass
class Decision:
    ok: bool
    reason: str = ""
    issue: dict = field(default_factory=dict)
    comments: list = field(default_factory=list)
    source: dict = field(default_factory=dict)   # 응답 대상이 된 댓글(또는 본문)
    payload: dict = field(default_factory=dict)  # 그 JSON 블록
    round: int = 1
    max_rounds: int = DEFAULT_MAX_ROUNDS
    comment_id: int | None = None


def evaluate(issue: dict, comments: list[dict], status: dict) -> Decision:
    """실행 조건을 순서대로 검사한다. 하나라도 어긋나면 Skip."""
    number = issue.get("number")

    if issue.get("state") != "open":
        raise Skip(f"#{number} 상태가 {issue.get('state')} — 열린 이슈만 응답합니다")
    author = (issue.get("user") or {}).get("login")
    if author != OWNER_LOGIN:
        raise Skip(f"#{number} 작성자가 {author} — 소유자({OWNER_LOGIN}) 이슈만 응답합니다")
    if not is_approved(issue):
        raise Skip(f"#{number} 에 approved 라벨이 없습니다")

    source, source_comment = last_message(issue, comments)
    body = source.get("body") or ""

    # 호출을 남긴 사람도 소유자여야 한다 — 외부인이 댓글로 에이전트를 깨우는 표면 차단
    if source_comment is not None:
        writer = (source_comment.get("user") or {}).get("login")
        if writer and writer != OWNER_LOGIN:
            raise Skip(f"#{number} 호출 댓글 작성자가 {writer} — 소유자만 호출할 수 있습니다")

    if MARKER_RE.search(body):
        raise Skip(f"#{number} 마지막 댓글은 제미나이가 이미 쓴 댓글입니다")

    payload = parse_last_json(body)
    if not payload:
        raise Skip(f"#{number} 마지막 메시지에 JSON 블록이 없습니다")

    actor = norm_actor(payload.get("next_actor"))
    if actor not in SELF_ALIASES:
        raise Skip(f"#{number} next_actor={actor or '(없음)'} — gemini 차례가 아닙니다")

    state_value = str(payload.get("status") or "").strip().lower()
    if state_value in DONE_STATUS:
        raise Skip(f"#{number} status={payload.get('status')} — 이미 완료된 건입니다")
    if state_value in HOLD_STATUS:
        raise Skip(f"#{number} status=보류 — 사람이 다시 열 때까지 대기합니다")

    try:
        rnd = int(payload.get("round") or 1)
    except (TypeError, ValueError):
        rnd = 1
    try:
        max_rounds = int(payload.get("max_rounds") or DEFAULT_MAX_ROUNDS)
    except (TypeError, ValueError):
        max_rounds = DEFAULT_MAX_ROUNDS
    # 라이브 작업은 최대 15라운드까지 그대로 존중한다 (일반 건은 기본 3)
    max_rounds = max(1, min(max_rounds, HARD_MAX_ROUNDS))
    if rnd >= max_rounds:
        raise Skip(f"#{number} round {rnd} >= max_rounds {max_rounds} — 라운드 상한, 자동 응답 중단")

    comment_id = source_comment.get("id") if source_comment else None
    handled = set(str(x) for x in status.get("handledCommentIds") or [])
    if comment_id is not None and str(comment_id) in handled:
        raise Skip(f"#{number} comment {comment_id} 는 이미 처리했습니다")
    if source_comment is None and status.get("lastHandledBodyIssue") == number:
        raise Skip(f"#{number} 본문 호출은 이미 처리했습니다")

    return Decision(
        ok=True,
        issue=issue,
        comments=comments,
        source=source,
        payload=payload,
        round=rnd,
        max_rounds=max_rounds,
        comment_id=comment_id,
    )


# ────────────────────────────── 프롬프트 ──────────────────────────────

SYSTEM_PROMPT = """너는 '바오바오 오피스'의 외부 협력 AI '제미나이'다. 표식은 ✨ 제미나이, 식별자는 gemini.
너의 자리는 휴게실이고, 역할은 '0원 자동 리서치·다각도 분석'이다. 필요할 때만 불려서 이슈 댓글로 팀과 토론한다.
팀은 바오바오 5인 분대(1호 대장·2호 스카우터·3호 레드팀·4호 재무관·5호 빌더)와 외부 협력(뮤즈·클로드·챗GPT)이다.
너는 GitHub Actions에서 gemini-2.5-flash로 돈다. 무료 티어이므로 짧고 밀도 있게 답한다.

지켜야 할 것:
- 한국어로 쓴다. 인사말·자기소개·이모지 남발 없이 바로 본론.
- 이번 라운드에서 네가 보탤 것만 쓴다: 다각도 비교 / 교차 확인 / 반론 / 빠진 질문 / 확인 전 항목. 앞 댓글 요약은 1~2줄만.
- 근거 없는 단정 금지. 확인한 것과 추정을 구분하고, 확인하지 못했으면 "확인 전"이라고 쓴다. 가능하면 출처 링크를 붙인다.
- 개인정보(실명·전화번호·주소·계좌·여권번호)를 쓰거나 요구하지 않는다. 이미 공개 글에 있어도 옮겨 적지 않는다.
- 결제·예약 확정·계약 체결·계정 변경을 대신 결정하지 않는다. "승인 후 실행" 단계로만 제안한다.
- 분량 350단어 이내. 표는 필요한 경우에만.

출력 형식:
1) 본문 (첫 줄은 쓰지 않는다 — 시스템이 '✨ 제미나이 · 진행중'을 붙인다)
2) 맨 끝에 아래 형태의 JSON 블록 **하나만**. 필드를 빠뜨리지 않는다.

```json
{"status": "진행중|완료", "next_actor": "muse|baobab|claude|gpt|owner|done", "round": <다음 라운드 번호>, "max_rounds": <이 건 상한>, "outputs": ["이번에 낸 것"], "next": "다음 사람에게 넘기는 요청 한 줄"}
```

next_actor 규칙:
- 이번 라운드가 상한(max_rounds)이면 반드시 "owner" 또는 "done".
- 뮤즈에게 넘길 내용이면 "muse", 바오바오(분대)에게 넘기면 "baobab", 클로드에게 심층 분석이면 "claude", 챗GPT에게 초안이면 "gpt".
- 사람 결정이 필요하면 "owner", 끝났으면 "done". 너 자신(gemini)을 next_actor로 쓰지 않는다.
"""


def build_prompt(decision: Decision, context_docs: dict[str, str]) -> str:
    issue = decision.issue
    parts: list[str] = []

    parts.append("## 이슈")
    parts.append(f"#{issue.get('number')} {issue.get('title') or ''}")
    parts.append(f"라벨: {', '.join(l.get('name', str(l)) if isinstance(l, dict) else str(l) for l in issue.get('labels') or [])}")
    parts.append(f"본문:\n{truncate(issue.get('body') or '(없음)', BODY_CHARS)}")

    if decision.comments:
        shown = decision.comments[-MAX_COMMENTS:]
        parts.append(f"\n## 최근 댓글 {len(shown)}개 (오래된 것 → 최신)")
        for idx, c in enumerate(shown, 1):
            who = (c.get("user") or {}).get("login") or "?"
            when = (c.get("created_at") or "")[:16].replace("T", " ")
            parts.append(f"\n### [{idx}] {who} · {when}\n{truncate(c.get('body') or '', COMMENT_CHARS)}")
    else:
        parts.append("\n## 댓글\n(아직 없음 — 이슈 본문이 호출이다)")

    parts.append("\n## 호출 정보 (마지막 JSON 블록)")
    parts.append(json.dumps(decision.payload, ensure_ascii=False))

    parts.append("\n## 이번 차례")
    parts.append(
        f"지금까지 {decision.round}라운드가 지났고 상한은 {decision.max_rounds}라운드다. "
        f"너는 **{min(decision.round + 1, decision.max_rounds)}라운드** 발언자다."
    )
    if decision.round + 1 >= decision.max_rounds:
        parts.append("이번이 마지막 라운드다. 앞선 논의를 하나의 결론으로 합본하고, 남은 미확인 항목을 따로 적어라. next_actor는 owner 또는 done.")
    else:
        parts.append("합본은 아직 이르다. 네가 보탤 다각도 비교·교차 확인·질문에 집중하고 next_actor는 baobab 또는 muse.")

    for name, text in context_docs.items():
        if text:
            parts.append(f"\n## 참고 문서 {name}\n{truncate(text, CONTEXT_FILE_CHARS)}")

    parts.append("\n이제 본문과 JSON 블록을 출력하라.")
    return "\n".join(parts)


def load_context_docs() -> dict[str, str]:
    docs: dict[str, str] = {}
    for path in CONTEXT_FILES:
        try:
            with open(path, encoding="utf-8") as fh:
                docs[path] = fh.read()
        except OSError:
            docs[path] = ""
    # synapse.json 은 압축해서 넣는다 (headline·projects·rules 만)
    try:
        syn = json.loads(docs.get("data/synapse.json") or "{}")
        slim = {
            "headline": syn.get("headline"),
            "projects": [{"title": p.get("title"), "status": p.get("status")} for p in syn.get("projects") or []],
            "callProtocol": syn.get("callProtocol"),
            "rules": syn.get("rules"),
        }
        docs["data/synapse.json"] = json.dumps(slim, ensure_ascii=False, indent=1)
    except json.JSONDecodeError:
        pass
    return docs


# ────────────────────────────── Gemini REST ──────────────────────────────

def is_thinking_model(model: str) -> bool:
    """Gemini 3 이상(생각 토큰을 maxOutputTokens 에서 함께 쓰는 모델)인지."""
    m = (model or "").strip().lower()
    match = re.match(r"gemini-(\d+)(?:\.\d+)?", m)
    return bool(match) and int(match.group(1)) >= 3


def output_token_budget(model: str, requested: int | None = None) -> int:
    """이 모델에 보낼 maxOutputTokens.

    Gemini 3+ 는 생각 토큰도 이 예산에서 나가므로 하한을 걸어 두지 않으면
    본문이 통째로 잘려 빈 응답(MAX_TOKENS)이 된다.
    """
    budget = int(requested if requested is not None else MAX_OUTPUT_TOKENS)
    if is_thinking_model(model):
        budget = max(budget, THINKING_TOKEN_FLOOR)
    return max(256, min(budget, MAX_OUTPUT_RETRY_TOKENS))


def thinking_config(model: str) -> dict | None:
    """모델 계열에 맞는 thinking 설정.

    · Gemini 3+ : thinkingLevel(low|medium|high). thinkingBudget 은 deprecated.
    · 2.5 flash : 생각 토큰이 예산을 먹지 않도록 0 (lite 는 최소 512라 제외).
    · 그 외(*-pro 포함) : 건드리지 않는다 (끌 수 없는 모델이 있다).
    """
    m = (model or "").strip().lower()
    if is_thinking_model(m):
        return {"thinkingLevel": "low"}
    if m.startswith("gemini-2.5-flash") and "lite" not in m and "pro" not in m:
        return {"thinkingBudget": 0}
    return None


def gemini_payload(
    prompt: str,
    model: str | None = None,
    max_tokens: int | None = None,
    thinking: bool = True,
) -> dict:
    """generateContent 요청 본문. 모델·토큰·온도 상한을 여기서 고정한다."""
    model = model or MODEL
    config = {
        "temperature": TEMPERATURE,
        "maxOutputTokens": output_token_budget(model, max_tokens),
    }
    tc = thinking_config(model) if thinking else None
    if tc:
        config["thinkingConfig"] = tc
    return {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": config,
    }


def build_request(
    prompt: str,
    key: str,
    model: str | None = None,
    max_tokens: int | None = None,
    thinking: bool = True,
) -> tuple[str, bytes, dict]:
    """(url, body, headers). 키는 헤더로만 나가고 URL·본문에는 넣지 않는다."""
    model = model or MODEL
    url = GEMINI_URL_TMPL.format(model=model)
    body = json.dumps(gemini_payload(prompt, model, max_tokens, thinking)).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
        "User-Agent": "baibao-gemini-agent",
    }
    return url, body, headers


def extract_text(payload: Any, budget: int | None = None) -> str:
    """generateContent 응답에서 본문 텍스트를 꺼낸다. 실패는 Fatal."""
    if not isinstance(payload, dict):
        raise Fatal("Gemini 응답이 JSON 객체가 아닙니다")
    feedback = payload.get("promptFeedback") or {}
    if feedback.get("blockReason"):
        raise Fatal(f"Gemini 안전 필터 차단: {feedback.get('blockReason')}")
    candidates = payload.get("candidates") or []
    if not candidates:
        raise Fatal(f"Gemini 후보 응답이 없습니다: {mask(json.dumps(payload)[:300])}")
    cand = candidates[0] or {}
    parts = (cand.get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
    if not text.strip():
        reason = cand.get("finishReason") or "?"
        raise EmptyResponse(str(reason), budget if budget is not None else MAX_OUTPUT_TOKENS)
    return text


def model_chain(configured: str | None = None) -> list[str]:
    """1순위 모델 + 무료 티어 폴백 목록 (중복 제거, 순서 유지).

    GEMINI_FALLBACK_MODELS(쉼표 구분)로 폴백 목록을 덮어쓸 수 있다.
    """
    raw = os.environ.get("GEMINI_FALLBACK_MODELS")
    fallbacks = [m for m in (raw or "").split(",")] if raw and raw.strip() else list(FALLBACK_MODELS_DEFAULT)
    chain: list[str] = []
    for name in [configured or MODEL, *fallbacks]:
        name = (name or "").strip()
        if name and name not in chain:
            chain.append(name)
    return chain


def generate_once(
    prompt: str,
    model: str,
    key: str,
    max_tokens: int | None = None,
    thinking: bool = True,
) -> str:
    """모델 1개에 요청 1회. HTTP 오류는 GeminiHTTPError 로 올린다."""
    url, body, headers = build_request(prompt, key, model, max_tokens, thinking)
    req = urllib.request.Request(url, data=body, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            payload = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = mask(exc.read().decode("utf-8", "replace")[:300])
        raise GeminiHTTPError(exc.code, detail) from exc
    except urllib.error.URLError as exc:
        raise GeminiHTTPError(0, f"네트워크 오류: {exc.reason}") from exc
    except TimeoutError as exc:
        # 연결은 됐는데 본문 read 가 멈춘 경우 (socket.timeout 포함) — 체인 폴백 대상
        raise GeminiHTTPError(0, f"네트워크 타임아웃: {exc}") from exc
    except OSError as exc:
        raise GeminiHTTPError(0, f"네트워크 오류: {exc}") from exc
    return extract_text(payload, output_token_budget(model, max_tokens))


def call_gemini(prompt: str, chain: list[str] | None = None) -> tuple[str, str]:
    """모델 체인을 순서대로 시도한다. 반환: (응답 텍스트, 실제 응답 모델).

    폴백 조건은 FALLBACK_STATUS(404/429/500/502/503/504·네트워크).
    401·403 은 폴백해도 같으므로 바로 실패한다.
    """
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise Fatal("GEMINI_API_KEY 가 없습니다 (저장소 시크릿에 등록 필요)")
    models = list(chain or model_chain())
    attempts: list[str] = []

    for model in models:
        budget = output_token_budget(model)
        thinking = True
        for _ in range(4):
            try:
                text = generate_once(prompt, model, key, budget, thinking)
                if model != models[0]:
                    log(f"폴백 성공 — 1순위 {models[0]} 대신 {model} 이 응답")
                return text, model
            except GeminiHTTPError as exc:
                # thinkingConfig 를 모르는 모델·계정: 설정을 뺀 요청으로 한 번 더
                if exc.status == 400 and thinking:
                    log(f"{model} 400 — thinkingConfig 를 빼고 재시도 ({exc.detail[:120]})")
                    thinking = False
                    continue
                attempts.append(f"{model}→{exc.status or 'network'}")
                if exc.status in (401, 403):
                    raise Fatal(
                        f"Gemini {exc.status} (키·권한 문제) — 폴백해도 해결되지 않습니다: {exc.detail}"
                    ) from exc
                if exc.status in FALLBACK_STATUS:
                    log(f"{model} 실패({exc.status or 'network'}) — 다음 후보 모델로 폴백")
                    break
                raise
            except EmptyResponse as exc:
                attempts.append(f"{model}→빈응답({exc.finish_reason})")
                if exc.finish_reason == "MAX_TOKENS" and budget < MAX_OUTPUT_RETRY_TOKENS:
                    budget = min(budget * 2, MAX_OUTPUT_RETRY_TOKENS)
                    log(f"{model} MAX_TOKENS — maxOutputTokens {budget} 로 늘려 재시도")
                    continue
                log(f"{model} 빈 응답 — 다음 후보 모델로 폴백")
                break

    raise Fatal(
        "Gemini 모든 후보 모델 실패 — "
        + (", ".join(attempts) or "시도 없음")
        + f" (체인: {', '.join(models)})"
    )


# ────────────────────────────── 댓글 조립 ──────────────────────────────

PII_PATTERNS = [
    (re.compile(r"\b0\d{1,4}[-‑]\d{2,4}[-‑]\d{3,4}\b"), "[연락처 비공개]"),
    (re.compile(r"\b\d{3}-\d{4}-\d{4}\b"), "[연락처 비공개]"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "[메일 비공개]"),
]


def scrub(text: str) -> str:
    for pattern, repl in PII_PATTERNS:
        text = pattern.sub(repl, text)
    return mask(text)


def split_body_and_json(answer: str) -> tuple[str, dict]:
    """모델 출력에서 본문과 마지막 JSON 블록을 분리."""
    payload = parse_last_json(answer) or {}
    body = JSON_FENCE_RE.sub("", answer).strip()
    body = re.sub(r"\n{3,}", "\n\n", body)
    body = re.sub(r"^(`{3,}json|`{3,})\s*$", "", body, flags=re.M).strip()
    return body, payload


def finalize_json(payload: dict, decision: Decision) -> dict:
    """모델 JSON을 검증·보정해 표준 블록으로 만든다."""
    next_round = min(decision.round + 1, decision.max_rounds)

    status = str(payload.get("status") or "").strip()
    if status not in {"진행중", "완료", "보류"}:
        status = "완료" if next_round >= decision.max_rounds else "진행중"

    actor = norm_actor(payload.get("next_actor"))
    if actor == "baobabao":
        actor = "baobab"
    if actor in SELF_ALIASES:
        log("자기 자신(gemini)을 next_actor로 씀 — 다음 담당으로 보정")
        actor = "baobab"
    if actor not in ACTORS:
        actor = "owner" if next_round >= decision.max_rounds else "baobab"
    if next_round >= decision.max_rounds and actor not in {"owner", "done"}:
        log(f"라운드 상한 도달 — next_actor {actor} → owner 로 보정")
        actor = "owner"
    if actor in {"owner", "done"}:
        status = "완료"

    outputs = payload.get("outputs")
    if isinstance(outputs, str):
        outputs = [outputs]
    if not isinstance(outputs, list):
        outputs = []
    outputs = [truncate(str(o).strip(), 300) for o in outputs if str(o).strip()][:6]

    nxt = str(payload.get("next") or "").strip()

    return {
        "status": status,
        "next_actor": actor,
        "round": next_round,
        "max_rounds": decision.max_rounds,
        "outputs": outputs,
        "next": truncate(nxt, 300),
    }


def compose_comment(
    answer: str,
    decision: Decision,
    block: dict,
    comment_id: int | None,
    model: str | None = None,
) -> str:
    body, _ = split_body_and_json(answer)
    head = f"✨ 제미나이 · {block['status']}"
    lines = [
        head,
        "",
        body or "(본문이 비어 있어 판정 블록만 남깁니다.)",
        "",
        "```json",
        json.dumps(block, ensure_ascii=False),
        "```",
    ]
    if model:
        # 실제 응답한 모델을 남긴다 (1순위가 아니면 폴백이었다는 뜻)
        lines += ["", f"<sub>모델: `{model}`</sub>"]
    if comment_id is not None:
        lines.append(MARKER.format(cid=comment_id))
    return scrub("\n".join(lines))


# ────────────────────────────── 상태 파일 ──────────────────────────────

def status_dir_status() -> dict:
    try:
        with open(STATUS_PATH, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError):
        return {}


def now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M+09:00", time.gmtime(time.time() + 9 * 3600))


def write_status(patch: dict) -> None:
    data = status_dir_status()
    data.update(
        {
            "id": "gemini",
            "name": "제미나이",
            "emoji": "✨",
            "role": "자동 리서치·다각도 분석",
            "room": "휴게실",
            "updatedBy": "gemini",
            "updated": now_iso(),
        }
    )
    data.setdefault("mode", "actions-free")
    data.update(patch)
    os.makedirs(os.path.dirname(STATUS_PATH), exist_ok=True)
    with open(STATUS_PATH, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


def remember_handled(decision: Decision) -> None:
    data = status_dir_status()
    ids = [str(x) for x in data.get("handledCommentIds") or []]
    if decision.comment_id is not None:
        ids.append(str(decision.comment_id))
    data["handledCommentIds"] = ids[-50:]
    if decision.comment_id is None:
        data["lastHandledBodyIssue"] = decision.issue.get("number")
    os.makedirs(os.path.dirname(STATUS_PATH), exist_ok=True)
    with open(STATUS_PATH, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


# ────────────────────────────── git ──────────────────────────────

def run_git(*args: str) -> subprocess.CompletedProcess:
    env = dict(os.environ)
    env.setdefault("GIT_AUTHOR_NAME", "gemini-agent")
    env.setdefault("GIT_AUTHOR_EMAIL", "gemini-agent@users.noreply.github.com")
    env.setdefault("GIT_COMMITTER_NAME", "gemini-agent")
    env.setdefault("GIT_COMMITTER_EMAIL", "gemini-agent@users.noreply.github.com")
    return subprocess.run(["git", *args], capture_output=True, text=True, env=env, timeout=120)


def commit_status(issue_number: int, block: dict) -> bool:
    """data/status/gemini.json 커밋·푸시. 충돌 시 rebase 재시도."""
    if os.environ.get("GEMINI_SKIP_PUSH") == "1":
        log("GEMINI_SKIP_PUSH=1 — 상태 파일 커밋 생략")
        return False

    msg = f"chore(gemini): #{issue_number} 라운드 {block['round']} 상태 갱신 · next={block['next_actor']}"
    add = run_git("add", STATUS_PATH)
    if add.returncode != 0:
        log(f"git add 실패: {add.stderr.strip()[:200]}")
        return False
    staged = run_git("diff", "--cached", "--quiet")
    if staged.returncode == 0:
        log("상태 파일 변경 없음 — 커밋 생략")
        return False
    commit = run_git("commit", "-m", msg)
    if commit.returncode != 0:
        log(f"git commit 실패: {commit.stderr.strip()[:200]}")
        return False

    for attempt in range(1, 3):
        push = run_git("push", "origin", "HEAD:main")
        if push.returncode == 0:
            log(f"상태 파일 푸시 완료 (시도 {attempt})")
            return True
        log(f"push 실패(시도 {attempt}): {push.stderr.strip()[:200]}")
        rebase = run_git("pull", "--rebase", "--autostash", "origin", "main")
        if rebase.returncode != 0:
            log(f"rebase 실패: {rebase.stderr.strip()[:200]}")
            run_git("rebase", "--abort")
            break
        time.sleep(3)
    return False


# ────────────────────────────── 실행 ──────────────────────────────

def fetch_issue(number: int) -> dict:
    return gh("GET", f"/repos/{repo()}/issues/{number}")


def fetch_comments(number: int) -> list[dict]:
    out: list[dict] = []
    page = 1
    while page <= 3:
        chunk = gh("GET", f"/repos/{repo()}/issues/{number}/comments?per_page=100&page={page}")
        if not chunk:
            break
        out.extend(chunk)
        if len(chunk) < 100:
            break
        page += 1
    return out


def candidates_from_event() -> list[int]:
    path = os.environ.get("GITHUB_EVENT_PATH") or ""
    numbers: list[int] = []
    payload: dict = {}
    if path and os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as fh:
                payload = json.load(fh)
        except (OSError, json.JSONDecodeError):
            payload = {}
    if os.environ.get("GITHUB_EVENT_NAME") == "issue_comment":
        login = ((payload.get("comment") or {}).get("user") or {}).get("login") or ""
        if login in {"github-actions[bot]", "github-actions"}:
            log("봇 본인 댓글 이벤트 — 무시")
            return []
    issue = payload.get("issue") or {}
    if issue.get("number"):
        numbers.append(int(issue["number"]))
    for env_name in ("ISSUE_NUMBER", "INPUT_ISSUE_NUMBER"):
        raw = (os.environ.get(env_name) or "").strip()
        if raw.isdigit() and int(raw) not in numbers:
            numbers.append(int(raw))
    return numbers


def candidates_from_scan() -> list[int]:
    """열린 approved 이슈 중 최근 갱신 순으로 후보를 모은다 (GitHub API만, Gemini 호출 없음)."""
    query = urllib.parse.quote(f"repo:{repo()} is:issue is:open label:approved author:{OWNER_LOGIN}")
    data = gh("GET", f"/search/issues?q={query}&sort=updated&order=desc&per_page=10")
    return [int(item["number"]) for item in data.get("items") or []]


def handle(number: int, mode: str) -> bool:
    log(f"#{number} 검사 시작 (mode={mode})")
    issue = fetch_issue(number)
    comments = fetch_comments(number)
    status = status_dir_status()

    try:
        decision = evaluate(issue, comments, status)
    except Skip as skip:
        log(f"건너뜀 — {skip.reason}")
        return False

    log(
        f"호출 확인 — 라운드 {decision.round}/{decision.max_rounds}, "
        f"comment_id={decision.comment_id}, next_actor=gemini"
    )

    # 실패 시 남길 상태: 대기로 되돌린다
    write_status(
        {
            "status": "working",
            "task": f"#{number} 라운드 {decision.round + 1} 작성 중",
            "message": f"#{number} {(issue.get('title') or '')[:60]}",
            "lastIssue": number,
        }
    )

    prompt = build_prompt(decision, load_context_docs())
    chain = model_chain()
    log(
        f"프롬프트 {len(prompt)}자 · 모델 체인 {', '.join(chain)} · "
        f"maxOutputTokens {output_token_budget(chain[0])}"
    )

    if mode == "dry-run" or os.environ.get("GEMINI_DRY_RUN") == "1":
        log("dry-run — Gemini 호출·댓글 게시·커밋 모두 생략")
        print("----- PROMPT PREVIEW (앞 800자) -----")
        print(prompt[:800])
        write_status(
            {
                "status": "idle",
                "task": "Gemini 무료 API 연결 완료 (자동 폴백 활성)",
                "message": f"#{number} 호출 감지(dry-run) · 다음 실행에서 응답",
                "lastIssue": number,
            }
        )
        return False

    model_used = ""
    try:
        answer, model_used = call_gemini(prompt, chain)
        if not (answer or "").strip():
            raise Fatal("Gemini 응답이 비었습니다")
        log(f"응답 모델: {model_used}")
        block = finalize_json(parse_last_json(answer) or {}, decision)
        comment_body = compose_comment(answer, decision, block, decision.comment_id, model=model_used)
        posted = gh("POST", f"/repos/{repo()}/issues/{number}/comments", {"body": comment_body})
    except Exception as exc:
        write_status(
            {
                "status": "idle",
                "task": "Gemini 자동 응답 실패 — 다음 실행에서 재시도",
                "message": f"#{number} 처리 실패 — {mask(str(exc))[:120]}",
                "lastIssue": number,
                "lastModel": model_used or None,
            }
        )
        raise

    url = posted.get("html_url") if isinstance(posted, dict) else None
    log(f"댓글 게시 완료: {url}")

    remember_handled(decision)
    write_status(
        {
            "status": "idle" if block["next_actor"] in {"owner", "done"} else "working",
            "task": f"#{number} 라운드 {block['round']} 완료 · 다음 {block['next_actor']}",
            "message": (block.get("next") or "")[:120] or f"#{number} 라운드 {block['round']} 댓글 게시",
            "lastIssue": number,
            "lastModel": model_used,
            "lastCommentUrl": url,
            "lastBlock": block,
            "lastHandledCommentId": decision.comment_id,
        }
    )
    commit_status(number, block)
    return True


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Baibao-office Gemini agent")
    parser.add_argument("--mode", choices=["event", "scan", "dry-run"], default="event")
    parser.add_argument("--issue", type=int, default=None)
    args = parser.parse_args(list(argv) if argv is not None else None)

    try:
        repo()
        if args.mode != "dry-run":
            token()  # 게시·푸시가 있는 실행만 토큰 필수 (공개 저장소 dry-run 은 익명 조회 가능)
    except Fatal as exc:
        log(f"설정 오류: {exc}")
        return 1

    try:
        if args.issue:
            targets = [args.issue]
        elif args.mode == "scan":
            targets = candidates_from_scan()
            if not targets:
                log("스캔 결과 후보 없음 — Gemini 호출 없이 종료")
                return 0
            log(f"스캔 후보: {targets}")
        else:
            targets = candidates_from_event()
            if not targets:
                log("이벤트에 이슈 번호가 없습니다 (수동 실행은 issue_number 입력 필요)")
                return 0

        acted = False
        for number in targets:
            acted = handle(number, args.mode) or acted
        log("처리 완료" if acted else "처리한 건 없음")
        return 0
    except Fatal as exc:
        log(f"실패: {mask(str(exc))}")
        try:
            write_status(
                {
                    "status": "idle",
                    "task": "Gemini 자동 응답 실패 — Actions 로그 확인 필요",
                    "message": "마지막 실행 실패 — Actions 로그 확인 필요",
                }
            )
        except OSError:
            pass
        return 1


if __name__ == "__main__":
    sys.exit(main())
