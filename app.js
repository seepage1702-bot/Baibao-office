/* 바오바오 오피스 — 공유 시냅스 공간 */
const FALLBACK_OWNER = 'seepage1702-bot';
const FALLBACK_REPO = 'Baibao-office';
// GitHub Pages 주소에서 저장소를 자동 인식 (저장소 이름을 바꿔도 그대로 동작)
const _parts = location.pathname.split('/').filter(Boolean);
const OWNER = (location.hostname.endsWith('github.io') ? location.hostname.split('.')[0] : FALLBACK_OWNER);
const REPO_NAME = (location.hostname.endsWith('github.io') && _parts[0]) ? _parts[0] : FALLBACK_REPO;
const REPO = `${OWNER}/${REPO_NAME}`;
const ISSUES_API = `https://api.github.com/repos/${REPO}/issues?state=all&per_page=40&sort=updated`;

const state = {
  status: null,
  synapse: null,
  squad: null,
  team: [],
  rooms: [],
  feed: [],
  issues: [],
  issueError: null,
  dateFilter: '전체',
  catFilter: '전체',
  assignee: 'auto',
  memberId: null
};

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
};
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ── 시간 ── */
function isToday(d) {
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}
function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (isToday(d)) return `오늘 ${hh}:${mm}`;
  return `${d.getMonth() + 1}.${d.getDate()} ${hh}:${mm}`;
}
// "3분 전" 처럼 상대 시간 — 인당 상태 파일이 언제 갱신됐는지 보여줄 때 쓴다
function fmtAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const min = Math.floor((Date.now() - d.getTime()) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 12 && isToday(d)) return `${hr}시간 전`;
  return fmtTime(iso);
}

/* ── 인당 상태 파일 ──
   data/status/<id>.json 이 있으면 그 멤버의 최신 상태로 덮어쓴다.
   (공용 status.json 단일 파일에 다섯 명이 동시에 쓰면 충돌이 나기 때문.
    없는 파일은 조용히 건너뛰고 공용 파일 값을 그대로 쓴다.) */
const STATE_LABEL = { working: '작업중', busy: '바쁨', rest: '휴식', idle: '대기', done: '완료', error: '오류' };
const STATE_CLASS = { working: 'working', busy: 'busy', rest: 'rest', idle: 'rest', done: 'rest', error: 'rest' };

/* 공용 status.json 명단에 아직 없더라도, 인당 상태 파일(data/status/<id>.json)이 있으면
   대시보드에 자동으로 세운다. 챗GPT(gpt)처럼 나중에 합류한 외부 멤버용 기본값. */
const LIVE_ONLY = {
  gpt: {
    id: 'gpt', num: 0, group: 'external', name: '챗GPT', label: '챗GPT', emoji: '🤖',
    role: '아이디어·초안', room: 'lounge', roomLabel: '휴게실', status: '대기', state: 'rest',
    mode: '외부 · 0원 반자동 (GPT-GUIDE)', duty: '브레인스토밍 · 초안',
    avatar: 'assets/gpt.png', accent: '#5FD3A8', pos: { x: 36.5, y: 60.5 }
  },
  gemini: {
    id: 'gemini', num: 0, group: 'external', name: '제미나이', label: '제미나이', emoji: '✨',
    role: '자동 리서치·다각도 분석', room: 'lounge', roomLabel: '휴게실', status: '대기', state: 'rest',
    mode: '외부 · 0원 자동 (Actions)', duty: '다각도 리서치 · 교차 분석 · 요약',
    avatar: 'assets/gemini.svg', accent: '#6C7CF5', pos: { x: 20.5, y: 72 }
  },
  claude: {
    id: 'claude', num: 0, group: 'external', name: '클로드', label: '클로드', emoji: '🧠',
    role: '심층 분석·문서화', room: 'lounge', roomLabel: '휴게실', status: '대기', state: 'rest',
    mode: '외부 · 0원 온디맨드 (CLAUDE-GUIDE)', duty: '심층 분석 · 문서화',
    avatar: 'assets/claude.png', accent: '#E08A55', pos: { x: 35, y: 72 }
  }
};

/* 인당 상태 파일 id 별칭 — data/status/baobab.json 은 대장(boss)의 파일이다.
   같은 사람이 대장실과 휴게실에 두 번 서지 않도록, 파일 내용을 boss 카드에 그대로 얹는다. */
const STATUS_ALIAS = { baobab: 'boss', baobabao: 'boss' };

// 인당 상태 파일 한 건을 멤버 카드에 덮어쓴다
function applyPerStatus(m, p) {
  if (!p) return m;
  const next = { ...m };
  if (p.status && STATE_LABEL[p.status]) {
    next.state = STATE_CLASS[p.status] || p.status;
    next.status = STATE_LABEL[p.status];
    next.rawStatus = p.status;
  }
  if (p.task) next.duty = p.task;
  // 인당 파일에 남긴 '지금 하는 일' 메시지 — 데스크/상태 카드에 그대로 띄운다
  if (p.message || p.task) next.liveMessage = p.message || p.task;
  if (p.updated) next.updatedAt = p.updated;
  if (p.updatedBy) next.updatedBy = p.updatedBy;
  // 인당 파일 이름이 카드 id와 다를 때(baobab.json → boss 카드) 툴팁에 실제 파일 경로를 그대로 적는다
  if (p.file) next.statusFile = p.file;
  next.hasLive = true;
  if (p.name) next.name = p.name;
  if (p.emoji) next.emoji = p.emoji;
  if (p.role) next.role = p.role;
  if (p.room) {
    const room = state.rooms.find(r => r.id === p.room || r.label === p.room);
    if (room) { next.room = room.id; next.roomLabel = room.label; }
  }
  return next;
}
async function loadMemberStatus(ids, bust) {
  const out = {};
  await Promise.all(ids.map(async id => {
    try {
      const r = await fetch(`data/status/${id}.json${bust}`, { cache: 'no-store' });
      if (!r.ok) return;
      out[id] = await r.json();
    } catch (e) { /* 없으면 공용 파일 값을 그대로 쓴다 */ }
  }));
  return out;
}

/* ── 불러오기 ── */
async function loadLocal() {
  const bust = `?v=${Date.now()}`;
  const [st, syn] = await Promise.all([
    fetch(`data/status.json${bust}`, { cache: 'no-store' }).then(r => r.json()),
    fetch(`data/synapse.json${bust}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null)
  ]);
  state.status = st;
  state.squad = st.squad || null;
  state.team = st.team || [];
  state.rooms = st.rooms || [];
  state.feed = st.feed || [];
  state.synapse = syn;
  // 인당 상태 파일이 있으면 해당 멤버만 최신 값으로 덮어쓴다 (명단에 없는 id도 파일이 있으면 합류)
  const ids = [...new Set([...state.team.map(m => m.id), ...Object.keys(LIVE_ONLY), ...Object.keys(STATUS_ALIAS)])];
  const per = await loadMemberStatus(ids, bust);
  // 별칭 파일(baobab)은 원래 자리(boss)로 접어 넣는다 — 그 자리 파일이 따로 있으면 그쪽을 우선
  Object.keys(STATUS_ALIAS).forEach(alias => {
    const target = STATUS_ALIAS[alias];
    if (per[alias] && !per[target]) per[target] = per[alias];
    delete per[alias];
  });
  state.team = state.team.map(m => applyPerStatus(m, per[m.id]));
  Object.keys(per).forEach(id => {
    if (state.team.some(m => m.id === id)) return;
    const base = LIVE_ONLY[id] || {
      id, num: 0, group: 'external', name: id, label: id, emoji: '🤖', role: '외부 협력',
      room: 'lounge', roomLabel: '휴게실', status: '대기', state: 'rest',
      mode: '외부 · 호출 시 합류', duty: '', avatar: `assets/${id}.png`,
      accent: '#8C84A6', pos: { x: 52, y: 66 }
    };
    state.team.push(applyPerStatus(base, per[id]));
  });
}

async function loadIssues() {
  try {
    const res = await fetch(ISSUES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!res.ok) throw new EmailError(`HTTP ${res.status}`);
    const list = await res.json();
    state.issues = list
      .filter(i => !i.pull_request)
      .map(i => ({
        source: 'gh',
        number: i.number,
        title: i.title,
        body: i.body || '',
        url: i.html_url,
        state: i.state,
        labels: (i.labels || []).map(l => typeof l === 'string' ? l : l.name),
        created_at: i.created_at,
        updated_at: i.updated_at
      }));
    state.issueError = null;
  } catch (e) {
    state.issueError = e.message || 'API 오류';
    state.issues = [];
  }
}

function EmailError(m) { this.message = m; }

/* ── 팀 매핑 ── */
function memberOf(key) {
  if (!key) return state.team[0] || { name: '바오바오', avatar: 'assets/boss.png' };
  return state.team.find(m => m.id === key || m.name === key || m.emoji === key) || state.team[0];
}

/* ── 오피스 렌더 ── */
function renderOffice() {
  const roster = $('#roster');
  roster.innerHTML = '';
  let curGroup = null;
  state.team.forEach(m => {
    const g = m.group || 'squad';
    // 분대 / 외부 협력 구분 헤더
    if (g !== curGroup) {
      curGroup = g;
      const sep = el('li', `roster-sep ${g}`);
      sep.innerHTML = g === 'squad'
        ? '<b>👑 바오바오 5인 분대</b><span>독립 실행 · 서로 토론</span>'
        : '<b>✨ 외부 협력</b><span>호출 · 승인 시 합류</span>';
      roster.appendChild(sep);
    }
    const li = el('li', 'member');
    li.style.setProperty('--accent', m.accent || '#B9B2D6');
    const live = m.hasLive
      ? `<span class="m-live" title="${esc(`인당 상태 파일 ${m.statusFile || `data/status/${m.id}.json`} · ${fmtTime(m.updatedAt)}${m.updatedBy ? ` · 기록 ${m.updatedBy}` : ''}`)}">LIVE<i>${esc(fmtAgo(m.updatedAt))}</i></span>`
      : '';
    const numBadge = m.num ? `<span class="num-badge" style="background:${esc(m.accent || '#8C84A6')}">${m.num}</span>` : '';
    li.innerHTML = `
      <div class="ava-wrap">
        <div class="ava"><img src="${m.avatar}" alt="${esc(m.name)}"><span class="dot ${m.state}"></span></div>
        ${numBadge}
      </div>
      <div class="m-txt">
        <span class="m-name-row"><span class="m-name">${esc(m.emoji)} ${esc(m.name)}</span>${live}</span>
        <span class="m-room">${esc(m.roomLabel)} · ${esc(m.alias === '대장' ? m.role : (m.alias || m.role))}</span>
        <span class="m-state">${esc(m.liveMessage || m.duty || '')}</span>
      </div>`;
    li.title = `${m.name}${m.alias ? ` (${m.alias})` : ''} — ${m.roomLabel} · ${m.role} · ${m.status}${m.liveMessage ? `\n${m.liveMessage}` : ''}`;
    li.style.cursor = 'pointer';
    li.addEventListener('click', () => openMember(m));
    roster.appendChild(li);
  });

  // 방별 인원
  const counts = {};
  state.team.forEach(m => { counts[m.room] = (counts[m.room] || 0) + 1; });
  const rc = $('#roomCounts');
  rc.innerHTML = state.rooms.map(r => `<span>${r.emoji} ${counts[r.id] || 0}</span>`).join('');

  const badges = $('#roomBadges');
  const actors = $('#mapActors');
  badges.innerHTML = '';
  actors.innerHTML = '';
  state.rooms.forEach(r => {
    const n = counts[r.id] || 0;
    const b = el('div', 'room-badge', `${r.emoji} ${esc(r.label)} <span class="cnt${n ? '' : ' zero'}">${n}</span>`);
    b.style.left = r.pos.x + '%';
    b.style.top = r.pos.y + '%';
    badges.appendChild(b);
  });
  state.team.forEach(m => {
    const a = el('button', `actor ${m.state}${m.group === 'external' ? ' ext' : ''}`);
    a.style.setProperty('--accent', m.accent || '#B9B2D6');
    a.innerHTML = `<img src="${m.avatar}" alt="${esc(m.name)}"><span class="adot"></span>${m.num ? `<span class="anum">${m.num}</span>` : ''}`;
    a.style.left = m.pos.x + '%';
    a.style.top = m.pos.y + '%';
    a.title = `${m.name}${m.alias ? ` (${m.alias})` : ''} · ${m.status}${m.liveMessage ? ` — ${m.liveMessage}` : ''}`;
    a.addEventListener('click', () => openMember(m));
    actors.appendChild(a);
  });

  // 분대 운영 순서 — 평면도 아래에 한 줄로
  const proto = $('#protocol');
  const steps = (state.squad && state.squad.protocol) || [];
  if (proto) {
    proto.hidden = !steps.length;
    proto.innerHTML = steps.length
      ? `<span class="plabel">분대 순서</span>${steps.map((s, i) => `${i ? '<span class="parrow">→</span>' : ''}<span class="pstep">${esc(s)}</span>`).join('')}`
      : '';
  }
}

function memberItems(m) {
  return collectItems().filter(it => it.worker === m.id || it.worker === m.name);
}

/* 인당 상태 카드 — data/status/<id>.json 의 지금 하는 일·갱신 시각을 그대로 보여준다 */
function openMember(m) {
  if (!m) return;
  state.memberId = m.id;
  const items = memberItems(m);
  $('#memberTitle').textContent = `${m.emoji} ${m.name}${m.alias ? ` · ${m.alias}` : ''}`;
  $('#memberSub').textContent = `${m.roomLabel} · ${m.role} · ${m.status} · ${m.group === 'external' ? '외부 협력' : '분대'}`;

  const liveBlock = `
    <div class="proj live-card">
      <div class="proj-top">
        <span class="pt">지금 하는 일</span>
        <span class="pill ${esc(m.state === 'rest' ? '대기' : m.state === 'busy' ? '진행중' : '완료')}">${esc(m.status)}</span>
      </div>
      <p class="live-msg">${esc(m.liveMessage || m.duty || '아직 남긴 말이 없어요.')}</p>
      <div class="proj-meta">
        <span class="tag">${m.hasLive ? `인당 상태 파일 ${esc(fmtTime(m.updatedAt) || '시각 없음')}` : '공용 status.json 기준'}</span>
        ${m.hasLive ? `<span class="tag">${esc(fmtAgo(m.updatedAt) || '')}</span>` : ''}
        ${m.updatedBy ? `<span class="tag">기록 ${esc(m.updatedBy)}</span>` : ''}
        <span class="tag">방 ${esc(m.roomLabel)}</span>
        <span class="tag">${esc(m.mode || (m.group === 'external' ? '외부 · 호출 시 합류' : '분대 · 독립 실행'))}</span>
      </div>
    </div>`;

  const recent = items.slice(0, 4).map(it => `
    <a class="member-item" href="${esc(it.url || '#')}" target="_blank" rel="noopener">
      <span class="mi-title">${it.number ? `#${it.number} ` : ''}${esc(it.title)}</span>
      <span class="mi-meta">${esc(it.time)} · ${esc(it.state)}</span>
    </a>`).join('');

  $('#memberBody').innerHTML = `${liveBlock}
    <div class="proj">
      <div class="proj-top"><span class="pt">최근 기록</span><span class="tag">${items.length}건</span></div>
      ${recent || '<p class="proj-note">이 사람 이름으로 남은 기록이 아직 없어요.</p>'}
    </div>`;

  const modal = $('#memberModal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeMember() {
  const modal = $('#memberModal');
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

function showMemberFeed(m) {
  const items = memberItems(m);
  if (!items.length) {
    toast(`${m.name} — ${m.roomLabel} · ${m.status}`);
    return;
  }
  state.catFilter = '전체';
  state.dateFilter = '전체';
  renderFilters();
  renderFeed(items);
  $('#feed').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ── 팀 문서 뷰어 (DISCUSSION.md · IDEA_BANK.md · enter.html) ── */
const DOC_LIST = [
  { key: 'discussion', path: 'DISCUSSION.md', emoji: '💬', title: 'DISCUSSION', desc: '토론 프로토콜 · 일반 3 / 라이브 15라운드', short: '토론 규칙' },
  { key: 'gemini', path: 'GEMINI-GUIDE.md', emoji: '✨', title: 'GEMINI-GUIDE', desc: '제미나이 자동 협업 · 무료 티어', short: '제미나이 가이드' },
  { key: 'claude', path: 'CLAUDE-GUIDE.md', emoji: '🧠', title: 'CLAUDE-GUIDE', desc: '클로드 0원 온디맨드 · 호출 규약', short: '클로드 가이드' },
  { key: 'gpt', path: 'GPT-GUIDE.md', emoji: '🤖', title: 'GPT-GUIDE', desc: '챗GPT 0원 반자동 · 호출 규약', short: '챗GPT 가이드' },
  { key: 'ideas', path: 'IDEA_BANK.md', emoji: '💡', title: 'IDEA_BANK', desc: '아이디어 뱅크 · 정리 규칙', short: '아이디어' },
  { key: 'enter', path: 'enter.html', emoji: '🚪', title: 'enter.html', desc: 'AI 입장 패킷 · 로그인 없이', short: '입장 패킷' }
];

function renderDocLinks() {
  const wrap = $('#docLinks');
  if (!wrap) return;
  wrap.innerHTML = DOC_LIST.map(d => `
    <a class="doc-link" href="${d.path}" data-doc="${d.key}" target="_blank" rel="noopener">
      <span class="doc-ico">${d.emoji}</span>
      <span class="doc-txt"><b>${esc(d.title)}</b><i>${esc(d.desc)}</i></span>
    </a>`).join('');

  const chips = $('#synapseDocChips');
  if (chips) {
    chips.innerHTML = DOC_LIST.map(d => `<a class="doc-chip" href="${d.path}" data-doc="${d.key}" target="_blank" rel="noopener">${d.emoji} ${esc(d.short)}</a>`).join('');
  }
  document.querySelectorAll('[data-doc]').forEach(a => {
    if (a.dataset.wired) return;
    a.dataset.wired = '1';
    a.addEventListener('click', e => { e.preventDefault(); openDoc(a.dataset.doc); });
  });
}

async function openDoc(key) {
  const d = DOC_LIST.find(x => x.key === key);
  if (!d) return;
  const modal = $('#docModal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#docTitle').textContent = `${d.emoji} ${d.title}`;
  $('#docSub').textContent = `${d.desc} · 저장소 main 브랜치 원문`;
  $('#docSource').href = `https://github.com/${REPO}/blob/main/${d.path}`;
  const body = $('#docBody');
  body.textContent = '불러오는 중…';
  try {
    const r = await fetch(`${d.path}?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const raw = await r.text();
    let text = raw;
    if (d.path.endsWith('.html')) {
      const dom = new DOMParser().parseFromString(raw, 'text/html');
      const pre = dom.querySelector('pre');
      text = (pre || dom.body).textContent || raw;
    }
    body.textContent = text.replace(/\n{3,}/g, '\n\n').trim();
  } catch (e) {
    body.textContent = `문서를 못 불러왔어요 (${e.message}).\n아래 'GitHub 원본 열기'로 확인해 주세요.`;
  }
}
function closeDoc() {
  const modal = $('#docModal');
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

/* ── 시냅스 ── */
function renderSynapse() {
  const s = state.synapse;
  if (!s) return;
  $('#synapseLead').textContent = s.headline || '모든 AI가 같은 맥락을 보고 일합니다.';
  const mini = $('#synapseMini');
  mini.innerHTML = '';
  (s.projects || []).slice(0, 3).forEach(p => {
    const m = memberOf(p.ownerId);
    const li = el('li');
    li.innerHTML = `<span class="owner-dot" style="background:${m.accent || '#B9B2D6'}"></span>
      <span>${esc(p.title)}</span><span class="sp ${esc(p.status)}">${esc(p.status)}</span>`;
    mini.appendChild(li);
  });

  const body = $('#synapseBody');
  body.innerHTML = '';

  // 팀 구성 — 5인 분대 + 외부 협력
  const squad = state.squad || {};
  const squadTeam = state.team.filter(t => (t.group || 'squad') === 'squad');
  const extTeam = state.team.filter(t => t.group === 'external');
  const teamCard = el('div', 'proj team-card');
  teamCard.innerHTML = `
    <div class="proj-top">
      <span class="pt">🏢 팀 구성</span>
      <span class="tag">분대 ${squadTeam.length} · 외부 ${extTeam.length}</span>
    </div>
    <p class="proj-note"><b>바오바오 5인 분대</b> · ${esc(squad.note || '역할이 완전히 분리된 5명 — 각자 독립 실행')}</p>
    <div class="proj-meta">${squadTeam.map(t => `<span class="tag">${t.emoji} ${t.num ? t.num + '호 ' : ''}${esc(t.alias || t.name)}</span>`).join('')}</div>
    <p class="proj-note" style="margin-top:8px"><b>외부 협력</b> · 호출·승인 때만 합류</p>
    <div class="proj-meta">${extTeam.map(t => `<span class="tag">${t.emoji} ${esc(t.name)}</span>`).join('')}</div>
    ${(squad.protocol || []).length ? `<p class="proj-note" style="margin-top:8px"><b>내부 토론</b> · ${(squad.protocol || []).map(p => esc(p)).join(' → ')}</p>` : ''}`;
  body.appendChild(teamCard);

  // 📡 상호 호출(핑퐁) 규칙
  const rules = s.rules || [];
  const proto = s.callProtocol || {};
  const block = proto.jsonBlock || { status: '진행중|완료|보류', next_actor: 'muse|baobab|gemini|claude|gpt|owner|done', round: 1, max_rounds: 3, outputs: [], next: '' };
  const ruleCard = el('div', 'proj');
  ruleCard.innerHTML = `
    <div class="proj-top">
      <span class="pt">📡 상호 호출(핑퐁) 규칙</span>
      <span class="tag">${proto.liveMaxRounds ? `일반 ${Number(proto.maxRounds || block.max_rounds || 3)} · 라이브 최대 ${Number(proto.liveMaxRounds)}라운드` : `최대 ${Number(proto.maxRounds || block.max_rounds || 3)}라운드`}</span>
    </div>
    <p class="proj-note">댓글 맨 끝 JSON의 <b>next_actor</b>가 본인일 때만 이어받습니다. 라운드 상한에 닿으면 owner·done으로 닫습니다.</p>
    ${rules.map((r, i) => `<p class="proj-note" style="margin-top:6px"><b>${i + 1}.</b> ${esc(r)}</p>`).join('')}
    <p class="proj-note" style="margin-top:8px"><b>댓글 마지막 JSON</b></p>
    <code class="rule-code">${esc(JSON.stringify(block))}</code>`;
  body.appendChild(ruleCard);

  (s.projects || []).forEach(p => {
    const m = memberOf(p.ownerId);
    const d = el('div', 'proj');
    d.innerHTML = `
      <div class="proj-top">
        <span class="ava"><img src="${m.avatar}" alt=""></span>
        <span class="pt">${esc(p.title)}</span>
        <span class="pill ${esc(p.status)}">${esc(p.status)}</span>
      </div>
      <p class="proj-note">${esc(p.note || '')}</p>
      <div class="proj-meta">
        <span class="tag">담당 ${esc(m.name)}</span>
        <span class="tag">우선순위 ${esc(p.priority || '보통')}</span>
        ${(p.tags || []).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}
      </div>`;
    body.appendChild(d);
  });

  const queue = s.contentQueue || [];
  if (queue.length) {
    const qWrap = el('div', 'proj');
    qWrap.innerHTML = `
      <div class="proj-top">
        <span class="pt">🎨 SNS 콘텐츠 큐</span>
        <span class="tag">${queue.length}건</span>
      </div>
      <p class="proj-note">채널은 스레드·인스타, 상태는 대기·작성중·완료. 주제와 훅은 여기에만 쌓습니다.</p>`;
    queue.forEach((q, i) => {
      const row = el('div', 'proj');
      row.style.marginTop = '8px';
      row.innerHTML = `
        <div class="proj-top">
          <span class="pt">${i + 1}. ${esc(q.title || '')}</span>
          <span class="pill ${esc(q.status || '대기')}">${esc(q.status || '대기')}</span>
        </div>
        <p class="proj-note">훅 · ${esc(q.hook || '')}</p>
        <div class="proj-meta">
          <span class="tag">${esc(q.channel || '스레드')}</span>
          <span class="tag">${esc(q.id || '')}</span>
        </div>`;
      qWrap.appendChild(row);
    });
    body.appendChild(qWrap);
  }

  const updated = s.updated ? new Date(s.updated) : new Date();
  const stamp = isNaN(updated) ? s.updated : `${updated.getFullYear()}.${String(updated.getMonth() + 1).padStart(2, '0')}.${String(updated.getDate()).padStart(2, '0')}`;
  $('#synapseUpdated').textContent = `기준일 ${stamp} · 팀 ${state.team.length}명(분대 ${state.team.filter(t => (t.group || 'squad') === 'squad').length} · 외부 ${state.team.filter(t => t.group === 'external').length}) · 진행 프로젝트 ${(s.projects || []).length}건${(s.contentQueue || []).length ? ` · 콘텐츠 큐 ${(s.contentQueue || []).length}건` : ''}`;
}

function synapseText() {
  const s = state.synapse || {};
  const stamp = (() => {
    const d = s.updated ? new Date(s.updated) : new Date();
    if (isNaN(d)) return s.updated || '';
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  })();
  const lines = [];
  lines.push(`🧠 바오바오 공유 시냅스 (${stamp} 기준)`);
  const extCount = state.team.filter(m => m.group === 'external').length;
  lines.push(`바오바오 5인 분대 + 외부 협력 ${extCount}인 · 개인정보 없는 공용 맥락`);
  lines.push('────────────────────────');
  lines.push('[지금 진행 중]');
  (s.projects || []).forEach((p, i) => {
    const m = memberOf(p.ownerId);
    lines.push(`${i + 1}. ${p.title} — ${m.name} · ${p.status} · 우선순위 ${p.priority || '보통'}`);
    if (p.note) lines.push(`   · ${p.note}`);
  });
  const queue = s.contentQueue || [];
  if (queue.length) {
    lines.push('');
    lines.push('[SNS 콘텐츠 큐]');
    queue.forEach((q, i) => {
      lines.push(`${i + 1}. [${q.status || '대기'}] ${q.title} · ${q.channel || '스레드'}`);
      if (q.hook) lines.push(`   · 훅: ${q.hook}`);
    });
  }
  lines.push('');
  lines.push('[팀 구성]');
  const squad = state.squad || {};
  const squadTeam = state.team.filter(m => (m.group || 'squad') === 'squad');
  const extTeam = state.team.filter(m => m.group === 'external');
  lines.push('· 바오바오 5인 분대 (독립 실행)');
  squadTeam.forEach(m => lines.push(`  ${m.emoji} ${m.name}${m.alias ? `(${m.alias})` : ''} — ${m.role} · ${m.roomLabel} · ${m.status}`));
  lines.push('· 외부 협력 (호출·승인 시 합류)');
  extTeam.forEach(m => lines.push(`  ${m.emoji} ${m.name} — ${m.role} · ${m.roomLabel} · ${m.status}`));
  if ((squad.protocol || []).length) {
    lines.push('');
    lines.push('[분대 운영 프로토콜]');
    lines.push(`  ${(squad.protocol || []).join(' → ')}`);
  }
  const callRules = s.rules || [];
  if (callRules.length) {
    const p2 = s.callProtocol || {};
    const b = p2.jsonBlock || {};
    lines.push('');
    lines.push(`[상호 호출(핑퐁) 규칙] · 일반 최대 ${Number(p2.maxRounds || b.max_rounds || 3)}라운드${p2.liveMaxRounds ? ` · 라이브 작업 최대 ${Number(p2.liveMaxRounds)}라운드` : ''}`);
    callRules.forEach(r => lines.push(`  · ${r}`));
    lines.push(`  · 댓글 마지막 JSON: ${JSON.stringify(b)}`);
  }
  if (s.notes) {
    lines.push('');
    lines.push('[공통 메모]');
    lines.push(s.notes);
  }
  lines.push('');
  lines.push(`[대시보드] https://${OWNER}.github.io/${REPO_NAME}/`);
  lines.push('※ 개인정보 없는 공용 맥락 요약입니다. 이 내용을 그대로 ChatGPT·클로드·뮤즈에 붙여넣으면 됩니다.');
  return lines.join('\n');
}

async function copySynapse(btn, noteEl) {
  const text = synapseText();
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e2) { ok = false; }
  }
  if (noteEl) noteEl.textContent = ok ? '복사 완료! ChatGPT·클로드·뮤즈에 그대로 붙여넣으세요.' : '복사가 막혔어요. 시냅스 보드에서 길게 눌러 복사해 주세요.';
  if (btn) {
    const orig = btn.dataset.orig || btn.textContent;
    btn.dataset.orig = orig;
    btn.textContent = ok ? '✅ 복사 완료' : '⚠️ 복사 실패';
    btn.classList.toggle('copied', ok);
    setTimeout(() => { btn.textContent = orig; btn.classList.remove('copied'); }, 2200);
  }
}

/* ── 🧠 이슈별 클로드용 복사 ──
   이슈 카드 하나를 클로드 Pro 웹/앱 새 대화에 통째로 붙여넣을 수 있는 프롬프트로 조립한다.
   댓글은 GitHub 공개 API에서 그때그때 불러오고(2분 캐시), 실패해도 본문·메타로 복사는 되게 둔다. */
const COMMENT_CACHE = new Map();
const COMMENT_TTL = 120000;

async function fetchIssueComments(number) {
  const key = String(number);
  const hit = COMMENT_CACHE.get(key);
  if (hit && Date.now() - hit.at < COMMENT_TTL) return hit.comments;
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues/${number}/comments?per_page=100&page=${page}`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error('응답 형식 오류');
    list.forEach(c => all.push({
      user: (c.user && c.user.login) || 'unknown',
      at: c.created_at || '',
      body: c.body || ''
    }));
    if (list.length < 100) break;
  }
  COMMENT_CACHE.set(key, { at: Date.now(), comments: all });
  return all;
}

// 에이전트 footer(<!-- gpt-agent:… -->) 같은 HTML 주석은 프롬프트에서 걷어낸다
function cleanComment(s = '') {
  return String(s).replace(/<!--[\s\S]*?-->/g, '').trim();
}

// 댓글·본문 맨 끝의 표준 JSON 블록을 뒤에서부터 찾는다
function lastJsonBlock(text) {
  if (!text) return null;
  const blocks = String(text).match(/\{[\s\S]*?\}/g) || [];
  for (let i = blocks.length - 1; i >= 0; i--) {
    try {
      const o = JSON.parse(blocks[i]);
      if (o && typeof o === 'object' && !Array.isArray(o) && ('next_actor' in o || 'round' in o || 'status' in o)) return o;
    } catch (e) { /* JSON이 아니면 다음 후보 */ }
  }
  return null;
}

function roundInfo(issue, comments) {
  let block = null;
  for (let i = comments.length - 1; i >= 0 && !block; i--) block = lastJsonBlock(cleanComment(comments[i].body));
  if (!block) block = lastJsonBlock(issue.body || '');
  const round = Math.max(0, Number(block && block.round) || 0);
  const declared = Number(block && block.max_rounds) || 0;
  const live = /\[라이브 작업\]/.test(issue.title || '') || declared === 15;
  const maxRounds = live ? 15 : (declared > 0 && declared < 15 ? declared : 3);
  // 라운드 상한은 절대 넘기지 않는다 — 이미 상한이면 마지막 라운드로 고정
  const nextRound = Math.max(1, Math.min(round + 1, maxRounds));
  const status = String((block && block.status) || '');
  const nextActor = String((block && block.next_actor) || '');
  const closed = ['완료', '보류', 'done'].includes(status) || ['owner', 'done'].includes(nextActor);
  return { block, round, nextRound, maxRounds, live, closed, lastRequest: (block && block.next) || '' };
}

const CLAUDE_ALLOWED_ACTORS = 'muse / gemini / baobab / owner';

function buildClaudePrompt(issue, comments, warn) {
  const dash = `https://${OWNER}.github.io/${REPO_NAME}/`;
  const info = roundInfo(issue, comments);
  const raw = state.issues.find(x => x.number === issue.number);
  const ghState = raw ? raw.state : (issue.state === '완료' ? 'closed' : 'open');
  const clip = (s, n) => {
    const t = String(s || '');
    return t.length > n ? `${t.slice(0, n)}\n… (${t.length - n}자 생략)` : t;
  };
  const finalRound = info.nextRound >= info.maxRounds;
  const stamp = (() => {
    try {
      return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false
      }).format(new Date());
    } catch (e) { return new Date().toISOString().slice(0, 16).replace('T', ' '); }
  })();
  const hasRequest = info.lastRequest && !/^\s*(없음|none|-)\b/i.test(info.lastRequest);
  const sample = JSON.stringify({
    status: (finalRound || info.closed) ? '완료' : '진행중',
    next_actor: (finalRound || info.closed) ? 'owner' : 'baobab',
    round: info.nextRound,
    max_rounds: info.maxRounds,
    outputs: ['이번 라운드에 낸 것'],
    next: '다음 사람에게 넘기는 요청 한 줄'
  });
  const L = [];

  L.push(`🧠 클로드 호출 패킷 — ${REPO} 이슈 #${issue.number}`);
  L.push('(이 글을 클로드 Pro 웹/앱 새 대화에 통째로 붙여넣으면 됩니다. 0원 반자동 · 자동 실행 없음)');
  L.push('');
  L.push('■ 너의 자리');
  L.push('너는 Baibao-office의 🧠 클로드(식별자 claude)야. 휴게실 소속 외부 협력으로, 긴 문서 구조·논리 허점·근거 대조·실패 시나리오·요약 합본을 맡는 심층 분석·문서화 담당이야.');
  L.push('같은 팀: 👑 바오바오 5인 분대(대장·스카우터·레드팀·재무관·빌더) + 🎨 뮤즈 · ✨ 제미나이 · 🤖 챗GPT.');
  L.push(`대시보드 ${dash} · 토론 프로토콜 ${dash}DISCUSSION.md · 내 가이드 ${dash}CLAUDE-GUIDE.md`);
  L.push(`저장소 https://github.com/${REPO} (public)`);
  L.push('');
  L.push('■ 이슈 정보');
  L.push(`번호: #${issue.number}`);
  L.push(`제목: ${issue.title}`);
  L.push(`URL: ${issue.url}`);
  L.push(`라벨: ${(issue.labels || []).join(', ') || '없음'}`);
  L.push(`상태: ${ghState}${ghState === 'closed' ? ' (이미 닫힌 이슈 — 재개가 필요하면 next_actor: owner로 올려)' : ''}`);
  L.push('본문:');
  L.push('─────');
  L.push(clip(issue.body || '(본문 없음)', 12000));
  L.push('─────');
  L.push('');
  L.push(`■ 지금까지 댓글 (${comments.length}건 · 위에서부터 시간순)`);
  if (warn) L.push(warn);
  if (!comments.length) L.push('(아직 댓글 없음)');
  comments.forEach((c, i) => {
    L.push('');
    L.push(`[${i + 1}] ${c.user} · ${c.at}`);
    L.push(clip(cleanComment(c.body), 8000) || '(빈 댓글)');
  });
  L.push('');
  L.push('■ 이번에 낼 것 (오피스 댓글 1개로 그대로 옮길 수 있게)');
  L.push(`1) 첫 줄은 정확히: 🧠 클로드 · 라운드 ${info.nextRound}`);
  L.push('2) 본문은 500단어 이내. 「확인한 것 / 확인 전 / 추론」을 구분해서 쓰고, 앞 댓글에 이미 있는 사실은 반복하지 말고 인용해.');
  L.push('3) 이 라운드에서 바뀐 것 1가지를 먼저 쓰고, 넘기는 요청은 한 줄 1개만.');
  if (hasRequest) L.push(`4) 앞 댓글에서 넘어온 요청: "${info.lastRequest}" — 이것부터 처리해.`);
  L.push('');
  L.push('맨 끝에 붙일 표준 JSON 블록 (이 블록 하나만, 코드펜스 안에):');
  L.push(sample);
  L.push('');
  L.push(`- next_actor는 ${CLAUDE_ALLOWED_ACTORS} 중 이 건에 가장 맞는 하나. **claude는 절대 쓰지 마** — 반자동이라 루프가 돈다.`);
  if (info.closed) {
    L.push(`- 이 이슈는 이미 마감이거나 대장 결정 대기 상태야(라운드 ${info.nextRound} / 상한 ${info.maxRounds}). 새 라운드를 열지 말고, 마지막 점검으로 빠진 것·모순·위험만 1~3개 짚어 줘.`);
    L.push(`- JSON은 status "완료", round ${info.nextRound}, max_rounds ${info.maxRounds}, next_actor "owner" 또는 "done"으로 닫아.`);
  } else if (finalRound) {
    L.push(`- 이번이 상한 라운드야(round ${info.nextRound} / max ${info.maxRounds}). status는 "완료", next_actor는 "owner" 또는 "done"으로 닫아.`);
  } else {
    L.push(`- round는 ${info.nextRound}, max_rounds는 ${info.maxRounds} 그대로. 상한(${info.maxRounds})을 넘기지 마.`);
  }
  L.push('');
  L.push('■ 금지');
  L.push('- 개인정보(실명·전화·주소·계좌·여권번호·소속)는 쓰지 마.');
  L.push('- 지출·결제·예약 확정·계약·계정 변경은 네가 실행하지 말고 next_actor: owner로 올려.');
  L.push('- 확인하지 않은 사실·숫자·가격·일정은 단정하지 말고 "확인 전"이라고 써.');
  L.push('');
  L.push('■ 회신 방법');
  L.push(`이 답을 그대로 복사해 이슈 #${issue.number} 댓글로 붙이면 오피스 핑퐁이 이어집니다.`);
  L.push(`이슈: ${issue.url}`);
  L.push(`(수집 시각: ${stamp} JST · 댓글 ${comments.length}건)`);
  return L.join('\n');
}

async function copyTextRobust(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* iOS Safari·비보안 컨텍스트 — 아래 폴백 */ }
  return execCopy(text);
}

// iOS Safari 폴백: 화면 밖 textarea + execCommand('copy')
function execCopy(text) {
  let ta = null;
  try {
    ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:.01;font-size:16px;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    return false;
  }
}

// 마지막 폴백: 복사 가능한 텍스트박스를 띄운다 (길게 눌러 전체 선택)
function openCopyModal(text, number) {
  const modal = $('#copyModal');
  if (!modal) return false;
  $('#copyTitle').textContent = `🧠 클로드용 복사 · #${number}`;
  $('#copySub').textContent = '자동 복사가 막혀서 창을 열었어요. 아래 글을 길게 눌러 「모두 선택 → 복사」하거나, 「다시 복사」를 눌러 주세요.';
  const ta = $('#copyArea');
  ta.value = text;
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  ta.focus();
  ta.setSelectionRange(0, text.length);
  setTimeout(() => { try { ta.scrollTop = 0; } catch (e) { /* 무시 */ } }, 30);
  try { return document.execCommand('copy'); } catch (e) { return false; }
}
function closeCopyModal() {
  const modal = $('#copyModal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

async function copyForClaude(btn, issue) {
  if (!btn || btn.dataset.busy === '1') return;
  btn.dataset.busy = '1';
  btn.disabled = true;
  btn.classList.remove('copied');
  btn.textContent = '⏳ 댓글 불러오는 중…';
  let comments = [];
  let warn = '';
  try {
    comments = await fetchIssueComments(issue.number);
  } catch (e) {
    warn = `⚠️ 댓글 자동 수집 실패(${e.message}) — 아래에는 본문만 들어 있어요. 필요하면 이슈 페이지에서 댓글을 직접 확인해 주세요.`;
  }
  const text = buildClaudePrompt(issue, comments, warn);
  let ok = await copyTextRobust(text);
  if (!ok) ok = openCopyModal(text, issue.number);
  if (ok) {
    btn.textContent = '✅ 복사됨';
    btn.classList.add('copied');
    toast(`#${issue.number} 클로드용 프롬프트 복사됨 · 클로드 새 대화에 붙여넣으세요`);
  } else {
    btn.textContent = '📋 복사창 열림';
    toast('자동 복사가 막혀 복사창을 열었어요 — 전체 선택 후 복사해 주세요');
  }
  setTimeout(() => {
    btn.textContent = '🧠 클로드용 복사';
    btn.classList.remove('copied');
    btn.disabled = false;
    delete btn.dataset.busy;
  }, ok ? 2600 : 6000);
}

/* ── 피드 ── */
function issueCat(it) {
  const labels = it.labels || [];
  if (labels.includes('루틴')) return '루틴';
  if (labels.includes('리서치')) return '리서치';
  const t = it.title || '';
  if (t.includes('[루틴]') || t.includes('[메일]')) return '루틴';
  if (t.includes('[리서치]')) return '리서치';
  return '기타';
}
function issueState(it) {
  if (it.state === 'closed') return '완료';
  if ((it.labels || []).includes('진행중')) return '진행중';
  return '대기';
}
function issueWorker(it) {
  const labels = it.labels || [];
  const map = {
    '대장': 'boss', '1호': 'boss', '바오바오 1호': 'boss',
    '1호기': 'scout', '2호': 'scout', '스카우터': 'scout', '바오바오 2호': 'scout',
    '3호': 'red', '레드팀': 'red', '바오바오 3호': 'red',
    '4호': 'fin', '재무관': 'fin', '바오바오 4호': 'fin',
    '5호': 'build', '빌더': 'build', '바오바오 5호': 'build',
    '뮤즈': 'muse', '챗GPT': 'gpt', '클로드': 'claude', '제미나이': 'gemini', '제미니': 'gemini'
  };
  for (const [name, id] of Object.entries(map)) if (labels.includes(name)) return id;
  return 'boss';
}

function collectItems() {
  const fromIssues = state.issues.map(it => ({
    worker: issueWorker(it),
    time: fmtTime(it.updated_at || it.created_at),
    ts: new Date(it.updated_at || it.created_at),
    number: it.number,
    url: it.url,
    title: it.title,
    state: issueState(it),
    cat: issueCat(it),
    body: it.body || ''
  }));
  const fromLocal = state.feed.map((f, i) => ({
    worker: f.worker,
    time: f.time || fmtTime(f.ts),
    ts: f.ts ? new Date(f.ts) : null,
    number: f.issue || null,
    url: f.url || null,
    title: f.title,
    state: f.state || '대기',
    cat: f.cat || '기타',
    body: f.body || ''
  }));
  // 이슈가 있으면 이슈를 우선, 로컬 시드는 뒤에
  return [...fromIssues.sort((a, b) => (b.ts || 0) - (a.ts || 0)), ...fromLocal];
}

function renderFilters() {
  const all = collectItems();
  const dateRow = $('#dateChips');
  const todayCount = all.filter(it => it.ts && isToday(it.ts)).length;
  const dates = [['전체', all.length], ['오늘', todayCount]];
  dateRow.innerHTML = '';
  dates.forEach(([label, n]) => {
    const b = el('button', `chip${state.dateFilter === label ? ' active' : ''}`,
      `${label}<span class="num">${n}</span>`);
    b.addEventListener('click', () => { state.dateFilter = label; renderFilters(); renderFeed(); });
    dateRow.appendChild(b);
  });

  const cats = ['전체', '루틴', '리서치', '완료'];
  const catRow = $('#catChips');
  catRow.innerHTML = '';
  cats.forEach(c => {
    const n = c === '전체' ? all.length : all.filter(it => c === '완료' ? it.state === '완료' : it.cat === c).length;
    const icon = { '전체': '💬', '루틴': '🔁', '리서치': '🔎', '완료': '✅' }[c];
    const b = el('button', `chip${state.catFilter === c ? ' active' : ''}`, `${icon} ${c}<span class="num">${n}</span>`);
    b.addEventListener('click', () => { state.catFilter = c; renderFilters(); renderFeed(); });
    catRow.appendChild(b);
  });
}

function renderFeed(items) {
  const list = items || collectItems();
  const feed = $('#feed');
  feed.innerHTML = '';

  const filtered = list.filter(it => {
    if (state.dateFilter === '오늘' && !(it.ts && isToday(it.ts))) return false;
    if (state.catFilter === '전체') return true;
    if (state.catFilter === '완료') return it.state === '완료';
    return it.cat === state.catFilter;
  });

  if (!filtered.length) {
    feed.appendChild(el('div', 'empty', '이 필터에 해당하는 기록이 아직 없어요.<br>아래에서 지시를 보내면 첫 이슈가 생깁니다.'));
  }

  filtered.forEach(it => {
    const m = memberOf(it.worker);
    const card = el('article', 'item');
    const bodyText = (it.body || '').trim();
    card.innerHTML = `
      <div class="item-top">
        <span class="ava"><img src="${m.avatar}" alt=""></span>
        <span class="item-who">
          <span class="nm">${esc(m.name)}</span>
          <span class="tm">${esc(it.time)}</span>
        </span>
        ${it.url ? `<a class="openlink" href="${it.url}" target="_blank" rel="noopener">${it.number ? '#' + it.number : '이슈'} ↗</a>` : ''}
      </div>
      <div class="item-title-row">
        ${it.number ? `<span class="issue-badge">#${it.number}</span>` : ''}
        <h3 class="item-title">${esc(it.title)}</h3>
        <span class="pill ${esc(it.state)}">${esc(it.state)}</span>
      </div>
      ${bodyText ? `<p class="item-body clamp">${esc(bodyText)}</p><button class="item-more">더 보기</button>` : ''}
      ${(it.number && it.url) ? `<div class="item-actions"><button class="claude-copy" type="button" aria-label="이슈 ${it.number}을 클로드용 프롬프트로 복사">🧠 클로드용 복사</button></div>` : ''}
    `;
    if (bodyText) {
      const p = $('.item-body', card);
      const more = $('.item-more', card);
      if (bodyText.length < 110 && bodyText.split('\n').length < 4) { p.classList.remove('clamp'); more.remove(); }
      else more.addEventListener('click', () => {
        const clamped = p.classList.toggle('clamp');
        more.textContent = clamped ? '더 보기' : '접기';
      });
    }
    const cbtn = $('.claude-copy', card);
    if (cbtn) cbtn.addEventListener('click', () => copyForClaude(cbtn, it));
    feed.appendChild(card);
  });

  const ghCount = state.issues.length;
  const note = $('#feedNote');
  note.textContent = ghCount
    ? `GitHub 이슈 ${ghCount}건 · 로컬 기록 ${state.feed.length}건을 합쳐 보여줍니다`
    : `GitHub 이슈 연결 전이라 로컬 기록 ${state.feed.length}건만 보여줍니다${state.issueError ? ` (${state.issueError})` : ''}`;

  // 상태바 숫자
  const todo = state.issues.filter(i => i.state === 'open' && !(i.labels || []).includes('진행중')).length;
  const doing = state.issues.filter(i => i.state === 'open' && (i.labels || []).includes('진행중')).length;
  const done = state.issues.filter(i => i.state === 'closed').length;
  const st = $('#statusText');
  st.textContent = `실시간 · 이슈 ${state.issues.length} · todo ${todo} · doing ${doing} · done ${done}`;
  $('#liveDot').classList.toggle('err', !!state.issueError && !state.issues.length);
}

/* ── 지시 입력 ── */
const ASSIGNEES = [
  { id: 'auto', name: '자동 배정', short: '자동', emoji: '🤖' },
  { id: 'boss', name: '대장', short: '1호', emoji: '👑' },
  { id: 'scout', name: '스카우터', short: '2호', emoji: '🔍' },
  { id: 'red', name: '레드팀', short: '3호', emoji: '😈' },
  { id: 'fin', name: '재무관', short: '4호', emoji: '🧮' },
  { id: 'build', name: '빌더', short: '5호', emoji: '🛠️' },
  { id: 'muse', name: '뮤즈', short: '뮤즈', emoji: '🎨' },
  { id: 'gemini', name: '제미나이', short: '제미나이', emoji: '✨' },
  { id: 'gpt', name: '챗GPT', short: '챗GPT', emoji: '🤖' },
  { id: 'claude', name: '클로드', short: '클로드', emoji: '🧠' }
];

// 자동 배정 — 분대 중 지금 쉬는 사람 우선, 없으면 2호 스카우터
// (외부 협력은 자동 실행이 없는 멤버가 있어 자동 배정 대상에서 뺐다 — gemini 키 등록 전·claude 온디맨드·gpt 반자동)
function autoTarget() {
  return state.team.find(m => (m.group || 'squad') === 'squad' && m.state === 'rest') || state.team[1] || state.team[0];
}

function renderAssignees() {
  const row = $('#assigneeRow');
  row.innerHTML = '';
  ASSIGNEES.forEach(a => {
    const m = a.id === 'auto' ? null : memberOf(a.id);
    const b = el('button', `assignee${state.assignee === a.id ? ' active' : ''}`);
    b.type = 'button';
    b.innerHTML = a.id === 'auto'
      ? `<span>${a.emoji}</span>${a.name}`
      : (m.num
        ? `<span class="a-num" style="background:${esc(m.accent || '#8C84A6')}">${m.num}</span>${a.name}`
        : `<img src="${m.avatar}" alt="">${a.name}`);
    b.addEventListener('click', () => {
      state.assignee = a.id;
      renderAssignees();
      $('#assigneePop').classList.remove('open');
    });
    row.appendChild(b);
  });
  const cur = ASSIGNEES.find(x => x.id === state.assignee) || ASSIGNEES[0];
  $('#assigneeToggle').textContent = cur.id === 'auto' ? '🤖 자동' : `${cur.emoji} ${cur.short || cur.name}`;
  updateComposerNote();
}

function updateComposerNote() {
  const a = ASSIGNEES.find(x => x.id === state.assignee) || ASSIGNEES[0];
  const note = $('#composerNote');
  if (a.id === 'auto') {
    const t = autoTarget();
    note.textContent = `자동 배정 · 지금 가장 한가한 ${t ? `${t.emoji} ${t.name}` : '2호 스카우터'}에게 갑니다`;
  } else {
    const m = memberOf(a.id);
    note.textContent = `${m.name}${m.alias ? `(${m.alias})` : ''}에게 배정 · 전송하면 GitHub 이슈 작성 화면이 열립니다`;
  }
}

function submitCommand(e) {
  e.preventDefault();
  const input = $('#commandInput');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  const a = ASSIGNEES.find(x => x.id === state.assignee) || ASSIGNEES[0];
  const target = a.id === 'auto' ? autoTarget() : memberOf(a.id);
  const title = `[지시] ${text.slice(0, 70)}`;
  const body = [
    text,
    '',
    '---',
    `담당: ${target.name}${target.alias ? ` (${target.alias})` : ''} — ${target.role}`,
    `보낸 곳: 바오바오 오피스 대시보드`,
    `시각: ${new Date().toLocaleString('ko-KR', { hour12: false })}`
  ].join('\n');
  const labels = ['지시', target.label || target.name].filter(Boolean).join(',');
  const url = `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=${encodeURIComponent(labels)}`;
  window.open(url, '_blank', 'noopener');
  input.value = '';
  $('#assigneePop').classList.remove('open');
  toast('GitHub 이슈 작성 화면을 열었어요 — 내용 확인 후 등록하세요');
}

/* ── 유틸 ── */
let toastTimer = null;
function toast(msg) {
  let t = $('#toast');
  if (!t) {
    t = el('div', '');
    t.id = 'toast';
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:rgba(31,27,46,.92);color:#fff;font-size:12px;font-weight:700;padding:10px 16px;border-radius:999px;z-index:80;max-width:88vw;text-align:center;box-shadow:0 10px 24px rgba(20,10,50,.3);transition:opacity .2s';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = '0'; }, 2600);
}

/* ── 이벤트 ── */
function wire() {
  $('#btnCollapseOffice').addEventListener('click', e => {
    const card = $('#officeCard');
    const collapsed = card.classList.toggle('collapsed');
    e.currentTarget.textContent = collapsed ? '펼치기' : '접기';
    e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  });
  $('#btnBossRoom').addEventListener('click', () => {
    const card = $('#officeCard');
    card.classList.remove('collapsed');
    $('#btnCollapseOffice').textContent = '접기';
    openMember(state.team[0]);
  });
  $('#btnRefresh').addEventListener('click', refreshAll);
  $('#btnRefreshTop').addEventListener('click', refreshAll);
  $('#btnIssuesTop').addEventListener('click', () => {
    state.catFilter = '전체'; state.dateFilter = '전체'; renderFilters(); renderFeed();
    $('#feed').scrollIntoView({ behavior: 'smooth' });
  });
  $('#btnSynapseTop').addEventListener('click', openSynapse);
  $('#navSynapse').addEventListener('click', openSynapse);
  $('#btnSynapseOpen').addEventListener('click', openSynapse);
  $('#navOffice').addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    $('#navOffice').classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  const modal = $('#synapseModal');
  modal.addEventListener('click', e => {
    if (e.target.dataset.close) closeSynapse();
  });
  $('#memberModal').addEventListener('click', e => {
    if (e.target.dataset.close) { closeMember(); return; }
    if (e.target.closest('#btnMemberFeed')) {
      const m = state.team.find(t => t.id === state.memberId);
      closeMember();
      if (m) showMemberFeed(m);
    }
  });
  $('#docModal').addEventListener('click', e => {
    if (e.target.dataset.close) closeDoc();
  });
  const copyModal = $('#copyModal');
  if (copyModal) {
    copyModal.addEventListener('click', e => {
      if (e.target.dataset.copyClose) { closeCopyModal(); return; }
      const ta = $('#copyArea');
      if (e.target.id === 'btnSelectArea') {
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        ta.scrollTop = 0;
        return;
      }
      if (e.target.id === 'btnCopyArea') {
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        toast(ok ? '복사됐어요 — 클로드에 붙여넣으세요' : '복사가 막혔어요 — 글을 길게 눌러 모두 선택 후 복사해 주세요');
      }
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSynapse(); closeMember(); closeDoc(); closeCopyModal(); }
  });
  renderDocLinks();
  $('#btnCopySynapse').addEventListener('click', e => copySynapse(e.currentTarget, $('#copyNote')));
  $('#btnCopySynapse2').addEventListener('click', e => copySynapse(e.currentTarget, $('#copyNote2')));
  $('#composer').addEventListener('submit', submitCommand);
  $('#assigneeToggle').addEventListener('click', e => {
    e.stopPropagation();
    $('#assigneePop').classList.toggle('open');
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#assigneePop') && !e.target.closest('#assigneeToggle')) {
      $('#assigneePop').classList.remove('open');
    }
  });
}

function openSynapse() {
  const modal = $('#synapseModal');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#navSynapse').classList.add('active');
  $('#navOffice').classList.remove('active');
}
function closeSynapse() {
  const modal = $('#synapseModal');
  if (modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
  $('#navSynapse').classList.remove('active');
  $('#navOffice').classList.add('active');
}

async function refreshAll() {
  const btn = $('#btnRefresh');
  btn.textContent = '새로고침 중…';
  try {
    await loadLocal();
    await loadIssues();
    renderOffice();
    renderSynapse();
    renderFilters();
    renderFeed();
    renderAssignees();
  } catch (e) {
    $('#statusText').textContent = `불러오기 실패: ${e.message}`;
    $('#liveDot').classList.add('err');
  } finally {
    btn.textContent = '새로고침';
  }
}

async function boot() {
  wire();
  renderDocLinks();
  await refreshAll();
  // 60초마다 자동 갱신
  setInterval(async () => {
    await loadIssues();
    renderFilters();
    renderFeed();
  }, 60000);
}

boot();
