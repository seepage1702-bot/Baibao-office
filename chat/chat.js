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
  /* @전체·교통정리 OFF 때 이어서 답하는 멤버 — 5인 전원 (1분 호출 한도 12회 안쪽) */
  var CORE_AGENTS = ['baobab', 'muse', 'gemini', 'chatgpt', 'claude'];

  var ALIASES = [
    ['baobab', ['@바오바오', '@baobabao', '@baobab', '@1호']],
    ['muse', ['@뮤즈', '@muse']],
    ['gemini', ['@제미나이', '@gemini']],
    ['chatgpt', ['@챗gpt', '@chatgpt', '@gpt', '@챗지피티']],
    ['claude', ['@클로드', '@claude']]
  ];

  /* 다 같이 부르는 말 — 5인 전원이 순서대로 답합니다 (@all 은 @ALL 도 같이 잡힙니다) */
  var EVERYONE_ALIASES = ['@전체', '@다들', '@모두', '@전원', '@all'];

  var REPO = 'seepage1702-bot/Baibao-office';
  var LS_CONFIG = 'baibao.chat.config.v1';
  var LS_DEMO = 'baibao.chat.demo.v1';
  var LS_TRAFFIC = 'baibao.chat.traffic.v1';
  var LS_TIKI = 'baibao.chat.tikitaka.v1';

  /* ── 자율 티키타카 ─────────────────────
     대장이 한마디 던지면 AI들이 앞사람 말에 반응하며 최대 8턴까지 스스로 이어 말합니다.
     마지막 턴은 바오바오가 "자, 그럼 여기까지 정리하면~"으로 묶고 끝납니다.
     턴 사이 간격은 무료 RPM 한도(gemini-reply 는 분당 16회)를 피하려고 2.5초입니다. */
  var TK_MAX_TURNS = 8;
  var TK_GAP_LIVE = 2500;
  var TK_GAP_DEMO = 1300;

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
    tikitaka: true,          // 🔥 자율 티키타카 (기본 ON)
    client: null,
    channel: null,
    user: null,
    sending: false,
    typingAgents: [],
    pasteAgent: 'chatgpt',
    attach: null,            // { dataUrl, bytes, mime, width, height, name }
    attachBusy: false,
    lastRenderedDay: '',
    issueCache: null,
    issueDraft: null           // { msgs, title, body, labels, assignee, truncated }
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
      /* ⚙️에서 「데모 모드로 사용」을 누른 설정은 자동 연결하지 않습니다
         (값은 남겨 둬서 ⚙️를 열면 그대로 채워 있습니다) */
      return !cfg.demo;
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

  /* ── 설정 코드 · 홈 화면 URL ──────────────
     Supabase anon 키·방 키는 공개 저장소에 절대 넣지 않습니다.
     사용자가 ⚙️에 넣은 값을 이 기기 localStorage에만 두고,
     다른 기기·홈 화면(PWA)으로 옮길 때만 base64url 1줄로 주고받습니다.
     iOS는 사파리와 홈 화면 앱의 localStorage가 분리되어 있어 이 경로가 필요합니다. */
  var CFG_CODE_PREFIX = 'bao1:';

  function b64EncodeUtf8(str) {
    var s = String(str);
    if (typeof TextEncoder === 'undefined') {
      try { return btoa(unescape(encodeURIComponent(s))); } catch (e) { return btoa(s); }
    }
    var bytes = new TextEncoder().encode(s);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64DecodeUtf8(b64) {
    var s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
    while (s.length % 4) s += '=';
    if (typeof TextDecoder === 'undefined') {
      try { return decodeURIComponent(escape(atob(s))); } catch (e) { return atob(s); }
    }
    var bin = atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeConfigCode(cfg) {
    var payload = JSON.stringify({
      t: (cfg && cfg.title) || '바오바오 단톡방',
      u: (cfg && cfg.url) || '',
      k: (cfg && cfg.anonKey) || '',
      r: (cfg && cfg.roomKey) || '',
      id: (cfg && cfg.roomId) || ''
    });
    return CFG_CODE_PREFIX + b64EncodeUtf8(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function validateConfigDraft(cfg) {
    var url = String((cfg && cfg.url) || '').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
      return 'Supabase URL 형식이 아니에요 (https://xxxx.supabase.co)';
    }
    if (!String((cfg && cfg.anonKey) || '').startsWith('eyJ')) {
      return 'Anon Key가 비어 있거나 형식이 달라요 (eyJ… 로 시작)';
    }
    if (String((cfg && cfg.roomKey) || '').length < 6) {
      return '방 키는 6자 이상으로 정해 주세요';
    }
    return '';
  }

  /* 1줄 코드(bao1:…), 표준 base64, JSON, #cfg= URL 무엇이든 받습니다 */
  function decodeConfigCode(text) {
    var s = String(text == null ? '' : text).trim();
    if (!s) throw new Error('설정 코드가 비어 있어요');
    var m = s.match(/cfg=([^&\s]+)/);
    if (m) s = m[1];
    try { s = decodeURIComponent(s); } catch (e) { /* 그대로 진행 */ }
    if (s.indexOf(CFG_CODE_PREFIX) === 0) s = s.slice(CFG_CODE_PREFIX.length);
    var obj;
    if (s.charAt(0) === '{') {
      try { obj = JSON.parse(s); } catch (e) { throw new Error('JSON 설정 코드 형식이 달라요'); }
    } else {
      var decoded;
      try { decoded = b64DecodeUtf8(s); } catch (e) { throw new Error('설정 코드를 해독하지 못했어요 — 통째로 복사했는지 확인해 주세요'); }
      try { obj = JSON.parse(decoded); } catch (e) { throw new Error('설정 코드 안의 JSON이 깨졌어요 — 다시 복사해 주세요'); }
    }
    if (!obj || typeof obj !== 'object') throw new Error('형식이 달라요');
    var cfg = {
      title: String(obj.t || obj.title || '').slice(0, 60),
      url: String(obj.u || obj.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(obj.k || obj.anonKey || '').trim(),
      roomKey: String(obj.r || obj.roomKey || '').trim(),
      roomId: String(obj.id || obj.roomId || '').trim()
    };
    var problem = validateConfigDraft(cfg);
    if (problem) throw new Error(problem);
    return cfg;
  }

  /* 페이지 로드 시 #cfg=… 를 읽어 localStorage에 넣고, 주소창 해시는 바로 지웁니다 */
  function consumeHashConfig() {
    var raw = String((typeof location !== 'undefined' && location.hash) || '');
    if (raw.indexOf('cfg=') === -1) return false;
    var cleanUrl = location.pathname + location.search;
    function clearHash() {
      try { history.replaceState(null, '', cleanUrl); } catch (e) { /* noop */ }
    }
    var m = raw.match(/cfg=([^&]+)/);
    if (!m) { clearHash(); return false; }
    try {
      var cfg = decodeConfigCode(m[1]);
      saveConfig(cfg);
      clearHash();
      setConnState('ok', '홈 화면 URL의 설정을 불러왔어요 — 방 「' + (cfg.title || '바오바오 단톡방') + '」로 연결합니다');
      toast('홈 화면 설정을 불러왔어요 — 같은 방으로 연결해요');
      return true;
    } catch (e) {
      clearHash();
      setConnState('err', '홈 화면 URL의 설정을 읽지 못했어요 — ' + cleanError(e) +
        ' · ⚙️에서 «설정 코드 붙여넣기»로 다시 넣어 주세요');
      toast('홈 화면 URL 설정을 읽지 못해 해시를 지웠어요');
      return false;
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

    var pin = make('button', 'quick-btn quick-pin');
    pin.type = 'button';
    pin.textContent = '📌 이슈로 넘기기';
    pin.title = '최근 대화를 회의 요약으로 정리해 Baibao-office 이슈로 넘깁니다';
    pin.addEventListener('click', openIssueModal);
    bar.appendChild(pin);

    /* 📢 @ALL — 5인 전원 호출 칩 (이슈로 넘기기와 @바오바오 사이) */
    var all = make('button', 'quick-btn quick-all');
    all.type = 'button';
    all.setAttribute('data-mention', '@ALL');
    all.textContent = '📢 @ALL';
    all.title = '5인 전원(바오바오·뮤즈·제미나이·챗GPT·클로드)을 부릅니다';
    all.addEventListener('click', function () { insertMentionText('@ALL'); });
    bar.appendChild(all);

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
    insertMentionText('@' + AI[key].name);
  }

  /* 입력창 커서 자리에 호출어를 넣고 바로 이어 쓸 수 있게 띄어쓰기까지 */
  function insertMentionText(word) {
    var input = el.input;
    var token = word + ' ';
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

  /* ── 자율 티키타카 실행기 ─────────────────
     한 번에 한 흐름만 돕니다. 새 메시지 · ⏹️ 멈추기 · 토글 OFF 는 token 을 올려
     진행 중인 큐를 즉시 버립니다(이미 올라간 메시지는 그대로 남습니다). */
  var tk = { token: 0, timer: null, running: false, turns: 0, total: 0 };

  function beginTk(total) {
    if (tk.timer) { clearTimeout(tk.timer); tk.timer = null; }
    tk.token++;
    tk.running = true;
    tk.turns = 0;
    tk.total = total;
    renderTkButtons();
    return tk.token;
  }

  function stopTikitaka(opts) {
    var wasRunning = tk.running;
    var turns = tk.turns;
    tk.token++;
    if (tk.timer) { clearTimeout(tk.timer); tk.timer = null; }
    tk.running = false;
    tk.turns = 0;
    /* 멈출 때 입력 중 표시가 남지 않게 정리 */
    state.typingAgents = [];
    if (el.typing) el.typing.hidden = true;
    renderTkButtons();
    if (wasRunning && opts && opts.notice) {
      addSystem(String(opts.notice).replace('{n}', String(turns)));
    }
    return wasRunning;
  }

  function finishTk(ticket) {
    if (ticket !== tk.token) return;
    tk.running = false;
    tk.turns = 0;
    renderTkButtons();
  }

  function tkGap(ms) {
    return new Promise(function (resolve) {
      tk.timer = setTimeout(function () { tk.timer = null; resolve(); }, ms);
    });
  }

  /* 다음에 말 걸 멤버 — 오피스 순서로 한 칸씩 돌립니다 */
  function nextInRing(fromKey) {
    var i = AI_ORDER.indexOf(fromKey);
    for (var n = 1; n <= AI_ORDER.length; n++) {
      var k = AI_ORDER[(i + n) % AI_ORDER.length];
      if (k && k !== fromKey) return k;
    }
    return AI_ORDER[0];
  }

  function renderTkButtons() {
    if (!el.btnTikitaka) return;
    el.btnTikitaka.setAttribute('aria-pressed', String(!!state.tikitaka));
    if (el.tikitakaLabel) {
      el.tikitakaLabel.textContent = state.tikitaka ? '자율 티키타카 ON' : '자율 티키타카 OFF';
    }
    if (!el.btnTkStop) return;
    el.btnTkStop.hidden = !tk.running;
    if (tk.running) {
      el.btnTkStop.textContent = '⏹️ 멈추기 · ' + tk.turns + '/' + tk.total;
    }
  }

  function setTikitaka(on, opts) {
    var next = !!on;
    var changed = state.tikitaka !== next;
    state.tikitaka = next;
    writeJSON(LS_TIKI, state.tikitaka);
    if (!state.tikitaka && tk.running) {
      stopTikitaka({ notice: '⏹️ 자율 티키타카를 껐어요 — 이어가던 대화도 여기서 멈췄어요 ({n}턴 진행)' });
    }
    renderTkButtons();
    if (changed && !(opts && opts.silent)) {
      toast(state.tikitaka
        ? '자율 티키타카 ON — 최대 ' + TK_MAX_TURNS + '턴까지 AI끼리 이어서 말해요'
        : '자율 티키타카 OFF — 부른 AI만 답하고 끝나요');
    }
  }

  /* 답변 본문에서 다음에 말 걸 멤버를 짚습니다 (서버 next_agent 가 없을 때의 폴백) */
  function guessNextAgent(text, selfKey) {
    if (PARSER && typeof PARSER.nextAgentHint === 'function' && PARSER_INDEX) {
      try {
        return PARSER.nextAgentHint(text, { index: PARSER_INDEX, order: AI_ORDER, self: selfKey });
      } catch (e) { /* noop */ }
    }
    return null;
  }

  /* 한 번의 대화 흐름 — 대장 메시지 1건에 대한 답 전체(시드 + 자율 이어가기).
     demo 면 화면 시뮬레이션으로, live 면 Edge Function 으로 한 명씩 답합니다. */
  async function runChain(seedKeys, messageId, topic) {
    var demo = state.mode === 'demo';
    var queue = (seedKeys || []).slice();
    var max = state.tikitaka ? TK_MAX_TURNS : Math.max(queue.length, 1);
    var ticket = beginTk(max);
    var last = null;

    for (var turn = 0; turn < max; turn++) {
      if (ticket !== tk.token) return;
      var key = queue.shift();
      var autonomous = false;
      if (!key) {
        if (!state.tikitaka || !last) break;
        key = nextInRing(last);
        autonomous = true;
      }
      /* 마지막 턴은 바오바오가 "자, 그럼 여기까지 정리하면~"으로 묶고 끝냅니다 */
      var wrap = state.tikitaka && turn === max - 1;
      if (wrap) key = 'baobab';

      tk.turns = turn + 1;
      renderTkButtons();

      var hint = null;
      if (demo) {
        await demoSpeak(key, topic, {
          wrap: wrap,
          next: queue[0] || (wrap ? null : nextInRing(key))
        }, ticket);
        if (ticket !== tk.token) return;
      } else {
        var out = await callAgent(key, messageId, { wrap: wrap, autonomous: autonomous });
        if (ticket !== tk.token) return;
        if (!out || out.failed) break;
        hint = out.next_agent || null;
      }

      last = key;
      if (wrap) break;

      /* 다음 턴 준비 — 서버 힌트가 있으면 그 사람을, 없으면 오피스 순서로 */
      if (hint && AI[hint] && hint !== key) queue = [hint];
      if (!state.tikitaka && !queue.length) break;

      await tkGap(demo ? TK_GAP_DEMO : TK_GAP_LIVE);
      if (ticket !== tk.token) return;
    }
    finishTk(ticket);
  }

  function demoSpeak(key, topic, opts, ticket) {
    showTyping(key);
    return tkGap(560 + Math.min(String(topic || '').length, 40) * 7).then(function () {
      hideTyping(key);
      if (ticket !== tk.token) return;
      addMessage(msg('ai', AI[key].name, demoLine(key, opts), { agent: key, demo: true }));
    });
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
    if (tk.running) stopTikitaka();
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

  /* ── 데모 대사 ──────────────────────────
     딱딱한 '(데모) 이 문장은 예시일 뿐' 대신, 진짜 단톡방처럼 앞사람 말에 반응하고
     다음 사람을 이름으로 부르는 구어체 대사로 바꿨습니다. */
  var DEMO_REACT = {
    baobab: [
      '오케이, 방향은 나쁘지 않은데 순서를 좀 잡자. 지금은 말이 여러 갈래로 새는 느낌이야.',
      '어 그건 맞는데, 지금 단계에서 정할 건 하나뿐이야. 나머지는 뒤로 미루자.',
      '잠깐만, 그 부분은 좀 걸리는데? 확인 전인 걸 확정처럼 말하면 나중에 발등 찍혀.',
      '좋아, 그럼 실행은 내가 잡을게. 대장한테 올릴 건 결제·예약 같은 건 빼고 정리하자.'
    ],
    muse: [
      '오 그거 괜찮다. 근데 말이 좀 딱딱해서 사람이 안 읽을 것 같아.',
      '어, 그건 맞는데 첫 문장이 약해. 스크롤 멈추게 하려면 한 줄이 더 세야 해.',
      '잠깐만, 이건 설명이 아니라 그냥 나열이야. 장면 하나만 넣어보자.',
      '이건 문장보다 순서 문제 같아. 첫 줄에서 잡아끌고 두 번째에서 이유를 주자.'
    ],
    gemini: [
      '어 그건 맞는데, 숫자로 확인되는 건 아직 몇 개 없어. 공식 쪽부터 보는 게 빨라.',
      '잠깐만, 그거 출처가 기억인지 자료인지 구분이 안 돼. 나는 확인 전으로 표시해둘게.',
      '오 좋아, 그럼 내가 찾을 수 있는 데까지 훑어볼게. 없는 건 없다고 말할게.',
      '기간이랑 조건이 빠져 있어서 지금은 비교가 안 돼. 그 두 개만 맞추면 정리가 돼.'
    ],
    chatgpt: [
      '어, 정리해보면 지금 얘기가 두 갈래야. 하나는 지금 할 것, 하나는 나중에 볼 것.',
      '그건 맞는데 기준이 없어서 비교가 안 돼. 뭘로 좋은지부터 정하자.',
      '오케이, 그럼 장단점은 내가 말로 짧게 줄여볼게. 표는 안 쓸게.',
      '둘 다 맞는 말인데 같이 하면 힘이 빠져. 순서를 정하는 게 낫겠어.'
    ],
    claude: [
      '잠깐만, 그 부분은 좀 걸리는데? 전제가 확인 안 된 상태에서 결론이 먼저 나왔어.',
      '어 그건 맞는데, 반대 경우를 안 봤어. 잘못되면 어디서 터지는지부터 보자.',
      '그렇게 가면 처음엔 좋아 보여도 뒤에서 발목 잡혀. 지금 하나만 짚고 넘어가자.',
      '나는 반대야. 지금 정하면 되돌리기 어려운 쪽이라 조금 더 확인하고 가는 게 나아.'
    ]
  };

  /* 다음 사람을 이름으로 부르는 말 — 이름을 부르면 그 사람이 이어서 답합니다 */
  var DEMO_HANDOFF = {
    baobab: [
      '바오바오, 이거 지금 정할 문제야 미룰 문제야?',
      '바오바오한테 최종 판단을 맡기는 게 낫겠다.',
      '바오바오, 여기서 한 번만 더 짚어줄래?'
    ],
    muse: [
      '뮤즈야, 이걸 한 줄로 바꾸면 어떻게 돼?',
      '뮤즈야, 훅 하나만 던져봐.',
      '뮤즈한테 문장을 맡기면 좀 살 것 같은데?'
    ],
    gemini: [
      '제미나이, 이거 공식 자료로 확인되는 부분 있어?',
      '제미나이한테 출처를 한 번 확인해보자.',
      '제미나이, 숫자로 잡히는 것만 짚어줄래?'
    ],
    chatgpt: [
      '챗GPT, 장단점만 두 줄로 정리해줄래?',
      '챗GPT한테 두 갈래로 갈라달라고 하자.',
      '챗GPT, 할 것과 미룰 것만 나눠줘.'
    ],
    claude: [
      '클로드야, 이 부분 허점 없나 한번 봐줄래?',
      '클로드한테 반대 논리 한 번 받아보자.',
      '클로드야, 이거 그대로 가면 어디서 터져?'
    ]
  };

  var DEMO_WRAP = [
    '자, 그럼 여기까지 정리하면 — 지금 바로 할 건 하나고, 나머지는 확인되면 다시 보는 걸로. 나머지 둘은 다음에 이어서 보자.',
    '자, 그럼 여기까지 정리하면 — 결론은 하나로 모였어. 확인 전인 것만 체크해두고 오늘은 여기서 묶을게.'
  ];

  /* 바로 앞에 쓴 대사를 또 쓰지 않게 기억해 둡니다 (같은 말 반복 방지) */
  var demoLastLine = {};
  var demoLastHandoff = {};

  function pickLine(pool, lastIdx) {
    var idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    return { line: pool[idx], idx: idx };
  }

  function demoLine(agentKey, opts) {
    var o = opts || {};
    if (o.wrap) return DEMO_WRAP[Math.floor(Math.random() * DEMO_WRAP.length)];

    var pool = DEMO_REACT[agentKey] || DEMO_REACT.baobab;
    var reacted = pickLine(pool, demoLastLine[agentKey]);
    demoLastLine[agentKey] = reacted.idx;

    var to = o.next && AI[o.next] && o.next !== agentKey ? o.next : null;
    if (!to) return reacted.line;

    var handPool = DEMO_HANDOFF[to] || [];
    if (!handPool.length) return reacted.line;
    var hand = pickLine(handPool, demoLastHandoff[to]);
    demoLastHandoff[to] = hand.idx;
    return reacted.line + ' ' + hand.line;
  }

  function respondInDemo(text, kind) {
    if (kind === 'ai' || kind === 'system') return;
    var plan = resolveTargets(text);
    var targets = plan.agents;
    if (!targets.length) {
      /* 🔥 자율 티키타카가 켜져 있으면 멘션 없이 던진 주제도 바오바오가 받고 시작합니다 */
      if (state.tikitaka) {
        setTimeout(function () {
          addSystem('🔥 자율 티키타카 — 멘션이 없어서 바오바오가 먼저 받고, 알아서 이어갑니다.');
        }, 320);
        setTimeout(function () {
          runChain(['baobab'], null, text).catch(function () { finishTk(tk.token); });
        }, 340);
        return;
      }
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
    runChain(targets, null, text).catch(function () { finishTk(tk.token); });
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
    /* 새 메시지가 오면 진행 중인 자율 티키타카는 즉시 중단됩니다 */
    if (tk.running) {
      stopTikitaka({ notice: '⏹️ 새 메시지가 와서 이전 티키타카를 멈췄어요 ({n}턴 진행)' });
    }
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
        runChain(plan.agents, res.data.id, text).catch(function () { finishTk(tk.token); });
      } else if (state.tikitaka) {
        /* 🔥 자율 티키타카 — 멘션 없이 던진 주제도 바오바오가 받고 이어갑니다 */
        addSystem('🔥 자율 티키타카 — 멘션이 없어서 바오바오가 먼저 받고, 알아서 이어갑니다.');
        runChain(['baobab'], res.data.id, text).catch(function () { finishTk(tk.token); });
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

  /* 한 멤버를 불러 Edge Function 이 그 이름으로 답하게 합니다.
     돌려주는 값: { next_agent, failed } — next_agent 는 자율 티키타카가 이어 말할 사람. */
  function callAgent(agentKey, messageId, opts) {
    var turnOpts = opts || {};
    return new Promise(function (resolve) {
      if (!state.client || !state.config || state.mode !== 'live') { resolve(null); return; }
      var a = AI[agentKey] || AI.gemini;
      var finished = false;
      var result = { next_agent: null, failed: false };
      function finish() {
        if (finished) return;
        finished = true;
        hideTyping(agentKey);
        resolve(result);
      }
      /* 응답이 영영 안 와도 다음 멤버로 넘어가게 45초 안전판 */
      var watchdog = setTimeout(function () { result.failed = true; finish(); }, 45000);
      showTyping(agentKey);
      state.client.functions.invoke('gemini-reply', {
        body: {
          room_id: state.config.roomId,
          room_key: state.config.roomKey,
          message_id: messageId,
          agent: agentKey,
          autonomous: !!turnOpts.autonomous,
          wrap: !!turnOpts.wrap
        },
        headers: { 'x-room-key': state.config.roomKey, apikey: state.config.anonKey || '' }
      }).then(function (out) {
        var err = out && out.error;
        if (err) throw err;
        var data = (out && out.data) || {};
        if (data.message) addMessage(data.message);
        if (data.ok === false) throw new Error(data.error || '함수 응답 없음');
        result.next_agent = data.next_agent || null;
        /* 서버 힌트가 없으면 본문에서 이름 부른 곳을 짚어 이어갑니다 */
        if (!result.next_agent && data.message && data.message.content) {
          result.next_agent = guessNextAgent(data.message.content, agentKey);
        }
      }).catch(function (e) {
        result.failed = true;
        addSystem(a.emoji + ' ' + a.name + ' 호출 실패 — ' + cleanError(e) +
          ' · supabase/SETUP.md 3단계(Edge Function 배포 · GEMINI_API_KEY)를 확인해 주세요.');
      }).then(function () {
        clearTimeout(watchdog);
        finish();
      });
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
    el.composerNote.textContent = '실시간 모드 · @이름·"뮤즈야" 로 부르면 1~3초 안에 답해요 · 🔥 티키타카면 최대 8턴 이어져요';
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
    el.cfgCode.value = '';
    if (el.cfgUrlBox) el.cfgUrlBox.hidden = true;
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

  /* ⚙️ → 📋 현재 설정 코드 복사 */
  function copyCfgCode() {
    var cfg = readSettings();
    var problem = validateConfigDraft(cfg);
    if (problem) {
      setConnState('err', '설정 코드를 만들 수 없어요 — ' + problem);
      return;
    }
    var code = encodeConfigCode(cfg);
    copyText(code).then(function (ok) {
      if (ok) {
        setConnState('ok', '설정 코드를 복사했어요 (' + code.length + '자) — 홈 화면 앱에서 ⚙️ → 설정 코드 붙여넣기에 넣으세요');
        toast('설정 코드를 복사했어요');
      } else {
        el.cfgCode.value = code;
        setConnState('err', '복사가 막혔어요 — 입력칸에 코드를 넣어 뒀으니 길게 눌러 복사해 주세요');
      }
    });
  }

  /* ⚙️ → 📥 설정 코드 붙여넣기 (1줄 코드·JSON·#cfg= URL 모두) */
  function importCfgCode() {
    try {
      var cfg = decodeConfigCode(el.cfgCode.value);
      el.cfgTitle.value = cfg.title || el.cfgTitle.value || '바오바오 단톡방';
      el.cfgUrl.value = cfg.url;
      el.cfgKey.value = cfg.anonKey;
      el.cfgRoomKey.value = cfg.roomKey;
      el.cfgRoomId.value = cfg.roomId;
      el.cfgCode.value = '';
      setConnState('ok', '설정 코드를 4칸에 채웠어요 — 「연결하고 방 열기」를 누르면 저장하고 바로 연결합니다');
      toast('설정 코드를 적용했어요 — 연결하고 방 열기를 눌러 주세요');
    } catch (e) {
      setConnState('err', '설정 코드를 읽지 못했어요 — ' + cleanError(e));
    }
  }

  /* ⚙️ → 📲 홈 화면용 내 방 URL 적용 (#cfg=…, 해시는 서버로 전송되지 않음) */
  function applyHomeUrl() {
    var cfg = readSettings();
    var problem = validateConfigDraft(cfg);
    if (problem) {
      setConnState('err', '홈 화면 URL을 만들 수 없어요 — ' + problem);
      return;
    }
    saveConfig(cfg);
    var code = encodeConfigCode(cfg);
    location.hash = 'cfg=' + code;
    var url = location.href;
    el.cfgUrlText.textContent = url;
    el.cfgUrlBox.hidden = false;
    setConnState('ok', '홈 화면용 URL을 적용했어요 — 사파리 공유 → 홈 화면에 추가를 누르세요');
    copyText(url).then(function (ok) {
      toast(ok ? '홈 화면용 URL을 복사했어요 — 공유 → 홈 화면에 추가' : '홈 화면용 URL이 생겼어요 — 아래 상자에서 길게 눌러 복사하세요');
    });
  }

  function copyCfgUrl() {
    var url = (el.cfgUrlText && el.cfgUrlText.textContent) || location.href;
    copyText(url).then(function (ok) {
      toast(ok ? '홈 화면용 URL을 복사했어요' : '복사가 막혔어요 — 주소창에서 직접 복사해 주세요');
    });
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
    /* 다음에 열 때 자동 연결을 시도하지 않도록 표시만 남깁니다 (입력값은 보존) */
    if (state.config) {
      state.config.demo = true;
      writeJSON(LS_CONFIG, state.config);
    }
    state.messages = readJSON(LS_DEMO, null) || seedDemo();
    if (!state.messages.length) state.messages = seedDemo();
    renderMessages();
    scrollToBottom(true);
    el.connText.textContent = '데모 모드';
    el.connDot.classList.remove('live');
    el.composerNote.textContent = '데모 모드예요 · 주제를 던지면 🔥 자율 티키타카로 AI끼리 이어서 말해요 (최대 8턴)';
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
      '- 진짜 사람이 카톡 단톡방에서 말하듯 친근한 해요체로 2~4문장. 번호 나열·마크다운 제목·표는 쓰지 않는다.',
      '- "좋은 질문입니다", "요약하자면", "결론부터 말씀드리면" 같은 AI 보고체는 쓰지 않는다.',
      '- 앞사람 말에 먼저 반응하고, 이어 말할 사람이 있으면 이름을 부른다. 예: "클로드야, 이거 허점 없나 봐줄래?"',
      '- 확인되지 않은 사실은 "확인 전"이라고 표시한다. 추측을 사실처럼 쓰지 않는다.',
      '- 개인정보·연락처·주소는 쓰지 않는다. 결제·예약 확정은 제안하지 않는다.',
      '- 다른 AI가 이미 한 말은 반복하지 말고, 보태거나 반박만 한다.',
      '',
      '--- 최근 대화 ---',
      lines.length ? lines.join('\n') : '(대화 없음)',
      '--- 끝 ---',
      '',
      '위 대화에 ' + a.name + '로서 지금 보탤 말을 해줘.',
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

  /* ── 📌 이슈로 넘기기 ───────────────────
     최근 대화(최대 15건)를 회의 요약 템플릿 + 로그 + approved 라벨 요청으로 묶어
     ① GitHub 새 이슈 링크 ② 바오바오에게 보낼 지시문 으로 바로 넘깁니다.
     데모/실시간 모드 모두 state.messages 만 읽으므로 동일하게 동작합니다. */
  var ISSUE_URL_MAX = 4000;       // GitHub issues/new URL 실사용 한도
  var ISSUE_LOG_LIMIT = 15;       // 본문에 넣을 최근 대화 수
  var ISSUE_LINE_MAX = 320;       // 로그 한 줄 최대 길이
  var ISSUE_ASSIGNEE_LABEL = {
    '': '미지정 (대장이 정리)',
    baobab: '👑 바오바오',
    muse: '🎨 뮤즈',
    gemini: '✨ 제미나이',
    chatgpt: '🤖 챗GPT',
    claude: '🧠 클로드'
  };

  function issueAssigneeLabel(key) {
    return ISSUE_ASSIGNEE_LABEL[key] || ISSUE_ASSIGNEE_LABEL[''];
  }

  /* 이슈 본문에 넣을 대화 — 시스템 안내·GitHub 카드는 빼고 텍스트만 */
  function issueLogMessages() {
    return state.messages.filter(function (m) {
      if (!m) return false;
      if (m.sender_kind === 'system') return false;
      if (m.metadata && (m.metadata.source === 'github' || m.metadata.source === 'github-comment')) return false;
      return true;
    }).slice(-ISSUE_LOG_LIMIT);
  }

  /* 이미지 data URL(base64) 은 통째로 걑어내고 표시만 남깁니다 */
  function cleanForIssue(text) {
    var s = String(text == null ? '' : text);
    s = s.replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[사진]');
    s = s.replace(/[A-Za-z0-9+/=]{300,}/g, '[생략]');
    if (/^🖼️?$/u.test(s.trim())) return '[사진 첨부]';
    return s.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }

  function oneLine(text, max) {
    var s = cleanForIssue(text).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }

  function issueStamp() {
    var d = new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function issueTitleFrom(msgs) {
    var owners = msgs.filter(function (m) { return m.sender_kind === 'owner'; });
    var src = owners.length ? owners[owners.length - 1] : msgs[msgs.length - 1];
    var head = src ? oneLine(src.content, 60) : '';
    if (!head) head = '회의 정리 — ' + issueStamp().slice(0, 10);
    return ('[단톡방] ' + head).slice(0, 100);
  }

  function buildIssueBody(msgs, title, assigneeKey, labelsText) {
    var room = el.roomTitle.textContent || '바오바오 단톡방';
    var mode = state.mode === 'live' ? '실시간(Supabase)' : '데모';
    var owners = msgs.filter(function (m) { return m.sender_kind === 'owner'; });
    var ais = msgs.filter(function (m) { return m.sender_kind !== 'owner'; });
    var labels = labelsText || 'approved';
    var who = issueAssigneeLabel(assigneeKey);

    var agenda = owners.length ? oneLine(owners[owners.length - 1].content, 180) : '';
    if (!agenda) agenda = '(대화에서 안건을 찾지 못했어요 — 여기에 직접 적어 주세요)';

    var points = ais.slice(-3).map(function (m) {
      return '- **' + m.sender_name + '**: ' + oneLine(m.content, 150);
    });

    var log = msgs.map(function (m) {
      var body = cleanForIssue(m.content).replace(/\s*\n+\s*/g, ' / ');
      if (body.length > ISSUE_LINE_MAX) body = body.slice(0, ISSUE_LINE_MAX) + '…';
      return '- [' + timeText(m.created_at) + '] ' + m.sender_name + ': ' + (body || '(내용 없음)');
    });

    var lines = [
      '## ' + (title || '단톡방 회의 정리'),
      '',
      '- 방: ' + room + ' · 모드: ' + mode,
      '- 넘긴 시각: ' + issueStamp(),
      '- 최근 대화: ' + msgs.length + '건 (시스템 안내·사진 데이터 제외)',
      '',
      '### 1. 안건',
      agenda,
      '',
      '### 2. 논의 · 결론',
      points.length ? points.join('\n') : '- (정리 필요)',
      '',
      '### 3. 다음 행동',
      '- [ ] ' + (assigneeKey ? who : '(담당 미정)') + ' — 아래 결론 확인하고 첫 행동부터 진행',
      '- [ ] 결과·이슈 링크를 단톡방에 남기기',
      '',
      '### 4. 최근 대화 로그 (' + msgs.length + '건)',
      log.length ? log.join('\n') : '- (대화 없음)',
      '',
      '---',
      '- 요청 라벨: `' + labels + '`',
      '- 다음 담당자: ' + who,
      '- 단톡방 📌 이슈로 넘기기에서 자동 정리 (개인정보·API 키 미포함)'
    ];
    return lines.join('\n');
  }

  /* URL 이 4,000자를 넘으면 본문을 줄 단위로 잘라 넣고, 전체 본문은 클립보드로 보냅니다 */
  function cutIssueBody(body, maxChars) {
    if (maxChars >= body.length) return body;
    var s = body.slice(0, Math.max(0, maxChars));
    var nl = s.lastIndexOf('\n');
    if (nl > 80) s = s.slice(0, nl);
    return s.replace(/\s+$/, '');
  }

  function buildIssueUrl(title, body, labels) {
    var base = 'https://github.com/' + REPO + '/issues/new';
    var query = '?title=' + encodeURIComponent(title || '단톡방 회의 정리') +
      '&labels=' + encodeURIComponent(labels || 'approved');
    var full = base + query + '&body=' + encodeURIComponent(body || '');
    if (full.length <= ISSUE_URL_MAX) {
      return { url: full, truncated: false, length: full.length };
    }
    var note = '\n\n… (URL 4,000자 제한으로 본문이 여기서 잘렸습니다 — 전체 본문은 클립보드에 복사해 두었으니 GitHub 본문 칸에 붙여넣어 주세요)';
    var room = ISSUE_URL_MAX - (base + query + '&body=').length;
    var lo = 0, hi = body.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      var candidate = cutIssueBody(body, mid) + note;
      if (encodeURIComponent(candidate).length <= room) lo = mid; else hi = mid - 1;
    }
    var trimmed = cutIssueBody(body, lo) + note;
    var url = base + query + '&body=' + encodeURIComponent(trimmed);
    return { url: url, truncated: true, length: url.length };
  }

  function currentIssueLabels() {
    return (el.issueLabels.value || '').trim() || 'approved';
  }

  /* 제목·본문·라벨이 바뀔 때마다 링크와 길이 안내를 다시 계산합니다 */
  function refreshIssuePreview() {
    if (!el.issueBody) return;
    var title = el.issueTitleInput.value.trim();
    var body = el.issueBody.value;
    var labels = currentIssueLabels();
    var info = buildIssueUrl(title, body, labels);
    el.btnOpenNewIssue.href = info.url;
    if (state.issueDraft) {
      state.issueDraft.title = title;
      state.issueDraft.body = body;
      state.issueDraft.labels = labels;
      state.issueDraft.truncated = info.truncated;
      state.issueDraft.url = info.url;
    }
    el.issueCount.textContent = '제목 ' + title.length + '자 · 본문 ' + body.length.toLocaleString() +
      '자 · 최근 대화 ' + (state.issueDraft ? state.issueDraft.msgs.length : 0) + '건';
    if (info.truncated) {
      if (el.issueCutTag) el.issueCutTag.hidden = false;
      el.issueUrlNote.className = 'hint small warn';
      el.issueUrlNote.textContent = '⚠️ 본문이 길어 링크 본문은 자동으로 잘립니다 (URL ' +
        info.length.toLocaleString() + '자 / 한도 ' + ISSUE_URL_MAX.toLocaleString() +
        '자). 링크를 누르면 전체 본문을 클립보드에 복사해 두니 GitHub 본문 칸에 붙여넣으세요.';
    } else {
      if (el.issueCutTag) el.issueCutTag.hidden = true;
      el.issueUrlNote.className = 'hint small';
      el.issueUrlNote.textContent = '링크 ' + info.length.toLocaleString() + '자 / 한도 ' +
        ISSUE_URL_MAX.toLocaleString() + '자 — 그대로 열면 제목·본문·라벨(' + labels + ')이 채워집니다.';
    }
    return info;
  }

  /* 담당자·라벨은 본문 안 고정 줄을 그대로 바꿔 씁니다 (직접 고친 본문도 살림) */
  function patchIssueBodyMeta() {
    var body = el.issueBody.value;
    var who = issueAssigneeLabel(el.issueAssignee.value);
    var actionWho = el.issueAssignee.value ? who : '(담당 미정)';
    body = body.replace(/^- 요청 라벨: .*$/m, '- 요청 라벨: `' + currentIssueLabels() + '`');
    body = body.replace(/^- 다음 담당자: .*$/m, '- 다음 담당자: ' + who);
    body = body.replace(/^- \[ \] (?:\uff08?담당 미정\uff09?|[^-+].*?) — 아래 결론 확인하고 첫 행동부터 진행$/m,
      '- [ ] ' + actionWho + ' — 아래 결론 확인하고 첫 행동부터 진행');
    el.issueBody.value = body;
    refreshIssuePreview();
  }

  function buildIssueBrief() {
    var title = el.issueTitleInput.value.trim() || '단톡방 회의 정리';
    var labels = currentIssueLabels();
    var who = issueAssigneeLabel(el.issueAssignee.value);
    return [
      '[오피스 이슈 등록 요청]',
      'repo: ' + REPO,
      'title: ' + title,
      'labels: ' + labels,
      '다음 담당자: ' + who,
      '',
      '아래 본문으로 ' + REPO + ' 에 이슈를 새로 만들고 labels(' + labels + ')를 붙여 줘.',
      '등록 끝나면 이슈 번호·링크를 알려 주고, "다음 행동" 첫 항목부터 실행해 줘.',
      '',
      '--- 본문 시작 ---',
      el.issueBody.value,
      '--- 본문 끝 ---'
    ].join('\n');
  }

  function openIssueModal() {
    var msgs = issueLogMessages();
    var assignee = el.issueAssignee.value || '';
    var title = issueTitleFrom(msgs);
    var labels = 'approved';
    el.issueTitleInput.value = title;
    el.issueAssignee.value = assignee;
    el.issueLabels.value = labels;
    el.issueBody.value = buildIssueBody(msgs, title, assignee, labels);
    state.issueDraft = { msgs: msgs, title: title, body: el.issueBody.value, labels: labels, assignee: assignee };
    var info = refreshIssuePreview();
    openModal('issue');
    if (info && info.truncated) {
      /* 잘린 링크로 열어도 본문을 잃지 않게 모달을 연 김에 전체 본문을 복사해 둡니다 */
      copyText(el.issueBody.value).then(function (ok) {
        toast(ok
          ? '본문이 길어 링크 본문은 잘립니다 — 전체 본문을 클립보드에 복사해 뒀어요'
          : '본문이 길어 링크 본문은 잘립니다 — 📋 본문 복사로 먼저 복사해 주세요');
      });
    }
  }

  function copyIssueBody() {
    copyText(el.issueBody.value).then(function (ok) {
      toast(ok ? '이슈 본문을 복사했어요 — GitHub 본문 칸에 붙여넣으세요'
        : '복사가 막혔어요 — 본문 칸을 길게 눌러 복사해 주세요');
    });
  }

  function copyIssueBrief() {
    copyText(buildIssueBrief()).then(function (ok) {
      toast(ok ? '바오바오에게 보낼 지시문을 복사했어요 — 채팅창에 붙여넣으면 이슈로 등록해요'
        : '복사가 막혔어요 — 지시문을 다시 시도해 주세요');
    });
  }

  function copyIssueUrl() {
    var info = refreshIssuePreview();
    copyText(info.url).then(function (ok) {
      toast(ok ? (info.truncated ? 'URL을 복사했어요 (본문은 잘림 안내 포함)' : 'URL을 복사했어요 — 브라우저에 붙여넣으세요')
        : '복사가 막혔어요 — 링크를 길게 눌러 복사해 주세요');
    });
  }

  /* 잘린 링크를 눌렀을 때 — 전체 본문을 먼저 클립보드에 넣고 새 탭으로 엽니다 */
  function onOpenNewIssue(e) {
    var info = refreshIssuePreview();
    if (!info.truncated) return;
    copyText(el.issueBody.value).then(function (ok) {
      toast(ok ? '전체 본문을 복사했어요 — GitHub 본문 칸에 붙여넣으세요'
        : '본문이 길어 링크 본문은 잘립니다 — 📋 본문 복사로 먼저 복사해 주세요');
    });
    /* 기본 동작(새 탭 열기)은 그대로 둡니다. e 를 받기만 하고 막지 않음 */
    void e;
  }

  /* ── 모달 공통 ────────────────────────── */
  function openModal(name) {
    var m = $({ settings: 'settingsModal', paste: 'pasteModal', issues: 'issuesModal', issue: 'issueModal' }[name]);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = 'hidden';
    if (name === 'issues') loadIssues(false);
  }

  function closeModal(name) {
    var m = $({ settings: 'settingsModal', paste: 'pasteModal', issues: 'issuesModal', issue: 'issueModal' }[name]);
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
    el.cfgCode = $('cfgCode');
    el.cfgUrlBox = $('cfgUrlBox');
    el.cfgUrlText = $('cfgUrlText');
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
    el.btnToIssue = $('btnToIssue');
    el.issueTitleInput = $('issueTitleInput');
    el.issueAssignee = $('issueAssignee');
    el.issueLabels = $('issueLabels');
    el.issueBody = $('issueBody');
    el.issueCount = $('issueCount');
    el.issueUrlNote = $('issueUrlNote');
    el.btnOpenNewIssue = $('btnOpenNewIssue');
    el.issueCutTag = $('issueCutTag');
    el.btnImage = $('btnImage');
    el.imageInput = $('imageInput');
    el.attachPreview = $('attachPreview');
    el.lightbox = $('lightbox');
    el.lightboxImg = $('lightboxImg');
    el.btnTikitaka = $('btnTikitaka');
    el.tikitakaLabel = $('tikitakaLabel');
    el.btnTkStop = $('btnTkStop');
  }

  function setTraffic(on) {
    state.traffic = !!on;
    writeJSON(LS_TRAFFIC, state.traffic);
    el.btnTraffic.setAttribute('aria-pressed', String(state.traffic));
    el.trafficLabel.textContent = state.traffic
      ? '교통정리 ON · 멘션된 AI만 답변'
      : '교통정리 OFF · 멘션 없어도 5인 전원 답변';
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
    $('btnCopyCfgCode').addEventListener('click', copyCfgCode);
    $('btnImportCfgCode').addEventListener('click', importCfgCode);
    $('btnApplyHomeUrl').addEventListener('click', applyHomeUrl);
    $('btnCopyCfgUrl').addEventListener('click', copyCfgUrl);
    el.cfgCode.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); importCfgCode(); }
    });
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
    el.btnToIssue.addEventListener('click', openIssueModal);
    el.issueTitleInput.addEventListener('input', refreshIssuePreview);
    el.issueLabels.addEventListener('input', patchIssueBodyMeta);
    el.issueAssignee.addEventListener('change', patchIssueBodyMeta);
    el.issueBody.addEventListener('input', refreshIssuePreview);
    el.btnOpenNewIssue.addEventListener('click', onOpenNewIssue);
    $('btnCopyIssueBody').addEventListener('click', copyIssueBody);
    $('btnCopyIssueBrief').addEventListener('click', copyIssueBrief);
    $('btnCopyIssueUrl').addEventListener('click', copyIssueUrl);
    $('btnReloadIssues').addEventListener('click', function () { loadIssues(true); });
    el.btnTraffic.addEventListener('click', function () { setTraffic(!state.traffic); });
    if (el.btnTikitaka) {
      el.btnTikitaka.addEventListener('click', function () { setTikitaka(!state.tikitaka); });
    }
    if (el.btnTkStop) {
      el.btnTkStop.addEventListener('click', function () {
        var wasRunning = stopTikitaka({ notice: '⏹️ 자율 티키타카를 멈췄어요 ({n}턴 진행)' });
        if (!wasRunning) toast('지금 이어지는 대화가 없어요');
      });
    }

    document.querySelectorAll('[data-close]').forEach(function (n) {
      n.addEventListener('click', function () { closeModal(n.getAttribute('data-close')); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (el.lightbox && !el.lightbox.hidden) { closeLightbox(); return; }
        closeModal('settings'); closeModal('paste'); closeModal('issues'); closeModal('issue');
      }
    });
  }

  async function init() {
    cacheEls();
    consumeHashConfig();
    renderBadges();
    renderQuickBar();
    setTraffic(readJSON(LS_TRAFFIC, true));
    setTikitaka(readJSON(LS_TIKI, true), { silent: true });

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
