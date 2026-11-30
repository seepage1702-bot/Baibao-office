#!/usr/bin/env python3
"""
Baibao Stock Research Desk — data builder.

- 가격: Yahoo Finance Chart API v8 (range=3mo, interval=1d) 실측 데이터. 가짜 숫자 없음.
- 뉴스/X: 2026-11-30 기준 웹 검색 · X 검색으로 확인한 실제 헤드라인·게시물 (출처·날짜 포함).
  확인하지 못한 지표는 문자열에 "확인 전"으로 남긴다.

실행: python3 desk/build_stocks.py   (저장소 루트에서)
출력: data/stocks.json
"""
import json
import os
import statistics
import urllib.request
from datetime import datetime, timezone, timedelta

SYMBOLS = [
    {
        "symbol": "AAPL",
        "name": "Apple Inc.",
        "name_ko": "애플",
        "flag": "🍎",
        "currency": "USD",
        "ccy": "$",
        "tz_name": "America/New_York",
        "decimals": 2,
        "as_of_note": "미국장 마지막 종가 (11/26 추수감사절 휴장 · 11/27 조기마감)",
    },
    {
        "symbol": "NVDA",
        "name": "NVIDIA Corp.",
        "name_ko": "엔비디아",
        "flag": "🟢",
        "currency": "USD",
        "ccy": "$",
        "tz_name": "America/New_York",
        "decimals": 2,
        "as_of_note": "미국장 마지막 종가 (11/26 추수감사절 휴장 · 11/27 조기마감)",
    },
    {
        "symbol": "7203.T",
        "name": "Toyota Motor Corp.",
        "name_ko": "도요타자동차",
        "flag": "🚗",
        "currency": "JPY",
        "ccy": "¥",
        "tz_name": "Asia/Tokyo",
        "decimals": 0,
        "as_of_note": "도쿄장 11/30(월) 종가",
    },
]

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "stocks.json")


def fetch(symbol):
    url = (
        "https://query1.finance.yahoo.com/v8/finance/chart/"
        f"{symbol}?range=3mo&interval=1d"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = json.load(r)
    return raw["chart"]["result"][0]


def bars_of(res, tz_name):
    from zoneinfo import ZoneInfo

    tz = ZoneInfo(tz_name)
    q = res["indicators"]["quote"][0]
    out = []
    for i, ts in enumerate(res["timestamp"]):
        if q["close"][i] is None or q["open"][i] is None:
            continue
        d = datetime.fromtimestamp(ts, tz).date().isoformat()
        out.append(
            {
                "d": d,
                "o": round(q["open"][i], 2),
                "h": round(q["high"][i], 2),
                "l": round(q["low"][i], 2),
                "c": round(q["close"][i], 2),
                "v": int(q["volume"][i] or 0),
            }
        )
    return out


def metrics(bars):
    close = [b["c"] for b in bars]
    last, prev = close[-1], close[-2]
    ma20 = sum(close[-20:]) / 20.0
    hi = max(bars, key=lambda b: b["h"])
    lo = min(bars, key=lambda b: b["l"])
    max_close = max(bars, key=lambda b: b["c"])
    vols = [b["v"] for b in bars]
    rets = [close[i] / close[i - 1] - 1 for i in range(1, len(close))]
    mtd_base = [b for b in bars if b["d"].startswith("2026-10-")]
    return {
        "last": last,
        "prev": prev,
        "change": round(last - prev, 3),
        "change_pct": round((last / prev - 1) * 100, 2),
        "ma20": round(ma20, 2),
        "ma20_gap_pct": round((last / ma20 - 1) * 100, 2),
        "hi3m": hi["h"],
        "hi3m_date": hi["d"],
        "lo3m": lo["l"],
        "lo3m_date": lo["d"],
        "max_close": max_close["c"],
        "max_close_date": max_close["d"],
        "avg_vol": int(sum(vols) / len(vols)),
        "last_vol": vols[-1],
        "chg3m_pct": round((last / close[0] - 1) * 100, 2),
        "chg3m_from": bars[0]["d"],
        "chg3m_from_close": close[0],
        "chg_mtd_pct": round((last / mtd_base[-1]["c"] - 1) * 100, 2) if mtd_base else None,
        "volatility_pct": round(statistics.pstdev(rets[-60:]) * 100, 3),
        "bars": len(bars),
    }


RESEARCH = {
    "AAPL": {
        "nodes": {
            "news": {
                "title": "뉴스·공시",
                "lines": [
                    "11/27(금) OpenAI가 애플을 상대로 영업비밀 침해 반소 — 캘리포니아 연방법원. '직원 유인·공급사 압박' 주장 (Reuters)",
                    "11/2(월) FY2026 4분기 실적: 매출 $114.48B(+12% YoY), EPS $2.10(+14%), 매출총이익률 47.9% — 시장 예상 상회 (MacObserver·Investing.com)",
                    "사상 최고 종가 경신: 11/9 $350.69 → 11/27 $358.54 (3개월 내 세 번째 신고가 흐름) (MacObserver·Yahoo Finance)",
                    "11/27(금) COO 사비흐 칸, Form 144 제출 — 5.5만 주 매도 계획 (SEC 공시를 인용한 X 게시물 기준, 공시 원문 확인 전)",
                ],
                "sources": [
                    {"label": "Reuters 11/27", "url": "https://www.reuters.com/5f374b32b07b/technology/openai-countersues-apple-stealing-trade-secrets-ft-reports-2026-11-27/"},
                    {"label": "MacObserver 11/11", "url": "https://www.macobserver.com/news/apple-stock-record-close-350/"},
                    {"label": "Investing.com 11/27", "url": "https://www.investing.com/news/stock-market-news/ai-chip-stocks-swung-wildlywhile-warren-buffetts-apple-climbed-26-5053436"},
                ],
            },
            "chart": {
                "title": "차트·수급",
                "lines": [
                    "3개월 +12.15% (8/28 $319.70 → 11/27 $358.54)",
                    "20일 이평 $349.15 대비 +2.69% — 상승 추세 유지",
                    "3개월 고가 $360.83(장중) · 저가 $309.90",
                    "평균 거래량 4,375만 주 · 최근일 2,268만 주 (11/26 휴장·11/27 조기마감 영향으로 적음)",
                    "외국인·기관 수급 원자료(투자주체별 매매동향) 미확보 — 확인 전",
                ],
                "sources": [{"label": "Yahoo Finance chart API", "url": "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?range=3mo&interval=1d"}],
            },
            "x": {
                "title": "X 여론",
                "lines": [
                    "강세 우위, 다만 논쟁의 중심은 '밸류에이션': \"Apple closed around $356 on November 25, at roughly 11 times sales against a 10-year median near 6.6\" (@realarmaansidhu, 11/30)",
                    "\"$AAPL at $358.54 looks expensive … requires continued Services growth and successful AI/product monetization while memory costs pressure\" (@USStocksLi, 11/30)",
                    "\"APPLE IS UP 32% IN 2026. NVIDIA IS DOWN 19%. Who would have predicted that\" (@EmmanuelInvest, 11/30)",
                    "\"OpenAI just countersued Apple, and $AAPL is still sitting at its highest close ever\" (@mopozeuX, 11/30)",
                    "\"Looking for calls above $360 for a move towards $375\" (@RockyTSTH, 11/30)",
                    "※ 감성 분류는 편집 판단 · 표본은 위 게시물 10건 내외",
                ],
                "sources": [
                    {"label": "@realarmaansidhu", "url": "https://x.com/realarmaansidhu/status/2127294712239255610"},
                    {"label": "@USStocksLi", "url": "https://x.com/USStocksLi/status/2127357465302090200"},
                    {"label": "@mopozeuX", "url": "https://x.com/mopozeuX/status/2127372826160115789"},
                ],
            },
            "fundamentals": {
                "title": "실적·밸류",
                "lines": [
                    "FY2026 연간 매출 $478.8B(+15%), EPS $8.98(+20%), 영업현금흐름 $145.1B",
                    "서비스 매출 $31.6B(+10%), 서비스 매출총이익률 76% · 설치기반 25억 대(對) · 유료 구독 15억+",
                    "주주환원: 4분기에만 $28B(자사주 $24B), 배당 $0.27 — 15년 연속 증배 (Investing.com 집계)",
                    "컨센서스 평균 목표가 $345.63 — 현재가 $358.54가 이미 상회 (번스타인·에버코어 $380 / 차이나르네상스 $425 vs 키뱅크 $250·바클레이스 $261)",
                    "트레일링 P/E 39.1배 · PEG 1.92 (Investing.com 집계)",
                ],
                "sources": [{"label": "Investing.com 11/27", "url": "https://www.investing.com/news/stock-market-news/ai-chip-stocks-swung-wildlywhile-warren-buffetts-apple-climbed-26-5053436"}],
            },
            "redteam": {
                "title": "레드팀 리스크",
                "lines": [
                    "마진: 12월 분기 매출총이익률 가이던스 47.9% → 45~46% 하향. 경영진 '메모리 원가 상승은 전례 없음'",
                    "성장 불균형: iPhone +17%·Mac +24% vs iPad −10%·웨어러블 −8%",
                    "가격 부담: InvestingPro 적정가 $277.45 (현재가 대비 약 −23%), 스트리트 평균 목표가도 현재가 아래",
                    "법적 리스크: OpenAI 반소로 하드웨어 인재·공급망 소송전 장기화 가능",
                    "임원 매도: COO Form 144 5.5만 주 — 단순 분산인지 신호인지는 확인 전",
                ],
                "sources": [{"label": "Investing.com 11/27", "url": "https://www.investing.com/news/stock-market-news/ai-chip-stocks-swung-wildlywhile-warren-buffetts-apple-climbed-26-5053436"}],
            },
            "summary": {
                "title": "제미나이 요약 (종합)",
                "lines": [
                    "결론: 추세(신고가) · 실적(두 자릿수 성장) · 주주환원 3박자 강세. 단, 주가가 컨센서스 평균 목표가를 넘어선 구간이라 추가 상승은 '12월 분기 마진'과 서비스 성장에 달림.",
                    "체크포인트: ① 12월 분기 실적 ② 메모리 원가·매출총이익률 ③ OpenAI 소송 ④ $360 돌파 여부",
                    "성격: 상승 추세 + 밸류에이션 논쟁 (강세 우위, 과열 경계)",
                    "※ 제미나이 API 실호출이 아니라, 수집된 시세·기사·X 게시물을 종합한 편집 요약입니다.",
                ],
                "sources": [],
            },
        },
        "sentiment": {"label": "강세 우위 · 밸류 논쟁", "tone": "up"},
        "feed": [
            {"t": "news", "date": "2026-11-27", "source": "Reuters", "title": "OpenAI, 애플 상대로 영업비밀 침해 반소 — '직원 유인·공급사 압박' 주장", "url": "https://www.reuters.com/5f374b32b07b/technology/openai-countersues-apple-stealing-trade-secrets-ft-reports-2026-11-27/"},
            {"t": "news", "date": "2026-11-27", "source": "The Economic Times", "title": "애플, 11월 엔비디아 대비 30.2%p 아웃퍼폼 — 2008년 금융위기 이후 최대 월간 격차", "url": "https://economictimes.indiatimes.com/world/us/apple-stock-outperforms-nvidia-by-30-2-percentage-points-in-november-as-ai-selloff-puts-iphone-maker-on-track-for-its-biggest-monthly-lead-since-the-2008-financial-crisis/articleshow/136229068.cms"},
            {"t": "news", "date": "2026-11-27", "source": "Investing.com", "title": "목표가 분열: 번스타인·에버코어 $380 vs 키뱅크 $250·바클레이스 $261 (평균 $345.63)", "url": "https://www.investing.com/news/stock-market-news/ai-chip-stocks-swung-wildlywhile-warren-buffetts-apple-climbed-26-5053436"},
            {"t": "news", "date": "2026-11-29", "source": "The Verge", "title": "미 스마트폰 시장 9% 축소에도 애플만 출하 감소 없어 (Counterpoint)", "url": "https://www.theverge.com/archives/apple/2026/11/1"},
            {"t": "x", "date": "2026-11-30", "author": "@mopozeuX", "title": "OpenAI just countersued Apple, and $AAPL is still sitting at its highest close ever", "url": "https://x.com/mopozeuX/status/2127372826160115789"},
            {"t": "x", "date": "2026-11-30", "author": "@aiinvestor2", "title": "COO Sabih Khan: Form 144 filed Fri Nov 27 for a planned sale of 55,000 shares", "url": "https://x.com/aiinvestor2/status/2127382932109099171"},
            {"t": "x", "date": "2026-11-30", "author": "@realarmaansidhu", "title": "roughly 11x sales against a 10-year median near 6.6 — great company, expensive stock", "url": "https://x.com/realarmaansidhu/status/2127294712239255610"},
        ],
    },
    "NVDA": {
        "nodes": {
            "news": {
                "title": "뉴스·공시",
                "lines": [
                    "11/30(월) 기준 젠슨 황 CEO, 의회 출석 예정 — 하원 정보위 비공개(화), 상원 은행위 공개 청문회(목). 대중 칩 수출이 쟁점 (Guardian·X)",
                    "11/23(월) 이사회, 황 복귀 결정 — 트럼프 개입. 주가 +31.5% 마감 $165.05 (Reuters·CNBC)",
                    "11/20(금) 로이터 'SEC 회계 조사' 보도 → −14.01% 마감 $125.53, 주간 −23% (2008년 금융위기 이후 최악) (Investing.com·Motley Fool)",
                    "11/17(화) 3분기(FY2027) 실적: 매출 $115.84B(전년 대비 2배 이상), 데이터센터 $107.6B(+110%), 조정 EPS $2.68 (예상 $2.47)",
                    "11/12(목) 젠슨 황 CEO·이사직 사임 — 사내외 관계 보도, CFO 콜레트 크레스 임시 CEO (CNBC)",
                ],
                "sources": [
                    {"label": "Reuters 11/23", "url": "https://www.reuters.com/3fec1b0a85a0/technology/nvidia-reinstates-jensen-huang-ceo-2026-11-23/"},
                    {"label": "CNBC 11/20", "url": "https://www.cnbc.com/2026/11/20/nvidias-7-week-losing-streak-is-longest-since-2008-financial-crisis.html"},
                    {"label": "Investing.com 11/20", "url": "https://www.investing.com/news/stock-market-news/nvidia-shares-fall-10-as-report-of-sec-accounting-probe-adds-to-pressure-5042464"},
                ],
            },
            "chart": {
                "title": "차트·수급",
                "lines": [
                    "3개월 −30.83% (8/28 $217.55 → 11/27 $150.49)",
                    "20일 이평 $169.32 대비 −11.12% — 하락 추세",
                    "10/6 사상 최고 $243.37(장중) 대비 −38.2%",
                    "11/20 −14% 급락 → 11/23 +31.5% 급반등 → 다시 $150선 (변동성 극대)",
                    "평균 거래량 1.86억 주 · 11/23 7.83억 주로 폭증 (리더십 뉴스 트레이드)",
                    "외국인·기관 수급 원자료 미확보 — 확인 전",
                ],
                "sources": [{"label": "Yahoo Finance chart API", "url": "https://query1.finance.yahoo.com/v8/finance/chart/NVDA?range=3mo&interval=1d"}],
            },
            "x": {
                "title": "X 여론",
                "lines": [
                    "\"Nvidia CEO Jensen Huang faces US lawmakers over alleged affair\" (@Klarifier, 11/30)",
                    "\"a closed-door House Intelligence session Tuesday, then a public Senate Banking hearing Thursday\" (@steelpond, 11/30)",
                    "\"The hearing could matter for $NVDA, export controls and the entire AI-chip trade\" (@profitzet, 11/30)",
                    "\"Nvidia just reported 103% revenue growth. Stock is down more than 26% in November so far\" (@WhyTheyBuiltIt, 11/30)",
                    "※ 혼조~약세 우위: 실적 신뢰 vs 거버넌스·수출통제 우려가 맞서는 구도 (편집 판단)",
                ],
                "sources": [
                    {"label": "@steelpond", "url": "https://x.com/steelpond/status/2127383070357491792"},
                    {"label": "@profitzet", "url": "https://x.com/profitzet/status/2127382593041523187"},
                ],
            },
            "fundamentals": {
                "title": "실적·밸류",
                "lines": [
                    "3분기(FY27) 매출 $115.84B — 컨센서스 $109.1B 상회, 4분기 가이던스 약 $130B (컨센서스 $125.1B)",
                    "FY2028 매출 성장 전망 70% → 75% 상향. '중국 데이터센터 매출은 전망에 미반영' 가정",
                    "선행 P/E 약 8.4배 (AMD 약 29배) — '실적 대비 저평가' 논쟁 (CNBC 11/20 집계)",
                    "시총 약 $3조 — 애플·MS·알파벳에 이어 4위로 밀림 (11/20 기준)",
                ],
                "sources": [
                    {"label": "CNBC 11/18", "url": "https://www.cnbc.com/2026/11/18/nvidia-stock-earnings.html"},
                    {"label": "Yahoo Finance 11/20", "url": "https://finance.yahoo.com/markets/stocks/article/the-post-earnings-slide-in-nvidia-stock-is-getting-uglier-by-the-day-112801786.html"},
                ],
            },
            "redteam": {
                "title": "레드팀 리스크",
                "lines": [
                    "거버넌스: 임시 CEO 체제, 이사회 번복(11/17 불복귀 → 11/23 복귀), 영구 CEO 미정",
                    "규제: 캘리포니아 DOJ(대중 칩 유출·투자자 기망 여부) + SEC(회계) 조사 동시 진행",
                    "정치: 의회 청문회·수출통제 강화(11/16 상무부, 해외 데이터센터 원격접속 차단 조치)",
                    "괴리: 매출 103% 성장에도 7주 연속 주간 하락 — AI 설비투자 지속성 의심",
                    "목표가: 번스타인 $400 → $200 반토막(11/12). 유동성·심리 민감도 최대",
                ],
                "sources": [
                    {"label": "CNBC 11/24", "url": "https://www.cnbc.com/2026/11/24/nvidia-jensen-huang-ceo-return.html"},
                    {"label": "CNBC 11/20", "url": "https://www.cnbc.com/2026/11/20/sp-500-correction-market-sell-off.html"},
                ],
            },
            "summary": {
                "title": "제미나이 요약 (종합)",
                "lines": [
                    "결론: 펀더멘털은 여전히 초강세(매출 2배·가이던스 상향)이나, 지금 가격을 지배하는 것은 리더십·규제·정치 헤드라인. 실적이 아니라 뉴스 트레이드 국면.",
                    "체크포인트: ① 이번 주 의회 청문회 결과 ② 영구 CEO 선임 ③ SEC 조사 진행 ④ 11/20 저점 $125.53 지지 여부",
                    "성격: 하락 추세 + 이벤트 드리븐 변동성 (혼조)",
                    "※ 제미나이 API 실호출이 아니라, 수집된 시세·기사·X 게시물을 종합한 편집 요약입니다.",
                ],
                "sources": [],
            },
        },
        "sentiment": {"label": "혼조~약세 · 헤드라인 장세", "tone": "down"},
        "feed": [
            {"t": "news", "date": "2026-11-30", "source": "The Guardian", "title": "젠슨 황, 이번 주 의회 청문회 — 하원 정보위 비공개·상원 은행위 공개", "url": "https://www.theguardian.com/us-news/2026/nov/30/first-thing-democrats-prepare-to-question-nvidia-ceo-over-china-chip-affair"},
            {"t": "news", "date": "2026-11-24", "source": "CNBC", "title": "황 복귀했지만 조사는 계속 — 캘리포니아 DOJ·SEC, 거버넌스 우려", "url": "https://www.cnbc.com/2026/11/24/nvidia-jensen-huang-ceo-return.html"},
            {"t": "news", "date": "2026-11-23", "source": "Reuters", "title": "이사회, 젠슨 황 CEO 복귀 결정 — 주가 +31.5% 마감", "url": "https://www.reuters.com/3fec1b0a85a0/technology/nvidia-reinstates-jensen-huang-ceo-2026-11-23/"},
            {"t": "news", "date": "2026-11-20", "source": "Investing.com", "title": "SEC 회계 조사 보도에 14% 급락 — 주간 −23%, 2008년 이후 최악", "url": "https://www.investing.com/news/stock-market-news/nvidia-shares-fall-10-as-report-of-sec-accounting-probe-adds-to-pressure-5042464"},
            {"t": "news", "date": "2026-11-18", "source": "CNBC", "title": "3분기 매출 $115.84B·4분기 가이던스 $130B — 예상 상회, 그래도 주가는 하락", "url": "https://www.cnbc.com/2026/11/18/nvidia-stock-earnings.html"},
            {"t": "news", "date": "2026-11-12", "source": "CNBC", "title": "젠슨 황 CEO 사임 — 시총 4조 달러 아래로, 번스타인 목표가 $400→$200", "url": "https://www.cnbc.com/2026/11/12/nvidia-nvda-jensen-huang-second-affair.html"},
            {"t": "x", "date": "2026-11-30", "author": "@profitzet", "title": "The hearing could matter for $NVDA, export controls and the entire AI-chip trade", "url": "https://x.com/profitzet/status/2127382593041523187"},
            {"t": "x", "date": "2026-11-30", "author": "@WhyTheyBuiltIt", "title": "Nvidia just reported 103% revenue growth. Stock is down more than 26% in November so far", "url": "https://x.com/WhyTheyBuiltIt/status/2127236928047030440"},
        ],
    },
    "7203.T": {
        "nodes": {
            "news": {
                "title": "뉴스·공시",
                "lines": [
                    "11/30(월) 종가 3,409엔(+25, +0.73%), 장중 3,474엔 — 대금 마감 매도로 상승폭 축소 (みんかぶ·X)",
                    "11월 월간 +11% — AI·반도체에서 제조업으로 자금 이동, 중부 기업 견조 (日経 11/30)",
                    "11/5(목) 상반기 결산: 매출 26.96조엔(+9.5%), 영업이익 2.19조엔(+9.2%) — 통기 영업이익 3.4조 → 3.9조엔 상향 (財経新聞)",
                    "11/5(목) 자사주 매입 한도 1조 → 1.3조엔(6.1억 주) 확대, 배당 95 → 100엔 (財経新聞)",
                    "11/26(목) 제이텍트 자사주 TOB(매입가 1,733엔) 발표 — 도요타 1,000만 주 응모 예정 (みんかぶ)",
                ],
                "sources": [
                    {"label": "日経 11/30", "url": "https://www.nikkei.com/article/DGXZQOFD261IB0W6A121C2000000/"},
                    {"label": "財経新聞 11/22", "url": "https://www.zaikei.co.jp/article/20261122/878719.html"},
                    {"label": "みんかぶ 11/26", "url": "https://minkabu.jp/stock/7203/news/4672364"},
                ],
            },
            "chart": {
                "title": "차트·수급",
                "lines": [
                    "3개월 +8.02% (8/31 3,156엔 → 11/30 3,409엔), 11월 한 달만 +11.04%",
                    "20일 이평선(약 3,350엔) 대비 +1.77% — 완만한 상승",
                    "3개월 고가 3,533엔(11/5 결산 급등, 전일 대비 +16.7%) · 저가 2,853엔",
                    "결산 다음날 3,338엔(−5.5%) 되돌림 후 3,300~3,450엔 박스",
                    "거래량: 평균 2,566만 주 · 11/5 1.05억 주 · 11/30 3,485만 주 (평균 상회)",
                    "외국인·기관 수급 원자료(투자부문별) 미확보 — 확인 전",
                ],
                "sources": [{"label": "Yahoo Finance chart API", "url": "https://query1.finance.yahoo.com/v8/finance/chart/7203.T?range=3mo&interval=1d"}],
            },
            "x": {
                "title": "X 여론",
                "lines": [
                    "\"🟢 BUY 7203 トヨタ自動車 (MODERATE) 株価 3,409円 / RSI 59.7 … SMA20(3,349円)を維持\" (@KabuAiWatch, 11/30)",
                    "\"トヨタは自社株買いのおかげか、含み益です\" — 100주 중간배당 5,000엔 입금 (@1ryus, 11/29)",
                    "\"3,384円／利回り2.96%／年間配当100円／自社株買い1.3兆円／優待込み3.25%\" vs 혼다 3.94% (@mebuki_kabu, 11/28)",
                    "\"大引けにトヨタ、任天堂が売り込まれたな\" (@eginger443448, 11/30)",
                    "매크로: 우에다 총재 발언 후 12월 추가 금리 인상 관측 강화 (@carpukkoo, 11/30)",
                    "※ 배당·자사주 중심의 강세 여론 우위 (편집 판단)",
                ],
                "sources": [
                    {"label": "@KabuAiWatch", "url": "https://x.com/KabuAiWatch/status/2127341909299658817"},
                    {"label": "@mebuki_kabu", "url": "https://x.com/mebuki_kabu/status/2126815411241099395"},
                    {"label": "@1ryus", "url": "https://x.com/1ryus/status/2126940536368160772"},
                ],
            },
            "fundamentals": {
                "title": "실적·밸류",
                "lines": [
                    "27년 3월기 상반기: 매출 26.96조엔(+9.5%), 영업이익 2.19조엔(+9.2%) — 하이브리드 판매·엔저·미 관세 부담 경감이 기여",
                    "통기 영업이익 예상 3.9조엔(상향). 경상이익 컨센서스 5.18조엔 > 회사 예상 4.96조엔 (IFIS 11/24)",
                    "배당 100엔(중간 50 · 기말 50 예상) → 11/20 종가 기준 예상 배당수익률 약 3.0%",
                    "자사주 매입 1.3조엔 / 6.1억 주, 취득기간 2026-08-05 ~ 2027-08-04",
                    "P/E 약 10배 — X 게시물(KabuAiWatch) 기준, 공식 계산 확인 전",
                ],
                "sources": [
                    {"label": "財経新聞 11/22", "url": "https://www.zaikei.co.jp/article/20261122/878719.html"},
                    {"label": "IFIS 11/24", "url": "https://kabuyoho.ifis.co.jp/index.php?action=tp1&nid=7203_20261124_cons_20261124_224635_63&sa=consNewsDetail"},
                ],
            },
            "redteam": {
                "title": "레드팀 리스크",
                "lines": [
                    "환율 의존: 엔저(달러/엔 160엔 근처)가 실적 상향의 핵심 — 12월 BOJ 금리 인상 시 역풍 (松井証券 11/20)",
                    "관세: 미국 관세 부담 경감이 실적에 반영 — 정책 변경 리스크",
                    "기대 과열: 경상이익 컨센서스가 회사 예상보다 높아 가이던스 미달 시 실망 매물",
                    "주가 하단 지지가 자사주 매입에 의존 — 매입 종료·축소 시 지지 약화",
                    "전동화: EV 손실·투자 부담 지속, 부품사 지분 정리(제이텍트 TOB)로 수급 변화",
                ],
                "sources": [{"label": "松井証券 11/20", "url": "https://finance.matsui.co.jp/news/642168/index"}],
            },
            "summary": {
                "title": "제미나이 요약 (종합)",
                "lines": [
                    "결론: 실적 상향 + 배당 3% + 1.3조엔 자사주 매입의 3중 지지로 11월 +11%. 다만 상승 동력의 상당 부분이 엔저에 걸려 있어 12월 BOJ 회의가 최대 변수.",
                    "체크포인트: ① 12월 BOJ 금리 결정·엔화 ② 자사주 매입 진행률 ③ 11/5 고점 3,533엔 돌파 여부",
                    "성격: 완만한 상승 + 배당·환율 민감 (강세)",
                    "※ 제미나이 API 실호출이 아니라, 수집된 시세·기사·X 게시물을 종합한 편집 요약입니다.",
                ],
                "sources": [],
            },
        },
        "sentiment": {"label": "강세 · 배당·자사주 지지", "tone": "up"},
        "feed": [
            {"t": "news", "date": "2026-11-30", "source": "日本経済新聞", "title": "주가 조정의 11월에도 중부 기업 견조 — 도요타 월간 11% 상승, 제조업으로 자금 이동", "url": "https://www.nikkei.com/article/DGXZQOFD261IB0W6A121C2000000/"},
            {"t": "news", "date": "2026-11-26", "source": "みんかぶ", "title": "제이텍트 자사주 TOB 발표 — 도요타 1,000만 주 응모 예정", "url": "https://minkabu.jp/stock/7203/news/4672364"},
            {"t": "news", "date": "2026-11-24", "source": "IFIS株予報", "title": "27년 3월기 경상이익 컨센서스 5.18조엔 (전주 −0.3%) — 회사 예상 4.96조엔 상회", "url": "https://kabuyoho.ifis.co.jp/index.php?action=tp1&nid=7203_20261124_cons_20261124_224635_63&sa=consNewsDetail"},
            {"t": "news", "date": "2026-11-22", "source": "財経新聞", "title": "자사주 매입 1.3조엔으로 확대 — 배당 100엔, 11/20 종가 기준 수익률 약 3.0%", "url": "https://www.zaikei.co.jp/article/20261122/878719.html"},
            {"t": "news", "date": "2026-11-20", "source": "松井証券", "title": "미국 금리 인상 관측 → 엔저 지속 시나리오, 도요타 일시 플러스 전환", "url": "https://finance.matsui.co.jp/news/642168/index"},
            {"t": "x", "date": "2026-11-30", "author": "@KabuAiWatch", "title": "🟢 BUY 7203 トヨタ自動車 (MODERATE) 株価 3,409円 / RSI 59.7 / SMA20(3,349円) 維持", "url": "https://x.com/KabuAiWatch/status/2127341909299658817"},
            {"t": "x", "date": "2026-11-30", "author": "@eginger443448", "title": "大引けにトヨタ、任天堂が売り込まれたな", "url": "https://x.com/eginger443448/status/2127289644022923600"},
            {"t": "x", "date": "2026-11-29", "author": "@1ryus", "title": "トヨタ100株の中間配当金5000円 着金 … トヨタは自社株買いのおかげか、含み益です", "url": "https://x.com/1ryus/status/2126940536368160772"},
        ],
    },
}


def main():
    now = datetime.now(timezone(timedelta(hours=9)))
    stocks = {}
    as_of = {}
    for s in SYMBOLS:
        res = fetch(s["symbol"])
        bars = bars_of(res, s["tz_name"])
        m = metrics(bars)
        entry = dict(s)
        entry.pop("tz_name")
        entry.pop("as_of_note")
        entry["exchange"] = res["meta"].get("fullExchangeName") or s["currency"]
        entry["as_of"] = bars[-1]["d"]
        entry["as_of_note"] = s["as_of_note"]
        entry["bars"] = bars
        entry["metrics"] = m
        entry["nodes"] = RESEARCH[s["symbol"]]["nodes"]
        entry["sentiment"] = RESEARCH[s["symbol"]]["sentiment"]
        entry["feed"] = sorted(
            RESEARCH[s["symbol"]]["feed"], key=lambda x: (x["date"], x["t"] == "news"), reverse=True
        )
        stocks[s["symbol"]] = entry
        as_of[s["symbol"]] = bars[-1]["d"]
        print(s["symbol"], bars[-1]["d"], m["last"], m["change_pct"], "% / MA20", m["ma20"], m["ma20_gap_pct"], "%")

    doc = {
        "meta": {
            "title": "Baibao Stock Research Desk",
            "generated_at": now.isoformat(timespec="seconds"),
            "generated_note": "desk/build_stocks.py 로 생성 (Yahoo Finance Chart API v8, range=3mo interval=1d)",
            "price_source": {
                "name": "Yahoo Finance Chart API v8",
                "url": "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=3mo&interval=1d",
                "fetched_at": now.isoformat(timespec="seconds"),
            },
            "news_window": "2026-11-10 ~ 2026-11-30 (웹 검색·X 검색 확인분)",
            "as_of": as_of,
            "disclaimer": "리서치·시각화 테스트 데스크 (실제 매매 기능 없음 · 데이터 기준일 명시)",
            "notes": [
                "가격·거래량은 Yahoo Finance 공개 API 실측치이며, 종목별 기준일이 다릅니다(미국장은 11/27 마지막 종가, 일본장은 11/30 종가).",
                "뉴스·X 항목은 실제 기사·게시물이며 날짜·출처를 표기했습니다. 확인하지 못한 지표는 '확인 전'으로 남겼습니다.",
                "지표(20일 이평, 3개월 고저, 평균 거래량, 등락률)는 모두 받은 일봉에서 직접 계산했습니다.",
            ],
            "order": [s["symbol"] for s in SYMBOLS],
        },
        "stocks": stocks,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
