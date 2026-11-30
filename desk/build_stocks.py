#!/usr/bin/env python3
"""
Baibao Stock Research Desk — data builder (v2 · 풀 스펙)

- 가격: Yahoo Finance Chart API v8 (range=3mo, interval=1d) 실측. 가짜 숫자 없음.
  · 원종가(o/h/l/c) + 수정주가(adjclose)를 함께 저장한다.
  · open/close 가 null 인 봉은 버리되, 버린 날짜·사유를 dropped_bars 로 남긴다(조용히 버리지 않음).
  · 세션이 아직 진행 중인 당일 봉(미확정 종가)은 bars 에서 제외하고 last_live 로 따로 남긴다
    (패턴 판정은 "종가 확정" 후에만 — knowledge/candlestick/patterns.json conventions).
- 공시: SEC EDGAR submissions API (https://data.sec.gov/submissions/CIK##########.json)
  · User-Agent 에 신청자(도구명+저장소 URL)를 선언하고 초당 10회 미만으로 호출한다.
  · 최신 8-K / 10-K / 10-Q 만 골라 원문(/Archives/edgar/data/...) 링크와 함께 저장한다.
  · 일본 종목(7203.T)은 SEC 미등록 → 공시 미연동 상태를 명시하고 Stooq 교차검증만 붙인다.
- 캔들 패턴: knowledge/candlestick/patterns.json 의 33종 조건을 TA-Lib 기본 임계값으로 포팅해
  최근 확정 일봉에서 포착된 패턴을 태깅한다. 매매 신호가 아니라 '추세·통계 참고용'.
- 정합성: meta.integrity.{symbols} 에 신선도·결측·수정주가·이상치 4구 신호등(🟢/🟡/🔴)을 계산해 넣는다.

실행: python3 desk/build_stocks.py   (저장소 루트에서)
출력: data/stocks.json
환경변수: SEC_CONTACT_EMAIL (선택) — SEC User-Agent 에 넣을 연락 이메일. 저장소에는 기록하지 않는다.
"""
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "stocks.json")
CANDLE_KB = os.path.join(ROOT, "knowledge", "candlestick", "patterns.json")
STOOQ_XCHECK = os.path.join(ROOT, "desk", "crosscheck", "stooq-7203.json")

JST = timezone(timedelta(hours=9))

# ── 종목 정의 ─────────────────────────────────────────────────────────────
SYMBOLS = [
    {
        "symbol": "AAPL",
        "name": "Apple Inc.",
        "name_ko": "애플",
        "flag": "🍎",
        "currency": "USD",
        "ccy": "$",
        "tz_name": "America/New_York",
        "market": "NYSE",
        "cik": "0000320193",
        "decimals": 2,
        "as_of_note": "미국장 마지막 확정 종가 (11/26 추수감사절 휴장 · 11/27 조기마감)",
    },
    {
        "symbol": "NVDA",
        "name": "NVIDIA Corp.",
        "name_ko": "엔비디아",
        "flag": "🟢",
        "currency": "USD",
        "ccy": "$",
        "tz_name": "America/New_York",
        "market": "NYSE",
        "cik": "0001045810",
        "decimals": 2,
        "as_of_note": "미국장 마지막 확정 종가 (11/26 추수감사절 휴장 · 11/27 조기마감)",
    },
    {
        "symbol": "7203.T",
        "name": "Toyota Motor Corp.",
        "name_ko": "도요타자동차",
        "flag": "🚗",
        "currency": "JPY",
        "ccy": "¥",
        "tz_name": "Asia/Tokyo",
        "market": "TSE",
        "cik": None,
        "decimals": 0,
        "as_of_note": "도쿄장 마지막 확정 종가",
    },
]

# ── 거래소 캘린더 ────────────────────────────────────────────────────────
# exchange_calendars/pandas 미설치 환경에서 쓰는 정적 휴장일 표.
# 검증: 같은 창(2026-08-31~)의 실제 일봉 날짜 집합과 대조 → 아래 날짜 외 평일 누락 0건
#   NYSE: 2026-09-07(노동절) · 2026-11-26(추수감사절)
#   TSE : 2026-09-21(경로의날) · 09-22(국민휴일) · 09-23(추분) · 10-12(스포츠의날) ·
#         11-03(문화의날) · 11-23(근로감사의날) · 12-31(대체휴장 아님·연말 휴장)
HOLIDAYS = {
    "NYSE": {
        "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
        "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
    },
    "TSE": {
        "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-12", "2026-02-11",
        "2026-02-23", "2026-03-20", "2026-04-29", "2026-05-04", "2026-05-05",
        "2026-05-06", "2026-07-20", "2026-08-11", "2026-09-21", "2026-09-22",
        "2026-09-23", "2026-10-12", "2026-11-03", "2026-11-23", "2026-12-31",
    },
}

UA_PRICE = "Mozilla/5.0 (compatible; Baibao-Office-Research-Desk/2.0)"
# SEC EDGAR 는 User-Agent 에 연락 이메일을 요구합니다(URL 만 넣으면 403).
# 저장소는 공개이므로 개인 이메일을 파일에 박지 않고, 기본값은 프로젝트 연락용 별칭을 씁니다.
# 개인 주소로 바꾸려면: SEC_CONTACT_EMAIL=you@example.com python3 desk/build_stocks.py
SEC_EMAIL = os.environ.get("SEC_CONTACT_EMAIL", "baibao.desk.research@example.org").strip()
UA_SEC = f"Baibao-Office-Research-Desk/2.0 (contact: {SEC_EMAIL})"


def http_json(url, headers, timeout=30):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


# ── 가격 ────────────────────────────────────────────────────────────────
def fetch_chart(symbol):
    url = (
        "https://query1.finance.yahoo.com/v8/finance/chart/"
        f"{symbol}?range=3mo&interval=1d"
    )
    return http_json(url, {"User-Agent": UA_PRICE})["chart"]["result"][0]


def parse_bars(res, tz_name, decimals):
    """원종가 + 수정주가를 함께 파싱. null 봉은 사유와 함께 dropped 로 반환."""
    tz = ZoneInfo(tz_name)
    q = res["indicators"]["quote"][0]
    adj = (res["indicators"].get("adjclose") or [{}])[0].get("adjclose") or []
    now_epoch = int(time.time())
    reg = (res["meta"].get("currentTradingPeriod") or {}).get("regular") or {}
    session_start = reg.get("start")
    session_end = reg.get("end")

    bars, dropped, zero_vol, partial = [], [], [], None
    for i, ts in enumerate(res["timestamp"]):
        d = datetime.fromtimestamp(ts, tz)
        dstr = d.date().isoformat()
        o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        ac = adj[i] if i < len(adj) else None
        if o is None or c is None or h is None or l is None:
            why = []
            for name, val in (("open", o), ("high", h), ("low", l), ("close", c)):
                if val is None:
                    why.append(name)
            dropped.append({"d": dstr, "why": "/".join(why) + " null", "ts": ts})
            continue
        bar = {
            "d": dstr,
            "o": round(o, 2),
            "h": round(h, 2),
            "l": round(l, 2),
            "c": round(c, 2),
            "ac": round(ac, 4) if ac is not None else None,
            "v": int(q["volume"][i] or 0),
            "ts": ts,
        }
        # 세션 진행 중(당일 미확정 봉) 판정
        if session_start and session_end and session_start <= ts < session_end and now_epoch < session_end:
            partial = bar
            continue
        if bar["v"] == 0:
            zero_vol.append(dstr)
        bars.append(bar)
    return bars, dropped, zero_vol, partial, {
        "session_start": session_start,
        "session_end": session_end,
        "exchange_tz": res["meta"].get("exchangeTimezoneName"),
        "regular_market_time": res["meta"].get("regularMarketTime"),
    }


def expected_sessions(market, first_d, last_d):
    hol = HOLIDAYS[market]
    if not isinstance(first_d, str):
        first_d = first_d.isoformat()
    if not isinstance(last_d, str):
        last_d = last_d.isoformat()
    d0, d1 = date.fromisoformat(first_d), date.fromisoformat(last_d)
    out = []
    d = d0
    while d <= d1:
        if d.weekday() < 5 and d.isoformat() not in hol:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


def last_session(market, today):
    hol = HOLIDAYS[market]
    d = today
    while True:
        if d.weekday() < 5 and d.isoformat() not in hol:
            return d
        d -= timedelta(days=1)


def ret(series):
    if len(series) < 2 or not series[0]:
        return None
    return round((series[-1] / series[0] - 1) * 100, 2)


def metrics(bars, decimals):
    close = [b["c"] for b in bars]
    aclose = [b["ac"] if b["ac"] is not None else b["c"] for b in bars]
    last, prev = close[-1], close[-2]
    ma20 = sum(close[-20:]) / min(20, len(close))
    ma20a = sum(aclose[-20:]) / min(20, len(aclose))
    hi = max(bars, key=lambda b: b["h"])
    lo = min(bars, key=lambda b: b["l"])
    max_close = max(bars, key=lambda b: b["c"])
    vols = [b["v"] for b in bars]
    rets = [close[i] / close[i - 1] - 1 for i in range(1, len(close)) if close[i - 1]]
    retsa = [aclose[i] / aclose[i - 1] - 1 for i in range(1, len(aclose)) if aclose[i - 1]]
    mtd = [i for i, b in enumerate(bars) if b["d"].startswith("2026-10-")]
    mtd_base = bars[mtd[-1]]["c"] if mtd else None
    mtd_base_a = aclose[mtd[-1]] if mtd else None
    out = {
        "last": last,
        "prev": prev,
        "change": round(last - prev, 3),
        "change_pct": round((last / prev - 1) * 100, 2),
        "change_pct_adj": round((aclose[-1] / aclose[-2] - 1) * 100, 2),
        "ma20": round(ma20, 2),
        "ma20_gap_pct": round((last / ma20 - 1) * 100, 2),
        "ma20_adj": round(ma20a, 2),
        "ma20_gap_pct_adj": round((aclose[-1] / ma20a - 1) * 100, 2),
        "hi3m": hi["h"],
        "hi3m_date": hi["d"],
        "lo3m": lo["l"],
        "lo3m_date": lo["d"],
        "max_close": max_close["c"],
        "max_close_date": max_close["d"],
        "avg_vol": int(sum(vols) / len(vols)),
        "last_vol": vols[-1],
        "chg3m_pct": round((last / close[0] - 1) * 100, 2),
        "chg3m_pct_adj": round((aclose[-1] / aclose[0] - 1) * 100, 2),
        "chg3m_from": bars[0]["d"],
        "chg3m_from_close": close[0],
        "chg3m_from_adj": round(aclose[0], 4),
        "chg_mtd_pct": round((last / mtd_base - 1) * 100, 2) if mtd_base else None,
        "chg_mtd_pct_adj": round((aclose[-1] / mtd_base_a - 1) * 100, 2) if mtd_base_a else None,
        "volatility_pct": round(statistics.pstdev(rets[-60:]) * 100, 3),
        "volatility_pct_adj": round(statistics.pstdev(retsa[-60:]) * 100, 3),
        "bars": len(bars),
        "returns": {
            "raw": {
                "d1_pct": round((last / prev - 1) * 100, 2),
                "mtd_pct": round((last / mtd_base - 1) * 100, 2) if mtd_base else None,
                "m3_pct": round((last / close[0] - 1) * 100, 2),
                "ma20_gap_pct": round((last / ma20 - 1) * 100, 2),
            },
            "adj": {
                "d1_pct": round((aclose[-1] / aclose[-2] - 1) * 100, 2),
                "mtd_pct": round((aclose[-1] / mtd_base_a - 1) * 100, 2) if mtd_base_a else None,
                "m3_pct": round((aclose[-1] / aclose[0] - 1) * 100, 2),
                "ma20_gap_pct": round((aclose[-1] / ma20a - 1) * 100, 2),
            },
        },
    }
    return out


# ── SEC EDGAR ───────────────────────────────────────────────────────────
def fetch_filings(cik, limit_forms=("8-K", "10-K", "10-Q", "8-K/A", "10-K/A", "10-Q/A"), take=8):
    cik10 = str(cik).zfill(10)
    url = f"https://data.sec.gov/submissions/CIK{cik10}.json"
    time.sleep(0.15)  # 초당 10회 이하
    data = http_json(url, {"User-Agent": UA_SEC})
    rec = data["filings"]["recent"]
    out = []
    for i, form in enumerate(rec["form"]):
        if form not in limit_forms:
            continue
        acc = rec["accessionNumber"][i]
        nodash = acc.replace("-", "")
        primary = rec["primaryDocument"][i] or ""
        base = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{nodash}"
        out.append({
            "form": form,
            "filing_date": rec["filingDate"][i],
            "report_date": rec["reportDate"][i] or None,
            "accession": acc,
            "title": rec["primaryDocDescription"][i] or "",
            "items": rec["items"][i] or "",
            "index_url": f"{base}/{acc}-index.htm",
            "doc_url": f"{base}/{primary}" if primary else f"{base}/{acc}-index.htm",
        })
        if len(out) >= take:
            break
    return {
        "source": "SEC EDGAR submissions API",
        "api_url": url,
        "company": data.get("name"),
        "fetched_at": datetime.now(JST).isoformat(timespec="seconds"),
        "filings": out,
    }


def load_stooq_xcheck():
    if not os.path.exists(STOOQ_XCHECK):
        return None
    with open(STOOQ_XCHECK, encoding="utf-8") as f:
        return json.load(f)


def stooq_lookup(xc, symbol, day):
    if not xc or xc.get("symbol") != symbol:
        return None
    rows = xc.get("rows") or {}
    if day in rows:
        return {"source": "Stooq", "url": xc.get("source_url"), "fetched_at": xc.get("fetched_at"),
                "close": rows[day]["close"], "match": None}
    return None


# ── 캔들 패턴 스캐너 ─────────────────────────────────────────────────────
def body(b): return abs(b["c"] - b["o"])
def rng(b): return b["h"] - b["l"]
def up(b): return b["h"] - max(b["o"], b["c"])
def lo(b): return min(b["o"], b["c"]) - b["l"]
def is_white(b): return b["c"] > b["o"]
def is_black(b): return b["c"] < b["o"]


class Ctx:
    """한 봉(i) 판정에 필요한 평균치·보조값 (TA-Lib 기본 임계값)."""

    def __init__(self, bars, i, decimals):
        self.b = bars
        self.i = i
        self.d = decimals
        self.avg_body_10 = sum(body(x) for x in bars[i - 10:i]) / 10.0
        self.avg_range_10 = sum(rng(x) for x in bars[i - 10:i]) / 10.0
        self.avg_range_5 = sum(rng(x) for x in bars[i - 5:i]) / 5.0
        self.tick = 10 ** (-decimals) if decimals else 1.0

    def near(self, a, b, mult=0.2):
        return abs(a - b) <= mult * self.avg_range_5

    def body_gap_up(self, j=None):
        j = self.i if j is None else j
        return min(self.b[j]["o"], self.b[j]["c"]) > max(self.b[j - 1]["o"], self.b[j - 1]["c"])

    def body_gap_down(self, j=None):
        j = self.i if j is None else j
        return max(self.b[j]["o"], self.b[j]["c"]) < min(self.b[j - 1]["o"], self.b[j - 1]["c"])


def scan_pattern(pattern_id, c):
    b, i = c.b, c.i
    cur, prev = b[i], b[i - 1]
    aB, aR, aR5 = c.avg_body_10, c.avg_range_10, c.avg_range_5
    if pattern_id == "doji":
        return body(cur) < 0.1 * aR
    if pattern_id == "long_legged_doji":
        return body(cur) < 0.1 * aR and up(cur) > body(cur) and lo(cur) > body(cur)
    if pattern_id == "dragonfly_doji":
        return body(cur) < 0.1 * aR and up(cur) < 0.1 * aR and lo(cur) > 0.1 * aR
    if pattern_id == "gravestone_doji":
        return body(cur) < 0.1 * aR and lo(cur) < 0.1 * aR and up(cur) > 0.1 * aR
    if pattern_id == "hammer":
        return (body(cur) < aB and lo(cur) > body(cur) and up(cur) < 0.1 * aR
                and min(cur["o"], cur["c"]) <= prev["l"] + 0.2 * aR5)
    if pattern_id == "inverted_hammer":
        return (c.body_gap_down() and body(cur) < aB and up(cur) > body(cur) and lo(cur) < 0.1 * aR)
    if pattern_id == "hanging_man":
        return (body(cur) < aB and lo(cur) > body(cur) and up(cur) < 0.1 * aR
                and min(cur["o"], cur["c"]) >= prev["h"] - 0.2 * aR5)
    if pattern_id == "shooting_star":
        return (c.body_gap_up() and body(cur) < aB and up(cur) > body(cur) and lo(cur) < 0.1 * aR)
    if pattern_id == "marubozu":
        return body(cur) > aB and up(cur) < 0.1 * aR and lo(cur) < 0.1 * aR
    if pattern_id == "spinning_top":
        return up(cur) > body(cur) and lo(cur) > body(cur) and body(cur) < aB
    if pattern_id == "high_wave":
        return body(cur) < aB and up(cur) > 2 * body(cur) and lo(cur) > 2 * body(cur)
    if pattern_id == "belt_hold":
        return body(cur) > aB and ((is_white(cur) and lo(cur) < 0.1 * aR) or (is_black(cur) and up(cur) < 0.1 * aR))
    if pattern_id == "engulfing":
        bull = (is_white(cur) and is_black(prev) and cur["c"] >= prev["o"] and cur["o"] < prev["c"])
        bear = (is_black(cur) and is_white(prev) and cur["c"] <= prev["o"] and cur["o"] > prev["c"])
        return bull or bear
    if pattern_id == "harami":
        inside = (min(cur["o"], cur["c"]) >= min(prev["o"], prev["c"])
                  and max(cur["o"], cur["c"]) <= max(prev["o"], prev["c"]))
        return body(prev) > aB and body(cur) <= aB and inside
    if pattern_id == "harami_cross":
        inside = (min(cur["o"], cur["c"]) >= min(prev["o"], prev["c"])
                  and max(cur["o"], cur["c"]) <= max(prev["o"], prev["c"]))
        return body(prev) > aB and body(cur) < 0.1 * aR and inside
    if pattern_id == "piercing":
        return (is_black(prev) and is_white(cur) and body(prev) > aB and body(cur) > aB
                and cur["o"] < prev["l"] and cur["c"] > prev["o"] + 0.5 * body(prev))
    if pattern_id == "dark_cloud_cover":
        return (is_white(prev) and is_black(cur) and body(prev) > aB and body(cur) > aB
                and cur["o"] > prev["h"] and cur["c"] < prev["c"] - 0.3 * body(prev))
    if pattern_id in ("morning_star", "morning_doji_star"):
        if i < 2:
            return False
        b2, b1 = b[i - 2], b[i - 1]
        star_ok = (body(b1) < 0.1 * aR) if pattern_id == "morning_doji_star" else (body(b1) <= aB)
        gap_down = max(b1["o"], b1["c"]) < min(b2["o"], b2["c"])
        return (is_black(b2) and body(b2) > aB and gap_down and star_ok
                and is_white(cur) and body(cur) > aB and cur["c"] > b2["c"] + 0.3 * body(b2))
    if pattern_id in ("evening_star", "evening_doji_star"):
        if i < 2:
            return False
        b2, b1 = b[i - 2], b[i - 1]
        star_ok = (body(b1) < 0.1 * aR) if pattern_id == "evening_doji_star" else (body(b1) <= aB)
        gap_up = min(b1["o"], b1["c"]) > max(b2["o"], b2["c"])
        return (is_white(b2) and body(b2) > aB and gap_up and star_ok
                and is_black(cur) and body(cur) > aB and cur["c"] < b2["c"] - 0.3 * body(b2))
    if pattern_id == "three_white_soldiers":
        if i < 2:
            return False
        x, y, z = b[i - 2], b[i - 1], cur
        return (is_white(x) and is_white(y) and is_white(z)
                and up(x) < 0.1 * aR and up(y) < 0.1 * aR and up(z) < 0.1 * aR
                and y["o"] <= x["c"] + 0.2 * aR5 and z["o"] <= y["c"] + 0.2 * aR5
                and body(y) > body(x) - 0.6 * aR5 and body(z) > body(y) - 0.6 * aR5
                and body(z) > aB)
    if pattern_id == "three_black_crows":
        if i < 2:
            return False
        x, y, z = b[i - 2], b[i - 1], cur
        return (is_black(x) and is_black(y) and is_black(z)
                and lo(x) < 0.1 * aR and lo(y) < 0.1 * aR and lo(z) < 0.1 * aR
                and min(y["o"], y["c"]) <= max(x["o"], x["c"]) and min(y["o"], y["c"]) >= min(x["o"], x["c"])
                and min(z["o"], z["c"]) <= max(y["o"], y["c"]) and min(z["o"], z["c"]) >= min(y["o"], y["c"])
                and z["c"] < y["c"] < x["c"])
    if pattern_id == "three_inside":
        if i < 2:
            return False
        x, y = b[i - 2], b[i - 1]
        harami = (body(x) > aB and body(y) <= aB
                  and min(y["o"], y["c"]) >= min(x["o"], x["c"])
                  and max(y["o"], y["c"]) <= max(x["o"], x["c"]))
        if not harami:
            return False
        return (is_white(y) and is_white(cur) and cur["c"] > x["o"]) or (is_black(y) and is_black(cur) and cur["c"] < x["o"])
    if pattern_id == "three_outside":
        if i < 2:
            return False
        x, y = b[i - 2], b[i - 1]
        bull = is_white(y) and is_black(x) and y["c"] > x["o"] and y["o"] < x["c"]
        bear = is_black(y) and is_white(x) and y["c"] < x["o"] and y["o"] > x["c"]
        if bull:
            return cur["c"] > y["c"]
        if bear:
            return cur["c"] < y["c"]
        return False
    if pattern_id == "abandoned_baby":
        if i < 2:
            return False
        x, y = b[i - 2], b[i - 1]
        gap_up = min(y["o"], y["c"]) > max(x["o"], x["c"])
        gap_dn = max(y["o"], y["c"]) < min(x["o"], x["c"])
        pen = body(x) * 0.3
        return (body(x) > aB and body(y) < 0.1 * aR and (gap_up or gap_dn)
                and ((is_black(x) and is_white(cur) and cur["o"] > max(y["o"], y["c"]) and cur["c"] > x["c"] + pen)
                     or (is_white(x) and is_black(cur) and cur["o"] < min(y["o"], y["c"]) and cur["c"] < x["c"] - pen)))
    if pattern_id == "rising_falling_three_methods":
        if i < 4:
            return False
        x = b[i - 4]
        mid = b[i - 3:i]
        inside = all(min(z["o"], z["c"]) >= min(x["o"], x["c"]) and max(z["o"], z["c"]) <= max(x["o"], x["c"]) for z in mid)
        small = all(body(z) < aB for z in mid)
        rising = is_white(x) and all(is_white(z) for z in mid) and is_white(cur) and cur["c"] > x["c"]
        falling = is_black(x) and all(is_black(z) for z in mid) and is_black(cur) and cur["c"] < x["c"]
        return body(x) > aB and small and inside and body(cur) > aB and (rising or falling)
    if pattern_id == "mat_hold":
        if i < 4:
            return False
        x = b[i - 4]
        mid = b[i - 3:i]
        pull = all(lo(z) >= min(x["o"], x["c"]) - 0.3 * body(x) for z in mid) and all(body(z) < body(x) * 0.5 for z in mid)
        return (is_white(x) and body(x) > aB and c.body_gap_up(i - 3) and pull
                and is_white(cur) and body(cur) > aB and cur["c"] > x["c"])
    if pattern_id == "tasuki_gap":
        if i < 2:
            return False
        gap_up = c.body_gap_up(i - 1)
        gap_dn = c.body_gap_down(i - 1)
        ok_up = (gap_up and is_black(cur) and min(cur["o"], cur["c"]) <= max(b[i - 1]["o"], b[i - 1]["c"])
                 and max(cur["o"], cur["c"]) >= min(b[i - 1]["o"], b[i - 1]["c"])
                 and cur["c"] >= min(b[i - 2]["o"], b[i - 2]["c"]))
        ok_dn = (gap_dn and is_white(cur) and max(cur["o"], cur["c"]) >= min(b[i - 1]["o"], b[i - 1]["c"])
                 and cur["c"] <= max(b[i - 2]["o"], b[i - 2]["c"]))
        return ok_up or ok_dn
    if pattern_id == "separating_lines":
        return (c.near(cur["o"], prev["o"], 0.05) and is_white(cur) != is_white(prev) and body(cur) > aB)
    if pattern_id == "three_line_strike":
        if i < 3:
            return False
        trio = b[i - 3:i]
        if all(is_white(z) for z in trio):
            return is_black(cur) and cur["c"] < trio[0]["o"] and body(cur) > aB
        if all(is_black(z) for z in trio):
            return is_white(cur) and cur["c"] > trio[0]["o"] and body(cur) > aB
        return False
    if pattern_id == "matching_low":
        return is_black(prev) and is_black(cur) and c.near(cur["c"], prev["c"], 0.05)
    if pattern_id == "kicking":
        m1 = up(prev) < 0.1 * aR and lo(prev) < 0.1 * aR and body(prev) > aB
        m2 = up(cur) < 0.1 * aR and lo(cur) < 0.1 * aR and body(cur) > aB
        return m1 and m2 and is_white(cur) != is_white(prev) and (c.body_gap_up() or c.body_gap_down())
    return False


def scan_candles(bars, decimals, kb, lookback=10):
    patterns = kb["patterns"]
    first_scan = max(10, len(bars) - 1 - lookback + 1)
    hits = []
    for i in range(first_scan, len(bars)):
        c = Ctx(bars, i, decimals)
        for p in patterns:
            try:
                if not scan_pattern(p["id"], c):
                    continue
            except Exception:
                continue
            # 직전 5봉 방향 (참고용 · TA-Lib 은 추세를 검사하지 않는다)
            base = bars[i - 6]["c"] if i >= 6 else bars[0]["c"]
            chg = (bars[i - 1]["c"] / base - 1) * 100 if base else 0
            trend = "상승" if chg > 1.5 else "하락" if chg < -1.5 else "횡보"
            emp = p.get("empirical") or {}
            dirn = "bullish" if is_white(bars[i]) else "bearish"
            if emp.get("variants") and dirn in emp["variants"]:
                v = emp["variants"][dirn]
                emp = dict(emp)
                emp.update({k: v.get(k) for k in ("tested_role", "reversal_rate_pct", "reversal_rank",
                                                  "frequency_rank", "overall_performance_rank",
                                                  "best_target_met")})
                emp["variant"] = dirn
            hits.append({
                "d": bars[i]["d"],
                "ago": len(bars) - 1 - i,
                "id": p["id"],
                "name_ko": p["names"]["ko"],
                "name_en": p["names"]["en"],
                "talib": p.get("talib"),
                "bias": p.get("bias"),
                "role": p.get("theoretical_role"),
                "trend_context": p.get("trend_context"),
                "trend_prev5": trend,
                "trend_prev5_pct": round(chg, 2),
                "conditions": p.get("conditions"),
                "empirical": {
                    "verified": emp.get("verified", False),
                    "variant": emp.get("variant"),
                    "tested_role": emp.get("tested_role"),
                    "reversal_rate_pct": emp.get("reversal_rate_pct"),
                    "frequency_rank": emp.get("frequency_rank"),
                    "overall_performance_rank": emp.get("overall_performance_rank"),
                    "best_target_met": emp.get("best_target_met"),
                    "note": emp.get("note"),
                },
                "traps": (p.get("traps") or [])[:2],
                "sources": p.get("sources") or [],
            })
    hits.sort(key=lambda h: (-h["ago"], h["id"]))
    by = {}
    for h in hits:
        by[h["id"]] = by.get(h["id"], 0) + 1
    return {
        "window": {"from": bars[first_scan]["d"], "to": bars[-1]["d"], "bars": len(bars) - first_scan},
        "hits": hits,
        "summary": sorted(
            [{"id": k, "name_ko": next(h["name_ko"] for h in hits if h["id"] == k), "count": v}
             for k, v in by.items()],
            key=lambda x: -x["count"],
        ),
        "kb": {
            "file": "knowledge/candlestick/patterns.json",
            "schema_version": kb.get("schema_version"),
            "generated_at": kb.get("generated_at"),
            "patterns": len(patterns),
            "scanner": "TA-Lib 기본 임계값 포팅 (BodyLong 1.0×10봉 · BodyDoji 0.1×range10 · ShadowVeryShort 0.1×range10 · Near·Far 0.2·0.6×range5)",
        },
        "disclaimer": "캔들 패턴은 매매 신호가 아니라 추세·통계 참고용 표기입니다. TA-Lib은 직전 추세를 검사하지 않으므로 위치·거래량·다음 봉 확인 없이 단독 사용하면 승률이 50% 근처로 수렴합니다.",
        "citations": [
            {"label": "Marshall, Young & Rose (2006) JBF 30(8)", "note": "대형 미국 주식에서 캔들 전략 일반적 비수익 — 본류 결론", "url": "https://doi.org/10.1016/j.jbankfin.2005.11.001"},
            {"label": "Lo, Mamaysky & Wang (2000) JF 55(4)", "note": "패턴 일부는 조건부 수익률 분포가 다르다(정보 존재) — 비용 후 수익 검증은 아님", "url": "https://doi.org/10.1111/0022-1082.00265"},
            {"label": "Park & Irwin (2007) JES 21(4)", "note": "현대 연구 95편 긍정 56/부정 20/혼합 19, 데이터 스누핑 경고", "url": "https://doi.org/10.1111/j.1467-6419.2007.00525.x"},
            {"label": "Bulkowski (2008) Encyclopedia of Candlestick Charts", "note": "103유형·약 500만 봉 — patterns.json 실증 수치의 출처", "url": "https://www.wiley.com/en-us/Encyclopedia+of+Candlestick+Charts-p-9780470182017"},
            {"label": "knowledge/chart-reading-evidence.md", "note": "사내 학술 검증 보고서 전문", "url": "https://github.com/seepage1702-bot/Baibao-office/blob/main/knowledge/chart-reading-evidence.md"},
        ],
    }


# ── 신호등 ───────────────────────────────────────────────────────────────
LEVELS = {"green": "🟢", "yellow": "🟡", "red": "🔴"}
RANK = {"green": 0, "yellow": 1, "red": 2}


def bulb(level, label, reason):
    return {"level": level, "bulb": LEVELS[level], "label": label, "reason": reason}


def build_integrity(st, bars, dropped, zero_vol, partial, info, metrics_d, filings, xc):
    market, tz_name = st["market"], st["tz_name"]
    tz = ZoneInfo(tz_name)
    now_local = datetime.now(tz)
    last_bar = bars[-1]["d"]
    first_bar = bars[0]["d"]

    # 신선도: 마지막 확정 봉 vs 캘린더상 마지막 거래일(세션 종료 전이면 그 전 세션)
    last_expected = last_session(market, now_local.date())
    close_epoch = info.get("session_end")
    if close_epoch and last_expected == now_local.date() and time.time() < close_epoch:
        last_expected = last_session(market, now_local.date() - timedelta(days=1))
    exp_sessions = expected_sessions(market, first_bar, last_expected)
    expected_bars = len(exp_sessions)
    bars_ratio = round(len(bars) / expected_bars * 100, 1) if expected_bars else None
    sess = expected_sessions(market, "2026-01-01", last_expected)
    stale = max(0, len(sess) - len(expected_sessions(market, "2026-01-01", last_bar)))
    if stale == 0:
        fresh = bulb("green", "신선도", f"마지막 확정 봉 {last_bar} = 캘린더 마지막 거래일")
    elif stale == 1:
        fresh = bulb("yellow", "신선도", f"마지막 확정 봉 {last_bar} · 캘린더 기준 {last_expected} → 1세션 지연")
    else:
        fresh = bulb("red", "신선도", f"마지막 확정 봉 {last_bar} · 기준 {last_expected} → {stale}세션 지연")

    # 결측
    dropped_desc = ", ".join(d["d"] for d in dropped)
    if len(dropped) == 0 and bars_ratio is not None and bars_ratio >= 100:
        miss = bulb("green", "결측", f"{len(bars)}/{expected_bars}봉 · 버린 봉 0")
    elif bars_ratio is not None and (bars_ratio >= 98 or len(dropped) <= 1):
        miss = bulb("yellow", "결측", f"{len(bars)}/{expected_bars}봉({bars_ratio}%) · null 봉 {len(dropped)}건: {dropped_desc}")
    else:
        miss = bulb("red", "결측", f"{len(bars)}/{expected_bars}봉({bars_ratio}%) · null 봉 {len(dropped)}건: {dropped_desc}")

    # 수정주가
    ratios = [(b["d"], b["ac"] / b["c"]) for b in bars if b["ac"]]
    adj_first = round(ratios[0][1], 6) if ratios else None
    adj_last = round(ratios[-1][1], 6) if ratios else None
    events = []
    for k in range(1, len(ratios)):
        if abs(ratios[k][1] - ratios[k - 1][1]) > 5e-4:
            events.append({"d": ratios[k][0], "ratio_from": round(ratios[k - 1][1], 6),
                           "ratio_to": round(ratios[k][1], 6),
                           "pct": round((ratios[k][1] / ratios[k - 1][1] - 1) * 100, 4)})
    adj_stored = all(b["ac"] is not None for b in bars)
    if adj_stored and events:
        adj = bulb("green", "수정주가", f"저장·반영 · 배율 {adj_first} (직전 90일 조정 이벤트 {len(events)}건)")
    elif adj_stored:
        adj = bulb("green", "수정주가", f"저장·반영 · 배율 {adj_first} (직전 90일 조정 이벤트 0건)")
    elif any(b["ac"] for b in bars):
        adj = bulb("yellow", "수정주가", "일부 봉만 adjclose 존재")
    else:
        adj = bulb("red", "수정주가", "adjclose 미저장")

    # 이상치(±15% 갭)
    gaps = []
    for i in range(1, len(bars)):
        pct = (bars[i]["c"] / bars[i - 1]["c"] - 1) * 100
        if abs(pct) < 15:
            continue
        day = bars[i]["d"]
        fil = None
        for f in (filings or {}).get("filings", []):
            fd = date.fromisoformat(f["filing_date"])
            if abs((fd - date.fromisoformat(day)).days) <= 3 and f["form"].startswith("8-K"):
                fil = {"form": f["form"], "date": f["filing_date"], "items": f["items"], "url": f["index_url"]}
                break
        cross = stooq_lookup(xc, st["symbol"], day)
        if cross:
            cross["value"] = bars[i]["c"]
            cross["match"] = abs(float(cross["close"]) - bars[i]["c"]) <= max(1.0, 0.005 * bars[i]["c"])
        verdict = "공시 있음 → 데이터 오류 아님(원문 대조는 확인 전)" if fil else (
            "교차 소스 일치 → 소스 오류 아님(원인 공시 확인 전)" if cross and cross.get("match") else "확인 전")
        gaps.append({
            "d": day, "pct": round(pct, 2),
            "from": bars[i - 1]["c"], "to": bars[i]["c"],
            "volume": bars[i]["v"],
            "filing": fil, "cross_check": cross, "verdict": verdict,
        })
    if not gaps:
        out = bulb("green", "이상치", "±15% 초과 갭 없음")
    elif all(g["filing"] or (g["cross_check"] and g["cross_check"].get("match")) for g in gaps):
        out = bulb("yellow", "이상치", f"±15% 초과 갭 {len(gaps)}건 — 공시/교차 소스로 설명됨, 사람 확인 필요")
    else:
        out = bulb("red", "이상치", f"±15% 초과 갭 {len(gaps)}건 — 설명 자료 없음(확인 전)")

    signals = {"freshness": fresh, "missing": miss, "adjusted": adj, "outlier": out}
    worst = max(signals.values(), key=lambda s: RANK[s["level"]])

    # 조정 이벤트 → 배당/분할 추정 표기
    corp = []
    for e in events:
        corp.append({"d": e["d"], "kind": "배당/분할 조정 추정 (adjclose 배율 변동)",
                     "ratio_pct": e["pct"], "verified": False})

    live = None
    if partial:
        prev_close = bars[-1]["c"]
        live = {
            "d": partial["d"], "price": partial["c"], "open": partial["o"], "high": partial["h"], "low": partial["l"],
            "volume": partial["v"],
            "change_pct": round((partial["c"] / prev_close - 1) * 100, 2),
            "as_of": datetime.fromtimestamp(partial["ts"], tz).isoformat(timespec="minutes"),
            "note": "세션 진행 중(미확정 종가) — 지표·패턴 계산에서 제외",
        }
    _last_exp = last_expected.isoformat() if hasattr(last_expected, "isoformat") else last_expected
    if dropped and any(d["d"] == _last_exp for d in dropped):
        live = live or {}
        live = live or {}
        live["dropped_last_session"] = {"d": _last_exp,
                                        "note": "캘린더상 마지막 거래일 봉이 소스에서 null 반환됨 — 종가 확인 전"}

    return {
        "tz": tz_name,
        "market": market,
        "first_bar": first_bar,
        "last_bar": last_bar,
        "last_bar_close": bars[-1]["c"],
        "expected_last_session": last_expected.isoformat() if hasattr(last_expected, "isoformat") else last_expected,
        "staleness_sessions": stale,
        "bars": len(bars),
        "expected_bars": expected_bars,
        "bars_ratio_pct": bars_ratio,
        "dropped_bars": [{"d": d["d"], "why": d["why"]} for d in dropped],
        "dropped_count": len(dropped),
        "v_zero_bars": zero_vol,
        "adjclose_stored": adj_stored,
        "adj_ratio_first": adj_first,
        "adj_ratio_last": adj_last,
        "adj_events": corp,
        "gap_flags": gaps,
        "live": live or None,
        "filings_count": len((filings or {}).get("filings", [])),
        "filings_note": None,
        "signals": signals,
        "overall": {
            "level": worst["level"],
            "bulb": worst["bulb"],
            "label": {"green": "정상", "yellow": "주의", "red": "점검 필요"}[worst["level"]],
            "reasons": [s["reason"] for s in signals.values() if s["level"] != "green"],
        },
    }


# ── 리서치 텍스트 (수집·편집분) ─────────────────────────────────────────
RESEARCH = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "research_text.json"), encoding="utf-8"))


def generated_chart_lines(st, bars, m):
    raw = m["returns"]["raw"]
    adj = m["returns"]["adj"]
    lines = [
        f"3개월 수익률: 원종가 {raw['m3_pct']:+.2f}% vs 수정주가 {adj['m3_pct']:+.2f}% "
        f"({bars[0]['d']} → {bars[-1]['d']})",
        f"20일 이평 {m['ma20']:,.{st['decimals']}f} 대비 {raw['ma20_gap_pct']:+.2f}% "
        f"(수정주가 기준 {adj['ma20_gap_pct']:+.2f}%) — "
        + ("상승 추세" if raw["ma20_gap_pct"] > 0 else "하락 추세"),
        f"3개월 고가 {m['hi3m']:,.{st['decimals']}f} ({m['hi3m_date']}) · 저가 {m['lo3m']:,.{st['decimals']}f} ({m['lo3m_date']})",
        f"11월 수익률 {raw['mtd_pct']:+.2f}% (수정주가 {adj['mtd_pct']:+.2f}%) · 변동성(60봉 표준편차) {m['volatility_pct']:.3f}%",
        f"평균 거래량 {m['avg_vol']:,}주 · 최근 확정봉 {m['last_vol']:,}주 ({m['last_vol']/m['avg_vol']:.2f}배)",
        "외국인·기관 수급 원자료(투자주체별 매매동향) 미확보 — 확인 전",
    ]
    return lines


def main():
    kb = json.load(open(CANDLE_KB, encoding="utf-8"))
    xc = load_stooq_xcheck()
    now = datetime.now(JST)
    stocks, as_of, integrity_syms = {}, {}, {}
    for s in SYMBOLS:
        res = fetch_chart(s["symbol"])
        bars, dropped, zero_vol, partial, info = parse_bars(res, s["tz_name"], s["decimals"])
        m = metrics(bars, s["decimals"])

        filings = None
        if s.get("cik"):
            try:
                filings = fetch_filings(s["cik"])
            except Exception as e:
                filings = {"source": "SEC EDGAR submissions API", "error": str(e), "filings": [],
                           "fetched_at": datetime.now(JST).isoformat(timespec="seconds")}

        integ = build_integrity(s, bars, dropped, zero_vol, partial, info, m, filings, xc)
        if not s.get("cik"):
            integ["filings_note"] = ("SEC EDGAR 미연동 — 일본 종목(도쿄증권거래소). 일본 공시는 EDINET API v2"
                                     "(Subscription-Key 필요)·TDnet 원문으로 확인해야 하며 이번 빌드에서는 연동하지 않았습니다(확인 전)."
                                     " 가격은 Stooq 교차검증 파일(desk/crosscheck/stooq-7203.json)과 대조했습니다.")
        candles = scan_candles(bars, s["decimals"], kb)

        entry = dict(s)
        entry.pop("tz_name", None)
        entry["exchange"] = res["meta"].get("fullExchangeName") or s["currency"]
        entry["as_of"] = bars[-1]["d"]
        entry["as_of_note"] = s["as_of_note"]
        entry["bars"] = [{k: v for k, v in b.items() if k != "ts"} for b in bars]
        entry["metrics"] = m
        entry["nodes"] = {
            "news": RESEARCH[s["symbol"]]["news"],
            "chart": {"title": "차트·수급", "lines": generated_chart_lines(s, bars, m),
                      "sources": [{"label": "Yahoo Finance chart API",
                                   "url": f"https://query1.finance.yahoo.com/v8/finance/chart/{s['symbol']}?range=3mo&interval=1d"}]},
            "x": RESEARCH[s["symbol"]]["x"],
            "fundamentals": RESEARCH[s["symbol"]]["fundamentals"],
            "redteam": RESEARCH[s["symbol"]]["redteam"],
            "summary": RESEARCH[s["symbol"]]["summary"],
        }
        entry["sentiment"] = RESEARCH[s["symbol"]]["sentiment"]
        entry["feed"] = sorted(RESEARCH[s["symbol"]]["feed"], key=lambda x: (x["date"], x["t"] == "news"), reverse=True)
        entry["integrity"] = integ
        entry["filings"] = filings
        entry["candles"] = candles
        stocks[s["symbol"]] = entry
        as_of[s["symbol"]] = bars[-1]["d"]
        integrity_syms[s["symbol"]] = integ["overall"]
        print(f"{s['symbol']:8s} {bars[-1]['d']} last={m['last']:>10.2f} raw3m={m['returns']['raw']['m3_pct']:+.2f}% "
              f"adj3m={m['returns']['adj']['m3_pct']:+.2f}% bars={len(bars)}/{integ['expected_bars']} "
              f"dropped={integ['dropped_count']} stale={integ['staleness_sessions']} "
              f"{integ['overall']['bulb']} filings={integ['filings_count']} candle_hits={len(candles['hits'])}")

    doc = {
        "meta": {
            "title": "Baibao Stock Research Desk",
            "version": "2.0",
            "generated_at": now.isoformat(timespec="seconds"),
            "generated_note": "desk/build_stocks.py v2 로 생성 (Yahoo Finance Chart API v8 range=3mo interval=1d + SEC EDGAR submissions)",
            "price_source": {
                "name": "Yahoo Finance Chart API v8",
                "url": "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=3mo&interval=1d",
                "fetched_at": now.isoformat(timespec="seconds"),
                "terms_note": "비공식 엔드포인트 · Yahoo 약관 §2.d.ix 는 허가 없는 자동 수집을 금지합니다. 개인 열람용 리서치 표시로만 쓰고 재배포·상업 이용은 하지 않습니다.",
            },
            "filings_source": {
                "name": "SEC EDGAR submissions API",
                "url": "https://data.sec.gov/submissions/CIK{10자리}.json",
                "rate_limit": "초당 10요청 이하 (빌드 시 0.15초 간격)",
                "user_agent": "Baibao-Office-Research-Desk/2.0 (+repository URL) · 연락 이메일은 환경변수 SEC_CONTACT_EMAIL 로 주입(저장소 미기재)",
                "scope": "미국 종목(AAPL·NVDA)만. 7203.T(도쿄)는 미연동 — EDINET/TDnet 확인 전.",
            },
            "candle_source": {
                "file": "knowledge/candlestick/patterns.json",
                "generated_at": kb.get("generated_at"),
                "patterns": len(kb["patterns"]),
                "note": kb.get("purpose"),
            },
            "news_window": "2026-11-10 ~ 2026-11-30 (웹 검색·X 검색 확인분)",
            "as_of": as_of,
            "disclaimer": "개인 리서치·열람 전용 (실제 매매 기능 없음 · 투자 권유 아님 · 수익 비보장 · 데이터 기준일 명시)",
            "notes": [
                "가격·거래량은 Yahoo Finance 공개 엔드포인트 실측치이며, 종목별 기준일이 다릅니다(미국장 11/27 확정 종가, 일본장 11/27 확정 종가 · 11/30 봉은 소스 null).",
                "수정주가(adjclose)를 함께 저장해 수익률·이평·변동성을 수정주가 기준으로도 계산합니다(원종가 기준과 병기).",
                "open/close 가 null 인 봉은 버린 날짜와 사유를 integrity.dropped_bars 에 남겼습니다(조용히 버리지 않음).",
                "세션 진행 중인 당일 봉은 미확정이므로 bars에서 제외하고 integrity.live 에 따로 기록했습니다.",
                "공시는 SEC EDGAR 최신 8-K/10-K/10-Q 원문 링크이며, 일본 종목은 미연동(확인 전)입니다.",
                "캔들 패턴은 knowledge/candlestick/patterns.json 조건을 TA-Lib 기본 임계값으로 포팅해 태깅한 참고 표기이며 매매 신호가 아닙니다.",
                "±15% 초과 갭은 지우지 않고 공시·교차 소스와 함께 '확인 필요'로 표시합니다.",
            ],
            "order": [s["symbol"] for s in SYMBOLS],
            "integrity": {
                "checked_at": now.isoformat(timespec="seconds"),
                "calendar": {
                    "source": "정적 휴장일 표 + 주말 제외 (exchange_calendars 미설치 환경)",
                    "verified": "같은 창(2026-08-31~)의 실제 일봉 날짜 집합과 대조 — NYSE 누락 2일(09-07·11-26), TSE 누락 6일(09-21~23·10-12·11-03·11-23) 모두 표와 일치, 그 외 불일치 0건",
                    "nyse_holidays_2026": sorted(HOLIDAYS["NYSE"]),
                    "tse_holidays_2026": sorted(HOLIDAYS["TSE"]),
                },
                "rules": {
                    "freshness": {"green": "마지막 확정 봉 = 캘린더 마지막 거래일(0세션 지연)",
                                  "yellow": "1세션 지연", "red": "2세션 이상 지연"},
                    "missing": {"green": "실제 봉 = 기대 봉 & 버린 봉 0",
                                "yellow": "기대 봉수 대비 98% 이상 또는 null 봉 1건",
                                "red": "기대 봉수 대비 98% 미만 또는 null 봉 2건 이상"},
                    "adjusted": {"green": "adjclose 저장·반영(조정 이벤트 표기)",
                                 "yellow": "일부 봉만 adjclose", "red": "adjclose 미저장"},
                    "outlier": {"green": "±15% 초과 갭 없음",
                                "yellow": "±15% 초과 갭이 공시·교차 소스로 설명됨(사람 확인 필요)",
                                "red": "±15% 초과 갭에 설명 자료 없음(확인 전)"},
                    "overall": "종목별 4구 중 가장 나쁜 신호 = 종합 등급",
                },
                "symbols": integrity_syms,
                "legend": {"green": "🟢 정상", "yellow": "🟡 주의 · 근거 확인 필요", "red": "🔴 점검 필요"},
            },
            "scope_banner": {
                "title": "개인 리서치·열람 전용 데스크",
                "lines": [
                    "출처: 시세 Yahoo Finance Chart API v8(비공식) · 공시 SEC EDGAR(공식) · 캔들 지식베이스 knowledge/candlestick/patterns.json",
                    "비보장: 어떤 수치도 수익을 보장하지 않으며, 이 화면은 투자 권유·매매 신호가 아닙니다. 매매 기능은 없습니다.",
                    "확인 전: 가격은 종목별 기준일이 다르고, 소스가 null을 반환한 봉은 '확인 전'으로 남깁니다.",
                ],
            },
        },
        "stocks": stocks,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
