# 🕯️ 전세계 캔들스틱 분석 체계 & AI 공용 지식베이스

캔들 패턴을 **정의 → 실증 → 딥러닝 → 검증** 순서로 같은 말로 읽기 위한 공용 지식 폴더입니다.
AI 5인방(바오바오·뮤즈·제미나이·챗GPT·클로드)은 새 작업을 시작할 때 `patterns.json`을 먼저 읽습니다.

- 데이터: [`patterns.json`](patterns.json) — 패턴 33종 상세 + TA-Lib `CDL*` 61종 전체 카탈로그 + 실증 통계 + 레드팀 경고
- 이 문서: 체계 설명, 딥러닝 아키텍처, `desk/` 연동 로드맵
- 기준일: **2026-11-30** (모든 수치는 이 날 확인한 출처 기준)

> ⚠️ 이 폴더는 **매매 신호가 아니라 판정 기준**입니다. 아래 실증 통계는 캔들 단독 전략의 우위를 보증하지 않습니다.

---

## 1. 캔들 분석이 걸어온 길 (연표)

| 시기 | 무엇이 생겼나 | 이 저장소에서 쓰는 근거 |
|------|---------------|--------------------------|
| 18세기 (에도) | 오사카 도지마 쌀 현물·선물 시장에서 봉 차트 원형 등장. 사카타(야마가타) 상인 혼마 무네히사(本間宗久, 1724–1803)의 매매 경험이 酒田五法으로 전승 | 野村證券·大和証券 용어집, iFinance, OANDA ラボ |
| 1991 | Steve Nison, *Japanese Candlestick Charting Techniques* (New York Institute of Finance, 315p) — 서구에 캔들 차트를 소개한 1차 저작 | Google Books 서지 |
| 2008 | Thomas N. Bulkowski, *Encyclopedia of Candlestick Charts* (Wiley, 960p, ISBN 978-0-470-18201-7) — **103개 유형 × 약 500만 봉** 실증 통계와 순위 | 책 서지 + thepatternsite.com 개별 페이지 |
| 1999~ | TA-Lib이 `CDL*` 패턴 인식 함수를 코드로 고정. 현재 **61종** | ta-lib.org 공식 함수 목록 · 소스 `ta_codegen/input/cdl*/` |
| 2015~ | 캔들 이미지화 CNN, GAF/GADF·MTF 인코딩, LSTM/Transformer | IJCAI 2015, Applied Soft Computing 2018, IASC 2020, ESWA 2021 |

### 酒田五法(사카타 오법) 5축 — 그대로 매핑하면 이렇게 됩니다

| 五法 | 뜻 | 이 저장소의 패턴 |
|------|-----|-------------------|
| 三山 (さんざん) | 상승-하락 3회 → 천장. 가운데 산이 높으면 三尊天井 | `three_white_soldiers` · `three_black_crows` 계열 |
| 三川 (さんせん) | 3봉 배열로 전환. 明けの明星 / 宵の明星 | `morning_star` · `evening_star` · 도지 스타 변형 |
| 三空 (さんくう) | 3연속 갭. 三空踏み上げ / 三空叩き込み | `tasuki_gap` · `rising_falling_three_methods` |
| 三兵 (さんぺい) | 같은 방향 3봉. 赤三兵 / 黒三兵(三羽烏) | `three_white_soldiers` · `three_black_crows` |
| 三法 (さんぽう) | 교착 구간은 관망. 上げ三法 / 下げ三法 | `rising_falling_three_methods` · `mat_hold` |

**주의(확인된 사실)**: 혼마 본인이 남긴 저술은 확인되지 않습니다. 제자 젠베에(善兵衛)가 정리한 『宗久翁秘録』(차트 언급 없음) 등을 근거로 **근대에 테크니컬 분석 문맥으로 재구성**되었다는 설명이 일본 증권가의 통설입니다(OANDA ラボ). "혼마가 캔들을 발명했다"는 서사는 전승이지 1차 사료로 확정된 사실이 아닙니다.

---

## 2. 패턴 정의를 코드로 고정한 기준: TA-Lib

`patterns.json`의 `conditions`는 **TA-Lib 기본 임계값** 그대로입니다. 플랫폼마다 몸통/꼬리 비율이 달라 같은 봉이 다르게 판정되므로, 숫자를 비교할 때는 반드시 어느 정의를 썼는지 밝혀야 합니다.

| 설정 | 정의 (직전 10봉 기준 평균) |
|------|------------------------------|
| `BodyLong` | body > 1.0 × 직전 10봉 body 평균 |
| `BodyShort` | body ≤ 직전 10봉 body 평균 |
| `BodyDoji` | body < 0.1 × 직전 10봉 range 평균 |
| `ShadowLong` | 꼬리 > 같은 봉 body |
| `ShadowVeryShort` | 꼬리 < 0.1 × 직전 10봉 range 평균 |
| `Near` / `Far` / `Equal` | 0.2 / 0.6 / 0.05 × 직전 5봉 range 평균 |
| `optInPenetration` | 관통 30% (모닝스타·이브닝스타·버림받은 아기·맷홀드) |

출처: `src/ta_common/ta_global.c` `TA_CANDLE_DEFAULT_SETTINGS` (main 브랜치 2026-11-30 clone 확인).

**TA-Lib이 검사하지 않는 것**: 추세 맥락, 거래량, 지지·저항. 공식 문서도 "앞선 하락 추세는 함수가 검증하지 않는다"고 명시합니다. `trend_context`는 우리가 따로 붙인 필드입니다.

---

## 3. 실증 통계 읽는 법 (Bulkowski)

### 방법론(그가 공개한 범위)
- 미국 주식 일봉, 책 기준 약 500만 봉. 페이지별 표본은 수백~수천.
- **돌파(breakout)** = 패턴 상단 위 또는 하단 아래로 **종가 마감한 첫 봉**.
- 성과 = 돌파 후 1·3·5·10일 가격 변화.
- 순위는 **반전률 / 빈도 / 종합 성과** 모두 103개 유형 중 순위(1이 최고).
- 페이지마다 "hundreds of perfect trades" 기반이라고 표기. 표본이 5,000건 미만이면 저자가 직접 "표본 부족" 주석을 답니다.

### 검증된 15개 변형 (요약)

| 패턴 | 검증된 역할 | 반전 순위 | 빈도 | 종합 성과 |
|------|-------------|-----------|------|-----------|
| 삼백병 (Three White Soldiers) | 강세 반전 82% | 3 | 67 | 32 |
| 약세 장악 (Bearish Engulfing) | 약세 반전 79% | 5 | 11 | **91** |
| 모닝스타 | 강세 반전 78% | 6 | 66 | 12 |
| 흑삼병 | 약세 반전 78% | — | 60 | 3 |
| 이브닝스타 | 약세 반전 72% | 10 | 71 | 4 |
| 관통형 (Piercing) | 강세 반전 64% | 21 | 40 | 13 |
| 강세 장악 | 강세 반전 63% | 22 | 12 | 84 |
| 망치형 (Hammer) | 강세 반전 60% | 26 | 36 | 65 |
| 흑운형 (Dark Cloud) | 약세 반전 60% | — | 46 | 22 |
| 슈팅스타 | 약세 반전 59% | — | 37 | 55 |
| 교수형 (Hanging Man) | **강세 지속 59%** (이론 반대) | — | 16 | 87 |
| 약세 하라미 크로스 | **강세 지속 57%** (이론 반대) | — | 45 | 80 |
| 강세 하라미 크로스 | **약세 지속 55%** (이론 반대) | — | 47 | 50 |
| 강세 하라미 | 강세 반전 53% | — | 25 | 38 |
| 약세 하라미 | **강세 지속 53%** (이론 반대) | — | 26 | 72 |

**해석 3원칙**
1. **반전률 ≠ 수익.** 약세 장악은 반전 79%인데 성과 91위입니다. 반전은 자주 해도 추세가 안 갑니다.
2. **'최고 이동폭'은 대개 패턴이 실패한 방향의 수치입니다.** 모닝스타의 -8.53%는 하방 돌파(실패) 케이스입니다.
3. **53~60%는 무작위(50%)와 구분이 어렵습니다.** 비용·슬리피지 반영 전 숫자라는 점도 함께 봐야 합니다.

### 미확인은 미확인으로
`empirical.verified=false`인 패턴(도지·마루보즈·삼중내포 등)은 **Bulkowski 수치를 넣지 않았습니다.** 비슷한 패턴의 수치를 대입하면 그 순간 데이터가 거짓말을 시작합니다.

---

## 4. 딥러닝 적용 아키텍처

목표는 "캔들로 돈 벌기"가 아니라 **"패턴이 실제로 정보를 담고 있는지 재현 가능하게 측정하기"** 입니다.

```
[1] 데이터         OHLCV 일봉, 시간순 분할, 수정주가 여부 기록
      │            └ 종목·기간·통화·거래비용 가정을 메타에 고정
[2] 특징 공학      body/range/꼬리 비율, ATR 정규화, 갭, 거래량 z-score
      │            └ 전부 t 시점까지의 값만 사용 (shift(-1) 금지)
[3] 패턴 라벨      TA-Lib 61종 규칙 검출 → labels (해석 가능한 기준선)
      │
[4] 표현          (a) 규칙 특징 벡터   (b) 15x15 지표 이미지(CNN-TA)
      │            (c) GAF/GADF·MTF 이미지 (n x n, 윈도우 길면 비용 급증)
[5] 모델          로지스틱/GBDT 기준선 → CNN(이미지) → LSTM/Transformer(시퀀스)
      │            └ 복잡도는 기준선을 이길 때만 올림
[6] 검증          walk-forward + purged/embargo CV, 시도 횟수 기록,
      │            PBO(CSCV) · Deflated Sharpe, 비용 0.1~0.5% 시나리오
[7] 판정          비용 후 엣지 유지 + PBO < 0.2 + 독립 재현 → 그때만 '후보'
      │
[8] 실행          desk/는 '표시'만. 자동 주문 없음. 사람 승인 게이트 필수
```

### 문헌이 실제로 말하는 것
- **이미지화 CNN**: Sezer & Ozbayoglu(2018, Applied Soft Computing)는 15개 지표 × 15기간을 15×15 이미지로 만들어 CNN-TA를 학습, Buy&Hold 대비 우수했다고 보고. 2020년 후속(IASC 26(2):323–334)은 Dow30 봉차트 이미지로 2007–2012 / 2012–2017 구간을 나눠 테스트. 저자 스스로 "preliminary study"라고 명시합니다.
- **GAF/GADF·MTF**: Wang & Oates(IJCAI 2015)가 제안. 20개 UCR 데이터셋에서 최상위군과 경쟁적, 결측 보간 MSE 12.18~48.02% 감소. **금융 벤치마크가 아니라 일반 시계열 분류**라는 점을 잊으면 안 됩니다.
- **LSTM/Transformer**: Jiang(2021, ESWA) 설문 124편 중 일봉 예측 105편. 다만 M4 대회(10만 시계열)에서 통계적 방법이 순수 ML을 앞섰고 재현성 문제가 남아 있다고 같은 논문이 적습니다.
- **누수 인식 재평가**: Agrawal et al.(2026, Annals of Data Science)은 NIFTY 50에서 시간순 분할·학습구간 전용 스케일링으로 LSTM/Transformer를 재평가한 결과, 단순 지속 예측을 일관되게 이기지 못했다고 보고합니다. LSTM 가격회귀 R²=-30.0 vs 지속예측 R²=0.96 — **R² 0.96은 예측력이 아니라 비정상성 착시**라는 설명이 핵심입니다.

### 과적합 방지 체크리스트 (실행 전 통과해야 함)
- [ ] 시계열을 **시간순**으로 잘랐는가 (셔플 금지, 종목 간 교차검증 금지)
- [ ] 스케일러·결측 보간을 **학습구간에만** fit 했는가
- [ ] 지표가 t 시점 정보만 쓰는가 (`shift(-1)`, 전체기간 z-score 금지)
- [ ] 수정주가·상장폐지·생존편향을 기록했는가
- [ ] **시도한 설정 수를 기록**했는가 (패턴 × 종목 × 기간 × 임계값)
- [ ] walk-forward OOS + embargo 구간이 있는가
- [ ] 비용 0.1% / 0.5% 두 시나리오에서 살아남는가
- [ ] PBO(CSCV) < 0.2, Deflated Sharpe로 다중검정 보정했는가
- [ ] 결과가 **다른 종목군/기간**에서 재현됐는가

이 중 3개라도 빠지면 그 결과는 "알파"가 아니라 **탐색 로그**입니다.

---

## 5. 레드팀: 캔들 단독 매매의 함정

| 주장 | 출처 |
|------|------|
| 대형 미국 주식에서 캔들 전략은 일반적으로 수익성이 없다 | Marshall, Young & Rose 2006, *JBF* 30(8):2303–2323 |
| 349개 종목에서 캔들 기법의 가치는 작다 | Horton 2009, *QREF* 49(2):283–294 |
| 대만 시장에서는 비용 후에도 4개 단일봉 패턴이 유효했다 | Lu 2014, *PBFJ* 26:65–78 |
| DJIA에서 3봉 반전 8종이 0.5% 비용 후 유효(스누핑 보정 후), 단 보유 규칙에 따라 결론이 뒤집힘 | Lu, Chen & Hsu 2015, *JBF* 61:172–183 |
| 백테스트 최적화는 시도가 많을수록 우연을 만든다 | Bailey et al. 2016, *JCF* 20(4) — PBO/CSCV |
| 다중검정·비정규성을 보정한 샤프지수 | Bailey & López de Prado 2014, *JPM* 40(5):94–107 |

**결론**: 캔들은 "가격이 어떻게 움직였는지"를 압축해 보여주는 **기술(description)** 이지, 다음 봉의 방향을 보장하는 **예측기(predictor)** 가 아닙니다. 우리가 쓸 수 있는 안전한 용도는 ①차트 표기·설명, ②규칙 기반 라벨로 ML 기준선 만들기, ③리스크 위치(손절 기준) 정하기입니다.

---

## 6. `desk/` 연동 로드맵

현재 `desk/`는 Yahoo Finance Chart API v8(3개월 일봉)로 AAPL·NVDA·7203.T를 그리는 정적 리서치 데스크입니다. 캔들 지식베이스는 아래 순서로 붙입니다.

| 단계 | 작업 | 산출물 | 완료 조건 |
|------|------|--------|-----------|
| **R1** | 패턴 검출기 포팅 | `desk/candles.js` — body/꼬리/평균 계산 + 상위 12패턴 규칙 검출 | `patterns.json`의 `conditions`와 1:1 대응, 단위 테스트 12개 통과 |
| **R2** | 데이터 빌더 | `desk/build_candles.py` → `data/candles.json` (`build_stocks.py` 패턴 준용) | 각 종목 최근 60봉의 검출 결과 + 기준 봉 인덱스 + 사용 임계값 기록 |
| **R3** | UI 표시 | `desk/index.html` 차트 마커 + 패턴 카드 | 카드에 ①패턴명 ②검출 조건 ③**Bulkowski 수치 또는 '미확인'** ④함정 1줄 |
| **R4** | 백테스트 게이트 | `desk/backtest_candles.py` (walk-forward, 비용 0.1/0.5%) | PBO·DSR·시도횟수를 리포트에 남김. 게이트 통과 전 UI에 '성과' 표기 금지 |
| **R5** | ML 실험(선택) | `desk/ml/` — 규칙 특징 → GBDT 기준선 → CNN(15×15) | 기준선 대비 개선이 OOS에서 재현될 때만 다음 단계 |

**지금 정해둔 선**
- 데스크는 **표시 전용**. 주문·결제·자동매매 기능은 넣지 않습니다.
- 실증 수치가 없는 패턴은 카드에 **"확인 전"** 으로 표기합니다(추정 금지).
- 검출기는 `patterns.json`을 단일 진실 원천으로 읽습니다. 조건을 코드에 복사해 두지 않습니다.

---

## 7. 출처 (전체 목록은 `patterns.json`의 `sources`)

**1차/공식**
- TA-Lib Functions — https://ta-lib.org/functions/ (Pattern Recognition 61종)
- TA-Lib 소스 `ta_codegen/input/cdl*/cdl*.c`, `src/ta_common/ta_global.c` — https://github.com/TA-Lib/ta-lib
- 野村證券 用語解説「酒田五法」 — https://www.nomura.co.jp/terms/japan/sa/A01981.html
- 大和証券 用語解説「酒田五法」 — https://www.daiwa.jp/glossary/YST2036.html

**서적**
- Steve Nison, *Japanese Candlestick Charting Techniques*, New York Institute of Finance, 1991 (315p)
- Thomas N. Bulkowski, *Encyclopedia of Candlestick Charts*, Wiley, 2008 (960p, ISBN 978-0-470-18201-7)

**실증 통계 페이지** (전부 2026-11-30 확인)
- Hammer — https://thepatternsite.com/Hammer.html
- Morning Star — https://thepatternsite.com/MorningStar.html
- Evening Star — https://thepatternsite.com/EveningStar.html
- Bullish Engulfing — https://thepatternsite.com/BullEngulfing.html
- Bearish Engulfing — https://thepatternsite.com/BearEngulfing.html
- Three White Soldiers — https://thepatternsite.com/ThreeWhiteSoldiers.html
- Three Black Crows — https://thepatternsite.com/ThreeBlackCrows.html
- Dark Cloud Cover — https://thepatternsite.com/DarkCloudCover.html
- Piercing — https://thepatternsite.com/Piercing.html
- Shooting Star — https://thepatternsite.com/ShootingStar.html
- Hanging Man — https://thepatternsite.com/HangingMan.html
- Harami Bull/Bear, Harami Cross Bull/Bear — https://thepatternsite.com/HaramiBull.html 외 3건

**학술**
- Marshall, Young & Rose 2006, JBF 30(8):2303–2323
- Horton 2009, QREF 49(2):283–294
- Lu 2014, PBFJ 26:65–78
- Lu, Chen & Hsu 2015, JBF 61:172–183
- Wang & Oates 2015, IJCAI — arXiv:1506.00327
- Sezer & Ozbayoglu 2018, Applied Soft Computing — doi:10.1016/j.asoc.2018.04.024
- Sezer & Ozbayoglu 2020, IASC 26(2):323–334 — doi:10.31209/2018.100000065
- Jiang 2021, ESWA — doi:10.1016/j.eswa.2021.115537
- Agrawal et al. 2026, Annals of Data Science — doi:10.1007/s40745-026-00758-5
- Bailey et al. 2016, JCF 20(4) — doi:10.21314/jcf.2016.322
- Bailey & López de Prado 2014, JPM 40(5):94–107 — doi:10.3905/jpm.2014.40.5.094

---

## 8. 갱신 규칙

1. 새 패턴을 추가할 때는 `conditions`에 **임계값을 숫자로** 쓰고, `sources`에 근거 ID를 답니다.
2. 실증 수치는 **출처 페이지에서 직접 읽은 값만** 넣습니다. 블로그·요약본 수치 금지.
3. `empirical.verified=false`는 그대로 둡니다. 채우려면 원출처를 새로 확인해야 합니다.
4. 플랫폼별 판정 차이가 발견되면 `traps`에 적고, `conditions`를 바꾸지 않습니다(기준은 TA-Lib로 고정).
5. 개인정보(계좌·실명·연락처·보유 종목)는 이 폴더에 절대 넣지 않습니다.

<sub>바오바오 오피스 · 캔들 지식베이스 v1.0 · 2026-11-30</sub>
