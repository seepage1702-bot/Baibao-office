/* 바오바오 주식 리서치 데스크 — data/stocks.json 렌더러
   실제 일봉 OHLCV만 사용. 숫자는 전부 stocks.json에서 계산/표시. */
(function () {
  "use strict";

  var DATA_URL = "../data/stocks.json?v=2";
  var state = { sym: null, node: "news", data: null, hover: -1 };

  var COLORS = {
    up: "#0E9F6E",
    down: "#E5484D",
    ma: "#F59E0B",
    grid: "#EAF0F8",
    gridStrong: "#DCE5F1",
    axis: "#94A3B8",
    ink: "#0F172A",
    muted: "#64748B",
    brand: "#2563EB"
  };
  var RADAR_COLORS = { AAPL: "#0F172A", NVDA: "#76B900", "7203.T": "#2563EB" };

  var NODES = [
    { key: "news", ico: "🔍", pos: [50, 5] },
    { key: "chart", ico: "📊", pos: [86, 26] },
    { key: "x", ico: "💬", pos: [86, 74] },
    { key: "fundamentals", ico: "🧮", pos: [50, 95] },
    { key: "redteam", ico: "😈", pos: [14, 74] },
    { key: "summary", ico: "✨", pos: [14, 26] }
  ];
  var NODE_LABEL = {
    news: "뉴스·공시",
    chart: "차트·수급",
    x: "X 여론",
    fundamentals: "실적·밸류",
    redteam: "레드팀 리스크",
    summary: "제미나이 요약"
  };

  /* ── 포맷 ── */
  function sym(s) { return state.data.stocks[s]; }
  function dec(s) { return sym(s).decimals; }
  function fmtPx(s, v) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    var d = dec(s);
    var n = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    return (v < 0 ? "-" : "") + sym(s).ccy + n;
  }
  function fmtPct(v, digits) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    var d = digits === undefined ? 2 : digits;
    return (v > 0 ? "+" : "") + v.toFixed(d) + "%";
  }
  function fmtVol(v) {
    if (!v && v !== 0) return "—";
    if (v >= 1e8) return (v / 1e8).toFixed(2).replace(/\.?0+$/, "") + "억 주";
    if (v >= 1e4) return Math.round(v / 1e4).toLocaleString("en-US") + "만 주";
    return v.toLocaleString("en-US") + " 주";
  }
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  function fmtDate(iso) {
    var p = iso.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return iso + " (" + WD[d.getUTCDay()] + ")";
  }
  function tone(v) { return v > 0 ? "up" : v < 0 ? "down" : ""; }

  /* ── 헤더 / 티커 / 탭 ── */
  function renderHeader() {
    var m = state.data.meta;
    var parts = [];
    Object.keys(m.as_of).forEach(function (k) {
      parts.push(k + " " + m.as_of[k]);
    });
    document.getElementById("asOfBadge").textContent = "기준일 " + parts.join(" · ");
    document.getElementById("discAsOf").textContent =
      "데이터 기준일 AAPL " + m.as_of.AAPL + " · NVDA " + m.as_of.NVDA + " · 7203.T " + m.as_of["7203.T"];
    document.getElementById("tailNote").textContent =
      (m.notes || []).join(" ") + " 생성 " + m.generated_at.replace("T", " ") + " · " + m.price_source.name;

    var sb = m.scope_banner;
    if (sb) {
      document.getElementById("sbTitle").textContent = sb.title;
      document.getElementById("sbLines").innerHTML = (sb.lines || []).map(function (l) {
        return "<li>" + markChk(l) + "</li>";
      }).join("");
    }
  }

  function renderTicker() {
    var host = document.getElementById("ticker");
    host.innerHTML = "";
    state.data.meta.order.forEach(function (k) {
      var st = sym(k);
      var mt = st.metrics;
      var el = document.createElement("button");
      el.type = "button";
      el.className = "tk";
      el.innerHTML =
        '<b>' + st.flag + " " + k + "</b>" +
        '<span class="px">' + fmtPx(k, mt.last) + "</span>" +
        '<span class="ch ' + tone(mt.change_pct) + '">' + fmtPct(mt.change_pct) + "</span>";
      el.addEventListener("click", function () { selectStock(k); });
      host.appendChild(el);
    });
  }

  function renderTabs() {
    var host = document.getElementById("tabs");
    host.innerHTML = "";
    state.data.meta.order.forEach(function (k) {
      var st = sym(k);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tab";
      b.setAttribute("role", "tab");
      b.dataset.sym = k;
      b.setAttribute("aria-selected", k === state.sym ? "true" : "false");
      b.innerHTML = '<span aria-hidden="true">' + st.flag + "</span>" + k;
      b.addEventListener("click", function () { selectStock(k); });
      host.appendChild(b);
    });
  }

  function renderStockHead() {
    var st = sym(state.sym);
    var mt = st.metrics;
    document.getElementById("stName").innerHTML =
      '<span aria-hidden="true">' + st.flag + "</span>" + st.name_ko + " <small style='font-size:12px;font-weight:700;color:#64748B'>" + state.sym + "</small>";
    var ig = st.integrity || {};
    var liveTxt = "";
    if (ig.live && ig.live.price) {
      liveTxt = " · 🕒 장중 " + fmtPx(state.sym, ig.live.price) + " (" + fmtPct(ig.live.change_pct) +
        ", 잠정 " + ig.live.as_of.slice(5, 16).replace("T", " ") + ")";
    }
    document.getElementById("stMeta").textContent =
      st.name + " · " + st.exchange + " · " + st.currency + " · " + st.as_of_note +
      " · 기준일 " + st.as_of + " (" + mt.bars + "봉)" + liveTxt;
  }

  /* ── 1단 허브 ── */
  function renderHub() {
    var st = sym(state.sym);
    var host = document.getElementById("hubNodes");
    var spokes = document.getElementById("hubSpokes");
    host.innerHTML = "";
    spokes.innerHTML = "";

    NODES.forEach(function (n) {
      var node = st.nodes[n.key];
      var count = node && node.lines ? node.lines.length : 0;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "hub-node";
      b.style.setProperty("--x", n.pos[0] + "%");
      b.style.setProperty("--y", n.pos[1] + "%");
      b.dataset.node = n.key;
      b.setAttribute("aria-pressed", state.node === n.key ? "true" : "false");
      b.innerHTML =
        '<span class="n-ico" aria-hidden="true">' + n.ico + "</span>" +
        '<span class="n-txt">' + NODE_LABEL[n.key] + "</span>" +
        '<span class="n-ct">' + count + "건</span>" +
        '<span class="n-pulse" aria-hidden="true"></span>';
      b.addEventListener("click", function () { selectNode(n.key); });
      host.appendChild(b);

      var line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", 50);
      line.setAttribute("y1", 50);
      line.setAttribute("x2", n.pos[0]);
      line.setAttribute("y2", n.pos[1]);
      line.setAttribute("class", "spoke" + (state.node === n.key ? " active" : ""));
      line.dataset.node = n.key;
      spokes.appendChild(line);
    });
    document.getElementById("hubCore").setAttribute("aria-pressed", state.node === "summary" ? "true" : "false");
    renderNodePanel();
  }

  function markChk(text) {
    // '확인 전' 표기를 눈에 띄게 (사용자 팩트체크 규칙)
    return text.replace(/확인 전/g, '<mark class="chk">확인 전</mark>');
  }

  function renderNodePanel() {
    var st = sym(state.sym);
    var n = st.nodes[state.node] || st.nodes.news;
    var panel = document.getElementById("nodePanel");
    var meta = NODES.filter(function (x) { return x.key === state.node; })[0] || NODES[0];
    var s = st.sentiment;
    panel.innerHTML =
      '<div class="np-head">' +
        "<h4>" + meta.ico + " " + n.title + "</h4>" +
        '<span class="pill ' + (s.tone === "up" ? "up" : "down") + '">' + s.label + "</span>" +
        '<span class="np-sub">' + st.flag + " " + state.sym + " · 기준 " + st.as_of + "</span>" +
      "</div>" +
      '<ul class="np-list">' +
        n.lines.map(function (l) { return "<li>" + markChk(l) + "</li>"; }).join("") +
      "</ul>" +
      (n.sources && n.sources.length
        ? '<div class="np-src">' + n.sources.map(function (src) {
            return '<a href="' + src.url + '" target="_blank" rel="noopener">' + src.label + " ↗</a>";
          }).join("") + "</div>"
        : '<div class="np-src"><span class="np-sub">출처: 위 종목 뉴스·X 피드 참조</span></div>');

    Array.prototype.forEach.call(document.querySelectorAll(".spoke"), function (l) {
      l.classList.toggle("active", l.dataset.node === state.node);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".hub-node"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.node === state.node ? "true" : "false");
    });
  }

  function selectNode(key) {
    state.node = key;
    renderNodePanel();
  }

  /* ── 2단 캔들 차트 ── */
  var chartCanvas = document.getElementById("chart");
  var chartWrap = document.getElementById("chartWrap");
  var chartTip = document.getElementById("chartTip");
  var chartGeom = null;

  function setupCanvas(cv) {
    var r = cv.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }

  function ma20Series(bars) {
    var out = [];
    for (var i = 0; i < bars.length; i++) {
      if (i < 19) { out.push(null); continue; }
      var sum = 0;
      for (var j = i - 19; j <= i; j++) sum += bars[j].c;
      out.push(sum / 20);
    }
    return out;
  }

  function drawChart() {
    var st = sym(state.sym);
    var bars = st.bars;
    var g = setupCanvas(chartCanvas);
    var ctx = g.ctx, W = g.w, H = g.h;
    ctx.clearRect(0, 0, W, H);

    var padL = 6, padR = W < 480 ? 46 : 58, padT = 10, padB = 20;
    var volH = Math.max(38, Math.round((H - padT - padB) * 0.2));
    var plotW = W - padL - padR;
    var plotH = H - padT - padB - volH - 10;
    var priceTop = padT, priceBot = padT + plotH;
    var volTop = priceBot + 10, volBot = H - padB;

    var ma = ma20Series(bars);
    var lo = Infinity, hi = -Infinity;
    bars.forEach(function (b) { if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h; });
    ma.forEach(function (v) { if (v !== null) { if (v < lo) lo = v; if (v > hi) hi = v; } });
    var span = hi - lo || 1;
    lo -= span * 0.05; hi += span * 0.05;
    var vMax = 0;
    bars.forEach(function (b) { if (b.v > vMax) vMax = b.v; });
    vMax = vMax * 1.12 || 1;

    function y(v) { return priceBot - ((v - lo) / (hi - lo)) * plotH; }
    function vy(v) { return volBot - (v / vMax) * (volBot - volTop); }
    var step = plotW / bars.length;
    function cx(i) { return padL + step * (i + 0.5); }

    // 가로 그리드 + 가격 라벨
    ctx.font = "10px ui-monospace,Menlo,monospace";
    ctx.textBaseline = "middle";
    var LINES = 4;
    for (var i = 0; i <= LINES; i++) {
      var val = lo + ((hi - lo) * i) / LINES;
      var yy = y(val);
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(yy) + 0.5);
      ctx.lineTo(padL + plotW, Math.round(yy) + 0.5);
      ctx.stroke();
      ctx.fillStyle = COLORS.axis;
      ctx.textAlign = "left";
      ctx.fillText(fmtPx(state.sym, val).replace(/\.00$/, ""), padL + plotW + 6, yy);
    }
    // 거래량 영역 구분선
    ctx.strokeStyle = COLORS.gridStrong;
    ctx.beginPath();
    ctx.moveTo(padL, volTop - 5.5);
    ctx.lineTo(padL + plotW, volTop - 5.5);
    ctx.stroke();

    // x축 날짜 (6개)
    ctx.fillStyle = COLORS.axis;
    ctx.textAlign = "center";
    var ticks = W < 480 ? 4 : 6;
    for (var t = 0; t < ticks; t++) {
      var idx = Math.round((bars.length - 1) * (t / (ticks - 1)));
      var label = bars[idx].d.slice(5).replace("-", "/");
      var x = Math.min(Math.max(cx(idx), padL + 14), padL + plotW - 14);
      ctx.fillText(label, x, H - padB / 2 - 1);
    }

    // 캔들
    var bw = Math.max(1.4, Math.min(step * 0.62, 12));
    bars.forEach(function (b, i) {
      var up = b.c >= b.o;
      var col = up ? COLORS.up : COLORS.down;
      var x = cx(i);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = Math.max(1, bw * 0.16);
      ctx.beginPath();
      ctx.moveTo(x, y(b.h));
      ctx.lineTo(x, y(b.l));
      ctx.stroke();
      var yTop = y(Math.max(b.o, b.c));
      var yBot = y(Math.min(b.o, b.c));
      var h = Math.max(1, yBot - yTop);
      if (up) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(x - bw / 2, yTop, bw, h);
        ctx.strokeRect(x - bw / 2, yTop, bw, h);
      } else {
        ctx.fillRect(x - bw / 2, yTop, bw, h);
      }
      // 거래량
      var vh = volBot - vy(b.v);
      ctx.fillStyle = up ? "rgba(14,159,110,.30)" : "rgba(229,72,77,.28)";
      ctx.fillRect(x - bw / 2, vy(b.v), bw, Math.max(0.8, vh));
    });

    // 20일 이평
    ctx.strokeStyle = COLORS.ma;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    var started = false;
    ma.forEach(function (v, i) {
      if (v === null) return;
      if (!started) { ctx.moveTo(cx(i), y(v)); started = true; }
      else ctx.lineTo(cx(i), y(v));
    });
    ctx.stroke();

    // 호버 크로스헤어
    if (state.hover >= 0 && state.hover < bars.length) {
      var hb = bars[state.hover];
      var hx = cx(state.hover);
      ctx.save();
      ctx.strokeStyle = "rgba(15,23,42,.28)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, volBot);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(15,23,42,.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(hx - bw / 2 - 1, y(Math.max(hb.o, hb.c)) - 1, bw + 2, Math.max(1.5, y(Math.min(hb.o, hb.c)) - y(Math.max(hb.o, hb.c)) + 2));
      ctx.restore();
    }

    chartGeom = { padL: padL, step: step, n: bars.length, plotW: plotW, W: W, H: H };
    document.getElementById("chartFoot").textContent =
      st.name + " · " + bars[0].d + " ~ " + bars[bars.length - 1].d + " · " + bars.length +
      "봉(종가 확정분만 · 세션 진행 중 봉 제외) · 휴장일은 봉이 없습니다 · 출처 " + state.data.meta.price_source.name;
  }

  function indexFromX(clientX) {
    if (!chartGeom) return -1;
    var r = chartCanvas.getBoundingClientRect();
    var x = clientX - r.left - chartGeom.padL;
    if (x < 0 || x > chartGeom.plotW) return -1;
    var i = Math.floor(x / chartGeom.step);
    return Math.max(0, Math.min(chartGeom.n - 1, i));
  }

  function showTip(i, clientX, clientY) {
    if (i < 0) { chartTip.hidden = true; return; }
    var st = sym(state.sym);
    var b = st.bars[i];
    var prev = i > 0 ? st.bars[i - 1].c : b.o;
    var ch = ((b.c / prev) - 1) * 100;
    chartTip.innerHTML =
      '<div class="t-d">' + fmtDate(b.d) + "</div>" +
      '<div class="t-row"><span>시가</span><span>' + fmtPx(state.sym, b.o) + "</span></div>" +
      '<div class="t-row"><span>고가</span><span>' + fmtPx(state.sym, b.h) + "</span></div>" +
      '<div class="t-row"><span>저가</span><span>' + fmtPx(state.sym, b.l) + "</span></div>" +
      '<div class="t-row"><span>종가</span><span>' + fmtPx(state.sym, b.c) + "</span></div>" +
      (b.ac && Math.abs(b.ac - b.c) > 0.001
        ? '<div class="t-row"><span>수정종가</span><span>' + fmtPx(state.sym, b.ac) + "</span></div>" : "") +
      '<div class="t-row"><span>거래량</span><span>' + fmtVol(b.v) + "</span></div>" +
      '<div class="t-ch ' + tone(ch) + '">' + fmtPct(ch) + " (전일 종가 대비)</div>";
    chartTip.hidden = false;
    var wr = chartWrap.getBoundingClientRect();
    var rr = chartCanvas.getBoundingClientRect();
    var px = (clientX !== undefined ? clientX - wr.left : (rr.left - wr.left) + (chartGeom ? chartGeom.padL + chartGeom.step * (i + 0.5) : 0));
    var tw = chartTip.offsetWidth || 170;
    px = Math.min(Math.max(px, tw / 2 + 6), wr.width - tw / 2 - 6);
    chartTip.style.left = px + "px";
    chartTip.style.top = Math.max(6, (clientY !== undefined ? clientY - wr.top - 12 : 8)) + "px";
  }

  function bindChart() {
    chartCanvas.addEventListener("mousemove", function (e) {
      var i = indexFromX(e.clientX);
      if (i === state.hover) { showTip(i, e.clientX, e.clientY); return; }
      state.hover = i;
      drawChart();
      showTip(i, e.clientX, e.clientY);
    });
    chartCanvas.addEventListener("mouseleave", function () {
      state.hover = -1;
      chartTip.hidden = true;
      drawChart();
    });
    chartCanvas.addEventListener("touchstart", function (e) {
      if (!e.touches.length) return;
      var i = indexFromX(e.touches[0].clientX);
      state.hover = i;
      drawChart();
      showTip(i, e.touches[0].clientX, e.touches[0].clientY + 26);
    }, { passive: true });
    chartCanvas.addEventListener("touchmove", function (e) {
      if (!e.touches.length) return;
      var i = indexFromX(e.touches[0].clientX);
      if (i === state.hover) { showTip(i, e.touches[0].clientX, e.touches[0].clientY + 26); return; }
      state.hover = i;
      drawChart();
      showTip(i, e.touches[0].clientX, e.touches[0].clientY + 26);
    }, { passive: true });
    chartCanvas.addEventListener("touchend", function () {
      chartTip.hidden = true;
      state.hover = -1;
      drawChart();
    });
  }

  /* ── 3단 ① 핵심 지표 ── */
  function renderMetrics() {
    var st = sym(state.sym);
    var m = st.metrics;
    var host = document.getElementById("metrics");
    var gapTone = tone(m.ma20_gap_pct);
    var w = Math.min(50, Math.max(1.5, Math.abs(m.ma20_gap_pct) * 3));
    host.innerHTML =
      '<div class="kpi-top">' +
        '<div class="kpi-px">' + fmtPx(state.sym, m.last) + "</div>" +
        '<div class="kpi-ch ' + tone(m.change_pct) + '">' + fmtPct(m.change_pct) + "</div>" +
        '<div class="kpi-ch ' + tone(m.change) + '" style="background:transparent;padding:0">' +
          (m.change > 0 ? "+" : "") + m.change.toLocaleString("en-US", { minimumFractionDigits: dec(state.sym), maximumFractionDigits: dec(state.sym) }) +
        "</div>" +
      "</div>" +
      '<div class="kpi-sub">최근 종가 ' + fmtDate(st.as_of) + " · 전일 대비 · " + st.currency + "</div>" +
      '<div class="kpi-rows">' +
        row("3개월 고가", fmtPx(state.sym, m.hi3m) + ' <span class="np-sub">' + m.hi3m_date.slice(5) + "</span>") +
        row("3개월 저가", fmtPx(state.sym, m.lo3m) + ' <span class="np-sub">' + m.lo3m_date.slice(5) + "</span>") +
        row("평균 거래량", fmtVol(m.avg_vol) + ' <span class="np-sub">' + m.bars + "봉</span>") +
        row("최근 거래량", fmtVol(m.last_vol)) +
        row("3개월 수익률 (수정주가)", '<span class="v ' + tone(m.chg3m_pct_adj) + '">' + fmtPct(m.chg3m_pct_adj) +
          '</span> <span class="np-sub">원종가 ' + fmtPct(m.chg3m_pct) + "</span>", true) +
        row("11월 수익률 (수정주가)", '<span class="v ' + tone(m.chg_mtd_pct_adj) + '">' + fmtPct(m.chg_mtd_pct_adj) +
          '</span> <span class="np-sub">원종가 ' + fmtPct(m.chg_mtd_pct) + "</span>", true) +
        row("3개월 고점 대비", '<span class="v ' + tone(m.last / m.hi3m - 1) + '">' + fmtPct((m.last / m.hi3m - 1) * 100) + "</span>", true) +
        row("평균 대비 거래량", '<span class="v' + (m.last_vol > m.avg_vol ? " up" : "") + '">' + (m.last_vol / m.avg_vol).toFixed(2) + "배</span>", true) +
      "</div>" +
      '<div style="margin-top:10px">' +
        '<div class="kpi-row" style="border-top:0;padding-bottom:2px">' +
          '<span class="k">20일 이평선 대비</span>' +
          '<span class="v ' + gapTone + '">' + fmtPct(m.ma20_gap_pct) + "</span>" +
        "</div>" +
        '<div class="gauge"><i class="' + (gapTone === "down" ? "down" : "") + '" style="width:' + w + "%;" +
          (gapTone === "down" ? "left:auto;right:50%;" : "left:50%;") + '"></i></div>' +
        '<div class="gauge-note"><span>이평 ' + fmtPx(state.sym, m.ma20) + "</span><span>" +
          (m.ma20_gap_pct >= 0 ? "위" : "아래") + " " + Math.abs(m.ma20_gap_pct).toFixed(2) + "%</span></div>" +
      "</div>";
    var badge = document.getElementById("metricsBadge");
    badge.className = "pill " + (gapTone === "up" ? "up" : "down");
    badge.textContent = gapTone === "up" ? "이평 위 · 상승" : "이평 아래 · 약세";
    function row(k, v, raw) {
      return '<div class="kpi-row"><span class="k">' + k + "</span>" + (raw ? v : '<span class="v">' + v + "</span>") + "</div>";
    }
  }

  /* ── 3단 ② 시그널 레이더 ── */
  var radarCanvas = document.getElementById("radar");
  var radarAngle = 0;
  var AXES = ["모멘텀", "추세", "안정성", "거래활기", "고점근접"];

  function clamp01(v) { return Math.max(0.04, Math.min(1, v)); }
  function radarValues(k) {
    var m = sym(k).metrics;
    return [
      clamp01((m.chg3m_pct + 35) / 50),
      clamp01((m.ma20_gap_pct + 15) / 25),
      clamp01((4.5 - m.volatility_pct) / 3.5),
      clamp01((m.last_vol / m.avg_vol - 0.3) / 1.4),
      clamp01((m.last / m.hi3m - 0.6) / 0.4)
    ];
  }

  function drawRadar() {
    var g = setupCanvas(radarCanvas);
    var ctx = g.ctx, W = g.w, H = g.h;
    ctx.clearRect(0, 0, W, H);
    var cxp = W / 2, cyp = H / 2 + 4;
    var R = Math.min(W, H) * 0.305;
    var N = AXES.length;

    function pt(i, r) {
      var a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
      return [cxp + Math.cos(a) * r, cyp + Math.sin(a) * r];
    }

    // 스캔 스윕
    var sweep = 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cxp, cyp);
    ctx.arc(cxp, cyp, R * 1.02, radarAngle - sweep / 2, radarAngle + sweep / 2);
    ctx.closePath();
    var grad = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, R);
    grad.addColorStop(0, "rgba(37,99,235,.00)");
    grad.addColorStop(0.65, "rgba(37,99,235,.10)");
    grad.addColorStop(1, "rgba(37,99,235,.02)");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(37,99,235,.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cxp, cyp);
    ctx.lineTo(cxp + Math.cos(radarAngle - sweep / 2) * R, cyp + Math.sin(radarAngle - sweep / 2) * R);
    ctx.stroke();
    ctx.restore();

    // 링
    for (var ring = 1; ring <= 4; ring++) {
      var r = (R * ring) / 4;
      ctx.beginPath();
      for (var i = 0; i < N; i++) {
        var p = pt(i, r);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.strokeStyle = ring === 4 ? "#D7E2EF" : COLORS.grid;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // 축
    for (var a = 0; a < N; a++) {
      var e = pt(a, R);
      ctx.beginPath();
      ctx.moveTo(cxp, cyp);
      ctx.lineTo(e[0], e[1]);
      ctx.strokeStyle = COLORS.grid;
      ctx.stroke();
      var lp = pt(a, R + (W < 420 ? 22 : 28));
      ctx.font = "700 10.5px -apple-system,'Apple SD Gothic Neo',sans-serif";
      ctx.textAlign = Math.abs(lp[0] - cxp) < 6 ? "center" : lp[0] > cxp ? "left" : "right";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(255,255,255,.92)";
      ctx.strokeText(AXES[a], lp[0], lp[1]);
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(AXES[a], lp[0], lp[1]);
    }

    // 종목 다각형
    state.data.meta.order.forEach(function (k) {
      var vals = radarValues(k);
      var col = RADAR_COLORS[k] || COLORS.brand;
      ctx.beginPath();
      vals.forEach(function (v, i) {
        var p = pt(i, R * v);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      });
      ctx.closePath();
      ctx.fillStyle = hexA(col, state.sym === k ? 0.14 : 0.06);
      ctx.fill();
      ctx.strokeStyle = hexA(col, state.sym === k ? 0.95 : 0.4);
      ctx.lineWidth = state.sym === k ? 2 : 1.2;
      ctx.stroke();
      vals.forEach(function (v, i) {
        var p = pt(i, R * v);
        ctx.beginPath();
        ctx.arc(p[0], p[1], state.sym === k ? 3.1 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = hexA(col, state.sym === k ? 1 : 0.45);
        ctx.fill();
        if (state.sym === k) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = "#fff";
          ctx.stroke();
        }
      });
    });

    radarAngle = (radarAngle + 0.012) % (Math.PI * 2);
    requestAnimationFrame(drawRadar);
  }

  function hexA(hex, a) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }

  function renderRadarLegend() {
    var host = document.getElementById("radarLegend");
    host.innerHTML = "";
    state.data.meta.order.forEach(function (k) {
      var st = sym(k);
      var el = document.createElement("button");
      el.type = "button";
      el.className = "rl";
      el.style.borderColor = state.sym === k ? "#BFD3F2" : "";
      el.innerHTML = '<i style="background:' + (RADAR_COLORS[k] || COLORS.brand) + '"></i>' + st.flag + " " + k +
        ' <span style="color:#94A3B8;font-weight:700">' + fmtPct(st.metrics.chg3m_pct) + "</span>";
      el.addEventListener("click", function () { selectStock(k); });
      host.appendChild(el);
    });
  }

  /* ── 3단 ③ 뉴스 & X 피드 ── */
  function renderFeed() {
    var st = sym(state.sym);
    var host = document.getElementById("feed");
    host.innerHTML = "";
    st.feed.forEach(function (f) {
      var a = document.createElement("a");
      a.className = "fi";
      a.href = f.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.innerHTML =
        '<div class="fi-top">' +
          '<span class="fi-tag ' + f.t + '">' + (f.t === "news" ? "뉴스" : "X") + "</span>" +
          '<span class="fi-date">' + f.date + "</span>" +
          '<span class="fi-src">' + (f.source || f.author || "") + " ↗</span>" +
        "</div>" +
        '<div class="fi-title">' + (f.t === "x" ? "“" + f.title + "”" : f.title) + "</div>";
      host.appendChild(a);
    });
    var news = st.feed.filter(function (f) { return f.t === "news"; }).length;
    document.getElementById("feedCount").textContent = "뉴스 " + news + " · X " + (st.feed.length - news);
  }


  /* ── 정합성 신호등 ── */
  var SIG_ORDER = [["freshness", "신선도"], ["missing", "결측"], ["adjusted", "수정주가"], ["outlier", "이상치"]];

  function igOf(k) { return sym(k).integrity || {}; }
  function worstLevel() {
    var rank = { green: 0, yellow: 1, red: 2 }, worst = "green";
    state.data.meta.order.forEach(function (k) {
      var lv = (igOf(k).overall || {}).level || "green";
      if (rank[lv] > rank[worst]) worst = lv;
    });
    return worst;
  }
  var LV_TXT = { green: "정상", yellow: "주의", red: "점검 필요" };

  function renderIntBadge() {
    var lv = worstLevel();
    var b = document.getElementById("intBadge");
    if (!b) return;
    b.className = "badge int " + lv;
    b.textContent = ({ green: "🟢", yellow: "🟡", red: "🔴" })[lv] + " 정합성 " + LV_TXT[lv];
  }

  function renderIntegrity() {
    var host = document.getElementById("intGrid");
    host.innerHTML = "";
    state.data.meta.order.forEach(function (k) {
      var st = sym(k), ig = igOf(k);
      var ov = ig.overall || {};
      var box = document.createElement("button");
      box.type = "button";
      box.className = "int-row " + (ov.level || "green") + (k === state.sym ? " on" : "");
      box.setAttribute("aria-pressed", k === state.sym ? "true" : "false");

      var signals = SIG_ORDER.map(function (p) {
        var sig = (ig.signals || {})[p[0]] || {};
        return '<span class="sig ' + (sig.level || "green") + '" title="' + (sig.reason || "") + '">' +
          (sig.bulb || "🟢") + " " + p[1] + "</span>";
      }).join("");

      var adjLine = "수정주가 3개월 " + fmtPct(st.metrics.chg3m_pct_adj) +
        ' <span class="mu">(원종가 ' + fmtPct(st.metrics.chg3m_pct) + ")</span>";

      var dropLine = ig.dropped_count
        ? "누락 봉 " + ig.dropped_count + "건 " + ig.dropped_bars.map(function (d) { return d.d.slice(5) + "(" + d.why + ")"; }).join(", ")
        : "누락 봉 0건";

      var gapLine = (ig.gap_flags || []).length
        ? ig.gap_flags.map(function (g) {
            var link = g.filing
              ? ' <a class="gap-link" href="' + g.filing.url + '" target="_blank" rel="noopener">' + g.filing.form + " " + g.filing.date.slice(5) + " ↗</a>"
              : (g.cross_check && g.cross_check.url
                  ? ' <a class="gap-link" href="' + g.cross_check.url + '" target="_blank" rel="noopener">Stooq 교차확인 ↗</a>' : "");
            return '<div class="gap">⚠️ ' + g.d.slice(5) + " " + fmtPct(g.pct) + " (" + fmtPx(k, g.from) + " → " + fmtPx(k, g.to) + ")" + link + "</div>";
          }).join("")
        : "";

      var liveLine = ig.live
        ? (ig.live.price
            ? '<div class="liv">🕒 장중 ' + fmtPx(k, ig.live.price) + " " + fmtPct(ig.live.change_pct) + " · 잠정(지표·패턴 제외)</div>"
            : (ig.live.dropped_last_session
                ? '<div class="liv warn">⚠️ ' + ig.live.dropped_last_session.d.slice(5) + " 봉 " + ig.live.dropped_last_session.note + "</div>" : ""))
        : "";

      box.innerHTML =
        '<div class="ir-top">' +
          '<span class="ir-sym">' + st.flag + " " + k + "</span>" +
          '<span class="ir-bulb">' + (ov.bulb || "🟢") + "</span>" +
          '<span class="ir-label">' + (ov.label || "정상") + "</span>" +
          '<span class="ir-asof">기준 ' + st.as_of + " · " + ig.bars + "/" + ig.expected_bars + "봉</span>" +
        "</div>" +
        '<div class="ir-sigs">' + signals + "</div>" +
        '<div class="ir-detail">' +
          "<div>" + adjLine + "</div>" +
          "<div>" + dropLine + " · 배율 " + (ig.adj_ratio_first === null || ig.adj_ratio_first === undefined ? "—" : ig.adj_ratio_first) + "</div>" +
          gapLine + liveLine +
        "</div>";
      box.addEventListener("click", function () { selectStock(k); });
      host.appendChild(box);
    });

    var ig0 = state.data.meta.integrity || {};
    document.getElementById("integrityStamp").textContent = "점검 " + (ig0.checked_at || "").replace("T", " ").slice(0, 16);
    document.getElementById("intRules").innerHTML = markChk(
      "신선도 = 마지막 확정 봉 vs 거래소 캘린더 마지막 거래일 · 결측 = 기대 봉수 대비 실제 봉수(버린 봉 사유 포함) · " +
      "수정주가 = adjclose 저장·반영 여부와 조정 배율 · 이상치 = ±15% 초과 갭(지우지 않고 공시·교차 소스와 함께 표시). " +
      "종합 등급은 4구 중 가장 나쁜 신호입니다. 캘린더: " + (ig0.calendar ? ig0.calendar.verified : "확인 전")
    );
    renderIntBadge();
  }

  /* ── 공식 공시 ── */
  function renderFilings() {
    var st = sym(state.sym), f = st.filings, host = document.getElementById("filings");
    host.innerHTML = "";
    var badge = document.getElementById("filingsCount");
    if (!f || !f.filings || !f.filings.length) {
      badge.textContent = "미연동";
      host.innerHTML = '<div class="empty">' + (f && f.error ? "SEC EDGAR 호출 실패 — " + f.error : "이 종목은 SEC EDGAR 공시가 연결되어 있지 않습니다.") + "</div>";
    } else {
      f.filings.forEach(function (x) {
        var a = document.createElement("a");
        a.className = "filing";
        a.href = x.index_url;
        a.target = "_blank";
        a.rel = "noopener";
        var ttl = (x.title && x.title !== x.form) ? x.title : (x.report_date ? "기준일 " + x.report_date : "");
        a.innerHTML =
          '<span class="f-form ' + x.form.replace(/[^A-Z0-9]/g, "") + '">' + x.form + "</span>" +
          '<span class="f-date">' + x.filing_date + "</span>" +
          (x.items ? '<span class="f-items">' + x.items + "</span>" : "") +
          '<span class="f-title">' + ttl + "</span>" +
          '<span class="f-go">원문 ↗</span>';
        host.appendChild(a);
      });
      badge.textContent = f.filings.length + "건 · 최신 " + f.filings[0].filing_date;
    }
    document.getElementById("filingsNote").innerHTML = markChk(
      (st.integrity && st.integrity.filings_note
        ? st.integrity.filings_note
        : "출처: SEC EDGAR submissions API (초당 10회 이하 · User-Agent 신청자 선언). 링크는 접수 원문 index 페이지이며, 폼 8-K/10-K/10-Q 최신순입니다.") +
      (f && f.fetched_at ? " · 빌드 시각 " + f.fetched_at.replace("T", " ").slice(0, 16) : "")
    );
  }

  /* ── 캔들 패턴 ── */
  var BIAS_TXT = { bullish: "강세", bearish: "약세", neutral: "중립", bullish_or_bearish: "방향성", continuation: "지속", direction_of_body: "몸통 방향" };

  function renderPatterns() {
    var st = sym(state.sym), c = st.candles || {}, host = document.getElementById("patterns");
    host.innerHTML = "";
    var hits = c.hits || [];
    document.getElementById("patternCount").textContent =
      hits.length ? c.window.bars + "봉에서 " + hits.length + "건 · 패턴 " + (c.summary || []).length + "종" : "포착 없음";

    if (!hits.length) {
      host.innerHTML = '<div class="empty">최근 ' + (c.window ? c.window.bars : 10) + "봉에서 KB 조건에 맞는 패턴이 없습니다.</div>";
    } else {
      var byDate = {};
      hits.forEach(function (h) { (byDate[h.d] = byDate[h.d] || []).push(h); });
      Object.keys(byDate).sort().reverse().forEach(function (d) {
        var row = document.createElement("div");
        row.className = "pd-row";
        var label = d === st.as_of ? "최근 확정봉" : byDate[d][0].ago + "봉 전";
        row.innerHTML = '<div class="pd-date">' + d.slice(5).replace("-", "/") + ' <span class="mu">' + label + "</span></div>" +
          '<div class="pd-hits">' + byDate[d].map(function (h) {
            var emp = h.empirical || {};
            var stat = emp.verified
              ? (emp.tested_role || "") + (emp.overall_performance_rank ? " · 종합 " + emp.overall_performance_rank + "위" : "")
              : "통계 미확인";
            return '<div class="pd-hit ' + (h.bias || "") + '">' +
              '<div class="ph-top"><b>' + h.name_ko + "</b>" +
                '<span class="ph-bias">' + (BIAS_TXT[h.bias] || h.bias || "—") + "</span>" +
                '<span class="ph-role">' + (h.role || "") + "</span>" +
                '<span class="ph-trend">직전 5봉 ' + h.trend_prev5 + " " + fmtPct(h.trend_prev5_pct) + "</span>" +
              "</div>" +
              '<div class="ph-stat ' + (emp.verified ? "ok" : "na") + '">' + stat + "</div>" +
              (h.traps && h.traps.length ? '<div class="ph-trap">⚠️ ' + markChk(h.traps[0]) + "</div>" : "") +
              "</div>";
          }).join("") + "</div>";
        host.appendChild(row);
      });
    }

    var cites = (c.citations || []).map(function (x) {
      return '<a href="' + x.url + '" target="_blank" rel="noopener" title="' + x.note + '">' + x.label + " ↗</a>";
    }).join("");
    document.getElementById("patternNote").innerHTML =
      markChk(c.disclaimer || "참고용 표기입니다.") +
      '<span class="cite-block">근거 문헌: ' + cites + " · KB: " +
      (c.kb ? c.kb.file + " (패턴 " + c.kb.patterns + "종)" : "확인 전") + "</span>";
  }

  /* ── 종목 전환 ── */
  function selectStock(k) {
    state.sym = k;
    state.hover = -1;
    if (chartTip) chartTip.hidden = true;
    renderTabs();
    renderStockHead();
    renderHub();
    drawChart();
    renderMetrics();
    renderRadarLegend();
    renderFeed();
    renderIntegrity();
    renderFilings();
    renderPatterns();
    try {
      history.replaceState(null, "", "#" + k);
    } catch (e) {}
  }

  /* ── 부트 ── */
  function boot(doc) {
    state.data = doc;
    var hash = (location.hash || "").replace("#", "");
    state.sym = doc.meta.order.indexOf(hash) >= 0 ? hash : doc.meta.order[0];
    renderHeader();
    renderTicker();
    selectStock(state.sym);
    bindChart();
    requestAnimationFrame(drawRadar);

    var rT;
    window.addEventListener("resize", function () {
      clearTimeout(rT);
      rT = setTimeout(function () { drawChart(); }, 120);
    });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        clearTimeout(rT);
        rT = setTimeout(function () { drawChart(); }, 120);
      });
      ro.observe(chartWrap);
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        var order = doc.meta.order;
        var i = order.indexOf(state.sym) + (e.key === "ArrowRight" ? 1 : -1);
        if (i >= 0 && i < order.length) selectStock(order[i]);
      }
    });
  }

  function fail(msg) {
    document.getElementById("asOfBadge").textContent = "데이터 로드 실패";
    document.getElementById("nodePanel").innerHTML =
      '<div class="np-head"><h4>⚠️ 데이터를 불러오지 못했습니다</h4></div>' +
      '<ul class="np-list"><li>' + msg + "</li><li>data/stocks.json 경로와 배포 상태를 확인하세요.</li></ul>";
    document.getElementById("chartFoot").textContent = "차트를 그릴 수 없습니다 — " + msg;
  }

  fetch(DATA_URL, { cache: "no-cache" })
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(boot)
    .catch(function (e) { fail(e.message || String(e)); });
})();
