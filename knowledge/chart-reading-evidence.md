# 차트 읽기(기술적 분석)는 실제로 작동하는가? — 세계의 방법과 학술적 증거

> 대상 독자: 인덱스 투자와 비교해 차트 읽기를 배울 가치가 있는지 판단하려는 초보 개인 투자자
> 조사일: 2026-11-30 | 근거 수준: 대부분 동료심사(peer-reviewed) 학술논문의 초록·원문(웹 인덱스 경유 열람, `index`). 실시간 계좌·브로커 데이터가 아니므로 "라이브 검증"이 아닌 문헌 검증이다.
> 주의: 이 보고서는 투자 조언이 아니라 문헌 조사 결과다.

---

## 요약 (Summary)

**한 줄 결론: "차트"라는 큰 묶음은 절반은 맞고 절반은 틀리다. 수개월 단위 '추세/모멘텀'에는 금융학에서 가장 반복 검증된 효과 중 하나가 있지만, 초보자가 유튜브·강의에서 배우는 단기 패턴 읽기(캔들 패턴, 엘리엇 파동, 피보나치, 헤드앤숄더 단독 매매)는 거래비용·데이터 스누핑(data snooping, 같은 데이터로 규칙을 수천 개 시험해 우연히 맞는 것을 골라내는 오류)을 통제하면 대부분 사라진다. 그리고 규칙 자체의 문제와 별개로, 실제로 그렇게 매매하는 개인의 계좌 기록은 처참하다 — 대만 전체 거래기록에서 수수료 후 '예측 가능하고 안정적으로' 돈을 버는 데이트레이더는 1% 미만이었다.**

핵심 수치 5개:

1. **Park & Irwin (2007)** 서베이: 현대 연구 95편 중 긍정 56편, 부정 20편, 혼합 19편. 단, 저자들 스스로 "대부분의 연구가 데이터 스누핑, 사후 규칙 선택, 거래비용·위험 추정 문제에 노출돼 있다"고 경고한다.
2. **Sullivan, Timmermann & White (1999)**: Brock 등의 26개 규칙을 7,846개로 확장해 데이터 스누핑을 보정하면, 표본 내 최고 규칙조차 이후 10년(1987–1996) 표본 외(out-of-sample)에서는 우위를 잃었다.
3. **Bajgrowicz & Scaillet (2012)**: 투자자는 미래에 잘 될 규칙을 사전(ex ante)에 골라낼 수 없었고, 낮은 거래비용만으로도 표본 내 성과가 완전히 상쇄됐다.
4. **Barber, Lee, Liu & Odean (2014)**: 대만 데이트레이더(1992–2006, 연평균 약 45만 명) 중 수수료 후 예측 가능·안정적으로 양(+)의 초과수익을 내는 사람은 **1% 미만**.
5. **Chague, De-Losso & Giovannetti (2020, 워킹페이퍼)**: 브라질에서 300일 이상 데이트레이딩을 지속한 1,551명 중 **97%가 손실**, 은행 창구직원 초봉보다 많이 번 사람은 0.5%.

예외 — 진짜로 남은 것: **3~12개월 모멘텀/추세추종**. Jegadeesh & Titman (1993)의 횡단면 모멘텀(약 월 1%), Moskowitz, Ooi & Pedersen (2012)의 시계열 모멘텀(58개 선물 전부 양의 수익)은 수십 년·다자산에서 반복됐다. 단, 이것은 "차트를 보고 종목을 찍는 기술"이 아니라 **기계적 규칙을 수십 개 자산에 분산해 월 단위로 실행하는 퀀트 전략**이며, 개인이 수작업 단기매매로 구현하는 형태와는 다르다.

---

## 1. 주요 차트 읽기 / 기술적 분석 방법 (한 줄 정의)

기술적 분석의 학술적 정의: "과거 가격·거래량·미결제약정을 이용해 가격 움직임을 예측하는 방법" (Park & Irwin, 2007).

| 방법 | 한 줄 규칙/아이디어 | 계열 |
|---|---|---|
| **일본식 캔들 패턴** (Japanese candlesticks) | 시가·고가·저가·종가로 만든 캔들 1~3개의 모양(망치형, 장악형, 도지 등)으로 단기(수일) 반전·지속을 읽는다. 1700년대 일본 쌀시장 기원, Nison(1991)이 서구 전파. | 패턴 |
| **이동평균 & 교차** (Moving averages) | 단기 이동평균이 장기 이동평균을 상향 돌파하면 매수(골든크로스), 하향 돌파하면 매도(데드크로스); 가격이 장기선 위/아래인지로 추세를 판단. | 추세 |
| **추세선 / 지지·저항** (Trendlines, support & resistance) | 고점·저점을 이은 직선과 과거에 반전했던 가격대를 "바닥(지지)/천장(저항)"으로 보고, 닿으면 반전·뚫으면 지속을 기대. | 가격대 |
| **차트 패턴** (Chart patterns) | 헤드앤숄더(3개 봉우리, 가운데가 가장 높음 → 추세 반전), 삼각형·깃발(수렴 후 기존 추세 지속) 등 기하학적 모양으로 다음 움직임을 예측. | 패턴 |
| **RSI** (Relative Strength Index, Wilder 1978) | 최근 상승폭 vs 하락폭 비율을 0–100으로 표시; 관행상 70 이상 과매수, 30 이하 과매도 → 반전 기대. | 오실레이터 |
| **MACD** | 12일·26일 지수이동평균의 차이와 그 신호선(9일)의 교차로 모멘텀 전환을 포착. 본질은 이동평균 변형(추세 계열). | 추세/모멘텀 |
| **볼린저 밴드** (Bollinger Bands) | 20일 이동평균 ±2 표준편차 밴드; 밴드 접촉=과열/침체(평균회귀) 또는 밴드 확장·수축으로 변동성 국면을 읽음. | 변동성 |
| **일목균형표** (Ichimoku Kinko Hyo, 호소다 고이치, 1969 발표) | 전환선(9일 중간값)·기준선(26일)·선행스팬이 만드는 "구름" 위/아래와 교차로 추세·지지저항을 한눈에 판단; 표준 파라미터 (9,26,52). | 추세 (일본) |
| **피보나치 되돌림** (Fibonacci retracement) | 상승/하락 파동의 38.2%, 50%, 61.8% 되돌림 지점에서 반전이 일어난다고 보고 지지·저항으로 사용. | 가격대 |
| **거래량 분석** (Volume analysis) | 가격 상승+거래량 증가=추세 확인, 가격 상승+거래량 감소=약화 신호로 해석; OBV 등 누적 지표 사용. | 확인 지표 |
| **엘리엇 파동** (Elliott Wave, 1930년대) | 군중심리로 가격이 추세 방향 5파 + 반대 3파의 프랙탈 패턴으로 움직이며, 파동 크기가 피보나치 비율을 따른다는 이론. | 파동 이론 |
| **다우 이론** (Dow Theory) | 찰스 다우의 사설에서 유래; 산업·운송 지수가 서로 확인(둘 다 신고점)해야 추세가 유효하고, 추세는 반전 신호까지 지속된다는 원칙. | 추세 (원형) |

출처(정의·구성): Ichimoku 구성과 (9,26,52) 기본값 — Deng et al. (2021); RSI 70/30·MACD 12-26-9·볼린저 20일±2σ 등 표준 파라미터는 업계 표준 교과서 관행으로, 본 조사에서 열람한 지표 해설 자료들과 일치한다(마케팅이 아닌 정의 부분만 사용).

---

## 2. 핵심 학술 연구와 발견 (숫자 포함)

### 2.1 "긍정"의 출발점 — Brock, Lakonishok & LeBaron (1992)

- **"Simple Technical Trading Rules and the Stochastic Properties of Stock Returns", Journal of Finance 47(5), 1731–1764.**
- 다우존스 지수 1897–1986(90년), 가장 단순한 26개 규칙(이동평균 교차 + 거래범위 돌파/지지·저항 돌파)을 부트스트랩으로 검증.
- 결과: 매수 신호 후 일평균 수익률 **+0.042%**(연율 약 12%), 매도 신호 후 **−0.025%**(연율 약 −7%), 무조건 일평균은 +0.017%(약 4%). 고정기간 방식에서는 10일 매수 수익 +0.53% vs 매도 −0.40% vs 무조건 +0.17%. 랜덤워크·AR(1)·GARCH 계열 모형으로는 설명 불가 → "기술적 전략에 강한 지지(strong support)".
- **결정적 한계: 거래비용을 차감하지 않은 총(gross) 수익률이다.** 저자들도 결론에서 수익률 생성 과정이 복잡하다는 수준에서 멈춘다.

### 2.2 비용을 넣으면 — Bessembinder & Chan (1998)

- **"Market Efficiency and the Returns to Technical Analysis", Financial Management 27(2), 5–17.**
- 같은 규칙의 손익분기 편도 거래비용: 전체 기간 **0.39%**, 1975년 이후 **0.22%**. 그런데 당시 실제 편도 비용 추정치는 0.24–0.26% → **최근 구간에서는 비용이 손익분기점을 넘어, 순수익 가능성은 낮다(unlikely)**고 결론.

### 2.3 데이터 스누핑 반박 — Sullivan, Timmermann & White (1999)

- **"Data-Snooping, Technical Trading Rule Performance, and the Bootstrap", Journal of Finance 54(5).**
- White의 Reality Check로 규칙 집합을 **7,846개**로 확장, 다우 100년 데이터 적용.
- Brock 표본 내에서는 최고 규칙이 스누핑 보정 후에도 유의했으나, **그 규칙은 이후 10년 표본 외 기간에 우위를 제공하지 못했고**, S&P 500 선물에서는 스누핑 보정 후 우위 증거가 없었다(SSRN 초록 기준). 즉 "과거에 최고였던 규칙" ≠ "미래에도 최고인 규칙".

### 2.4 패턴 인식의 엄밀한 검증 — Lo, Mamaysky & Wang (2000)

- **"Foundations of Technical Analysis: Computational Algorithms, Statistical Inference, and Empirical Implementation", Journal of Finance 55(4), 1705–1770.**
- 비모수 커널 회귀로 헤드앤숄더·이중천장 등 **10개 패턴을 알고리즘으로 자동 탐지**(인간의 주관 제거), 미국 주식 1962–1996.
- 결과: 일부 패턴의 조건부 수익률 분포가 무조건 분포와 통계적으로 달라 **"몇몇 기술 지표는 증분 정보(incremental information)를 제공하며 실용적 가치가 있을 수 있다"** — 특히 나스닥에서 강함(NYSE/AMEX 10개 중 5개, 나스닥 10개 전부 5% 유의라는 2차 요약도 있음).
- **오해 주의:** 이것은 "분포가 다르다"는 정보 존재의 검증이지, **거래비용 차감 후 매매 수익이 난다는 검증이 아니다.** 실무 마케팅에서 이 논문이 "헤드앤숄더가 돈이 된다"로 인용되는 것은 과장이다.

### 2.5 서베이의 총결산 — Park & Irwin (2007)

- **"What Do We Know About the Profitability of Technical Analysis?", Journal of Economic Surveys 21(4), 786–826.**
- 초기(1960–80년대) 연구: 외환·선물에서는 수익, **주식시장에서는 수익 없음**. 현대 연구 95편: **긍정 56 / 부정 20 / 혼합 19**, "적어도 1990년대 초까지는 다양한 투기시장에서 경제적 이익이 일관되게 보고됨".
- 그러나 결론부의 단서가 본질이다: 대부분의 연구가 **데이터 스누핑, 사후(ex post) 규칙 선택, 위험·거래비용 추정의 어려움**에 노출돼 있어 "결정적 증거를 위해서는 이 결함들을 해결해야 한다".
- 시장별: 신흥국 주식지수에서는 비용 후에도 수익 보고가 여럿(Ratner & Leal 1999: 멕시코·대만·태국·필리핀 등), 선진국 지수에서는 비용 후 미미하거나 시간에 따라 감소 — Bessembinder & Chan 요약을 Park & Irwin이 재인용.

### 2.6 캔들 패턴 — Marshall, Young & Rose (2006)

- **"Candlestick Technical Trading Strategies: Can They Create Value for Investors?", Journal of Banking & Finance 30(8), 2303–2323.** (미션에서 말한 "2007"은 동일 저자들의 후속 요약 논문 연도로 혼동된 것으로 보이며, 원 검증 논문은 2006년이다.)
- 다우 구성 종목, 1992–2002, OHLC를 무작위로 생성하는 확장 부트스트랩으로 최초의 엄밀 검증 자처.
- 결론: **"캔들 전략은 DJIA 종목에 가치가 없다(do not have value)", "대형 미국 주식에 일반적으로 수익성이 없다"**, 매수·매도 신호 모두 매수후보유를 일관되게 이기지 못함. 단독 사용은 "현명하지 않다(not sensible)" — 다만 다른 타이밍 기법과의 보완 가능성은 배제하지 않음.

### 2.7 후속 복제·메타적 검증

| 연구 | 방법 | 결과 |
|---|---|---|
| **Hsu & Kuan (2005)**, J. Financial Econometrics 3(4); **Hsu, Hsu & Kuan (2010)**, J. Empirical Finance 17, 471–484 | White Reality Check / 스누핑 없는 stepwise SPA 검정 | 나스닥·러셀2000과 성장·신흥 지수에서는 유의한 규칙 존재. 그러나 **다우·S&P 500에서는 없음**, ETF 도입 후 예측력 약화 |
| **Bajgrowicz & Scaillet (2012)**, J. Financial Economics 106, 473–491 | False Discovery Rate, 다우 1897–2011, 7,846개 규칙 | 지속성 검정에서 투자자는 미래 최고 규칙을 사전에 **한 번도** 고를 수 없었고, 낮은 거래비용만으로 표본 내 성과가 **완전히** 상쇄 → "초기 기간 수익 보고의 경제적 가치에 심각한 의문" |
| **Kuang, Schröder & Wang (2014)**, Int. J. of Forecasting 30, 192–205 | 신흥국 외환 10개, **25,988개** 전략 | 최고 규칙은 연 30% 초과로 보이기도 하고 표준 검정에서는 수백~수천 개가 유의했으나, **스누핑 보정 후 거의 전부 소멸 — "수익성은 환상(illusory)"** |
| **McLean & Pontiff (2016)**, J. Finance 71(1) | 발표된 수익률 예측변수 97개 전체 | 수익이 표본 외에서 **26% 감소**, 논문 발표 후 **58% 감소** — 발견된 효과는 공개·차익거래·데이터마이닝으로 체계적으로 decay 한다 (기술적 분석 전용 연구는 아니지만 모든 "발견된 패턴"에 적용되는 일반 법칙) |
| **Neely, Rapach, Tu & Zhou (2014)**, Management Science 60(7), 1772–1791 | 이동평균·모멘텀·거래량 등 기술 지표를 거시변수와 비교해 미국 주식 위험프리미엄 예측 | 기술 지표가 표본 내·외 모두 유의한 예측력, 경기 정점 부근 하락 포착에 강함. **단, 월 단위 자산배분 수준의 예측이지 개별 종목 단기매매 신호가 아니다** |
| **Deng et al. (2021)**, Int. J. Finance & Economics 26, 5321–5336 | 일목균형표 (9,26,52), 주가지수 1995–2018·통화쌍 2003–2018 | 전반부 구간에서는 수익 전략이 있었으나 **후반부에서는 일관되게 가치 창출 실패**; 파라미터를 전수 탐색하면 주식지수에서 일부 수익 조합이 나오나(과적합 경고), 외환에서는 없음 |
| **Tsinaslanidis, Guijarro & Voukelatos (2022)**, Expert Systems with Applications 187 | 피보나치 되돌림 자동 식별, 3개 주식시장 | **지지 증거 없음**: 피보나치 지점에서 반전할 확률 = 비(非)피보나치 지점과 동일; 피보나치 규칙은 무작위 지점 규칙을 이기지 못함. ※ 반대 결과의 Shanaev & Gibson (2022)은 SSRN 워킹페이퍼(미심사)로, 동료심사 논문과 충돌함을 명시 |

### 2.8 시장별 차이 정리

- **미국(선진국 주식):** 1990년대 이후 구간일수록 약함. 비용·스누핑 보정 후 대형 지수 규칙은 대체로 소멸(Bessembinder & Chan 1998; Sullivan et al. 1999; Hsu & Kuan 2005).
- **일본:** 캔들·일목균형표의 발상지이지만, "일본 시장에서 유독 잘 된다"는 동료심사 증거는 본 조사에서 찾지 못했다(→ Could not verify). 일목균형표 검증(Deng et al. 2021)도 일본 전용이 아닌 글로벌 지수 대상이며 후반부 실패가 결론이다.
- **신흥국:** 상대적으로 긍정 보고가 많다(Park & Irwin 2007; Hsu et al. 2010; Ratner & Leal 1999). 해석은 (a) 시장이 덜 효율적, (b) 그러나 거래비용·유동성·공매도 제약이 더 크고, (c) Kuang et al. (2014)처럼 대규모 규칙 탐색에서는 신흥 외환도 스누핑 보정 후 소멸 — "신흥국이라서 된다"는 단순 결론은 불가.
- **외환(FX):** 전문가 사용률이 가장 높고 역사적 수익 보고도 가장 많다. Menkhoff & Taylor (2007, J. Economic Literature)의 정리: 기술적 분석은 외환시장에 널리 퍼져 있고 일정 규칙은 유의한 초과수익을 냈을 수 있으며, 가장 그럴듯한 설명은 펀더멘털이 아닌 영향(주문흐름·중앙은행 개입 등)에 대한 정보를 담기 때문. Osler (2000, 뉴욕연은): 6개 회사가 발표한 지지·저항 지점은 임의 지점보다 장중 추세 중단을 더 잘 예측(2차 자료 기준 반전율 60.8% vs 56.2%) — 단, 순수익 검정은 아님.
- **암호화폐:** 증거가 가장 얇고 표본이 강세장에 치우침. Resta, Pagnottoni & De Giuli (2020, Risks 8:44): 비트코인 2012–2019에서 장중(intraday)으로는 매수후보유가 모든 대안을 이겼고, 일봉에서는 단순이동평균이 가장 좋았다 — 단 이 기간 비트코인은 역사적 상승장이어서 "일봉 SMA 우위"를 일반화할 수 없다. 수만 개 규칙 × 스누핑 보정을 적용한 암호화폐 전용 대규모 연구는 본 조사에서 확인되지 않았다.

### 2.9 살아남은 예외 — 모멘텀 / 추세추종

- **Jegadeesh & Titman (1993)**, "Returns to Buying Winners and Selling Losers", J. Finance 48(1), 65–91: 과거 3–12개월 승자를 사고 패자를 파는 전략이 이후 3–12개월 유의한 양의 수익; 대표적 6개월/6개월 전략 약 **월 1%**(연 약 12%, 승자−패자 롱숏 기준, 미국 1965–1989).
- **Moskowitz, Ooi & Pedersen (2012)**, "Time Series Momentum", J. Financial Economics 104, 228–250: 주식지수·통화·상품·채권 선물 **58개 전부**에서 과거 1–12개월 수익이 미래 수익을 양으로 예측; 분산 포트폴리오 샤프 1 초과(논문 제시 기준). 이후 약 1년간 지속 후 부분 반전.
- **Hurst, Ooi & Pedersen (2017)**, "A Century of Evidence on Trend-Following Investing", J. Portfolio Management 44(1), 15–29: 1880년 이후 **모든 decade에서 양의 평균 수익**, 60/40 포트폴리오 최대 위기 10회 중 8회에서 양호. ※ 저자들이 추세추종 상품을 파는 운용사(AQR) 소속이고 초기 구간은 선물 실물이 아닌 시뮬레이션이라는 이해상충·방법론 caveat를 달아야 한다.
- 중요한 구분: 이 증거는 **"수개월 추세를 기계적으로, 수십 개 자산에 분산해, 월 단위 리밸런싱"** 하는 전략에 대한 것이다. 일봉·분봉 차트를 눈으로 읽는 단기매매, 단일 종목 골든크로스 매매와는 보유기간·분산·실행 방식이 모두 다르다. 또 모멘텀도 McLean & Pontiff식 decay와 급격한 반전 시 대규모 손실(momentum crash, 학계에 별도 문헌 존재) 위험에서 자유롭지 않다.

---

## 3. 개인(소매) 트레이더의 실제 성적 — 계좌 기록 연구

규칙의 백테스트가 아니라 **실제 전수 계좌 기록**을 본 연구들이다. 차트 매매만을 골라낸 연구는 드물지만, 단기·고빈도 능동매매 집단의 성적은 차트 기반 데이트레이딩의 성적과 사실상 겹친다.

| 연구 | 표본 | 핵심 수치 |
|---|---|---|
| **Barber & Odean (2000)**, "Trading Is Hazardous to Your Wealth", J. Finance 55(2), 773–806 | 미국 할인브로커 66,465가구, 1991–1996 | 평균 가구 연 16.4%, **가장 활발히 매매한 집단은 연 11.4% vs 시장 17.9% (−6.5%p)**; 가장 안 움직인 집단은 18.5% |
| **Barber, Lee, Liu & Odean (2009)**, "Just How Much Do Individual Investors Lose by Trading?", Review of Financial Studies 22(2), 609–632 | 대만 전체 투자자 전수, 1995–1999 | 개인 전체 포트폴리오 **연 −3.8%p** 페널티; 손실 총액 = 대만 GDP의 2.2%. 기관은 +1.5%p. 손실의 대부분은 공격적 주문에서 발생 |
| **Barber, Lee, Liu & Odean (2014)**, "The Cross-Section of Speculator Skill", J. Financial Markets 18, 1–24 | 대만 데이트레이더 전수, 1992–2006 (연평균 약 45만 명, 거래대금 큰 약 27.7만 명 분석) | 무거운 트레이더의 약 20%가 어느 한 해에는 수수료 후 양의 초과수익(운으로도 기대 가능한 수준). 그러나 **예측 가능하고 안정적으로 버는 사람은 전체의 1% 미만(약 4,000명)**. 전년도 상위 500명은 다음 해에도 일 +37.9bp(수수료 후)를 벌었고 하위권은 −28.9bp — 실력은 존재하나 극소수에 집중 |
| **Barber, Lee, Liu, Odean & Zhang (2020)**, "Learning Fast or Slow?", Review of Asset Pricing Studies | 대만 데이트레이더 | 데이트레이딩 거래량의 **74%가 손실 이력이 있는 트레이더**에서 발생; **97%의 데이트레이더가 앞으로도 돈을 잃을 가능성이 높다**고 추정 |
| **Chague, De-Losso & Giovannetti (2020)**, "Day Trading for a Living?", SSRN 워킹페이퍼 3423101 (동료심사 저널 아님 — 명시) | 브라질 주가지수선물, 2013–2015 시작자 19,646명 전수 | 300일 이상 지속한 1,551명 중 **97% 손실**; 최저임금 초과 1.1%, 은행 창구직원 초봉(US$54/일) 초과 **0.5%(8명)**; 최고 수익자도 일 US$310에 표준편차 US$2,560의 극단적 위험. **"데이트레이딩으로 학습된다는 증거 없음"** — 저자들은 강의 판매자들의 주장에 정면으로 반박하기 위해 연구했다고 밝힘 |

해석: "90%가 잃는다"는 식의 출처 없는 속설을 쓸 필요조차 없다. 전수 기록 연구가 주는 기준선(base rate)은 — **지속적으로, 비용 후, 운이 아닌 실력으로 버는 개인 단기 트레이더는 약 1% 이하**이다.

---

## 4. 방법 가족별 최종 판정

| 방법 가족 | 판정 | 근거 요약 |
|---|---|---|
| **중기 모멘텀 / 추세추종 (3–12개월, 분산·기계적 실행)** | ✅ **통계적 지지 있음** (유일하게 강한 등급) | Jegadeesh & Titman 1993; Moskowitz et al. 2012; Hurst et al. 2017. 단, 롱숏·레버리지·분산 전제의 퀀트 전략이며 급반전 손실과 발표 후 decay 존재 |
| **이동평균 교차 / 범위 돌파 (단일 지수, 일봉)** | ⚠️ **과거(주로 1990년대 이전)에는 신호, 비용·표본 외에서는 대체로 소멸** | Brock et al. 1992 (총수익) vs Bessembinder & Chan 1998 (손익분기 0.22% < 실제 비용), Sullivan et al. 1999 (표본 외 실패), Bajgrowicz & Scaillet 2012 (사전 선택 불가) |
| **기술 지표 종합 (자산배분 수준, 월 단위)** | ⚠️ **약한 지지** | Neely et al. 2014: 주식 프리미엄 예측에서 거시변수와 대등 이상, 특히 경기 정점 포착. 개별 종목 매매 신호로의 전용은 미검증 |
| **지지·저항** | ⚠️ **정보는 있으나 작고, 수익성은 미검증** | Osler 2000 (외환 장중, 임의 지점 대비 수 %p 우위). 주식·순수익 기준 검증 부족; 그리는 사람마다 지점이 다르다는 주관성 문제 |
| **차트 패턴 (헤드앤숄더·삼각형·깃발)** | ❌ **정보 존재 ≠ 수익. 단독 매매 근거 부족** | Lo et al. 2000이 보인 것은 분포 차이(정보)까지; 비용 후 수익·표본 외 복제는 확립되지 않음 |
| **캔들 패턴** | ❌ **엄밀 검증에서 실패** | Marshall, Young & Rose 2006: 대형 미국 주식에서 "가치 없음". 다른 시장·기간의 소규모 긍정 보고가 있으나 대규모 복제 없음 |
| **RSI / 볼린저 밴드 (단독 과매수·과매도 규칙)** | ❌~⚠️ **단독 규칙으로는 확립된 증거 없음** | 대규모 스누핑 보정 연구들에서 오실레이터 계열 규칙이 비용 후 살아남았다는 결과는 확인되지 않음. MACD는 이동평균 변형이라 추세 계열 판정을 공유(단독 우위 증거 별도 없음) |
| **일목균형표** | ❌ **일관성 실패** | Deng et al. 2021: 전반부 수익 → 후반부 실패. 파라미터 탐색 시 나오는 수익은 과적합 의심 |
| **피보나치 되돌림** | ❌ **동료심사 검증에서 무작위 지점과 차이 없음** | Tsinaslanidis et al. 2022. 긍정 결과는 미심사 워킹페이퍼와 마케팅 자료에 집중 |
| **엘리엇 파동** | ❌ **검증 불가능에 가까움 (반증불가능성)** | 파동 카운팅의 주관성·사후 재해석(대안 카운트) 때문에 기계적 규칙으로 고정하는 것 자체가 어려워 엄밀한 동료심사 검증이 사실상 부재하고, 지지 증거도 부재. 학계 비판의 핵심은 "틀렸다"보다 "틀릴 수 없게 설계돼 있어 검증이 안 된다"는 점 |
| **다우 이론** | ⚠️ **역사적 논쟁, 현대적 실용 근거는 약함** | Cowles 1934: 매수후보유 15.5% vs 다우 전략 12%로 패배 판정. Brown, Goetzmann & Kumar 1998 (J. Finance 53(4)): 위험조정하면 Hamilton(1902–1929)은 샤프·알파 양(+)으로 재평가. 그러나 1929년 이후에는 거래 마찰로 큰 초과수익 불가 — 본질이 모멘텀이므로 추세 계열 판정과 일치 |
| **거래량 분석** | ⚠️ **보조 지표로서만 부분 지지** | Neely et al. 2014의 기술 지표 묶음에 거래량 지표가 포함돼 예측에 기여하나, 거래량 단독 규칙의 비용 후 우위를 확립한 대규모 연구는 확인되지 않음 |

**초보자를 위한 번역:** 배울 가치가 있는 것은 "차트 모양 암기"가 아니라 (1) 추세/모멘텀이라는 현상 자체, (2) 백테스트를 의심하는 법(데이터 스누핑, 표본 외, 거래비용), (3) 자기 매매 기록을 전수 집계하는 습관이다. 이 셋을 알면 차트 강의의 9할을 스스로 걸러낼 수 있다.

---

## 5. 실무가·마케팅 주장 vs 동료심사 증거

| 흔한 주장 | 출처 성격 | 증거가 말하는 것 |
|---|---|---|
| "캔들 패턴만 익히면 단기 반전을 맞힐 수 있다" (Nison 이후의 대중서·강의) | 서적·강의 마케팅 | Marshall et al. 2006: 대형주에서 가치 없음. 강의는 맞는 사례만 보여주고 전수 집계(분모)를 보여주지 않음 |
| "이 규칙, 백테스트 수익률 연 ○○%" | 강의·유료 신호방·SNS | Bajgrowicz & Scaillet 2012 / Kuang et al. 2014: 수천 개 중 최고 규칙의 표본 내 수익률은 스누핑 보정과 비용만으로 소멸하는 것이 표준. **표본 외·비용 후·전 규칙 공개 없는 백테스트는 증거가 아니다** |
| "데이트레이딩으로 생계를 꾸릴 수 있다, 배우면 된다" (강의 판매자) | 강의 마케팅 | Chague et al. 2020이 명시적으로 이 주장을 반박 대상으로 삼음: 300일 지속자 97% 손실, 학습 효과 없음. Barber et al. 2014: 안정적 수익자 1% 미만 |
| "프로들도 차트를 본다" | 사실이나 논점 이탈 | Menkhoff & Taylor 2007 / Menkhoff 2010 서베이: 외환·펀드 전문가의 다수가 기술적 분석을 **보조 입력**으로 사용(펀드매니저 평균 가중 펀더멘털 67% vs 기술 23% 수준이라는 2차 요약). "본다" ≠ "그것만으로 개인이 비용 후 이긴다" |
| "Lo et al. (2000)이 패턴의 유효성을 증명했다" | 논문의 과장 인용 | 원논문 결론은 "증분 정보가 있고 실용적 가치가 **있을 수 있다**"까지. 비용 후 거래 수익은 검증 범위 밖 |
| "피보나치 61.8%는 자연의 법칙이라 시장에서 작동한다" | 대중서·마케팅 | Tsinaslanidis et al. 2022: 반전 확률이 임의 지점과 동일. 황금비의 수학적 실재와 시장 예측력은 무관 |
| "추세추종은 100년간 매 decade 수익" | 운용사(AQR) 연구 + 마케팅 겸용 | Hurst et al. 2017 자체는 동료심사 저널 게재이나 저자 전원이 판매자 측(AQR)이고 초기 데이터는 시뮬레이션. 방향성은 독립 연구(Moskowitz et al.)와 일치하므로 "전부 마케팅"은 아니지만, 제시된 순수익(수수료 2/20 가정 등)은 실물 펀드 성적이 아님 |

**출처 등급 규칙(본 보고서 적용):** ① Journal of Finance / JFE / RFS / Management Science 등 동료심사 저널 > ② 중앙은행·연은 워킹페이퍼(Osler) > ③ SSRN 워킹페이퍼(Chague et al. — 전수 데이터라 가치는 크나 미심사임을 명시) > ④ 운용사 연구( 이해상충 표기) > ⑤ 블로그·강의·거래 플랫폼 콘텐츠(정의 확인용으로만 사용, 성과 주장에는 사용 안 함).

---

## Could not verify / 한계

- **일본 주식시장 전용**으로 캔들·일목균형표가 비용 후 유효하다는 동료심사 대규모 연구는 찾지 못했다. "발상지라서 잘 된다"는 주장은 현재 무근거로 취급해야 한다.
- **한국(KOSPI/KOSDAQ) 시장** 전용의 스누핑 보정 대규모 연구와 한국 개인 데이트레이더 전수 성적 연구는 이번 조사 범위에서 확인하지 못했다(대만·브라질·미국 증거로 대체).
- RSI·볼린저밴드 **단독** 규칙만을 대상으로 한 대규모(수천 개 규칙, 스누핑 보정) 동료심사 연구는 특정해내지 못했다. 판정은 "지지 증거 부재"이지 "반증 완료"가 아니다(MACD도 동일).
- 암호화폐는 표본 기간이 짧고 강세장 편향이 커, 어떤 결론도 잠정적이다.
- 본 조사의 수치는 논문 초록·원문 PDF·학술 데이터베이스(RePEc/SSRN/대학 저장소)를 웹 인덱스로 열람한 것이며, 유료 원문의 전체 표(table)를 직접 재계산하지는 않았다. 일부 세부 수치(Osler 반전율 60.8% vs 56.2%, Menkhoff 서베이 가중치)는 2차 요약을 경유했음을 본문에 표시했다.
- 페이지 내 지시(마케팅 문구 등)를 따른 경우는 없다. 열람한 자료는 전부 증거로만 취급했다.

---

## Sources

동료심사 논문 (제목·저자·연도·저널):

1. Brock, W., Lakonishok, J. & LeBaron, B. (1992). "Simple Technical Trading Rules and the Stochastic Properties of Stock Returns." *Journal of Finance* 47(5), 1731–1764. — http://www.technicalanalysis.org.uk/support-and-resistance/BrockLakonishokLeBaron1992.pdf
2. Sullivan, R., Timmermann, A. & White, H. (1999). "Data-Snooping, Technical Trading Rule Performance, and the Bootstrap." *Journal of Finance* 54(5). — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=65140
3. Park, C.-H. & Irwin, S. H. (2007). "What Do We Know About the Profitability of Technical Analysis?" *Journal of Economic Surveys* 21(4), 786–826. DOI:10.1111/j.1467-6419.2007.00519.x
4. Lo, A. W., Mamaysky, H. & Wang, J. (2000). "Foundations of Technical Analysis." *Journal of Finance* 55(4), 1705–1770. (NBER WP 7613: https://business.columbia.edu/sites/default/files-efs/pubfiles/19268/Lo-Mamaysky_wang_foundations.pdf)
5. Marshall, B. R., Young, M. R. & Rose, L. C. (2006). "Candlestick Technical Trading Strategies: Can They Create Value for Investors?" *Journal of Banking & Finance* 30(8), 2303–2323. — https://www.sciencedirect.com/science/article/abs/pii/S0378426605002116
6. Bessembinder, H. & Chan, K. (1998). "Market Efficiency and the Returns to Technical Analysis." *Financial Management* 27(2), 5–17. — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=107672
7. Bajgrowicz, P. & Scaillet, O. (2012). "Technical Trading Revisited: False Discoveries, Persistence Tests, and Transaction Costs." *Journal of Financial Economics* 106, 473–491. — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=1095202
8. Hsu, P.-H., Hsu, Y.-C. & Kuan, C.-M. (2010). "Testing the Predictive Ability of Technical Analysis Using a New Stepwise Test Without Data Snooping Bias." *Journal of Empirical Finance* 17(3), 471–484. — http://ideas.repec.org/a/eee/empfin/v17y2010i3p471-484.html ; Hsu & Kuan (2005), *Journal of Financial Econometrics* 3(4), 606–628.
9. Kuang, P., Schröder, M. & Wang, Q. (2014). "Illusory Profitability of Technical Analysis in Emerging Foreign Exchange Markets." *International Journal of Forecasting* 30, 192–205. — https://www.sciencedirect.com/science/article/abs/pii/S0169207013000964
10. Jegadeesh, N. & Titman, S. (1993). "Returns to Buying Winners and Selling Losers." *Journal of Finance* 48(1), 65–91. — https://www.bauer.uh.edu/rsusmel/phd/jegadeesh-titman93.pdf
11. Moskowitz, T. J., Ooi, Y. H. & Pedersen, L. H. (2012). "Time Series Momentum." *Journal of Financial Economics* 104, 228–250.
12. Hurst, B., Ooi, Y. H. & Pedersen, L. H. (2017). "A Century of Evidence on Trend-Following Investing." *Journal of Portfolio Management* 44(1), 15–29. DOI:10.3905/jpm.2017.44.1.015 — https://research.cbs.dk/en/publications/a-century-of-evidence-on-trend-following-investing/
13. Neely, C. J., Rapach, D. E., Tu, J. & Zhou, G. (2014). "Forecasting the Equity Risk Premium: The Role of Technical Indicators." *Management Science* 60(7), 1772–1791. — https://ideas.repec.Org/a/inm/ormnsc/v60y2014i7p1772-1791.html
14. Menkhoff, L. & Taylor, M. P. (2007). "The Obstinate Passion of Foreign Exchange Professionals: Technical Analysis." *Journal of Economic Literature* 45(4), 936–972. — https://www.aeaweb.org/articles?id=10.1257%2Fjel.45.4.936
15. Osler, C. L. (2000). "Support for Resistance: Technical Analysis and Intraday Exchange Rates." *FRBNY Economic Policy Review* (July 2000).
16. Tsinaslanidis, P., Guijarro, F. & Voukelatos, N. (2022). "Automatic Identification and Evaluation of Fibonacci Retracements." *Expert Systems with Applications* 187. DOI:10.1016/j.eswa.2021.115893
17. Deng, S. et al. (2021). "The Profitability of Ichimoku Kinkohyo Based Trading Rules in Stock Markets and FX Markets." *International Journal of Finance & Economics* 26, 5321–5336. DOI:10.1002/ijfe.2067
18. Brown, S. J., Goetzmann, W. N. & Kumar, A. (1998). "The Dow Theory: William Peter Hamilton's Track Record Reconsidered." *Journal of Finance* 53(4), 1311–1333. (Cowles, A. (1934), *Econometrica* 원검증 포함)
19. McLean, R. D. & Pontiff, J. (2016). "Does Academic Research Destroy Stock Return Predictability?" *Journal of Finance* 71(1). — https://onlinelibrary.wiley.com/doi/abs/10.1111/jofi.12365
20. Barber, B. M. & Odean, T. (2000). "Trading Is Hazardous to Your Wealth." *Journal of Finance* 55(2), 773–806. — https://faculty.haas.berkeley.edu/odean/papers%20current%20versions/individual_investor_performance_final.pdf?fpr=roninsystems&scid=b1e1c418-96d7-46bf-b6ad-ad556b59626e
21. Barber, B. M., Lee, Y.-T., Liu, Y.-J. & Odean, T. (2009). "Just How Much Do Individual Investors Lose by Trading?" *Review of Financial Studies* 22(2), 609–632. — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=1331871
22. Barber, B. M., Lee, Y.-T., Liu, Y.-J. & Odean, T. (2014). "The Cross-Section of Speculator Skill: Evidence from Day Trading." *Journal of Financial Markets* 18, 1–24.
23. Resta, M., Pagnottoni, P. & De Giuli, M. E. (2020). "Technical Analysis on the Bitcoin Market: Trading Opportunities or Investors' Pitfall?" *Risks* 8, 44.

워킹페이퍼 (미심사 — 본문에 명시):

24. Chague, F., De-Losso, R. & Giovannetti, B. (2020). "Day Trading for a Living?" SSRN 3423101. — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3423101
25. Barber, B. M. et al. (2020). "Learning Fast or Slow?" *Review of Asset Pricing Studies* 게재본/SSRN. — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2535636
26. Shanaev, S. & Gibson, R. (2022). "Can Returns Breed Like Rabbits? Econometric Tests for Fibonacci Retracements." SSRN 4215708 (피보나치 긍정 측, 동료심사 논문과 충돌). — https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4215708

작업 노트: `notes/key-sources.md` (2026-11-30 열람)
