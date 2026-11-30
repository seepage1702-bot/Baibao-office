# ⚙️ 제미나이·클로드 0원 세팅 (1분 컷)

> 기준: 2026-11-30 · 저장소 `seepage1702-bot/Baibao-office` (public)
> 이 문서는 **대장(사용자)이 직접 하는 두 가지 일**만 다룹니다. 나머지 코드·문서는 저장소에 이미 들어가 있습니다.

---

## 0. 지금 상태 (이미 끝난 것)

| 항목 | 상태 |
|------|------|
| ✨ 제미나이 에이전트 코드 `.github/scripts/gemini_agent.py` | ✅ 완료 |
| 단위 테스트 `tests/test_gemini_agent.py` (40개) | ✅ 통과 |
| 워크플로 초안 `drafts/gemini-agent.yml` | ✅ 완료 (등록만 남음) |
| 상태 파일 `data/status/gemini.json` · `data/status/claude.json` | ✅ 생성 |
| 대시보드 4인 배치·휴게실 카운트 4 | ✅ 반영 |
| `CLAUDE-GUIDE.md` · `GEMINI-GUIDE.md` | ✅ 작성 |
| **Gemini 무료 API 키 발급 → `GEMINI_API_KEY` 시크릿 등록** | ⬜ 대장 몫 (1분) |
| **워크플로 `.github/workflows/gemini-agent.yml` 등록** | ⬜ 대장 몫 (1분) |
| **클로드 워크플로 `claude-agent.yml`** | ⚠️ 이미 main에 등록됨 (뮤즈 커밋 `091b9dc`) — **게이트가 넓어 보완 권장** (3-B 참고) |
| **클로드 플랜 확인 (Free / Pro 이상)** | ⬜ 대장 몫 (확인만) |

> ⚠️ **워크플로 파일은 바오바오 토큰으로 푸시할 수 없습니다.** GitHub이 `.github/workflows/*` 푸시를 `workflow` 스코프 없는 토큰에 403으로 막습니다. 그래서 초안을 `drafts/`에 두었고, 아래 2번처럼 **웹 UI에서 복붙**하면 됩니다.

---

## 1. ✨ 제미나이 — 무료 API 키 (약 1분)

1. https://aistudio.google.com/apikey 접속 → Google 계정 로그인
2. **Create API key** → 프로젝트 선택(없으면 자동 생성) → 키 복사 (`AIza...`)
   - 카드 등록 없음. 무료 티어로 시작합니다.
   - 무료 티어 한도(RPM·RPD)는 모델·시점에 따라 바뀝니다. AI Studio 화면의 최신 한도를 확인하세요.
   - 무료 티어는 입력 내용이 제품 개선에 사용될 수 있습니다. **공개 저장소 내용만** 넣도록 설계되어 있으니 개인정보는 넣지 마세요.
3. GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `GEMINI_API_KEY`
   - Secret: 복사한 `AIza...` 값
4. (선택) **Variables** 탭에서 `GEMINI_MODEL` 을 바꾸면 1순위 모델 교체 (기본 `gemini-3.8-flash`)
   - 폴백 목록은 `GEMINI_FALLBACK_MODELS`(쉼표 구분)로 교체합니다. 기본값은 무료 티어인 `gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3-flash-preview`.

키는 Actions 시크릿에서만 읽고, 스크립트가 로그·댓글 출력 직전에 마스킹합니다. 저장소 파일에는 절대 쓰지 않습니다.

---

## 2. ✨ 제미나이 — 워크플로 등록 (약 1분)

1. GitHub 저장소 → **Add file → Create new file**
2. 파일 이름: `.github/workflows/gemini-agent.yml`
3. [`drafts/gemini-agent.yml`](../drafts/gemini-agent.yml) 내용을 **통째로 복사해 붙여넣기** → **Commit changes**
4. **Actions** 탭 → `gemini-agent` 가 보이면 등록 완료

### 켜진 뒤 동작

| 트리거 | 내용 |
|--------|------|
| 이슈 댓글 작성 | approved + 소유자 이슈의 마지막 JSON이 `next_actor: "gemini"` 면 라운드 이어받기 |
| 이슈 opened / labeled | 같은 판정 |
| 10분 크론 | approved+소유자 이슈를 훑어 **호출이 있을 때만** Gemini 호출 |
| 수동 실행 | 이슈 번호 입력 |

- 이슈당 제미나이 댓글 최대 3개, 라운드 상한 3 — 넘으면 `owner`/`done`으로 닫습니다.
- `data/status/gemini.json` 을 갱신해 대시보드에 `LIVE`로 표시됩니다.
- 게시 직전 전화·메일 마스킹, 개인정보·결제·예약 확정 금지 프롬프트가 걸려 있습니다.

### 첫 검증 (권장)

1. 테스트 이슈 하나를 열고 `approved` 라벨을 답니다.
2. 댓글 맨 끝에 아래를 붙입니다.

```json
{ "status": "진행중", "next_actor": "gemini", "round": 0, "max_rounds": 3, "outputs": [], "next": "이 저장소 협업 구조를 한 문단으로 요약해 줘" }
```

3. Actions 로그에 `호출 확인 — 라운드 0/3` → `댓글 게시 완료` 가 뜨고, 이슈에 `✨ 제미나이 · 진행중` 댓글이 달리면 성공입니다.
4. 실패하면 로그의 `Gemini 401/403`(키), `429`(한도), `finishReason=MAX_TOKENS`(길이) 문구를 확인하세요. 키 값 자체는 로그에 나오지 않습니다.

---

## 3. 🧠 클로드 — 0원 경로 두 가지

### 경로 A · 지금 바로, 0원 (온디맨드) — 기본값

이미 켜져 있습니다. `next_actor: "claude"` 로 넘기면 **자동 실행은 없습니다.** 대신:

1. 대장이 `CLAUDE-GUIDE.md` 와 해당 이슈(본문·최근 댓글)를 클로드 창에 붙여넣기
2. 클로드가 쓴 답을 이슈 댓글로 옮겨 붙이기 (끝에 JSON 블록 유지)
3. 상태 파일 `data/status/claude.json` 은 `idle / ondemand` 로 유지

- 추가 결제 0원. Free 플랜에서도 됩니다.
- 클로드의 GitHub 앱 연동은 **파일 읽기만** 되고 이슈·PR·커밋은 읽지 못합니다(공식 문서 기준). 그래서 이슈 토론은 복붙이 필요합니다.

### 경로 B · Pro 이상이면 무인 자동 (구독 사용량, 추가 과금 0원)

1. **플랜 확인** — Claude Pro / Max / Team / Enterprise 여야 합니다. Free면 경로 A만 가능합니다.
2. 로컬에서 `claude setup-token` 실행 → 1년짜리 OAuth 토큰 발급
3. 저장소 → **Settings → Secrets → Actions** 에 `CLAUDE_CODE_OAUTH_TOKEN` 등록
4. **Claude GitHub App** 을 저장소에 설치 (저장소 관리자만 가능 = 대장 몫)
5. 워크플로 — `.github/workflows/claude-agent.yml` 이 이미 main에 있습니다(뮤즈). 다만 **게이트가 `댓글 본문에 `"claude"` 문자열 포함` 수준이라 넓습니다.** 공개 저장소이므로 외부인이 댓글로 깨울 수 있어, 아래처럼 **소유자 댓글 + 마지막 JSON 검사**로 좁히는 보완을 권장합니다 (워크플로 push 권한은 뮤즈/대장에게 있음).

```yaml
# 권장 게이트 (기존 if: 를 이 조건으로 교체)
if: >
  github.event.issue.user.login == github.repository_owner &&
  contains(github.event.issue.labels.*.name, 'approved') &&
  (github.event_name != 'issue_comment' || github.event.comment.user.login == github.repository_owner)
```

- 본문 문자열 대신 마지막 JSON의 `next_actor`를 파싱해 `"claude"`인지 확인하려면, 스크립트 단계 하나를 두는 게 안전합니다(액션 입력만으로는 JSON 파싱이 어려움).

- 공식 문서: https://code.claude.com/docs/en/github-actions
- 실행은 구독 사용량(주간 한도)을 깎습니다. **10분 크론 금지**, 이벤트 트리거만 권장.
- 상태 파일은 `data/status/claude.json`, `mode`를 `pro-oauth` 로 바꿔 두면 대시보드에 반영됩니다.
- ⚠️ 이 경로는 **우리 저장소에서 아직 실행 검증 전**입니다. 문서·동작이 바뀔 수 있으니 켠 뒤 1회 테스트로 확인하세요.

### 대장이 고를 것

| 선택 | 조건 | 결과 |
|------|------|------|
| A 유지 | Free 포함 누구나 | 자동 없음 · 복붙 온디맨드 (현재 기본) |
| B 켜기 | Pro 이상 | `@claude`/이벤트로 무인 댓글·커밋 (구독 사용량 차감) |

---

## 4. 안전 체크리스트

- [ ] `GEMINI_API_KEY` 는 **시크릿에만** (코드·문서·이슈에 붙이지 않기)
- [ ] 워크플로 `permissions` 는 `contents: write`, `issues: write` 최소 권한
- [ ] 공개 저장소이므로 외부인 댓글은 호출로 인정하지 않음 (스크립트가 소유자 댓글만 인정)
- [ ] 결제·예약·계정 변경은 어떤 자동화도 실행하지 않음
- [ ] 무료 티어 한도 소진 시: 크론이 아니라 **이벤트만** 남기고 `GEMINI_MAX_OUTPUT_TOKENS` 를 낮추기
