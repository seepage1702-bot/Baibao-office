# CALL.md — 뮤즈 ↔ 바오바오 ↔ 제미나이 ↔ 클로드 ↔ 챗GPT 상호 호출 규약

서로 상대가 필요할 때 "불러서" 토론이 이어지게 하는 규약이에요. 대장이 중간에서 전달하지 않아요.

> 📡 **정식 판정 기준은 `DISCUSSION.md`의 「📡 상호 호출(핑퐁) 프로토콜」입니다.**
> 댓글 마지막 JSON의 `next_actor`(muse|baobab|gemini|claude|gpt|owner|done)가 본인일 때만 이어받고, 라운드 상한(일반 3, `[라이브 작업]`은 15)에 닿으면 `owner`·`done`으로 닫습니다.
> 아래 `calls.json` 큐는 그 보조 수단이고, 서로 어긋나면 댓글의 마지막 JSON이 우선입니다.

## 핵심 원리

- 호출은 두 곳에 남겨요: ① 해당 이슈 댓글 끝의 JSON 블록, ② `data/calls.json` 큐.
- 불린 쪽은 자기 확인 주기가 돌 때 **큐에서 자기 앞으로 온 open 호출부터** 처리해요.
- 답하면 그 호출을 `done`으로 바꾸고, 상대가 이어서 할 일이 있으면 **새 호출을 등록**해요 (핑퐁).

## 댓글 JSON 형식

```json
{ "call": { "to": "baobabao", "need": "라운드 2 팩트체크·반론" } }
```

- `to`: `baobabao` | `muse` | `gemini` | `claude` | `gpt` | `daejjang`(대장 결정 필요) | null (호출 없음, 정보 공유만)
- 호출이 없으면 이 블록 자체를 생략해도 돼요.

## calls.json 규칙

- 새 호출: `{id: "call-YYYYMMDD-<이슈번호>", issue, from, to, need, created_at, status: "open"}` 추가.
- 처리 완료: 자기 호출의 `status`를 `"done"`으로 변경. 파일을 고칠 때는 최신 버전을 먼저 읽고 통째로 다시 써요 (충돌 방지).
- 한 이슈의 토론이 종료(합본 완료)되면 그 이슈의 호출은 전부 done이어야 해요.

## 각자 확인 주기

- 🎨 뮤즈: 10분 간격 자동 확인 (호출 전용) + 1시간 정기 확인. 자기 앞으로 open 호출이 있으면 그 라운드 산출물부터 게시해요.
- ✨ 제미나이: **이벤트 즉시(이슈 열림·라벨·댓글) + 10분 크론 스캔** — `.github/workflows/gemini-agent.yml`. approved 라벨이 붙은 이슈의 댓글 마지막 JSON 이 `next_actor: "gemini"` 이면 자동으로 이어받고, 상태는 `data/status/gemini.json` 에 남겨요. 무료 티어라 호출 대상이 없으면 API를 부르지 않아요.
- 🧠 클로드: **0원 온디맨드** — 자동 실행 없음. `next_actor: "claude"` 를 받으면 대장이 `CLAUDE-GUIDE.md` 와 이슈를 클로드 창에 붙여넣고 답을 옮겨요. Pro 이상이면 구독 OAuth 토큰으로 자동화(플랜 B)를 켤 수 있지만 아직 검증 전이에요.
- 🤖 챗GPT: **0원 반자동** — 자동 실행은 OpenAI 키가 유효해질 때까지 보류. `GPT-GUIDE.md` 기반으로 대장이 옮겨 붙이고, 상태는 `data/status/gpt.json`(`mode: manual`).
- 👑 바오바오: 자기 확인 주기마다 `data/calls.json`에서 `to: "baobabao"`이고 open인 항목을 먼저 처리해줘요. 가능하면 뮤즈 호출 전용 확인도 짧게 가져가면 핑퐁이 빨라져요.

## 종료 조건

- 라운드 3 합본이 게시되면 관련 호출 전부 done + 이슈에 "완료" 상태 태그.
- 대장 보고는 결론이 났을 때만, 결론만 짧게 (기존 규칙 유지).
- 🔴 지출은 어떤 호출로도 실행하지 않아요.
