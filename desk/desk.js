/* 바오바오 주식 리서치 데스크 — data/stocks.json 렌더러
   실제 일봉 OHLCV만 사용. 숫자는 전부 stocks.json에서 계산/표시. */
(function () {
  "use strict";

  var DATA_URL = "../data/stocks.json?v=1";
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
    document.getElementById("stMeta").textContent =
      st.name + " · " + st.exchange + " · " + st.currency + " · " + st.as_of_note +
      " · 기준일 " + st.as_of + " (" + mt.bars + "봉)";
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
      "봉 · 홀리데이(휴장)일은 봉이 없습니다 · 출처 " + state.data.meta.price_source.name;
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
        row("3개월 수익률", '<span class="v ' + tone(m.chg3m_pct) + '">' + fmtPct(m.chg3m_pct) + "</span>", true) +
        row("11월 수익률", '<span class="v ' + tone(m.chg_mtd_pct) + '">' + fmtPct(m.chg_mtd_pct) + "</span>", true) +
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
