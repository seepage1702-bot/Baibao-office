/* 바오바오 실시간 AI 단톡방 (B안)
 * 이중 모드: ① 데모(로컬) ② Supabase 실시간(WebSocket) + 제미나이 Edge Function
 * 개인정보는 저장·전송하지 않습니다. 방 키는 방을 여는 열쇠일 뿐, 밖으로 보내지 않습니다.
 */
(function () {
  'use strict';

  /* ── 기본 정의 ─────────────────────────── */
  var AI = {
    baobab: { name: '바오바오', emoji: '👑', color: '#F2A03D', role: '대장 · 팩트체크 · 현실 판단 · 결정 정리' },
    muse: { name: '뮤즈', emoji: '🎨', color: '#A78BFA', role: 'SNS 훅 · 마케팅 · UX/디자인 감각' },
    gemini: { name: '제미나이', emoji: '✨', color: '#7C8CF8', role: '빠른 리서치 · 데이터 요약 · 공식 출처' },
    chatgpt: { name: '챗GPT', emoji: '🤖', color: '#34A97B', role: '구조화 · 체크리스트 · 장단점 표' },
    claude: { name: '클로드', emoji: '🧠', color: '#D97757', role: '논리 검증 · 레드팀 반론 · 리스크' }
  };
  var AI_ORDER = ['baobab', 'muse', 'gemini', 'chatgpt', 'claude'];
  /* @전체·교통정리 OFF 때 이어서 답하는 주요 멤버 (1분 호출 한도 12회 안쪽) */
  var CORE_AGENTS = ['baobab', 'muse', 'gemini'];

  var ALIASES = [
    ['baobab', ['@바오바오', '@baobabao', '@baobab', '@1호']],
    ['muse', ['@뮤즈', '@muse']],
    ['gemini', ['@제미나이', '@gemini']],
    ['chatgpt', ['@챗gpt', '@chatgpt', '@gpt', '@챗지피티']],
    ['claude', ['@클로드', '@claude']]
  ];

  /* 다 같이 부르는 말 — 주요 3명이 순서대로 답합니다 */
  var EVERYONE_ALIASES = ['@전체', '@다들', '@모두', '@all'];

  var REPO = 'seepage1702-bot/Baibao-office';
  var LS_CONFIG = 'baibao.chat.config.v1';
  var LS_DEMO = 'baibao.chat.demo.v1';
  var LS_TRAFFIC = 'baibao.chat.traffic.v1';

  var MAX_LOCAL_MESSAGES = 120;

  /* ── 사진 첨부 한도 ─────────────────────
     DB 스키마는 그대로 두고 messages.metadata.image(data URL)로 실어 보냅니다.
     브라우저 canvas로 긴 변 1280px·80KB 이하까지 줄여서 넣습니다. */
  var IMAGE_MAX_EDGE = 1280;
  var IMAGE_MIN_EDGE = 640;
  var IMAGE_MAX_BYTES = 80 * 1024;
  var IMAGE_QUALITIES = [0.82, 0.72, 0.62, 0.52, 0.44, 0.36, 0.3];
  var IMAGE_DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;

  /* ── 상태 ─────────────────────────────── */
  var state = {
    mode: 'demo',            // demo | live
    config: null,            // { url, anonKey, roomKey, roomId, title }
    messages: [],            // 공통 메시지 배열
    replyTo: null,
    traffic: true,
    client: null,
    channel: null,
    user: null,
    sending: false,
    typingAgents: [],
    pasteAgent: 'chatgpt',
    attach: null,            // { dataUrl, bytes, mime, width, height, name }
    attachBusy: false,
    lastRenderedDay: '',
    issueCache: null
  };

  var el = {};

  function $(id) { return document.getElementById(id); }

  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ── 시간 표시 ────────────────────────── */
  function timeText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function dayText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    } catch (e) {
      return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
  }

  function sameDay(a, b) {
    var x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  }

  /* ── 멘션 ─────────────────────────────── */
  function detectMentions(text) {
    var lower = String(text || '').toLowerCase();
    var found = [];
    ALIASES.forEach(function (pair) {
      var hit = pair[1].some(function (alias) { return lower.indexOf(alias) !== -1; });
      if (hit) found.push(pair[0]);
    });
    return found;
  }

  function highlightMentions(text) {
    var safe = escapeHtml(text);
    ALIASES.forEach(function (pair) {
      pair[1].forEach(function (alias) {
        var re = new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        safe = safe.replace(re, function (m) { return '<span class="mention">' + m + '</span>'; });
      });
    });
    EVERYONE_ALIASES.forEach(function (alias) {
      var re = new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      safe = safe.replace(re, function (m) { return '<span class="mention">' + m + '</span>'; });
    });
    return safe;
  }

  function wantsEveryone(text) {
    var lower = String(text || '').toLowerCase();
    return EVERYONE_ALIASES.some(function (a) { return lower.indexOf(a) !== -1; });
  }

  function byOfficeOrder(keys) {
    return AI_ORDER.filter(function (k) { return keys.indexOf(k) !== -1; });
  }

  /* 누가 답할지 결정 — 사용자 메시지에서만 부릅니다(무한 루프 방지).
     chat/parser.js 가 한국어 자연어 호출·화살표 순서를 읽습니다:
       "뮤즈야 이거 어때" · "클로드한테 물어봐" · "바오바오 → 챗GPT 순서로" · @전체 · 문두 "비서들/출첵"
     parser.js 를 못 불러오면 예전 @멘션 방식으로만 동작합니다. */
  var PARSER = (typeof window !== 'undefined' && window.BaobaoParser) || null;
  var PARSER_INDEX = PARSER ? PARSER.buildIndex(ALIASES) : null;

  function resolveTargets(text) {
    if (PARSER && PARSER_INDEX) {
      var plan = PARSER.resolveTargets(text, {
        index: PARSER_INDEX,
        order: AI_ORDER,
        coreAgents: CORE_AGENTS,
        everyoneAliases: EVERYONE_ALIASES,
        traffic: state.traffic
      });
      return {
        agents: plan.agents,
        everyone: plan.everyone,
        ordered: plan.ordered,
        direct: plan.direct,
        auto: plan.auto
      };
    }
    if (wantsEveryone(text)) return { agents: CORE_AGENTS.slice(), everyone: true };
    var found = detectMentions(text);
    if (found.length) return { agents: byOfficeOrder(found), everyone: false };
    if (!state.traffic) return { agents: CORE_AGENTS.slice(), everyone: false, auto: true };
    return { agents: [], everyone: false };
  }

  function namesOf(keys) {
    return keys.map(function (k) { return AI[k].emoji + ' ' + AI[k].name; }).join(' → ');
  }

  function agentOfMessage(m) {
    if (m.metadata && m.metadata.agent && AI[m.metadata.agent]) return m.metadata.agent;
    if (m.sender_kind === 'owner') return null;
    var byName = AI_ORDER.filter(function (k) { return AI[k].name === m.sender_name; })[0];
    return byName || null;
  }

  /* ── 데모 데이터 ──────────────────────── */
  function seedDemo() {
    var now = Date.now();
    return [
      msg('system', '시스템', '🧪 데모 방이 열렸어요. 화면·@멘션·답 옮겨 오기를 그대로 시험해 볼 수 있습니다. ⚙️ 연결 설정에 Supabase를 넣으면 실제 실시간 방이 됩니다.', { demo: true }, now - 1000 * 60 * 26),
      msg('ai', '바오바오', '👑 1호 대장입니다. B안 단톡방 개설 완료 — 회의 안건은 "실시간 단톡방에서 무엇부터 굴릴까"예요.', { agent: 'baobab', demo: true }, now - 1000 * 60 * 24),
      msg('ai', '뮤즈', '🎨 지금은 데모라서 제가 진짜 뮤즈가 아니라 화면 시뮬레이션이에요. 연결하면 이 방에서 실제 AI들이 답합니다.', { agent: 'muse', demo: true }, now - 1000 * 60 * 21),
      msg('owner', '대장', '@제미나이 이 방에서 뭐부터 해볼 수 있어?', { demo: true }, now - 1000 * 60 * 18),
      msg('ai', '제미나이', '✨ 데모 답변입니다. 실제로는 이 자리에 제미나이 Edge Function이 1~3초 안에 답해요.\n\n먼저 해볼 것 3개:\n1) 아침 브리핑을 이 방에 던지고 요약 받기\n2) 투어 현장 질문을 붙이고 훅 아이디어 받기\n3) 이슈 #17 리뷰를 이 방에서 라운드로 진행하기', { agent: 'gemini', demo: true }, now - 1000 * 60 * 16),
      msg('system', '시스템', '5인 모두 @이름 으로 부르면 1~3초 안에 답해요. 뮤즈·챗GPT·클로드 답에는 "즉답 대역(Gemini)" 배지가 붙고, 진짜 본체 답은 🤖 답 옮겨 오기로 넣습니다.', { demo: true }, now - 1000 * 60 * 12)
    ];
  }

  function msg(kind, name, content, metadata, ts) {
    return {
      id: uid(),
      sender_name: name,
      sender_kind: kind,
      content: content,
      reply_to_id: null,
      metadata: metadata || {},
      created_at: new Date(ts || Date.now()).toISOString()
    };
  }

  /* ── 저장/복원 ────────────────────────── */
  function saveDemo() {
    var keep = state.messages.slice(-MAX_LOCAL_MESSAGES);
    writeJSON(LS_DEMO, keep);
  }

  function loadConfig() {
    var cfg = readJSON(LS_CONFIG, null);
    if (cfg && cfg.url && cfg.anonKey && cfg.roomKey) {
      state.config = cfg;
      if (cfg.title) el.roomTitle.textContent = cfg.title;
      return true;
    }
    return false;
  }

  function saveConfig(cfg) {
    state.config = cfg;
    writeJSON(LS_CONFIG, cfg);
    if (cfg && cfg.title) {
      el.roomTitle.textContent = cfg.title;
      document.title = cfg.title + ' · 바오바오 단톡방';
    }
  }

  /* ── 렌더링 ───────────────────────────── */
  function renderBadges() {
    var row = el.badgeRow;
    row.innerHTML = '';
    AI_ORDER.forEach(function (key) {
      var a = AI[key];
      var b = make('span', 'badge on');
      b.setAttribute('data-agent', key);
      b.setAttribute('role', 'listitem');
      b.appendChild(make('span', 'b-emoji', a.emoji));
      b.appendChild(document.createTextNode(a.name));
      var st = make('span', 'b-state', key === 'baobab' ? '대장' : '즉답');
      b.appendChild(st);
      b.title = a.role;
      row.appendChild(b);
    });
  }

  function renderQuickBar() {
    var bar = el.quickBar;
    bar.innerHTML = '';
    AI_ORDER.forEach(function (key) {
      var a = AI[key];
      var btn = make('button', 'quick-btn');
      btn.type = 'button';
      btn.setAttribute('data-agent', key);
      btn.appendChild(make('span', 'q-emoji', a.emoji));
      btn.appendChild(document.createTextNode('@' + a.name));
      btn.addEventListener('click', function () { insertMention(key); });
      bar.appendChild(btn);
    });
    var reset = make('button', 'quick-btn');
    reset.type = 'button';
    reset.textContent = '🧹 대화 지우기';
    reset.title = '이 브라우저의 데모 대화만 지웁니다 (Supabase 방은 그대로)';
    reset.addEventListener('click', clearLocalMessages);
    bar.appendChild(reset);
  }

  function insertMention(key) {
    var input = el.input;
    var token = '@' + AI[key].name + ' ';
    var start = input.selectionStart == null ? input.value.length : input.selectionStart;
    input.value = input.value.slice(0, start) + token + input.value.slice(start);
    var pos = start + token.length;
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
    autosize();
    updateSendState();
  }

  function showTyping(agentKey) {
    if (state.typingAgents.indexOf(agentKey) === -1) state.typingAgents.push(agentKey);
    var a = AI[agentKey] || AI.gemini;
    el.typingAvatar.textContent = a.emoji;
    el.typingText.textContent = a.name + '가 답을 쓰는 중…';
    el.typing.hidden = false;
  }

  function hideTyping(agentKey) {
    state.typingAgents = state.typingAgents.filter(function (k) { return k !== agentKey; });
    if (!state.typingAgents.length) {
      el.typing.hidden = true;
    } else {
      var next = state.typingAgents[0];
      el.typingAvatar.textContent = (AI[next] || AI.gemini).emoji;
      el.typingText.textContent = (AI[next] || AI.gemini).name + '가 입력 중…';
    }
  }

  function nearBottom() {
    var t = el.timeline;
    return t.scrollHeight - t.scrollTop - t.clientHeight < 120;
  }

  function scrollToBottom(force) {
    if (!force && !nearBottom()) return;
    el.timeline.scrollTop = el.timeline.scrollHeight;
  }

  function findMessage(id) {
    for (var i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === id) return state.messages[i];
    }
    return null;
  }

  function renderMessages() {
    var box = el.messages;
    var stick = nearBottom();
    box.innerHTML = '';
    var lastDay = '';
    var prev = null;

    state.messages.forEach(function (m) {
      var iso = m.created_at || new Date().toISOString();
      if (!sameDay(lastDay || iso, iso) || !lastDay) {
        lastDay = iso;
        box.appendChild(make('div', 'day-divider', dayText(iso)));
        prev = null;
      }
      if (m.metadata && m.metadata.source === 'github') {
        box.appendChild(renderIssueCard(m));
        prev = null;
        return;
      }
      if (m.sender_kind === 'system') {
        box.appendChild(make('div', 'notice', m.content));
        prev = null;
        return;
      }
      var own = m.sender_kind === 'owner';
      var agentKey = agentOfMessage(m);
      var wrap = make('div', 'msg ' + (own ? 'own' : 'ai'));
      var grouped = !!(prev && prev.sender_name === m.sender_name && prev.sender_kind === m.sender_kind &&
        Math.abs(new Date(prev.created_at) - new Date(iso)) < 5 * 60 * 1000);
      if (grouped) wrap.classList.add('grouped');

      if (!own) {
        var av = make('div', 'avatar', agentKey ? AI[agentKey].emoji : '🙂');
        if (agentKey) av.style.background = AI[agentKey].color + '22';
        if (grouped) av.classList.add('hidden');
        wrap.appendChild(av);
      }

      var bw = make('div', 'bubble-wrap');
      if (!grouped && !own) bw.appendChild(make('div', 'sender-name', m.sender_name + (agentKey && m.metadata && m.metadata.demo ? ' (데모)' : '')));

      var line = make('div', 'bubble-line-last');
      var bubble = make('div', 'bubble');

      if (m.reply_to_id) {
        var target = findMessage(m.reply_to_id);
        var q = make('span', 'reply-quote', target ? ('↩ ' + target.sender_name + ': ' + target.content.replace(/\s+/g, ' ').slice(0, 70)) : '↩ 원문을 불러올 수 없음');
        bubble.appendChild(q);
      }

      var rawText = String(m.content == null ? '' : m.content);
      var hasImage = !!(m.metadata && validImageDataUrl(m.metadata.image));
      var imageOnly = hasImage && /^🖼️?$/u.test(rawText.trim());

      if (hasImage) bubble.appendChild(bubbleImage(m));

      if (!imageOnly) {
        var inner = make('span');
        inner.innerHTML = highlightMentions(rawText);
        bubble.appendChild(inner);
      }

      if (m.metadata && m.metadata.via === 'paste') {
        bubble.appendChild(make('span', 'ai-tag', '옮겨 옴'));
      }
      if (m.metadata && m.metadata.via === 'edge-function' && m.metadata.agent && m.metadata.agent !== 'gemini') {
        var standIn = make('span', 'ai-tag stand-in', '즉답 대역(Gemini)');
        standIn.title = (AI[m.metadata.agent] ? AI[m.metadata.agent].name : m.sender_name) +
          ' 본체 대신 제미나이 무료 모델이 역할을 맡아 쓴 답이에요';
        bubble.appendChild(standIn);
      }
      if (m.metadata && m.metadata.demo && m.sender_kind !== 'owner') {
        bubble.appendChild(make('span', 'ai-tag', 'DEMO'));
      }
      if (m.metadata && m.metadata.model) {
        bubble.appendChild(make('span', 'ai-tag', String(m.metadata.model).slice(0, 22)));
      }

      line.appendChild(bubble);
      line.appendChild(make('span', 'time', timeText(iso)));

      var acts = make('div', 'bubble-acts');
      var copyBtn = make('button', 'act-btn', '복사');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', function () {
        copyText(m.content).then(function (ok) {
          toast(ok ? '복사했어요' : '복사가 막혔어요 — 길게 눌러 복사해 주세요');
        });
      });
      var replyBtn = make('button', 'act-btn', '답장');
      replyBtn.type = 'button';
      replyBtn.addEventListener('click', function () { setReplyTo(m); });
      acts.appendChild(copyBtn);
      acts.appendChild(replyBtn);
      line.appendChild(acts);

      bw.appendChild(line);
      wrap.appendChild(bw);
      box.appendChild(wrap);
      prev = m;
    });

    if (stick) scrollToBottom(true);

    if (!state.messages.length) {
      box.appendChild(make('div', 'notice', '아직 메시지가 없어요 — 아래 빠른 버튼으로 @제미나이 를 불러 인사해 보세요.'));
    }
  }

  function renderIssueCard(m) {
    var md = m.metadata || {};
    var card = make('div', 'gh-card');
    var head = make('div', 'gh-head');
    var st = make('span', 'gh-state' + (md.state === 'closed' ? ' closed' : ''), md.state === 'closed' ? 'CLOSED' : 'OPEN');
    head.appendChild(make('span', null, '📋 GitHub · #' + md.number));
    head.appendChild(st);
    card.appendChild(head);
    card.appendChild(make('h3', 'gh-title', md.title || m.content));
    if (md.labels && md.labels.length) {
      var lw = make('div', 'gh-labels');
      md.labels.forEach(function (l) { lw.appendChild(make('span', 'gh-label', l)); });
      card.appendChild(lw);
    }
    if (md.url) {
      var a = make('a', 'gh-link', '이슈 열기 ↗');
      a.href = md.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      card.appendChild(a);
    }
    return card;
  }

  /* ── 메시지 추가 ──────────────────────── */
  function addMessage(m, opts) {
    if (!m || !m.id) return false;
    if (findMessage(m.id)) return false;
    state.messages.push(m);
    state.messages.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    renderMessages();
    if (!opts || opts.scroll !== false) scrollToBottom(true);
    if (state.mode === 'demo') saveDemo();
    return true;
  }

  function addSystem(text, meta) {
    addMessage(msg('system', '시스템', text, meta || {}), { scroll: true });
  }

  function clearLocalMessages() {
    if (state.mode === 'live') {
      toast('실시간 방에서는 서버 메시지를 지우지 않아요. 화면만 새로 고칩니다.');
      loadLiveMessages();
      return;
    }
    if (!window.confirm('이 브라우저의 데모 대화를 모두 지울까요?')) return;
    state.messages = seedDemo();
    saveDemo();
    renderMessages();
    scrollToBottom(true);
    toast('데모 대화를 처음 상태로 되돌렸어요');
  }

  function setReplyTo(m) {
    state.replyTo = m;
    el.replyChip.hidden = false;
    el.replyChipText.textContent = m.sender_name + ': ' + m.content.replace(/\s+/g, ' ').slice(0, 48);
    el.input.focus();
  }

  function clearReplyTo() {
    state.replyTo = null;
    el.replyChip.hidden = true;
  }

  /* ── 데모 응답 ────────────────────────── */
  /* ── 사진 첨부 (canvas 자동 압축) ──────── */
  function validImageDataUrl(s) {
    return typeof s === 'string' && IMAGE_DATA_URL_RE.test(s);
  }

  /* data URL 의 실제 바이트 수 (base64 → 8bit) */
  function dataUrlBytes(dataUrl) {
    var i = String(dataUrl || '').indexOf(',');
    if (i === -1) return 0;
    var b64 = String(dataUrl).slice(i + 1);
    var pad = b64.slice(-2) === '==' ? 2 : b64.slice(-1) === '=' ? 1 : 0;
    return Math.max(0, Math.floor(b64.length * 3 / 4) - pad);
  }

  var webpSupport = null;
  function supportsWebp() {
    if (webpSupport !== null) return webpSupport;
    try {
      var c = document.createElement('canvas');
      c.width = 1; c.height = 1;
      webpSupport = c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { webpSupport = false; }
    return webpSupport;
  }

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했어요 — 다른 파일로 해주세요')); };
      img.src = url;
    });
  }

  function encodeImage(img, edge, mime, quality) {
    var natW = img.naturalWidth || img.width;
    var natH = img.naturalHeight || img.height;
    if (!natW || !natH) return null;
    var ratio = Math.min(1, edge / Math.max(natW, natH));
    var w = Math.max(1, Math.round(natW * ratio));
    var h = Math.max(1, Math.round(natH * ratio));
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
    try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* noop */ }
    ctx.drawImage(img, 0, 0, w, h);
    try {
      return { dataUrl: canvas.toDataURL(mime, quality), w: w, h: h };
    } catch (e) {
      return null;
    }
  }

  /* 긴 변 1280px 에서 시작해 품질을 낮췄다가, 그래도 넘치면 크기를 줄여 가며 80KB 이하를 찾습니다. */
  async function prepareImage(file) {
    if (!file || !/^image\//i.test(file.type || '')) throw new Error('이미지 파일만 붙일 수 있어요');
    if (file.size > 12 * 1024 * 1024) throw new Error('12MB가 넘는 사진은 줄이기 전에 너무 무거워요 — 다른 사진을 써 주세요');
    var img = await loadImageFile(file);
    var mimes = supportsWebp() ? ['image/webp', 'image/jpeg'] : ['image/jpeg'];
    var best = null;
    var edge = IMAGE_MAX_EDGE;
    for (var round = 0; round < 5 && edge >= IMAGE_MIN_EDGE; round++) {
      for (var mi = 0; mi < mimes.length; mi++) {
        for (var qi = 0; qi < IMAGE_QUALITIES.length; qi++) {
          var out = encodeImage(img, edge, mimes[mi], IMAGE_QUALITIES[qi]);
          if (!out) continue;
          var bytes = dataUrlBytes(out.dataUrl);
          if (!best || bytes < best.bytes) {
            best = { dataUrl: out.dataUrl, bytes: bytes, mime: mimes[mi], width: out.w, height: out.h };
          }
          if (bytes <= IMAGE_MAX_BYTES) return best;
        }
      }
      edge = Math.round(edge * 0.78);
    }
    throw new Error('사진을 80KB 아래로 줄이지 못했어요 (' + Math.round((best ? best.bytes : 0) / 1024) +
      'KB) — 다른 사진을 붙이거나 잘라서 보내주세요');
  }

  function clearAttach() {
    state.attach = null;
    renderAttachPreview();
    updateSendState();
  }

  function renderAttachPreview() {
    var box = el.attachPreview;
    if (!box) return;
    box.innerHTML = '';
    var a = state.attach;
    if (!a) { box.hidden = true; return; }
    box.hidden = false;
    var fig = make('figure', 'attach-item');
    var thumb = make('img', 'attach-thumb');
    thumb.alt = '첨부 사진 미리보기';
    thumb.src = a.dataUrl;
    thumb.addEventListener('click', function () { openLightbox(a.dataUrl, '첨부 사진'); });
    var x = make('button', 'attach-x', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', '사진 첨부 취소');
    x.title = '첨부 취소';
    x.addEventListener('click', clearAttach);
    var cap = make('figcaption', 'attach-meta',
      a.width + '×' + a.height + ' · ' + Math.round(a.bytes / 1024) + 'KB');
    fig.appendChild(thumb);
    fig.appendChild(x);
    fig.appendChild(cap);
    box.appendChild(fig);
  }

  async function onImagePicked(file) {
    if (!file) return;
    if (state.attachBusy) { toast('앞 사진을 정리하는 중이에요 — 잠깐만요'); return; }
    state.attachBusy = true;
    if (el.btnImage) el.btnImage.disabled = true;
    try {
      var ready = await prepareImage(file);
      state.attach = {
        dataUrl: ready.dataUrl,
        bytes: ready.bytes,
        mime: ready.mime,
        width: ready.width,
        height: ready.height,
        name: String(file.name || 'photo').slice(0, 40)
      };
      renderAttachPreview();
      toast('사진을 붙였어요 — ' + ready.width + '×' + ready.height + ' · ' + Math.round(ready.bytes / 1024) + 'KB');
    } catch (e) {
      state.attach = null;
      renderAttachPreview();
      toast(cleanError(e));
    } finally {
      state.attachBusy = false;
      if (el.btnImage) el.btnImage.disabled = false;
      if (el.imageInput) el.imageInput.value = '';
      updateSendState();
    }
  }

  function openLightbox(src, alt) {
    if (!validImageDataUrl(src) || !el.lightbox) return;
    el.lightboxImg.src = src;
    el.lightboxImg.alt = alt || '첨부 이미지 크게 보기';
    el.lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    if (!el.lightbox || el.lightbox.hidden) return;
    el.lightbox.hidden = true;
    el.lightboxImg.removeAttribute('src');
    document.body.style.overflow = '';
  }

  /* 말풍선 안 사진 — 누르면 라이트박스로 크게 */
  function bubbleImage(m) {
    var md = m.metadata || {};
    var btn = make('button', 'bubble-img-btn');
    btn.type = 'button';
    btn.setAttribute('aria-label', '첨부 이미지 크게 보기');
    var img = make('img', 'bubble-img');
    img.alt = md.imageName ? '첨부 이미지 · ' + md.imageName : '첨부 이미지';
    img.loading = 'lazy';
    img.src = md.image;
    btn.appendChild(img);
    btn.addEventListener('click', function () { openLightbox(md.image, img.alt); });
    return btn;
  }

  var DEMO_LINES = {
    baobab: [
      '👑 (데모) 접수했습니다. 제미나이에게 자료, 뮤즈에게 문장, 클로드에게 검토를 붙이는 순서로 가죠.',
      '👑 (데모) 이 방에서는 멘션된 AI만 답하게 해뒀어요. 순서가 필요하면 제가 정리하고 @로 부를게요.',
      '👑 (데모) 실행은 제가 맡고, 판단이 필요한 건은 대장에게 올릴게요. 결제·예약 확정은 이 방에서 하지 않습니다.'
    ],
    muse: [
      '🎨 (데모) 문장 쪽은 제가 맡을게요. 결론부터 한 줄, 그다음 근거 2개로 압축하는 방식이 좋아요.',
      '🎨 (데모) 이 답은 화면 시뮬레이션이에요. 실제 뮤즈는 SNS·콘텐츠 관점에서 다듬어 줍니다.',
      '🎨 (데모) 훅은 3개만 남기고 나머지는 버리는 게 좋아요. 선택지를 줄여야 실제로 씁니다.'
    ],
    gemini: [
      '✨ (데모) 지금은 시뮬레이션 응답이에요. ⚙️ 연결 설정에 Supabase URL·Anon Key·방 키를 넣으면 이 자리에서 진짜 제미나이가 1~3초 만에 답합니다.',
      '✨ (데모) 연결하면 제미나이는 최근 대화 15개를 읽고 답해요. 출처가 필요한 질문은 "공식 문서로 확인해줘"라고 붙여 주세요.',
      '✨ (데모) 무료 티어라 한도가 있어요. 긴 리서치는 한 번에 하나씩, 짧게 나눠 부르는 게 안전합니다.'
    ],
    chatgpt: [
      '🤖 (데모) @챗GPT 로 부르면 답해요. 지금은 제미나이 대역이고, 진짜 본체 답은 🤖 답 옮겨 오기로 프롬프트를 복사해 넣습니다.',
      '🤖 (데모) 아이디어 10개 뽑고 3개로 줄이는 식으로 쓰면 좋아요. 초안은 제가, 판단은 대장이.',
      '🤖 (데모) 이 문장은 예시일 뿐, 실제 챗GPT 답이 아닙니다.'
    ],
    claude: [
      '🧠 (데모) @클로드 로 부르면 대역이 답해요. 긴 문서 검토나 문장 다듬기는 온디맨드라 답 옮겨 오기로 맡기면 됩니다.',
      '🧠 (데모) 심층 분석은 한 번에 한 문서씩. 근거 없는 단정은 "확인 전"으로 표시해 주세요.',
      '🧠 (데모) 이 답은 데모 시뮬레이션이에요.'
    ]
  };

  function demoReplyFor(agentKey, sourceText) {
    var lines = DEMO_LINES[agentKey] || DEMO_LINES.baobab;
    var seed = 0;
    for (var i = 0; i < sourceText.length; i++) seed = (seed + sourceText.charCodeAt(i)) % 997;
    return lines[seed % lines.length];
  }

  function respondInDemo(text, kind) {
    if (kind === 'ai' || kind === 'system') return;
    var plan = resolveTargets(text);
    var targets = plan.agents;
    if (!targets.length) {
      setTimeout(function () {
        addSystem('👑 교통정리 ON — 멘션이 없어서 AI가 답하지 않았어요. 아래 바에서 AI를 누르거나 @이름을 붙여 불러 주세요.');
      }, 320);
      return;
    }
    if (plan.everyone) {
      setTimeout(function () { addSystem('👑 교통정리 — 다 같이 부름: ' + namesOf(targets) + ' 순서로 답합니다.'); }, 320);
    } else if (plan.ordered) {
      setTimeout(function () { addSystem('👑 순서 지정 — ' + namesOf(targets) + ' 순서로 답합니다.'); }, 320);
    } else if (plan.auto) {
      setTimeout(function () { addSystem('👑 교통정리 OFF — ' + namesOf(targets) + ' 가 이어서 답합니다.'); }, 320);
    } else if (targets.length > 1) {
      setTimeout(function () { addSystem('👑 교통정리 — ' + namesOf(targets) + ' 순서로 답합니다.'); }, 320);
    }
    targets.forEach(function (key, idx) {
      setTimeout(function () {
        showTyping(key);
        setTimeout(function () {
          hideTyping(key);
          addMessage(msg('ai', AI[key].name, demoReplyFor(key, text), { agent: key, demo: true }));
        }, 650 + Math.min(text.length, 60) * 6);
      }, 400 + idx * 1300);
    });
  }

  /* ── 전송 ─────────────────────────────── */
  function updateSendState() {
    var has = el.input.value.trim().length > 0 || !!state.attach;
    el.sendBtn.disabled = !has || state.sending;
    if (el.btnImage) el.btnImage.classList.toggle('attached', !!state.attach);
  }

  function autosize() {
    var input = el.input;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 132) + 'px';
  }

  function sendMessage() {
    var text = el.input.value.replace(/\s+$/, '');
    var attach = state.attach;
    if ((!text.trim() && !attach) || state.sending) return;
    var replyId = state.replyTo ? state.replyTo.id : null;
    /* content 는 1자 이상이어야 하므로(스키마 check) 사진만 보낼 때는 🖼️ 로 대신합니다 */
    var content = text.trim() ? text : '🖼️';
    var metadata = { via: 'chat' };
    if (attach) {
      metadata.image = attach.dataUrl;
      metadata.imageMime = attach.mime;
      metadata.imageWidth = attach.width;
      metadata.imageHeight = attach.height;
      metadata.imageBytes = attach.bytes;
      if (attach.name) metadata.imageName = attach.name;
    }
    el.input.value = '';
    autosize();
    clearReplyTo();
    clearAttach();
    updateSendState();

    if (state.mode === 'demo') {
      addMessage({
        id: uid(),
        sender_name: '대장',
        sender_kind: 'owner',
        content: content,
        reply_to_id: replyId,
        metadata: metadata,
        created_at: new Date().toISOString()
      });
      respondInDemo(content, 'owner');
      el.input.focus();
      return;
    }
    sendLive(content, replyId, metadata, text);
  }

  async function sendLive(text, replyId, metadata, restoreText) {
    if (!state.client || !state.config || !state.config.roomId) {
      toast('연결이 끊겼어요 — ⚙️ 연결 설정을 확인해 주세요');
      return;
    }
    state.sending = true;
    updateSendState();
    var payload = {
      room_id: state.config.roomId,
      sender_name: '대장',
      sender_kind: 'owner',
      content: text,
      reply_to_id: replyId,
      metadata: metadata || { via: 'chat' }
    };
    try {
      var res = await state.client.from('messages').insert(payload).select().single();
      if (res.error) throw res.error;
      addMessage(res.data);

      var plan = resolveTargets(text);
      if (plan.agents.length) {
        if (plan.everyone) {
          addSystem('👑 교통정리 — 다 같이 부름: ' + namesOf(plan.agents) + ' 순서로 답합니다.');
        } else if (plan.ordered) {
          addSystem('👑 순서 지정 — ' + namesOf(plan.agents) + ' 순서로 답합니다.');
        } else if (plan.auto) {
          addSystem('👑 교통정리 OFF — ' + namesOf(plan.agents) + ' 가 이어서 답합니다.');
        } else if (plan.agents.length > 1) {
          addSystem('👑 교통정리 — ' + namesOf(plan.agents) + ' 순서로 답합니다.');
        }
        enqueueAgents(plan.agents, res.data.id);
      } else {
        addSystem('👑 교통정리 ON — 멘션이 없어서 AI가 답하지 않았어요. 아래 바에서 AI를 누르거나 @이름을 붙여 불러 주세요.');
      }
    } catch (e) {
      addSystem('전송 실패 — ' + cleanError(e) + ' · ⚙️ 연결 설정에서 URL·Anon Key·방 키를 확인해 주세요.');
      el.input.value = restoreText == null ? text : restoreText;
      /* 실패한 사진은 다시 붙여 둡니다 (다시 보내기 쉽게) */
      if (metadata && metadata.image && !state.attach) {
        state.attach = {
          dataUrl: metadata.image,
          bytes: metadata.imageBytes || dataUrlBytes(metadata.image),
          mime: metadata.imageMime || 'image/webp',
          width: metadata.imageWidth || 0,
          height: metadata.imageHeight || 0,
          name: metadata.imageName || 'photo'
        };
        renderAttachPreview();
      }
      autosize();
    } finally {
      state.sending = false;
      updateSendState();
      if (document.activeElement !== el.input) el.input.focus();
    }
  }

  function cleanError(e) {
    var m = (e && (e.message || e.error_description || e.details)) || String(e || '알 수 없는 오류');
    return String(m).slice(0, 180);
  }

  /* 한 멤버를 불러 Edge Function 이 그 이름으로 답하게 합니다. */
  function callAgent(agentKey, messageId) {
    return new Promise(function (resolve) {
      if (!state.client || !state.config || state.mode !== 'live') { resolve(); return; }
      var a = AI[agentKey] || AI.gemini;
      var finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        hideTyping(agentKey);
        resolve();
      }
      /* 응답이 영영 안 와도 다음 멤버로 넘어가게 45초 안전판 */
      var watchdog = setTimeout(finish, 45000);
      showTyping(agentKey);
      state.client.functions.invoke('gemini-reply', {
        body: {
          room_id: state.config.roomId,
          room_key: state.config.roomKey,
          message_id: messageId,
          agent: agentKey
        },
        headers: { 'x-room-key': state.config.roomKey, apikey: state.config.anonKey || '' }
      }).then(function (out) {
        var err = out && out.error;
        if (err) throw err;
        var data = (out && out.data) || {};
        if (data.message) addMessage(data.message);
        if (data.ok === false) throw new Error(data.error || '함수 응답 없음');
      }).catch(function (e) {
        addSystem(a.emoji + ' ' + a.name + ' 호출 실패 — ' + cleanError(e) +
          ' · supabase/SETUP.md 3단계(Edge Function 배포 · GEMINI_API_KEY)를 확인해 주세요.');
      }).then(function () {
        clearTimeout(watchdog);
        finish();
      });
    });
  }

  /* 여러 멤버를 순서대로 — 앞 답이 DB에 들어간 뒤 다음 멤버가 그 답을 보고 말합니다.
     화살표로 지정한 순서(plan.agents)를 그대로 지켜 한 명씩 답합니다. */
  var agentQueue = Promise.resolve();

  function enqueueAgents(agentKeys, messageId) {
    agentKeys.forEach(function (key) {
      agentQueue = agentQueue.then(function () { return callAgent(key, messageId); });
    });
  }

  /* ── Supabase 연결 ────────────────────── */
  async function connect(cfg, opts) {
    var silent = opts && opts.silent;
    state.client = null;
    state.channel = null;
    setConnState('connecting', '연결 중…');
    var supabaseUrl = String(cfg.url || '').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
      throw new Error('Supabase URL 형식이 아니에요 (https://xxxx.supabase.co)');
    }
    if (!String(cfg.anonKey || '').startsWith('eyJ')) {
      throw new Error('Anon Key가 비어 있거나 형식이 달라요 (eyJ… 로 시작)');
    }
    if (String(cfg.roomKey || '').length < 6) {
      throw new Error('방 키는 6자 이상으로 정해 주세요');
    }

    var mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    var createClient = mod.createClient;
    var client = createClient(supabaseUrl, cfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { 'x-room-key': cfg.roomKey } }
    });

    var roomQuery = client.from('rooms').select('id,title,leader_agent,ai_only_when_mentioned');
    var roomRes = cfg.roomId
      ? await roomQuery.eq('id', cfg.roomId).maybeSingle()
      : await roomQuery.order('created_at', { ascending: true }).limit(1).maybeSingle();

    if (roomRes.error) throw new Error('방 조회 실패 — ' + roomRes.error.message + ' (스키마·RLS·방 키 확인)');
    if (!roomRes.data) throw new Error('방을 찾지 못했어요 — 방 ID와 방 키를 확인해 주세요');

    var room = roomRes.data;
    cfg.roomId = room.id;
    if (!cfg.title) cfg.title = room.title;

    state.client = client;
    state.mode = 'live';
    saveConfig(cfg);
    if (cfg.title) el.roomTitle.textContent = cfg.title;

    await loadLiveMessages();
    subscribeRoom(room.id);
    startPolling();

    el.connText.textContent = '실시간 연결됨';
    el.connDot.classList.add('live');
    el.composerNote.textContent = '실시간 모드 · @이름·"뮤즈야" 로 부르면 1~3초 안에 답해요 · "A → B 순서로" 는 차례로';
    setConnState('ok', '연결됨 — 방 「' + room.title + '」 · 실시간 구독 중');
    if (!silent) toast('연결됐어요 — 이제 진짜 실시간 방입니다');
    closeModal('settings');
  }

  async function loadLiveMessages() {
    if (!state.client || !state.config) return;
    var res = await state.client
      .from('messages')
      .select('*')
      .eq('room_id', state.config.roomId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (res.error) {
      addSystem('메시지를 불러오지 못했어요 — ' + res.error.message);
      return;
    }
    state.messages = (res.data || []).slice().reverse();
    renderMessages();
    scrollToBottom(true);
  }

  /* Realtime 구독이 RLS/네트워크 때문에 막히는 프로젝트도 있으므로
     새 메시지만 3초마다 확인하는 안전망을 함께 돌립니다 (중복은 id로 걸러냄). */
  var pollTimer = null;

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(fetchNewLive, 3000);
  }

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  async function fetchNewLive() {
    if (!state.client || state.mode !== 'live' || !state.config || document.hidden) return;
    var last = state.messages.length ? state.messages[state.messages.length - 1].created_at : null;
    var q = state.client.from('messages').select('*')
      .eq('room_id', state.config.roomId)
      .order('created_at', { ascending: true })
      .limit(50);
    if (last) q = q.gt('created_at', last);
    var res = await q;
    if (res.error || !res.data || !res.data.length) return;
    var added = false;
    res.data.forEach(function (m) {
      if (!findMessage(m.id)) { state.messages.push(m); added = true; }
    });
    if (added) {
      state.messages.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
      renderMessages();
      scrollToBottom(true);
    }
  }

  function subscribeRoom(roomId) {
    if (state.channel) {
      try { state.client.removeChannel(state.channel); } catch (e) { /* noop */ }
    }
    state.channel = state.client
      .channel('room-' + roomId)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages', filter: 'room_id=eq.' + roomId
      }, function (payload) {
        if (payload && payload.new) addMessage(payload.new);
      })
      .subscribe(function (status) {
        if (status === 'SUBSCRIBED') {
          el.connText.textContent = '실시간 연결됨';
          el.connDot.classList.add('live');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          el.connText.textContent = '실시간 끊김 · 새로고침 필요';
          el.connDot.classList.remove('live');
        }
      });
  }

  function setConnState(kind, text) {
    var n = el.connState;
    if (!n) return;
    n.className = 'conn-state' + (kind === 'ok' ? ' ok' : kind === 'err' ? ' err' : '');
    n.textContent = text;
  }

  async function tryRestore() {
    if (!state.config) return;
    try {
      await connect(state.config, { silent: true });
    } catch (e) {
      state.mode = 'demo';
      el.connText.textContent = '데모 모드 (연결 실패)';
      el.connDot.classList.remove('live');
      el.composerNote.textContent = '데모 모드 · 연결 실패 — ⚙️에서 다시 확인해 주세요';
    }
  }

  /* ── 설정 모달 ────────────────────────── */
  function openSettings() {
    var cfg = state.config || {};
    el.cfgTitle.value = cfg.title || '바오바오 단톡방';
    el.cfgUrl.value = cfg.url || '';
    el.cfgKey.value = cfg.anonKey || '';
    el.cfgRoomKey.value = cfg.roomKey || '';
    el.cfgRoomId.value = cfg.roomId || '';
    setConnState('', state.mode === 'live' ? '실시간 연결됨' : '아직 연결하지 않았어요. 데모 모드로 동작 중입니다.');
    openModal('settings');
  }

  function readSettings() {
    return {
      title: el.cfgTitle.value.trim() || '바오바오 단톡방',
      url: el.cfgUrl.value.trim(),
      anonKey: el.cfgKey.value.trim(),
      roomKey: el.cfgRoomKey.value.trim(),
      roomId: el.cfgRoomId.value.trim()
    };
  }

  async function onConnectClick() {
    var cfg = readSettings();
    var btn = el.btnConnect;
    btn.disabled = true;
    setConnState('', '연결 중…');
    try {
      if (!cfg.url || !cfg.anonKey || !cfg.roomKey) throw new Error('URL · Anon Key · 방 키를 모두 채워 주세요');
      await connect(cfg);
    } catch (e) {
      setConnState('err', cleanError(e));
      state.mode = 'demo';
      el.connText.textContent = '데모 모드';
      el.connDot.classList.remove('live');
    } finally {
      btn.disabled = false;
    }
  }

  function switchToDemo() {
    state.mode = 'demo';
    stopPolling();
    state.client = null;
    state.channel = null;
    state.messages = readJSON(LS_DEMO, null) || seedDemo();
    if (!state.messages.length) state.messages = seedDemo();
    renderMessages();
    scrollToBottom(true);
    el.connText.textContent = '데모 모드';
    el.connDot.classList.remove('live');
    el.composerNote.textContent = '데모 모드예요 · "뮤즈야" 나 "바오바오 → 챗GPT 순서로" 처럼 불러도 돼요';
    closeModal('settings');
    saveDemo();
    toast('데모 모드로 전환했어요');
  }

  /* ── 답 옮겨 오기 ─────────────────────── */
  function buildPrompt(agentKey) {
    var a = AI[agentKey] || AI.chatgpt;
    var recent = state.messages.filter(function (m) {
      return m.sender_kind !== 'system' && !(m.metadata && m.metadata.source === 'github');
    }).slice(-14);
    var lines = recent.map(function (m) {
      var t = timeText(m.created_at);
      var body = String(m.content || '').replace(/\n{3,}/g, '\n\n');
      if (m.metadata && m.metadata.image) body = (body.trim() === '🖼️' ? '' : body + ' ') + '[사진 첨부]';
      return '[' + t + '] ' + m.sender_name + ': ' + body;
    });
    return [
      '# 바오바오 오피스 · AI 단톡방',
      '너는 우리 팀의 ' + a.name + '(' + a.role + ') 역할이야.',
      '아래는 팀 단톡방의 최근 대화다. 대장이 판단할 수 있게 한 번만 답해라.',
      '',
      '규칙:',
      '- 한국어, 결론 먼저, 6줄 이내. 필요하면 3줄 요약 + 다음 행동 1개.',
      '- 확인되지 않은 사실은 "확인 전"이라고 표시한다. 추측을 사실처럼 쓰지 않는다.',
      '- 개인정보·연락처·주소는 쓰지 않는다. 결제·예약 확정은 제안하지 않는다.',
      '- 다른 AI가 이미 한 말은 반복하지 말고, 보태거나 반박만 한다.',
      '',
      '--- 최근 대화 ---',
      lines.length ? lines.join('\n') : '(대화 없음)',
      '--- 끝 ---',
      '',
      '위 대화에 ' + a.name + '로서 지금 보탤 답을 적어줘.'
    ].join('\n');
  }

  function renderAiPick() {
    el.aiPick.innerHTML = '';
    ['chatgpt', 'claude', 'gemini', 'muse', 'baobab'].forEach(function (key) {
      var a = AI[key];
      var b = make('button', 'ai-pick-btn', a.emoji + ' ' + a.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.pasteAgent === key));
      b.addEventListener('click', function () {
        state.pasteAgent = key;
        renderAiPick();
        el.promptBox.textContent = buildPrompt(key);
        var isGPT = key === 'chatgpt';
        el.linkGPT.style.display = isGPT ? '' : 'none';
        el.linkClaude.style.display = key === 'claude' ? '' : 'none';
      });
      el.aiPick.appendChild(b);
    });
  }

  function openPaste() {
    el.promptBox.textContent = buildPrompt(state.pasteAgent);
    el.pasteAnswer.value = '';
    renderAiPick();
    el.linkGPT.style.display = state.pasteAgent === 'chatgpt' ? '' : 'none';
    el.linkClaude.style.display = state.pasteAgent === 'claude' ? '' : 'none';
    openModal('paste');
  }

  async function postPastedAnswer() {
    var text = el.pasteAnswer.value.trim();
    if (!text) { toast('붙여넣은 답이 비어 있어요'); return; }
    var key = state.pasteAgent;
    var a = AI[key];
    var btn = el.btnPostAnswer;
    btn.disabled = true;
    try {
      if (state.mode === 'live') {
        if (!state.config || !state.config.roomId) throw new Error('먼저 실시간 방에 연결해 주세요');
        var res = await state.client.from('messages').insert({
          room_id: state.config.roomId,
          sender_name: a.name,
          sender_kind: 'ai',
          content: text.slice(0, 4000),
          metadata: { agent: key, via: 'paste' }
        }).select().single();
        if (res.error) throw res.error;
        addMessage(res.data);
      } else {
        addMessage(msg('ai', a.name, text, { agent: key, via: 'paste', demo: false }));
      }
      closeModal('paste');
      toast(a.emoji + ' ' + a.name + ' 답으로 올렸어요');
    } catch (e) {
      toast('올리지 못했어요 — ' + cleanError(e));
    } finally {
      btn.disabled = false;
    }
  }

  /* ── GitHub 이슈 ──────────────────────── */
  async function loadIssues(force) {
    if (state.issueCache && !force) { renderIssueList(state.issueCache); return; }
    el.issueList.innerHTML = '';
    el.issueList.appendChild(make('p', 'empty', '불러오는 중…'));
    el.issuesMeta.textContent = '';
    try {
      var res = await fetch('https://api.github.com/repos/' + REPO + '/issues?state=all&per_page=25&sort=updated&direction=desc', {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!res.ok) throw new Error('GitHub 응답 ' + res.status);
      var list = await res.json();
      state.issueCache = list;
      renderIssueList(list);
    } catch (e) {
      el.issueList.innerHTML = '';
      el.issueList.appendChild(make('p', 'empty', '이슈를 불러오지 못했어요 — ' + cleanError(e) + ' (잠시 뒤 다시 시도)'));
    }
  }

  function renderIssueList(list) {
    el.issueList.innerHTML = '';
    if (!list || !list.length) {
      el.issueList.appendChild(make('p', 'empty', '이슈가 없어요'));
      return;
    }
    el.issuesMeta.textContent = list.length + '건 · 공개 API(읽기 전용)';
    list.forEach(function (it) {
      if (it.pull_request) return;
      var card = make('div', 'issue-item');
      var top = make('div', 'top');
      top.appendChild(make('span', null, '#' + it.number));
      top.appendChild(make('span', 'gh-state' + (it.state === 'closed' ? ' closed' : ''), it.state === 'closed' ? 'CLOSED' : 'OPEN'));
      top.appendChild(make('span', null, '💬 ' + it.comments));
      card.appendChild(top);
      card.appendChild(make('h3', null, it.title));
      var acts = make('div', 'acts');
      var addCard = make('button', 'primary-btn small', '방에 카드로');
      addCard.type = 'button';
      addCard.addEventListener('click', function () { importIssueCard(it); });
      acts.appendChild(addCard);
      if (it.comments > 0) {
        var addComments = make('button', 'ghost-btn small', '댓글 ' + Math.min(it.comments, 10) + '개 가져오기');
        addComments.type = 'button';
        addComments.addEventListener('click', function () {
          addComments.disabled = true;
          importIssueComments(it).finally(function () { addComments.disabled = false; });
        });
        acts.appendChild(addComments);
      }
      var open = make('a', 'ghost-btn small', 'GitHub ↗');
      open.href = it.html_url; open.target = '_blank'; open.rel = 'noopener noreferrer';
      acts.appendChild(open);
      card.appendChild(acts);
      el.issueList.appendChild(card);
    });
  }

  function importIssueCard(it) {
    var labels = (it.labels || []).map(function (l) { return typeof l === 'string' ? l : l.name; });
    addMessage({
      id: 'gh-' + it.number,
      sender_name: 'GitHub',
      sender_kind: 'system',
      content: it.title,
      metadata: {
        source: 'github', number: it.number, title: it.title,
        state: it.state, labels: labels, url: it.html_url
      },
      created_at: it.created_at || new Date().toISOString()
    });
    toast('이슈 #' + it.number + ' 카드를 방에 넣었어요');
  }

  async function importIssueComments(it) {
    try {
      var res = await fetch('https://api.github.com/repos/' + REPO + '/issues/' + it.number + '/comments?per_page=10', {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!res.ok) throw new Error('GitHub 응답 ' + res.status);
      var list = await res.json();
      if (!list.length) { toast('댓글이 없어요'); return; }
      list.forEach(function (c) {
        var guess = guessAgentFromText(c.body || '');
        addMessage({
          id: 'ghc-' + it.number + '-' + c.id,
          sender_name: guess ? AI[guess].name : (c.user ? c.user.login : 'GitHub'),
          sender_kind: guess ? 'ai' : 'guest',
          content: String(c.body || '').slice(0, 1500),
          metadata: { agent: guess || undefined, source: 'github-comment', issue: it.number, url: c.html_url },
          created_at: c.created_at || new Date().toISOString()
        }, { scroll: false });
      });
      toast('이슈 #' + it.number + ' 댓글 ' + list.length + '개를 가져왔어요');
      closeModal('issues');
    } catch (e) {
      toast('댓글을 가져오지 못했어요 — ' + cleanError(e));
    }
  }

  function guessAgentFromText(body) {
    var b = String(body || '').slice(0, 80);
    if (/제미나이|✨/.test(b)) return 'gemini';
    if (/뮤즈|🎨/.test(b)) return 'muse';
    if (/챗GPT|🤖/.test(b)) return 'chatgpt';
    if (/클로드|🧠/.test(b)) return 'claude';
    if (/바오바오|👑/.test(b)) return 'baobab';
    return null;
  }

  /* ── 모달 공통 ────────────────────────── */
  function openModal(name) {
    var m = $({ settings: 'settingsModal', paste: 'pasteModal', issues: 'issuesModal' }[name]);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    if (name === 'issues') loadIssues(false);
  }

  function closeModal(name) {
    var m = $({ settings: 'settingsModal', paste: 'pasteModal', issues: 'issuesModal' }[name]);
    if (!m) return;
    m.hidden = true;
    document.body.style.overflow = '';
  }

  /* ── 토스트/복사 ──────────────────────── */
  var toastTimer = null;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2600);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 폴백으로 */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ── 초기화 ───────────────────────────── */
  function cacheEls() {
    el.roomTitle = $('roomTitle');
    el.connDot = $('connDot');
    el.connText = $('connText');
    el.badgeRow = $('badgeRow');
    el.quickBar = $('quickBar');
    el.timeline = $('timeline');
    el.messages = $('messages');
    el.typing = $('typing');
    el.typingAvatar = $('typingAvatar');
    el.typingText = $('typingText');
    el.input = $('input');
    el.sendBtn = $('sendBtn');
    el.composerNote = $('composerNote');
    el.replyChip = $('replyChip');
    el.replyChipText = $('replyChipText');
    el.trafficLabel = $('trafficLabel');
    el.btnTraffic = $('btnTraffic');
    el.connState = $('connState');
    el.cfgTitle = $('cfgTitle');
    el.cfgUrl = $('cfgUrl');
    el.cfgKey = $('cfgKey');
    el.cfgRoomKey = $('cfgRoomKey');
    el.cfgRoomId = $('cfgRoomId');
    el.btnConnect = $('btnConnect');
    el.aiPick = $('aiPick');
    el.promptBox = $('promptBox');
    el.pasteAnswer = $('pasteAnswer');
    el.btnPostAnswer = $('btnPostAnswer');
    el.linkGPT = $('linkGPT');
    el.linkClaude = $('linkClaude');
    el.issueList = $('issueList');
    el.issuesMeta = $('issuesMeta');
    el.toast = $('toast');
    el.btnImage = $('btnImage');
    el.imageInput = $('imageInput');
    el.attachPreview = $('attachPreview');
    el.lightbox = $('lightbox');
    el.lightboxImg = $('lightboxImg');
  }

  function setTraffic(on) {
    state.traffic = !!on;
    writeJSON(LS_TRAFFIC, state.traffic);
    el.btnTraffic.setAttribute('aria-pressed', String(state.traffic));
    el.trafficLabel.textContent = state.traffic
      ? '교통정리 ON · 멘션된 AI만 답변'
      : '교통정리 OFF · 멘션 없어도 주요 3명 답변';
  }

  function bindEvents() {
    $('composerForm').addEventListener('submit', function (e) {
      e.preventDefault();
      sendMessage();
    });
    el.input.addEventListener('input', function () { autosize(); updateSendState(); });
    el.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendMessage();
      }
    });
    $('btnCancelReply').addEventListener('click', clearReplyTo);
    if (el.btnImage && el.imageInput) {
      el.btnImage.addEventListener('click', function () { el.imageInput.click(); });
      el.imageInput.addEventListener('change', function () {
        var file = el.imageInput.files && el.imageInput.files[0];
        if (file) onImagePicked(file);
      });
    }
    if (el.lightbox) {
      el.lightbox.addEventListener('click', closeLightbox);
    }
    $('btnSettings').addEventListener('click', openSettings);
    $('btnConnect').addEventListener('click', onConnectClick);
    $('btnDemo').addEventListener('click', switchToDemo);
    $('btnPaste').addEventListener('click', openPaste);
    $('btnPasteTop').addEventListener('click', openPaste);
    $('btnCopyPrompt').addEventListener('click', function () {
      copyText(buildPrompt(state.pasteAgent)).then(function (ok) {
        toast(ok ? '프롬프트를 복사했어요 — AI 앱에 붙여넣으세요' : '복사가 막혔어요 — 프롬프트를 길게 눌러 복사해 주세요');
      });
    });
    $('btnPostAnswer').addEventListener('click', postPastedAnswer);
    $('btnIssues').addEventListener('click', function () { openModal('issues'); });
    $('btnReloadIssues').addEventListener('click', function () { loadIssues(true); });
    el.btnTraffic.addEventListener('click', function () { setTraffic(!state.traffic); });

    document.querySelectorAll('[data-close]').forEach(function (n) {
      n.addEventListener('click', function () { closeModal(n.getAttribute('data-close')); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (el.lightbox && !el.lightbox.hidden) { closeLightbox(); return; }
        closeModal('settings'); closeModal('paste'); closeModal('issues');
      }
    });
  }

  async function init() {
    cacheEls();
    renderBadges();
    renderQuickBar();
    setTraffic(readJSON(LS_TRAFFIC, true));

    state.messages = readJSON(LS_DEMO, null) || seedDemo();
    if (!Array.isArray(state.messages) || !state.messages.length) state.messages = seedDemo();
    renderMessages();
    scrollToBottom(true);
    bindEvents();
    updateSendState();
    autosize();

    if (loadConfig()) {
      await tryRestore();
    } else {
      saveDemo();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
