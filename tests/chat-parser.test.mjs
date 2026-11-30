/* 바오바오 단톡방 · 호출 파서 단위 테스트
 * 실행:  deno run -A tests/chat-parser.test.mjs
 *        node tests/chat-parser.test.mjs        (Node 18+)
 *
 * 경계 케이스 20개 이상 — 문두 호칭·조사·화살표 순서·전체 호출·오탐 방지·기존 @멘션 호환.
 */
import '../chat/parser.js';

const P = globalThis.BaobaoParser;
if (!P) {
  console.error('✗ chat/parser.js 를 불러오지 못했습니다');
  process.exit(1);
}

let pass = 0;
const fails = [];

function check(name, text, expected, options) {
  const plan = P.resolveTargets(text, options);
  const got = plan.agents.join(',');
  const want = expected.join(',');
  const ok = got === want;
  if (ok) pass++;
  else fails.push({ name, text, want, got, plan: JSON.stringify(plan) });
  const mark = ok ? '✓' : '✗';
  console.log(`${mark} ${name}  ← "${text}"  → [${plan.agents.join(' → ') || '없음'}]${plan.ordered ? ' (순서 지정)' : ''}${plan.everyone ? ' (전체)' : ''}`);
  return plan;
}

function checkFlag(name, condition, detail) {
  if (condition) pass++;
  else fails.push({ name, want: 'true', got: String(detail ?? condition) });
  console.log(`${condition ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
}

/* ── 1. 기존 @멘션 100% 호환 ─────────────────────────── */
check('@멘션 단독', '@뮤즈 테스트', ['muse']);
check('@멘션 여러 명', '@뮤즈 @클로드 각각 봐줘', ['muse', 'claude']);
const everyoneAt = check('@전체', '@전체 이거 봐', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
checkFlag('@전체 플래그', everyoneAt.everyone === true);
check('@다들 문장 중간', '이거 @다들 봐줘', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('@all', '@all 정리해줘', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('@모두', '@모두 출발', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('@ALL (대문자)', '@ALL 다 같이 봐', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('@ALL 단독 (칩 클릭)', '@ALL', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
const everyoneJeon = check('@전원', '@전원 모여', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
checkFlag('@전원 플래그', everyoneJeon.everyone === true);

/* ── 2. @ 없는 문두 호칭 + 조사 ──────────────────────── */
check('문두 호칭 + 야', '뮤즈야 테스트', ['muse']);
check('문두 호칭 + 한테', '클로드한테 물어봐', ['claude']);
check('문두 호칭 + 에게', '챗GPT에게 정리해달라 해', ['chatgpt']);
check('문두 호칭 + 께', '바오바오께 물어볼래', ['baobab']);
check('문두 호칭만 (조사 없음)', '바오바오 오늘 뭐 해?', ['baobab']);
check('문두 호칭 + 쉼표', '제미나이, 이거 요약해줘', ['gemini']);

/* ── 3. 화살표 순서 지정 ─────────────────────────────── */
const seq1 = check('화살표 → 순서', '바오바오 → 클로드 테스트', ['baobab', 'claude']);
checkFlag('화살표 순서 플래그', seq1.ordered === true);
check('화살표 -> 순서 (오피스 순서 역순 아님)', '제미나이 -> 바오바오 순서로 말해', ['gemini', 'baobab']);
check('화살표 3인 순서 그대로', '클로드 → 뮤즈 → 바오바오 순서로', ['claude', 'muse', 'baobab']);
check('화살표 + 조사', '뮤즈야 → 클로드한테 순서로 봐', ['muse', 'claude']);
check('화살표 뒤가 없어도 첫 호칭은 살림', '바오바오 →', ['baobab']);

/* ── 4. 전체 호출 (문두) ─────────────────────────────── */
const shortAll = check('비서들 출첵', '비서들 출첵!', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
checkFlag('비서들 플래그', shortAll.everyone === true && shortAll.shortAll === true);
check('출첵 한 단어', '출첵', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('출첵해줘', '출첵해줘', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('문두 다들', '다들 이거 봐', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('문두 전원', '전원 이거 봐', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('문두 전체', '전체 출발', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
check('문두 모두', '모두 정리해줘', ['baobab', 'muse', 'gemini', 'chatgpt', 'claude']);
checkFlag('출첵은 문두에서만', P.resolveTargets('오늘 출첵은 나중에 하자').agents.length === 0,
  JSON.stringify(P.resolveTargets('오늘 출첵은 나중에 하자').agents));

/* ── 5. 단순 언급 오탐 방지 (핵심) ───────────────────── */
check('앞 호칭 뒤 본문 이름은 언급', '바오바오, 아까 뮤즈 답 좀 요약해줘', ['baobab']);
check('앞 호칭 + 쉼표 뒤 맨이름은 언급', '바오바오, 뮤즈 답 비교해봐', ['baobab']);
check('본문 맨이름만으로는 호출 안 함', '아까 뮤즈 답 좀 요약해줘', []);
check('주격 조사 붙은 이름은 언급', '제미나이가 말한 대로 하자', []);
check('본문 이름 + 도 는 언급(회상)', '뮤즈도 그렇게 말했어', []);
check('문두 이름 + 도 도 호출 아님', '뮤즈도 그렇게 말했었지', []);
check('본문 이름 + 는 은 언급', '클로드는 뭐라고 했지', []);
check('문두 호칭 + 조사 붙은 동료는 같이 호출', '바오바오, 제미나이랑 같이 봐봐', ['baobab', 'gemini']);
check('본문에 조사 붙은 호칭은 호출', '그거 그냥 클로드한테 물어보자', ['claude']);

/* ── 6. 교통정리 OFF/ON 과 그 밖의 경계 ──────────────── */
const off = P.resolveTargets('오늘 날씨 좋네', { traffic: false });
checkFlag('교통정리 OFF + 호출 없음 → 5인 전원', off.agents.join(',') === 'baobab,muse,gemini,chatgpt,claude' && off.auto === true, JSON.stringify(off));
const on = P.resolveTargets('오늘 날씨 좋네', { traffic: true });
checkFlag('교통정리 ON + 호출 없음 → 아무도 답 안 함', on.agents.length === 0, JSON.stringify(on));
check('같은 사람 두 번 불러도 한 번', '뮤즈야 뮤즈야 이거 봐', ['muse']);
check('처럼 붙은 비유는 호출 아님', '뮤즈처럼 말해줘', []);
check('처럼 붙은 문두 비유도 호출 아님', '뮤즈처럼 해줘', []);
check('문두 호칭 + 이랑 사슬', '제미나이랑 뮤즈 둘 다 봐줘', ['muse', 'gemini']);
check('영문 별명', 'muse 이거 어때', ['muse']);
check('문두 호칭 뒤 화살표 3인 + 조사', '바오바오 → 챗GPT → 제미나이 순서로 말해', ['baobab', 'chatgpt', 'gemini']);

/* ── 7. 자율 티키타카 — 답변에서 다음 멤버 짚기 ─────────── */
function checkNext(name, text, self, expected) {
  const got = P.nextAgentHint(text, { self });
  const ok = got === expected;
  if (ok) pass++;
  else fails.push({ name, text, want: String(expected), got: String(got) });
  console.log(`${ok ? '✓' : '✗'} ${name}  ← "${text}"  → ${got || '없음'}`);
}

checkNext('이름 + 야 호출', '오 그거 괜찮다. 클로드야, 이 부분 허점 없나 한번 봐줄래?', 'muse', 'claude');
checkNext('이름 + 한테 호출', '그건 내가 말했어. 뮤즈한테 물어보자.', 'gemini', 'muse');
checkNext('자기 자신은 건너뜀', '클로드야 봐줄래? 아니 이건 제미나이한테 물어보자.', 'claude', 'gemini');
checkNext('맨이름·주격은 이어가기 아님', '클로드가 말한 것처럼 하자.', 'muse', null);
checkNext('호칭이 없으면 null', '오케이, 방향은 나쁘지 않은데 순서를 좀 잡자.', 'baobab', null);
checkNext('NEXT 마커 우선', '정리해볼게. [[NEXT:뮤즈]]', 'baobab', 'muse');
checkNext('마커가 자시면 다음 호칭', '정리해볼게. [[NEXT:@@@]] 챗GPT한테 넘길게', 'baobab', 'chatgpt');

/* ── 결과 ───────────────────────────────────────────── */
console.log('');
if (fails.length) {
  console.error(`✗ 실패 ${fails.length}건 / 통과 ${pass}건`);
  fails.forEach((f) => console.error(`   · ${f.name} — "${f.text}" 기대 [${f.want}] 실제 [${f.got}] ${f.plan || ''}`));
  process.exit(1);
}
console.log(`✓ 파서 테스트 ${pass}건 전부 통과`);
