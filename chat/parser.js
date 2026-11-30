/* 바오바오 실시간 AI 단톡방 · 호출 파서 (한국어 자연어 + 화살표 순서)
 * ─────────────────────────────────────────────────────────────
 * 브라우저(chat.js)와 Node/Deno 단위 테스트(tests/chat-parser.test.mjs)가 같이 씁니다.
 *
 * 읽는 것
 *   1) @멘션            @뮤즈 · @챗GPT · @클로드 …            (기존 동작 100% 유지)
 *   2) 문두 호칭 + 조사  "뮤즈야 이거 어때?" "클로드한테 물어봐" "챗GPT에게 정리해달라 해"
 *   3) 화살표 순서      "바오바오 → 챗GPT → 제미나이 순서로 말해"  (-> · ⇒ · , 도 사슬)
 *   4) 전체 호출        @전체 @다들 @모두 @전원 @all(@ALL) · 문두 "비서들" "출첵" "전체/다들/모두/전원"
 *                       → 5인 전원(바오바오·뮤즈·제미나이·챗GPT·클로드)이 오피스 순서로 답합니다
 *   5) 본문 호출        "그거 클로드한테 물어보자" (이름 + 조사가 붙은 경우만)
 *
 * 안 부르는 것 (오탐 방지)
 *   앞 호칭이 있으면 본문의 다른 이름은 '언급'으로 보고 부르지 않습니다.
 *     "바오바오, 아까 뮤즈 답 좀 요약해줘"  → 바오바오만
 *     "바오바오, 뮤즈 답 비교해봐"          → 바오바오만
 *     "바오바오, 제미나이랑 같이 봐봐"      → 바오바오 + 제미나이 (조사가 붙은 진짜 호칭)
 *   조사가 안 붙은 맨이름("뮤즈 답", "클로드가 말한")은 본문에서 부르지 않습니다.
 *
 * 참고: tti9494/arsen-mailbox `src/questions.ts` 의 routeQuestion 패턴
 *       (앞 호칭이 절을 소유한다 · 화살표는 순서 지정 · 짧은 전체 호출은 문두에서만).
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.BaobaoParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* chat.js 가 자기 ALIASES·AI_ORDER 를 넘기면 그쪽이 우선합니다. 아래는 기본값/테스트용. */
  var DEFAULT_ALIASES = [
    ['baobab', ['@바오바오', '@baobabao', '@baobab', '@1호']],
    ['muse', ['@뮤즈', '@muse']],
    ['gemini', ['@제미나이', '@gemini']],
    ['chatgpt', ['@챗gpt', '@chatgpt', '@gpt', '@챗지피티']],
    ['claude', ['@클로드', '@claude']]
  ];
  var DEFAULT_ORDER = ['baobab', 'muse', 'gemini', 'chatgpt', 'claude'];
  /* 전체 호출·교통정리 OFF 때 이어서 답하는 멤버 — 5인 전원 */
  var DEFAULT_CORE = ['baobab', 'muse', 'gemini', 'chatgpt', 'claude'];
  var DEFAULT_EVERYONE_ALIASES = ['@전체', '@다들', '@모두', '@전원', '@all'];

  /* @ 없이 문두에서만 인정하는 전체 호출 */
  var BARE_ALL = ['전체', '다들', '모두', '전원'];
  /* @ 없이 문두 한 단어로만 인정하는 짧은 전체 호출 */
  var SHORT_ALL = ['비서들', '출첵'];

  /* 앞 호칭에 붙으면 '같이 부르는' 조사 — 쉼표 뒤에 와도 호칭으로 읽습니다 */
  var GROUP_PARTICLES = ['이랑', '하고', '와', '과', '랑'];

  /* 이름 뒤에 붙어 '호출'로 읽는 조사 (문두·사슬) — '도'는 회상("뮤즈도 그랬어")이 잦아 제외 */
  var ADDRESS_PARTICLE = '(?:님(?:에게|한테|께)?|에게|한테|께|야|아|이랑|하고|와|과|랑)';
  /* 본문에서도 호출로 읽는 조사 — '뮤즈도 그랬어' 같은 회상은 부르지 않도록 '도'는 뺍니다 */
  var CALL_PARTICLE = '(?:님(?:에게|한테|께)?|에게|한테|께|야|아|이랑|하고|와|과|랑)';

  var SEPARATOR = /^\s*(→|->|⇒|[,，])\s*/u;
  var ARROW = /→|->|⇒/;
  var BOUNDARY_END = '(?![\\p{L}\\p{N}_])';
  var NEXT_DELIM = /^\s*(?:[,，:：]|→|->|⇒)/u;
  var TRAIL_PUNCT = /^\s*(?:[,，:：.!?。！？~]|$)/u;

  function normalize(s) {
    var v = String(s == null ? '' : s);
    return typeof v.normalize === 'function' ? v.normalize('NFC') : v;
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* 이름·별명 사전 — 라벨(소문자) → 에이전트 키 목록, 긴 라벨이 먼저 오도록 정렬 */
  function buildIndex(aliases) {
    var map = Object.create(null);
    var labels = [];
    (aliases || DEFAULT_ALIASES).forEach(function (pair) {
      var key = pair[0];
      (pair[1] || []).forEach(function (raw) {
        var label = normalize(String(raw).replace(/^@+/, '')).toLowerCase();
        if (!label) return;
        if (!map[label]) { map[label] = []; labels.push(label); }
        if (map[label].indexOf(key) === -1) map[label].push(key);
      });
    });
    labels.sort(function (a, b) { return b.length - a.length || (a < b ? -1 : a > b ? 1 : 0); });
    return { map: map, labels: labels, source: labels.map(escapeRegExp).join('|') };
  }

  function prefixRe(index) {
    if (!index.prefixRe) {
      index.prefixRe = new RegExp('^\\s*@?(' + index.source + ')(' + ADDRESS_PARTICLE + ')?' + BOUNDARY_END, 'iu');
    }
    return index.prefixRe;
  }

  function atRe(index) {
    if (!index.atRe) {
      index.atRe = new RegExp('(?:^|[^\\p{L}\\p{N}_])@(' + index.source + ')(' + ADDRESS_PARTICLE + ')?' + BOUNDARY_END, 'giu');
    }
    return index.atRe;
  }

  function callRe(index) {
    if (!index.callRe) {
      index.callRe = new RegExp('(?:^|[^\\p{L}\\p{N}_])(' + index.source + ')(' + CALL_PARTICLE + ')' + BOUNDARY_END, 'giu');
    }
    return index.callRe;
  }

  function keysOfLabel(index, label) {
    return index.map[normalize(label).toLowerCase()] || [];
  }

  function pushKeys(out, index, label) {
    keysOfLabel(index, label).forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
    return out;
  }

  /* 기존 @멘션과 같은 결과 순서(오피스 순서)로 정렬 — 단 화살표 순서는 그대로 둡니다 */
  function byOrder(keys, order) {
    var seq = order || DEFAULT_ORDER;
    var placed = seq.filter(function (k) { return keys.indexOf(k) !== -1; });
    keys.forEach(function (k) { if (placed.indexOf(k) === -1) placed.push(k); });
    return placed;
  }

  function wantsEveryone(text, aliases) {
    var lower = String(text || '').toLowerCase();
    return (aliases || DEFAULT_EVERYONE_ALIASES).some(function (a) {
      return lower.indexOf(String(a).toLowerCase()) !== -1;
    });
  }

  function bareAllHit(text) {
    var re = new RegExp('^\\s*(' + BARE_ALL.map(escapeRegExp).join('|') + ')(?=$|[\\s,，:：.!?。！？~])', 'u');
    var m = re.exec(text);
    return m ? m[1] : null;
  }

  function shortAllHit(text) {
    var re = new RegExp('^\\s*(' + SHORT_ALL.map(escapeRegExp).join('|') + ')(?=해|$|[\\s,，:：.!?。！？~])', 'u');
    var m = re.exec(text);
    return m ? m[1] : null;
  }

  /* 문두 호칭 하나에서 시작해 화살표·쉼표·'이랑/하고'로 이어지는 사슬을 읽습니다. */
  function readChain(text, index) {
    var first = prefixRe(index).exec(text);
    if (!first) return null;
    var terms = [first[1]];
    var prevParticle = first[2] || '';
    var ordered = false;
    var rest = text.slice(first[0].length);
    var guard = 0;

    while (rest && guard++ < 12) {
      var sep = SEPARATOR.exec(rest);
      var remaining = sep ? rest.slice(sep[0].length) : rest;
      var next = prefixRe(index).exec(remaining);
      if (!next) break;

      var particle = next[2] || '';
      var arrow = !!(sep && ARROW.test(sep[1]));
      var atSign = /^\s*@/.test(remaining);
      /* 앞 이름에 붙은 '이랑/하고/와/과/랑' 이면 다음 이름까지 같이 부르는 사슬입니다 */
      var joins = GROUP_PARTICLES.indexOf(prevParticle) !== -1;
      var following = remaining.slice(next[0].length);

      if (!arrow) {
        /* 띄어쓰기만으로 이어진 맨이름은 사슬이 아닙니다 */
        if (!sep && !atSign && !joins) break;
        /* 쉼표 뒤 맨이름은 '언급'일 수 있음 — 붙은 조사가 있거나 다음이 또 주소일 때만 호칭 */
        if (sep && !atSign && !joins && GROUP_PARTICLES.indexOf(particle) === -1 &&
            following.trim() && !NEXT_DELIM.test(following)) break;
      }

      ordered = ordered || arrow;
      terms.push(next[1]);
      prevParticle = particle;
      rest = following;
    }

    return { terms: terms, ordered: ordered };
  }

  /**
   * @param {string} text 대장이 입력한 문장
   * @param {object} [options] { index, aliases, order, coreAgents, everyoneAliases, traffic }
   * @returns {{agents: string[], everyone: boolean, ordered: boolean, direct: boolean,
   *            auto: boolean, shortAll: boolean, words: string[]}}
   */
  function resolveTargets(text, options) {
    var cfg = options || {};
    var t = normalize(text);
    var index = cfg.index || buildIndex(cfg.aliases);
    var core = (cfg.coreAgents || DEFAULT_CORE).slice();
    var order = cfg.order || DEFAULT_ORDER;
    var traffic = cfg.traffic !== false;
    var plan = {
      agents: [], everyone: false, ordered: false,
      direct: false, auto: false, shortAll: false, words: []
    };

    /* 1) @전체 · @다들 · @모두 · @all — 문장 어디에 있어도 전체 호출 (기존 동작) */
    if (wantsEveryone(t, cfg.everyoneAliases)) {
      plan.agents = core.slice();
      plan.everyone = true;
      plan.direct = true;
      plan.words = ['전체'];
      return plan;
    }

    /* 2) 문두의 '비서들' '출첵' '전체/다들/모두/전원' */
    var short = shortAllHit(t) || bareAllHit(t);
    if (short) {
      plan.agents = core.slice();
      plan.everyone = true;
      plan.direct = true;
      plan.shortAll = true;
      plan.words = [short];
      return plan;
    }

    /* 3) 문두 호칭 + 조사/화살표 사슬 — 앞 호칭이 절을 소유하므로 본문 이름은 부르지 않습니다 */
    var chain = readChain(t, index);
    if (chain && chain.terms.length) {
      var chained = [];
      chain.terms.forEach(function (term) { pushKeys(chained, index, term); });
      if (chained.length) {
        /* 화살표로 순서를 지정했으면 그 순서 그대로, 아니면 오피스 순서 */
        plan.agents = chain.ordered ? chained.slice() : byOrder(chained, order);
        plan.ordered = chain.ordered && chained.length > 1;
        plan.direct = true;
        plan.words = chain.terms.slice();
        return plan;
      }
    }

    /* 4) @멘션 — 문장 어디에 있어도 (기존 동작 그대로) */
    var atFound = [];
    var at = atRe(index);
    var m;
    at.lastIndex = 0;
    while ((m = at.exec(t))) {
      pushKeys(atFound, index, m[1]);
      if (m.index === at.lastIndex) at.lastIndex++;
    }
    if (atFound.length) {
      plan.agents = byOrder(atFound, order);
      plan.direct = true;
      return plan;
    }

    /* 5) 본문 호칭 — 이름에 조사가 붙은 경우만 (뮤즈야 / 클로드한테 / 제미나이랑) */
    var called = [];
    var call = callRe(index);
    call.lastIndex = 0;
    while ((m = call.exec(t))) {
      pushKeys(called, index, m[1]);
      if (m.index === call.lastIndex) call.lastIndex++;
    }
    if (called.length) {
      plan.agents = byOrder(called, order);
      plan.direct = true;
      return plan;
    }

    /* 6) 교통정리 OFF — 아무도 안 불렀으면 5인 전원이 이어서 */
    if (!traffic) {
      plan.agents = core.slice();
      plan.auto = true;
    }
    return plan;
  }

  /**
   * AI 답변 본문에서 '다음에 말을 걸 멤버'를 찾습니다 (자율 티키타카 이어가기용).
   *   "클로드야, 이 부분 허점 없나 봐줄래?"  → claude
   *   "뮤즈한테 물어보자"                 → muse
   *   "클로드가 말한 것처럼"              → null (맨이름·주격은 호출 아님)
   * 답 끝의 [[NEXT:이름]] 마커가 남아 있으면 그것을 먼저 쓰고(서버가 보통 지움),
   * 없으면 조사가 붙은 호칭을 문장에 나온 순서대로 봅니다(자기 자신은 건너뜀).
   *
   * @param {string} text 답변 본문
   * @param {object} [options] { index, aliases, self, order }
   * @returns {string|null} 에이전트 키
   */
  function nextAgentHint(text, options) {
    var cfg = options || {};
    var index = cfg.index || buildIndex(cfg.aliases);
    var self = cfg.self || '';
    var t = normalize(text);
    if (!t) return null;

    /* 1) 남아 있는 [[NEXT:이름]] 마커 */
    var marker = /\[\[\s*(?:next|다음)\s*[:：]?\s*([^\]\n]{1,24})\]\]/i.exec(t);
    if (marker) {
      var marked = keysOfLabel(index, marker[1].trim().replace(/^@+/, ''));
      for (var i = 0; i < marked.length; i++) {
        if (marked[i] !== self) return marked[i];
      }
    }

    /* 2) 본문에서 조사가 붙은 호칭 — 나온 순서대로 */
    var found = [];
    var re = callRe(index);
    re.lastIndex = 0;
    var m;
    while ((m = re.exec(t))) {
      pushKeys(found, index, m[1]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    for (var j = 0; j < found.length; j++) {
      if (found[j] !== self) return found[j];
    }
    return null;
  }

  return {
    resolveTargets: resolveTargets,
    nextAgentHint: nextAgentHint,
    buildIndex: buildIndex,
    wantsEveryone: wantsEveryone,
    normalize: normalize,
    DEFAULT_ALIASES: DEFAULT_ALIASES,
    DEFAULT_ORDER: DEFAULT_ORDER,
    DEFAULT_CORE: DEFAULT_CORE,
    DEFAULT_EVERYONE_ALIASES: DEFAULT_EVERYONE_ALIASES
  };
});
