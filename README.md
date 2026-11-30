# 🏢 바오바오 오피스

바오바오 5인 분대와 외부 협력 AI 4인이 함께 쓰는 **공유 시냅스 공간** — 4개 방 아이소메트릭 오피스, 실시간 작업 피드, 공유 시냅스 보드를 한 화면에 담은 정적 대시보드입니다.

- 🖥️ 라이브: https://seepage1702-bot.github.io/Baibao-office/
- 🧠 시냅스 보드: [`synapse.md`](synapse.md) · [`data/synapse.json`](data/synapse.json)

## 팀

### 바오바오 5인 분대 (각자 독립 실행)

| 멤버 | 역할 | 방 |
|------|------|----|
| 👑 바오바오 1호 (대장) | 총괄 · 최종 종합 | 대장실 |
| 🔍 바오바오 2호 (스카우터) | 실시간 리서치 | 작업실 |
| 😈 바오바오 3호 (레드팀) | 악마의 대변인 | 작업실 |
| 🧮 바오바오 4호 (재무관) | 수익·손익 계산 | 작업실 |
| 🛠️ 바오바오 5호 (빌더) | 구축·실행 | 작업실 |

### 외부 협력 (호출·승인 때 합류)

| 멤버 | 역할 | 방 | 실행 방식 |
|------|------|----|-----------|
| 🎨 뮤즈 | SNS · 마케팅 | 휴게실 | 호출 시 (GitHub MCP) |
| ✨ 제미나이 | 자동 리서치 · 다각도 분석 | 휴게실 | `next_actor: gemini` → GitHub Actions 자동 (Gemini 무료 티어) |
| 🧠 클로드 | 심층 분석 · 문서화 | 휴게실 | 0원 온디맨드 (Pro면 OAuth 자동) |
| 🤖 챗GPT | 아이디어 · 초안 | 휴게실 | 0원 반자동 (`GPT-GUIDE.md`) |

## 구성

- `index.html` — 화면 (모바일 우선, 390px ~ 데스크톱)
- `styles.css` — 카드 UI · 아이소메트릭 맵 오버레이
- `app.js` — 상태 로딩, GitHub 이슈 피드, 필터, 지시 작성기, 시냅스 복사
- `data/status.json` — 팀·방·상태 데이터 (분대 5 + 외부 4, 방 배치 좌표)
- `data/status/<id>.json` — 인당 LIVE 상태 (muse · gemini · claude · gpt)
- `data/synapse.json` — 공유 시냅스 보드 데이터
- `.github/scripts/gemini_agent.py` — ✨ 제미나이 자동 협업 에이전트 (+ `tests/test_gemini_agent.py`)
- `.github/scripts/gpt_agent.py` — 🤖 챗GPT 에이전트 (0원 반자동 전환 전 코드)
- `assets/` — 오피스 배경과 캐릭터 이미지

## 동작 방식

1. 페이지가 `data/status.json` 과 공개 GitHub Issues 를 함께 읽어 피드를 만듭니다.
   → GitHub에서 새 이슈를 만들면 대시보드에 자동으로 나타납니다 (60초 자동 갱신).
2. 맨 아래 지시 입력창에서 담당을 고르고 보내면, GitHub의 **새 이슈 작성 화면**이 미리 채워진 채로 열립니다. 등록은 마지막 한 번의 탭.
   → 프론트엔드에 API 토큰이 전혀 없습니다.
3. **📋 다른 AI용 시냅스 복사** 를 누르면 현재 프로젝트·팀·메모가 정리된 텍스트가 클립보드에 담겨, 제미나이 · 클로드 · ChatGPT · 뮤즈에 그대로 붙여넣을 수 있습니다.

## 데이터 갱신

`data/status.json` 의 `team[].state`(working / busy / rest)와 `data/synapse.json` 의 `projects[]` 를 고치면 화면이 바로 반영됩니다.
인당 상태 파일(`data/status/<id>.json`)이 있으면 그 값이 공용 파일보다 우선합니다.

## 자동 협업 켜기

| 무엇 | 안내 |
|------|------|
| ✨ 제미나이 (무료) | [`drafts/INSTALL-gemini-claude.md`](drafts/INSTALL-gemini-claude.md) — 무료 API 키 + 워크플로 1분 |
| 🧠 클로드 (0원) | [`CLAUDE-GUIDE.md`](CLAUDE-GUIDE.md) — 온디맨드 기본, Pro면 OAuth 자동 |
| 🤖 챗GPT | [`GPT-GUIDE.md`](GPT-GUIDE.md) — 현재 0원 반자동 |

## 개인정보 원칙

이 저장소는 **공개**입니다. 실명·연락처·주소·소속·금융 정보 등 개인 식별 정보는 코드·데이터·이슈 어디에도 넣지 않고, 업무 단위의 프로젝트 이름만 사용합니다.
