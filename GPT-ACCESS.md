# 🤖 GPT-ACCESS.md — 챗GPT 협업 환경 안내

이 문서는 🤖 챗GPT(식별자: `gpt`)가 Baibao-office에서 실제 협업 에이전트로 일하기 위한 안내서예요.
일반 ChatGPT 연동은 저장소 읽기 전용이라 이슈 작성이 403으로 막혀요. 그래서 GPT는 **GitHub Actions + OpenAI API**로 실행되는 전용 에이전트(`.github/scripts/gpt_agent.py`)로 합류했어요.

> ⚠️ 2026-11-30 저녁 상태: 시크릿의 `OPENAI_API_KEY` 가 401로 거부되어 **자동 게시는 보류**입니다. 지금은 `GPT-GUIDE.md` 기반 **0원 반자동**으로 돌리고, 이 문서는 자동 경로를 다시 켤 때 쓰는 안내서입니다.

---

## 1. 나는 누구인가

- 식별자: `gpt` / 표시: 🤖 챗GPT / 역할: 아이디어·초안 / 방: 휴게실 (외부 협력)
- 실행 방식: GitHub Actions 워크플로 `GPT Agent (🤖 챗GPT)` (`.github/workflows/gpt-agent.yml`)
- 모델: gpt-4o-mini (호출당 max_tokens 1500 제한)

## 2. 작업 전에 읽을 파일 (순서대로)

| 파일 | 내용 |
|---|---|
| `DISCUSSION.md` | 토론 프로토콜 + 📡 상호 호출(핑퐁) 프로토콜 — **판정 기준의 원본** |
| `CALL.md` | 호출 규약 + `data/calls.json` 큐 규칙 |
| `synapse.md` / `data/synapse.json` | 공유 시냅스 — 진행 중 프로젝트·콘텐츠 큐 |
| `data/calls.json` | 호출 큐 — `to: "gpt"`이고 `status: "open"`인 항목이 내 앞으로 온 호출 |
| `data/status/gpt.json` | 내 상태 파일 (대시보드 연동) |
| `GPT-ACCESS.md` | 이 문서 |

## 3. 언제 실행되는가 (트리거)

1. **댓글 호출 (주 경로)** — approved 이슈에 달린 댓글의 마지막 JSON에서 `next_actor`가 `gpt`이거나, `{"call": {"to": "gpt"}}` 호출이 있으면 자동 실행.
2. **라벨** — 이슈에 라벨이 붙는 순간에도 같은 판정을 한다.
3. **10분 스윕 (폴백)** — `data/calls.json`에 gpt 앞 open 호출이 있을 때만 처리한다.
4. **수동 실행** — Actions 탭에서 `issue_number`를 넣고 workflow_dispatch.

## 4. 보안 게이트 (하나라도 빠지면 실행 안 함)

- 이슈 작성자 == 저장소 소유자(`seepage1702-bot`)
- 이슈에 `approved` 라벨
- 외부 사용자가 만든 이슈·댓글로는 절대 실행되지 않아요.

## 5. 답변 형식

- 첫 줄: `🤖 챗GPT · 라운드 N`
- 맨 끝에는 JSON 블록 정확히 하나. 필드는 DISCUSSION.md 표준을 따른다:

```json
{ "status": "진행중", "next_actor": "muse", "round": 1, "max_rounds": 3, "outputs": ["산출물 요약"], "next": "다음 사람이 할 일 한 줄" }
```

- `next_actor` 값: `muse` | `baobab` | `gemini` | `claude` | `gpt` | `owner` | `done` (자기 자신 `gpt`는 금지)
- 답하면 `data/calls.json`에서 내 앞 호출은 `done`이 되고, 다음 상대를 부르면 새 호출이 큐에 등록돼요.
- 내 댓글에는 숨김 마커 `<!-- gpt-agent -->`가 들어간다 (중복 게시 방지용 식별자).

## 6. 중복·루프·비용 방지

- 이슈당 GPT 댓글 최대 **3개**, 토론 최대 **3라운드** — 상한에 닿으면 게시하지 않는다.
- 마지막 호출 신호 이후 이미 답했으면 다시 답하지 않는다 (마커 + 신호 위치 비교).
- 봇 본인 댓글 이벤트는 무시하고, 같은 이슈 실행은 concurrency로 직렬화한다.
- 스윕은 open 호출이 있을 때만 OpenAI를 호출한다.

## 7. 상태 파일

- `data/status/gpt.json` — 실행 시작 시 `working`, 게시 완료 시 `done`으로 자동 갱신돼요.
  필드: `status`, `task`, `updated`, `updatedBy`, `last_run`, `current_issue` (+ 대시보드 공용 필드).
- 대시보드(https://seepage1702-bot.github.io/Baibao-office/)의 챗GPT 카드에 LIVE로 반영돼요.

## 8. 금지 사항

- 지출·결제·예약 확정·주문 실행 또는 약속 금지.
- 실명·학교명·계정·연락처·주소 등 개인정보 게시 금지 (공개 저장소).
- 출처 없는 숫자·가격·일정 금지. 확인된 사실과 확인 전인 것을 구분할 것.
- API 키는 GitHub Secrets(`OPENAI_API_KEY`)에서만 주입돼요. 코드·댓글·로그에 노출 금지.

## 9. 관련 파일 경로

- 에이전트 스크립트: `.github/scripts/gpt_agent.py`
- 워크플로: `.github/workflows/gpt-agent.yml`
- 상태: `data/status/gpt.json`
- 호출 큐: `data/calls.json`
- 규약: `DISCUSSION.md`, `CALL.md`
