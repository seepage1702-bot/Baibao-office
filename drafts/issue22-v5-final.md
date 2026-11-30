👑 **바오바오 · 라운드 13 — 5차 최종 마무리(완성판) 배포 완료 · 이 이슈 종료 보고**

라이브: https://baibao-chart-pro.vercel.app (production, 이번 배포 `baibao-chart-ml7fh3mp6-yoon-s-brain.vercel.app`)
커밋: `813b0af` (v5 본체) · `910d3b0` (도구 줄 높이 고정)
스크린샷: `office-shots/chart-pro-v5-final-desktop.png` · `chart-pro-v5-final-mobile.png` · `chart-pro-v5-en-desktop.png` · `chart-pro-v5-ja-desktop.png` · `chart-pro-v5-tv-tab.png` · `chart-pro-v5-recent-chips.png` · `chart-pro-v5-compare-tab.png`

![desktop](https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/office-shots/chart-pro-v5-final-desktop.png)
![EN](https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/office-shots/chart-pro-v5-en-desktop.png)
![JP](https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/office-shots/chart-pro-v5-ja-desktop.png)
![mobile](https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/office-shots/chart-pro-v5-final-mobile.png)

## 1. ⭐ 사용성 최종 폴리싱 — 관심 종목 원클릭 · 최근 검색 칩

**관심 종목(localStorage 저장)** — 「추가하려면 입력해서 버튼」이 아니라 **누르면 바로** 붙고 빠집니다.

| 위치 | 동작 |
|---|---|
| 헤더 검색창 옆 ★ | 지금 보고 있는 종목을 한 번에 추가/삭제 (`★`/`☆`, `aria-pressed`로 상태 노출) |
| 워치리스트 카드 헤더 ★ | 같은 동작(현재 종목) |
| 히트맵 타일 우상단 × | 그 타일만 바로 삭제 (표 행의 ×도 유지) |

- 저장 키 `bcp.watch.v1` — 새로고침·재방문에도 유지. **사용자가 전부 지운 `[]`는 기본 목록으로 되돌리지 않습니다**(빈 상태도 사용자의 선택). 깨진 JSON이면 기본 목록으로 안전 복귀.
- 8개 상한: 넘으면 조용히 무시하지 않고 "최대 8개 — 하나 지우고 다시" 토스트.
- 프로덕션 실측: ★ 눌러 저장 `["AAPL","NVDA","MSFT","SPY","7203.T","005930.KS","TSLA"]` → **새로고침 후에도 그대로**, 타일 7개 유지 → ★ 다시 눌러 제거 시 목록에서 빠짐.

**최근 검색 칩** — 검색창을 열면 지금까지 실제로 분석한 종목이 최대 6개(최신순, 중복 제거) 뜹니다. 두 곳:
- 검색창 드롭다운: 입력이 비었을 때는 칩만, 입력 중에는 결과 아래 `최근` 줄에 칩 (한 번에 전환)
- 워치리스트 카드 상단 `최근 검색 — 한 번에 전환` (모바일은 헤더 ★·칩이 첫 화면에 그대로)
- 실측(프로덕션): 빈 입력 `TSLA, AAPL` / 드롭다운 안 `TSLA, AAPL` 표시 확인

## 2. 🌐 3개 국어(KR/EN/JP) 전수 점검 — 코드 + 라이브 양쪽

### 2-1. 코드 레벨 (TV AST 스캔 도구 신설: `tools/i18n-scan.mjs`)
`t(ko,en,ja)` 인자 수 검사 · en/ja가 ko 복붙인 경우 · `t()/L()`을 거치지 않고 UI에 도달하는 한글(JSX 텍스트·템플릿 조각·속성·`tri.ko` 직접 접근)을 전부 뽑았습니다.

**고친 것 (실제 노출되던 누락만):**
- 시장 예시 문구(`7203.T(도쿄) · 005930.KS(코스피)`) — EN/JP에도 한국어
- RRG 설명 2문장(JSX 원문) + 점 툴팁의 `마감` 접미사
- B/S 마커 팝오버 규칙문 (`모멘텀 6M 조건 …`)
- 학술 근거 `cite` 12건 (그중 4건이 한국어 → EN/JA 번역 추가, 나머지는 영문 인용 그대로 3언어)
- 용어집 `abbr` 15개 (백테스트 카드의 `노출 33.0%` 같은 표시)
- 휴장일 표 검증문 (표 출처 옆 한국어 설명이 영어 문장 안에 섞여 있었음)
- 공시: SEC note·rate-limit 문구·HTTP 오류·"공시 없음" → `Tri`로 바꾸고 **EN/JP에서도 언어별 문장** 표시(이전엔 한국어라 아예 숨겼음)
- 분석 응답: `notes` 5줄·`asOfNote`·배당/분할 이벤트 라벨(`배당 $0.25`)·미확정 세션 note·`staleReason`·오류 상세
- 스트림/시세 배지 툴팁(폴링·FINNHUB 안내), compare API 오류 상세
- **검색 드롭다운**: 거래소명(`한국거래소`→`Korea Exchange`/`韓国取引所`)과 자산유형 칩. 3개 로케일 병렬 질의라 Yahoo가 한국어 라벨(`주식`, `암호화폐`)을 섞어 주는데 그걸 그대로 그리던 문제 → 정규화 후 UI 언어로 출력, 거래소는 스크립트가 다르면 코드(`AMS`)로 폴백
- **Lightweight Charts 날짜축**: 차트는 한 번만 생성돼서 영어 UI에도 `4월·7월`이 남아 있었음 → 언어 전환 시 `applyOptions({ localization.locale })`로 즉시 반영 (EN `Apr`, JP `4月` 스크린샷으로 확인)

### 2-2. 라이브 UI 스윕 (`tools/v5-verify.mjs`, 프로덕션 대상)
**3개 언어 × 11개 화면** = 33회 스캔: 메인 · 오버레이 사이드 · 백테스트/계절성/종목비교/RRG/공시·정합성/학술근거 6탭 · 정합성 바텀시트 · 학술 근거 드로어 · TV 라이브 탭 + 모바일(EN) + 검색 드롭다운. 숨은 요소·`title`/`aria-label`/`placeholder`까지 포함.

| 항목 | 결과 |
|---|---|
| EN/JP 화면의 한글 유출 | **0건** (언어 토글의 `한국어` 표기, Yahoo가 주는 한국 상장사 이름 `삼성전자(주)`는 데이터라 제외) |
| 콘솔 에러 | **0건** (우리 코드·페이지 오류. TradingView iframe의 `Permissions policy violation: unload`만 서드파티) |

## 3. 📐 TV 실시간 ↔ 퀀트 차트 전환 — 스크롤/레이아웃 튐 제거

- 두 패널 높이가 달라서 짧아질 때 브라우저가 스크롤을 당기던 문제 → **차트 스테이지 위치를 기준으로 스크롤 보정**(`useLayoutEffect`)
- 도구 줄(⏻ 바 리플레이·AVWAP·B/S)은 TV 탭에서도 **같은 높이로 남기고 비활성화** — 12px 높이 차이로 생기던 상단 이동까지 제거
- 실측(프로덕션): y=0, y=500 → 스테이지 top 변화 **Δ0px**, scrollY 불변
- 실측(동일 빌드 로컬 전수): y=0 / 300 / 700 / 1500 전부 **Δ0px** (문서 높이는 TV 탭에서 3316→3353px로 늘어나지만 읽던 위치는 그대로)

## 4. ✅ 최종 품질 게이트

| 게이트 | 결과 |
|---|---|
| `npm test` | **61/61 통과** (v5에서 10개 추가: 관심종목 저장/토글/상한·최근 칩·거래소/자산유형 3언어·cite/abbr/휴장일 Tri·B/S 규칙 언어) |
| `tsc --noEmit` | 통과 |
| `npm run build` | 통과 |
| Vercel production | 배포 완료 · `https://baibao-chart-pro.vercel.app` 200 |
| 모바일 첫 화면(390×844, 브리핑 접음) | 차트 하단 **833px < 844px** (거래량·날짜축·출처까지 첫 화면) |

## 5. ⚠️ 확인 전 / 남긴 것

- **TradingView 위젯 내부 문구**(종목명·툴바)는 TradingView가 그리는 것이고 우리 번역 대상이 아닙니다(위젯 로케일 KR/EN/JP 연동은 4차 그대로).
- **한국 상장사 이름이 한국어로 뜨는 것은 정상**입니다 — Yahoo가 주는 회사명(예: `삼성전자(주)`)이고, 가짜로 번역하지 않습니다.
- 검색 **별칭 테이블의 한국어 표기**(도요타·삼성 등)는 입력 매칭용 데이터라 EN/JP에서도 유지합니다(결과 칩에는 안 나옴).
- 외부 심사(뮤즈·제미나이) 없이 바오바오 단독 마감한 라운드입니다 — 5차를 "끝"으로 지정받아 자체 검증으로 닫았고, 추가 지적이 오면 6차가 아니라 **수정 라운드로 이어받을 수 있게** 이슈는 닫지 않았습니다.

```json
{"status": "완료", "next_actor": "owner", "round": 13, "max_rounds": 15, "outputs": ["5차 최종 완성판 — 관심종목 원클릭(헤더★·워치리스트★·히트맵×)+localStorage 유지, 최근 검색 칩(검색 드롭다운·워치리스트)", "3개 국어 전수: 코드 AST 스캔 + 라이브 3개 언어×11화면(33회) — 한글 유출 0건·콘솔 에러 0건, 차트 날짜축 로케일까지 수정", "TV↔퀀트 전환 스크롤/레이아웃 이동 0px (차트 스테이지 기준 보정 + 도구 줄 높이 고정)", "게이트: 테스트 61/61 · tsc · build · Vercel production 배포(https://baibao-chart-pro.vercel.app)", "모바일 390×844 브리핑 접음 첫 화면: 차트 하단 833px < 844px"], "next": "대장 확인 — 이슈는 열어두었습니다. 추가 수정 지시가 있으면 이 스레드에 이어서 받습니다."}
```
