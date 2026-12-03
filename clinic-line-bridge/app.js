/* =========================================================
   Clinic LINE Bridge — demo logic
   - curated medical/booking phrase dictionary
   - MyMemory free translation API (ja<->ko) with cache + timeout
   - graceful, honest fallback (never sends garbage to the customer)
   ========================================================= */

/* ------------------------- i18n ------------------------- */
const I18N = {
  ja: {
    'brand.sub': '病院公式LINE 自動翻訳デスク',
    'badge.api': 'LINE Messaging API 連携状況：デモ',
    'list.title': 'お問い合わせ',
    'list.sub': 'LINE公式アカウント',
    'list.unread': '未読',
    'list.you': 'あなた：',
    'list.clinicMeta': '福岡・博多｜公式アカウント連携済み',
    'list.empty': '該当するお問い合わせはありません',
    'demo.note': '※ 表示内容はデモ用のサンプルです。実際の送受信は行われません。',
    'filter.all': 'すべて',
    'filter.open': '未対応',
    'filter.active': '対応中',
    'filter.done': '完了',
    'chat.translateBar': '韓国語 → 日本語（受信翻訳）／ 日本語 → 韓国語（送信翻訳）',
    'engine.name': '辞書 + MyMemory',
    'quick.title': 'よく使う返信',
    'preview.hide': 'プレビュー非表示',
    'preview.show': 'プレビュー表示',
    'preview.hide.title': 'お客様のLINE画面を隠して、翻訳画面を広げます',
    'preview.show.title': 'お客様のLINE画面をもう一度表示します',
    'composer.preview': 'お客様に届く韓国語',
    'composer.placeholder': '日本語で入力（お客様には韓国語で届きます）',
    'composer.send': '送信',
    'composer.hint': 'Enterで送信／Shift + Enterで改行',
    'phone.title': 'お客様のLINE画面',
    'phone.sub': '韓国語でリアルタイム表示',
    'phone.toggle': 'お客様画面',
    'phone.foot': 'スタッフが「送信」を押すと、お客様のLINEに韓国語で届きます。',
    'status.new': '新規',
    'status.reserved': '予約確認',
    'status.active': '対応中',
    'status.done': '完了',
    'msg.auto': '自動翻訳（日本語）',
    'msg.orig': '韓国語原文を見る',
    'msg.staff': 'スタッフ送信（日本語）',
    'msg.delivered': 'お客様に届いた韓国語',
    'msg.sent': '送信済み',
    'msg.sending': '送信中…',
    'msg.failed': '翻訳できませんでした（再送信してください）',
    'msg.retry': '再送信',
    'src.dict': '辞書',
    'src.api': 'AI翻訳',
    'src.fallback': '簡易翻訳',
    'modal.kicker': 'ご提案資料',
    'modal.title': 'LINE公式アカウントとの連携について',
    'modal.lead': 'いまお使いのLINE公式アカウント（QRコード・友だち）はそのまま。新しいアカウントを作る必要はありません。',
    'modal.status': '接続状態：デモ（実データの送受信は行いません）'
  },
  ko: {
    'brand.sub': '병원 공식 LINE 자동번역 데스크',
    'badge.api': 'LINE Messaging API 연동 상태: 데모',
    'list.title': 'LINE 문의',
    'list.sub': '병원 공식 계정',
    'list.unread': '미읽음',
    'list.you': '나: ',
    'list.clinicMeta': '후쿠오카·하카타 | 공식 계정 연동됨',
    'list.empty': '해당하는 문의가 없습니다',
    'demo.note': '※ 표시된 내용은 데모용 샘플입니다. 실제 송수신은 이루어지지 않습니다.',
    'filter.all': '전체',
    'filter.open': '미대응',
    'filter.active': '대응 중',
    'filter.done': '완료',
    'chat.translateBar': '한국어 → 일본어(수신 번역) / 일본어 → 한국어(발신 번역)',
    'engine.name': '사전 + MyMemory',
    'quick.title': '자주 쓰는 답변',
    'preview.hide': '미리보기 숨기기',
    'preview.show': '미리보기 표시',
    'preview.hide.title': '손님 LINE 화면을 숨기고 번역 화면을 넓힙니다',
    'preview.show.title': '손님 LINE 화면을 다시 표시합니다',
    'composer.preview': '손님에게 전달될 한국어',
    'composer.placeholder': '일본어로 입력 (손님에게는 한국어로 전달됩니다)',
    'composer.send': '전송',
    'composer.hint': 'Enter 전송 / Shift + Enter 줄바꿈',
    'phone.title': '손님 LINE 화면',
    'phone.sub': '한국어로 실시간 표시',
    'phone.toggle': '손님 화면',
    'phone.foot': '직원이 「전송」을 누르면 손님 LINE에 한국어로 도착합니다.',
    'status.new': '신규',
    'status.reserved': '예약 확인',
    'status.active': '대응 중',
    'status.done': '완료',
    'msg.auto': '자동 번역 (일본어)',
    'msg.orig': '한국어 원문 보기',
    'msg.staff': '직원 발신 (일본어)',
    'msg.delivered': '손님에게 전달된 한국어',
    'msg.sent': '전송됨',
    'msg.sending': '전송 중…',
    'msg.failed': '번역에 실패했습니다 (다시 전송해 주세요)',
    'msg.retry': '다시 전송',
    'src.dict': '사전',
    'src.api': 'AI 번역',
    'src.fallback': '간이 번역',
    'modal.kicker': '제안 자료',
    'modal.title': 'LINE 공식 계정 연동 안내',
    'modal.lead': '지금 쓰고 계신 LINE 공식 계정(QR 코드·친구)을 그대로 사용합니다. 새 계정을 만들 필요가 없습니다.',
    'modal.status': '연결 상태: 데모 (실제 데이터 송수신 없음)'
  }
};

let lang = 'ja';
const t = (k) => (I18N[lang] && I18N[lang][k]) || (I18N.ja[k] || k);

/* ------------------------- data ------------------------- */
const CUSTOMERS = [
  {
    id: 'choi', ko: '최유진', ja: 'チェ・ユジン', initial: '최', avatarClass: 'a4',
    subJa: '注射後の腫れ・痛み（昨日接種）｜再診',
    subKo: '주사 후 붓기·통증 (어제 접종) | 재진',
    status: 'new', unread: 2,
    messages: [
      { from: 'customer', time: '16:58',
        ko: '어제 저녁에 주사 맞은 부위가 아직 붓고 아픈데 괜찮은 건가요?',
        ja: '昨日の夜に注射した部分がまだ腫れていて痛いのですが、大丈夫でしょうか？' },
      { from: 'customer', time: '17:03',
        ko: '열은 없는데, 눌러보면 아파요.',
        ja: '熱はないのですが、押すと痛みます。' }
    ]
  },
  {
    id: 'kim', ko: '김지수', ja: 'キム・ジス', initial: '김', avatarClass: '',
    subJa: '初診・マウンジャロ2.5mg希望｜韓国から・パスポートあり',
    subKo: '초진 · 마운자로 2.5mg 희망 | 한국 방문 · 여권 소지',
    status: 'reserved', unread: 2,
    messages: [
      { from: 'customer', time: '16:38',
        ko: '안녕하세요, 마운자로 2.5mg 초진 예약을 하고 싶은데 이번 주 금요일 오후에 가능할까요?',
        ja: 'こんにちは。マウンジャロ2.5mgの初診予約をしたいのですが、今週金曜日の午後は空いていますか？' },
      { from: 'customer', time: '16:39',
        ko: '한국에서 왔고 여권은 가지고 있어요.',
        ja: '韓国から来ました。パスポートは持っています。' },
      { from: 'customer', time: '16:41',
        ko: '그리고 첫 방문이면 진료비가 얼마 정도인가요?',
        ja: 'それと、初めての受診だと診察代はどのくらいかかりますか？' },
      { from: 'staff', time: '16:42', src: 'dict',
        ja: 'ご希望の時間帯を確認いたします。少々お待ちください。',
        ko: '희망하시는 시간대를 확인해 드리겠습니다. 잠시만 기다려 주세요.' }
    ]
  },
  {
    id: 'park', ko: '박민준', ja: 'パク・ミンジュン', initial: '박', avatarClass: 'a2',
    subJa: '再診｜12/10(木) 14:00 予約 → 16:00へ変更希望',
    subKo: '재진 | 12/10(목) 14:00 예약 → 16:00 변경 희망',
    status: 'active', unread: 1,
    messages: [
      { from: 'customer', time: '15:02',
        ko: '12월 10일 오후 2시에 2명으로 예약했는데, 4시로 변경할 수 있을까요?',
        ja: '12月10日の午後2時に2名で予約したのですが、16時に変更できますか？' },
      { from: 'staff', time: '15:08', src: 'dict',
        ja: 'かしこまりました。16時への変更で承ります。',
        ko: '알겠습니다. 16시로 변경 접수하겠습니다.' },
      { from: 'customer', time: '15:20',
        ko: '감사합니다! 혹시 예약금은 따로 없나요?',
        ja: 'ありがとうございます！予約金は別途かかりますか？' }
    ]
  },
  {
    id: 'lee', ko: '이서연', ja: 'イ・ソヨン', initial: '이', avatarClass: 'a3',
    subJa: '再診｜薬の保管方法・パスポート持参について',
    subKo: '재진 | 약 보관 방법·여권 지참 문의',
    status: 'done', unread: 0,
    messages: [
      { from: 'customer', time: '13:52',
        ko: '약은 냉장 보관해야 하나요?',
        ja: '薬は冷蔵で保管する必要がありますか？' },
      { from: 'staff', time: '13:58', src: 'dict',
        ja: 'はい、2〜8℃での冷蔵保管をお願いします。凍らせないようにご注意ください。',
        ko: '네, 2~8도에서 냉장 보관해 주세요. 얼리지 않도록 주의해 주세요.' },
      { from: 'customer', time: '14:05',
        ko: '네 알겠습니다. 병원 갈 때 여권 꼭 챙길게요.',
        ja: 'はい、わかりました。病院に行くときはパスポートを必ず持っていきます。' }
    ]
  }
];

const QUICK_REPLIES = [
  { icon: '✓', labelJa: '予約確定', labelKo: '예약 확정',
    ja: 'ご予約を確定いたしました。当日はパスポートをご持参ください。',
    ko: '예약이 확정되었습니다. 당일에는 여권을 지참해 주세요.' },
  { icon: '✈', labelJa: 'パスポート必須', labelKo: '여권 필수',
    ja: 'ご来院の際は、パスポート（原本）を必ずお持ちください。',
    ko: '내원하실 때 여권(원본)을 꼭 지참해 주세요.' },
  { icon: '◉', labelJa: '在庫あり', labelKo: '재고 있음',
    ja: 'ご希望のお薬は在庫がございます。本日お受け取りいただけます。',
    ko: '원하시는 약은 재고가 있습니다. 오늘 수령하실 수 있습니다.' },
  { icon: '¥', labelJa: '初診料の案内', labelKo: '초진료 안내',
    ja: '初診料は3,300円です。お支払いは現金またはクレジットカードがご利用いただけます。',
    ko: '초진료는 3,300엔입니다. 결제는 현금 또는 신용카드로 가능합니다.' }
];

const STATUS_DOT = { new: '#1E5FBF', reserved: '#3B4CB8', active: '#D08A00', done: '#8B9AAB' };

/* ------------------- translation dictionary ------------------- */
const norm = (s) => String(s || '')
  .replace(/[。．.、，,！!？?…\s\u3000「」『』（）()]/g, '')
  .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
  .toLowerCase();

const PHRASES = {
  'ご予約を確定いたしました': '예약이 확정되었습니다',
  'ご予約を確定しました': '예약이 확정되었습니다',
  'ご予約を確定いたしました当日はパスポートをご持参ください': '예약이 확정되었습니다. 당일에는 여권을 지참해 주세요',
  'ご来院の際はパスポート原本を必ずお持ちください': '내원하실 때 여권 원본을 꼭 지참해 주세요',
  'ご希望のお薬は在庫がございます本日お受け取りいただけます': '원하시는 약은 재고가 있습니다. 오늘 수령하실 수 있습니다',
  '初診料は3300円ですお支払いは現金またはクレジットカードがご利用いただけます': '초진료는 3,300엔입니다. 결제는 현금 또는 신용카드로 가능합니다',
  'ご予約を承りました': '예약을 접수했습니다',
  '予約を承りました': '예약을 접수했습니다',
  'ご予約ありがとうございます': '예약해 주셔서 감사합니다',
  'かしこまりました': '알겠습니다',
  '承知いたしました': '알겠습니다',
  '少々お待ちください': '잠시만 기다려 주세요',
  '少々お待ちいただけますか': '잠시만 기다려 주실 수 있나요',
  'ありがとうございます': '감사합니다',
  '申し訳ございません': '죄송합니다',
  'パスポートを必ずお持ちください': '여권을 꼭 지참해 주세요',
  'ご来院の際はパスポート原本を必ずお持ちください': '내원하실 때 여권 원본을 꼭 지참해 주세요',
  '在庫がございます': '재고가 있습니다',
  'ご希望のお薬は在庫がございます': '원하시는 약은 재고가 있습니다',
  '初診料は3300円です': '초진료는 3,300엔입니다',
  'お支払いは現金またはクレジットカードがご利用いただけます': '결제는 현금 또는 신용카드로 가능합니다',
  '本日は満席です': '오늘은 예약이 마감되었습니다',
  '明日の午前は空いております': '내일 오전은 예약 가능합니다',
  '今週の金曜日は空いております': '이번 주 금요일은 예약 가능합니다',
  '何時ごろがご希望ですか': '몇 시쯤을 원하시나요',
  'お名前をお願いします': '성함을 부탁드립니다',
  '冷蔵で保管してください': '냉장 보관해 주세요',
  '2〜8℃での冷蔵保管をお願いします': '2~8도에서 냉장 보관해 주세요',
  '副作用が出た場合はすぐにご連絡ください': '부작용이 나면 바로 연락해 주세요',
  '予約を変更いたしました': '예약을 변경했습니다',
  'キャンセルを承りました': '취소 접수했습니다',
  '当日は保険証をご持参ください': '당일에는 보험증을 지참해 주세요',
  '診察は約15分です': '진찰은 약 15분입니다',
  'ご来院をお待ちしております': '내원하시기를 기다리겠습니다',
  'またのご来院をお待ちしております': '다음 내원을 기다리겠습니다',
  'お気をつけてお越しください': '조심해서 오세요',
  '写真を送っていただけますか': '사진을 보내 주실 수 있나요',
  '確認いたします': '확인하겠습니다',
  '確認しました': '확인했습니다',
  '大丈夫です': '괜찮습니다',
  '問題ありません': '문제없습니다',
  'はい': '네',
  'いいえ': '아니요',
  'お大事にしてください': '몸조리 잘하세요',
  'またご連絡ください': '다시 연락 주세요'
};

const WORDS = {
  'ご予約': '예약', '予約': '예약', '確定': '확정', '承ります': '접수하겠습니다',
  '承りました': '접수했습니다', '変更': '변경', 'キャンセル': '취소',
  '本日': '오늘', '今日': '오늘', '明日': '내일', '午前': '오전', '午後': '오후',
  '初診料': '초진료', '再診': '재진', '初診': '초진', '保険証': '보험증',
  'パスポート': '여권', '在庫': '재고', 'お薬': '약', '薬': '약',
  '注射': '주사', '診察': '진찰', '診療': '진료', '医師': '의사', '看護師': '간호사',
  '支払い': '결제', '現金': '현금', 'クレジットカード': '신용카드',
  '冷蔵': '냉장', '保管': '보관', '副作用': '부작용', '来院': '내원',
  '受付': '접수', '満席': '만석', '問診票': '문진표', '領収書': '영수증',
  '料金': '요금', '費用': '비용', '無料': '무료', '大丈夫': '괜찮',
  '痛み': '통증', '腫れ': '붓기', '熱': '열', '写真': '사진', '確認': '확인',
  '連絡': '연락', '必要': '필요', '可能': '가능', '対応': '대응', '完了': '완료',
  '新規': '신규', 'お客様': '고객님', '様': '님', '時間': '시간', '今日中': '오늘 중',
  '空いて': '비어', '予約枠': '예약 자리', '服用': '복용', '保管方法': '보관 방법',
  '円': '엔', '時': '시', '分': '분', '日': '일', '週': '주'
};

const WORD_KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);

/* --------------------- translation engine --------------------- */
const cache = new Map();
const CACHE_KEY = 'clb.trans-cache.v1';
try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  Object.keys(saved).forEach((k) => cache.set(k, saved[k]));
} catch (e) { /* ignore */ }

function saveCache() {
  try {
    const obj = {};
    let i = 0;
    cache.forEach((v, k) => { if (i++ < 300) obj[k] = v; });
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (e) { /* ignore */ }
}

const apiState = { failures: 0, blockedUntil: 0 };

async function myMemory(text, from, to) {
  const key = `${from}|${to}|${text}`;
  if (cache.has(key)) return cache.get(key);
  if (Date.now() < apiState.blockedUntil) return null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('http ' + res.status);
    const json = await res.json();
    let out = json && json.responseData && json.responseData.translatedText;
    if (typeof out !== 'string') throw new Error('no text');
    out = out.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
    if (!out || /MYMEMORY WARNING|NO QUERY SPECIFIED|QUERY LENGTH LIMIT/i.test(out)) throw new Error('bad');
    if (norm(out) === norm(text)) throw new Error('untranslated');
    cache.set(key, out);
    saveCache();
    apiState.failures = 0;
    return out;
  } catch (e) {
    apiState.failures += 1;
    if (apiState.failures >= 2) apiState.blockedUntil = Date.now() + 60 * 1000;
    return null;
  }
}

/* dictionary composition, used only when the API is unavailable */
function composeJaToKo(text) {
  let out = '';
  let matched = 0;
  let i = 0;
  const src = text;
  while (i < src.length) {
    let hit = null;
    for (const k of WORD_KEYS) {
      if (src.startsWith(k, i)) { hit = k; break; }
    }
    if (hit) {
      out += WORDS[hit];
      matched += hit.length;
      i += hit.length;
    } else {
      out += src[i];
      i += 1;
    }
  }
  const meaningful = src.replace(/[\s。．.、，,！!？?…]/g, '').length || 1;
  const coverage = matched / meaningful;
  out = out.replace(/\s+/g, ' ').trim();
  return { text: out, coverage };
}

async function translateJaToKo(text) {
  const clean = String(text || '').trim();
  if (!clean) return { ok: false, text: '', src: 'none' };
  const key = norm(clean);
  if (PHRASES[key]) return { ok: true, text: PHRASES[key], src: 'dict' };

  const api = await myMemory(clean, 'ja', 'ko');
  if (api) return { ok: true, text: api, src: 'api' };

  const comp = composeJaToKo(clean);
  if (comp.coverage >= 0.45) return { ok: true, text: comp.text, src: 'fallback' };
  return { ok: false, text: '', src: 'none' };
}

/* --------------------------- state --------------------------- */
const state = { activeId: 'kim', filter: 'all', sending: false, previewOpen: true };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const findCustomer = (id) => CUSTOMERS.find((c) => c.id === id);
const activeCustomer = () => findCustomer(state.activeId);
const lastMsg = (c) => c.messages[c.messages.length - 1] || { time: '' };
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/* --------------------------- render --------------------------- */
function customerName(c) {
  return lang === 'ja' ? c.ja : c.ko;
}
function customerAltName(c) {
  return lang === 'ja' ? c.ko : c.ja;
}

function renderList() {
  const el = $('#customerList');
  const items = CUSTOMERS.slice().sort((a, b) => (lastMsg(b).time || '').localeCompare(lastMsg(a).time || ''))
    .filter((c) => {
      if (state.filter === 'all') return true;
      if (state.filter === 'open') return c.status === 'new' || c.unread > 0;
      if (state.filter === 'active') return c.status === 'active';
      if (state.filter === 'done') return c.status === 'done';
      return true;
    });

  if (!items.length) {
    el.innerHTML = `<p class="list-empty">${esc(t('list.empty'))}</p>`;
    return;
  }

  el.innerHTML = items.map((c) => {
    const m = lastMsg(c);
    let preview = (m.from === 'staff' ? t('list.you') : '') + (m.ja || '');
    if (lang === 'ko') preview = (m.from === 'staff' ? t('list.you') : '') + (m.ko || m.ja || '');
    if (preview.length > 40) preview = preview.slice(0, 40) + '…';
    return `
      <button type="button" class="customer ${c.id === state.activeId ? 'active' : ''}" data-id="${c.id}">
        <div class="avatar ${c.avatarClass}">${esc(c.initial)}</div>
        <div class="cust-main">
          <div class="cust-top">
            <span class="cust-name">${esc(customerName(c))}</span>
            <span class="cust-name-ja">${esc(customerAltName(c))}</span>
            <span class="cust-time">${esc(m.time || '')}</span>
          </div>
          <div class="cust-preview">${esc(preview)}</div>
          <div class="cust-bottom">
            <span class="status-pill ${c.status}">${esc(t('status.' + c.status))}</span>
            <span class="unread ${c.unread ? '' : 'zero'}">${c.unread > 99 ? '99+' : c.unread}</span>
          </div>
        </div>
      </button>`;
  }).join('');

  el.querySelectorAll('.customer').forEach((btn) => {
    btn.addEventListener('click', () => selectCustomer(btn.dataset.id));
  });

  const total = CUSTOMERS.reduce((n, c) => n + (c.unread || 0), 0);
  $('#unreadTotal').textContent = total;
}

function renderChat() {
  const c = activeCustomer();
  if (!c) return;

  $('#chatAvatar').textContent = c.initial;
  $('#chatAvatar').className = 'avatar avatar-lg ' + (c.avatarClass || '');
  $('#chatName').textContent = customerName(c);
  $('#chatKoName').textContent = customerAltName(c);
  $('#chatSub').textContent = lang === 'ja' ? c.subJa : c.subKo;
  $('#statusSelect').value = c.status;
  $('#statusDot').style.background = STATUS_DOT[c.status] || '#1E5FBF';

  const box = $('#messages');
  let prevFrom = null;
  box.innerHTML = c.messages.map((m, idx) => {
    const grouped = prevFrom === m.from;
    prevFrom = m.from;
    if (m.from === 'customer') {
      return `
        <div class="msg customer ${grouped ? 'grouped' : ''} ${grouped ? 'time-only' : ''}">
          <div class="msg-avatar">${esc(c.initial)}</div>
          <div class="msg-body">
            <div class="msg-meta">
              ${grouped ? '' : `<span class="badge-auto">${esc(t('msg.auto'))}</span>`}
              <span class="msg-time">${esc(m.time)}</span>
            </div>
            <div class="bubble">
              <p class="bubble-main">${esc(m.ja)}</p>
              <details class="orig">
                <summary>${esc(t('msg.orig'))}</summary>
                <p>${esc(m.ko)}</p>
              </details>
            </div>
          </div>
        </div>`;
    }
    const failed = m.failed;
    return `
      <div class="msg staff ${grouped ? 'grouped' : ''} ${grouped ? 'time-only' : ''}" data-idx="${idx}">
        <div class="msg-body">
          <div class="msg-meta">
            ${grouped ? '' : `<span class="badge-staff">${esc(t('msg.staff'))}</span>`}
            <span class="msg-time">${esc(m.time)}</span>
          </div>
          <div class="bubble">
            <p class="bubble-main">${esc(m.ja)}</p>
            <div class="bubble-sub">
              <span class="sub-label">${esc(t('msg.delivered'))}</span>
              ${m.pending
                ? `<p class="sub-pending"><span class="spinner"></span>${esc(t('msg.sending'))}</p>`
                : failed
                  ? `<p class="sub-pending" style="color:#B4453A">${esc(t('msg.failed'))}</p>`
                  : `<p>${esc(m.ko)}</p>`}
            </div>
          </div>
          <div class="msg-status">${failed
            ? `<button type="button" class="retry-btn" data-retry="${idx}">${esc(t('msg.retry'))}</button>`
            : `<span class="tick">✓✓</span> ${esc(t('msg.sent'))}`}</div>
        </div>
      </div>`;
  }).join('');

  box.querySelectorAll('[data-retry]').forEach((b) => {
    b.addEventListener('click', () => retryMessage(Number(b.dataset.retry)));
  });

  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function renderPhone() {
  const c = activeCustomer();
  const box = $('#phoneChat');
  if (!c) { box.innerHTML = ''; return; }

  box.innerHTML = c.messages.map((m) => {
    if (m.from === 'customer') {
      return `
        <div class="lm me">
          <div class="lm-body">
            <div class="lm-row">
              <span class="lm-time">${esc(m.time)}</span>
              <div class="lm-bubble">${esc(m.ko)}</div>
            </div>
          </div>
        </div>`;
    }
    return `
      <div class="lm them">
        <div class="lm-avatar">み</div>
        <div class="lm-body">
          <div class="lm-row">
            <div class="lm-bubble">${m.pending ? `<span class="lm-pending">…</span>` : esc(m.ko || '')}</div>
            <span class="lm-time">${esc(m.time)}</span>
          </div>
        </div>
      </div>`;
  }).join('');

  requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
}

function renderQuickReplies() {
  const bar = $('#quickGrid');
  bar.innerHTML = QUICK_REPLIES.map((q, i) => {
    const main = lang === 'ja' ? q.labelJa : q.labelKo;
    const alt = lang === 'ja' ? q.labelKo : q.labelJa;
    return `
    <button type="button" class="quick-chip" data-q="${i}" title="${esc(alt)}">
      <span class="qico" aria-hidden="true">${q.icon}</span>
      <span class="qja">${esc(main)}</span>
    </button>`;
  }).join('');

  bar.querySelectorAll('.quick-chip').forEach((b) => {
    b.addEventListener('click', () => applyQuickReply(QUICK_REPLIES[Number(b.dataset.q)]));
  });
}

function renderAll() {
  renderList();
  renderChat();
  renderPhone();
  renderQuickReplies();
}

/* --------------------------- actions --------------------------- */
function selectCustomer(id) {
  state.activeId = id;
  const c = findCustomer(id);
  if (c) c.unread = 0;
  renderAll();
}

function applyQuickReply(q) {
  const input = $('#composerInput');
  input.value = q.ja;
  input.focus();
  autoGrow();
  showPreview(q.ko, 'dict', q.ja);
  input.setSelectionRange(input.value.length, input.value.length);
}

function autoGrow() {
  const input = $('#composerInput');
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 104) + 'px';
}

let previewTimer = null;
let previewSeq = 0;
let previewState = { source: '', ko: '', src: '' };

function showPreview(text, src, source) {
  const wrap = $('#composerPreview');
  const textEl = $('#composerPreviewText');
  const srcEl = $('#composerPreviewSrc');
  previewState = { source: typeof source === 'string' ? source : '', ko: text || '', src: src || '' };
  if (!text) { wrap.hidden = true; return; }
  textEl.textContent = text;
  srcEl.textContent = src ? t('src.' + src) : '';
  wrap.hidden = false;
}

function updatePreviewSoon() {
  const text = $('#composerInput').value.trim();
  clearTimeout(previewTimer);
  if (!text) { showPreview('', ''); return; }
  const seq = ++previewSeq;
  previewTimer = setTimeout(async () => {
    const res = await translateJaToKo(text);
    if (seq !== previewSeq) return;
    if (res.ok) showPreview(res.text, res.src, text);
    else showPreview('—', 'none', text);
  }, 550);
}

async function sendMessage() {
  const input = $('#composerInput');
  const text = input.value.trim();
  if (!text || state.sending) return;

  const c = activeCustomer();
  if (!c) return;

  state.sending = true;
  const cached = (previewState.source === text && previewState.ko && previewState.ko !== '—')
    ? previewState
    : null;
  const msg = { from: 'staff', ja: text, ko: '', time: nowHHMM(), pending: true };
  c.messages.push(msg);
  input.value = '';
  autoGrow();
  showPreview('', '');
  if (c.status === 'new') c.status = 'active';

  renderChat();
  renderPhone();
  renderList();

  const res = cached
    ? { ok: true, text: cached.ko, src: cached.src }
    : await translateJaToKo(text);
  msg.pending = false;
  if (res.ok) {
    msg.ko = res.text;
    msg.src = res.src;
  } else {
    msg.failed = true;
  }
  state.sending = false;
  renderChat();
  renderPhone();
  renderList();
  updateEngineChip();
  input.focus();
}

async function retryMessage(idx) {
  const c = activeCustomer();
  const msg = c && c.messages[idx];
  if (!msg || !msg.failed) return;
  msg.failed = false;
  msg.pending = true;
  renderChat();
  const res = await translateJaToKo(msg.ja);
  msg.pending = false;
  if (res.ok) { msg.ko = res.text; msg.src = res.src; } else { msg.failed = true; }
  renderChat();
  renderPhone();
  renderList();
  updateEngineChip();
}

function updateEngineChip() {
  const chip = $('#engineChip');
  const offline = Date.now() < apiState.blockedUntil;
  chip.classList.toggle('offline', offline);
  chip.title = offline
    ? (lang === 'ja' ? '翻訳APIに接続できないため、内蔵辞書で翻訳しています' : '번역 API에 연결할 수 없어 내장 사전으로 번역합니다')
    : 'MyMemory (ja↔ko) + curated medical dictionary';
}

/* --------------------------- modal --------------------------- */
const MODAL_CONTENT = {
  ja: {
    steps: [
      { title: '既存の公式アカウントをそのまま使う',
        desc: 'LINE Official Account Manager の「設定 ＞ Messaging API」から、いまのアカウントをMessaging APIチャネルに変換します。QRコード・友だち・プロフィールはそのまま引き継がれます。' },
      { title: 'Channel Secret / アクセストークンを登録',
        desc: 'Messaging API設定で発行した <code>Channel ID</code>・<code>Channel Secret</code>・<code>Channel Access Token</code> を、この管理画面の「連携設定」に貼り付けるだけです。' },
      { title: 'Webhook URL を設定',
        desc: '「Webhook URL」に本システムの専用URLを貼り、「Webhookの利用」をオンにします。管理画面の応答設定は「チャット ON／Webhook ON／自動応答メッセージ OFF」にしてください。' },
      { title: 'テスト送信して完了（約5分）',
        desc: 'スタッフのスマホから韓国語でテスト送信し、このデスク画面に日本語で届けば完了です。サーバー側の構築・運用はこちらで対応します。' }
    ],
    notes: [
      { type: 'warn', icon: '⚠', text: 'よくあるつまずき：LINE公式アカウントアプリ（スマホ）から直接返信すると、そのメッセージはWebhookに送られず本システムに残りません。返信は必ずこのデスク画面から行ってください。' },
      { type: 'info', icon: '¥', text: '料金の目安：コミュニケーションプラン（無料）は月200通、ライトプランは月5,000円で5,000通（いずれも税別・2026年10月時点の公式料金表）。1日30件の問い合わせに平均2通ずつ返信すると月約1,800通で、ライトプラン内に収まります。' },
      { type: 'info', icon: '🔒', text: '個人情報の扱い：会話ログは暗号化して保存し、保存期間は契約時に設定できます。このデモでは翻訳のために文章のみ無料翻訳API（MyMemory）へ送信され、本番導入時は国内リージョンの翻訳APIに切り替えます。' },
      { type: 'ok', icon: '✓', text: 'このデモ画面は提案用です。実際のLINEアカウントとは接続されておらず、送信した内容がお客様に届くことはありません。' }
    ]
  },
  ko: {
    steps: [
      { title: '기존 공식 계정을 그대로 사용',
        desc: 'LINE Official Account Manager의 「설정 ＞ Messaging API」에서 지금 계정을 Messaging API 채널로 전환합니다. QR 코드·친구·프로필은 그대로 유지됩니다.' },
      { title: 'Channel Secret / 액세스 토큰 등록',
        desc: 'Messaging API 설정에서 발급한 <code>Channel ID</code>·<code>Channel Secret</code>·<code>Channel Access Token</code>을 이 관리 화면의 「연동 설정」에 붙여 넣기만 하면 됩니다.' },
      { title: 'Webhook URL 설정',
        desc: '「Webhook URL」에 본 시스템 전용 URL을 넣고 「Webhook 사용」을 켭니다. 관리 화면의 응답 설정은 「채팅 ON / Webhook ON / 자동응답 메시지 OFF」로 해 주세요.' },
      { title: '테스트 발송으로 완료 (약 5분)',
        desc: '직원 휴대폰에서 한국어로 테스트 발송해, 이 데스크 화면에 일본어로 도착하면 완료입니다. 서버 구축·운영은 저희가 담당합니다.' }
    ],
    notes: [
      { type: 'warn', icon: '⚠', text: '자주 하는 실수: LINE 공식 계정 앱(휴대폰)에서 직접 답장하면 그 메시지는 Webhook으로 전달되지 않아 본 시스템에 남지 않습니다. 답장은 반드시 이 데스크 화면에서 해 주세요.' },
      { type: 'info', icon: '¥', text: '요금 기준: 커뮤니케이션 플랜(무료)은 월 200통, 라이트 플랜은 월 5,000엔에 5,000통(모두 세별·2026년 10월 기준 공식 요금표). 하루 30건의 문의에 평균 2통씩 답장하면 월 약 1,800통으로 라이트 플랜 안에 들어옵니다.' },
      { type: 'info', icon: '🔒', text: '개인정보 처리: 대화 로그는 암호화해 저장하고 보관 기간은 계약 시 설정할 수 있습니다. 이 데모에서는 번역을 위해 문장만 무료 번역 API(MyMemory)로 전송되며, 실제 도입 시에는 국내 리전 번역 API로 교체합니다.' },
      { type: 'ok', icon: '✓', text: '이 데모 화면은 제안용입니다. 실제 LINE 계정과 연결되어 있지 않으며, 입력한 내용이 손님에게 전달되지 않습니다.' }
    ]
  }
};

function buildModal() {
  const data = MODAL_CONTENT[lang];
  const body = $('#modalBody');
  body.innerHTML = data.steps.map((s, i) => `
    <div class="mstep">
      <div class="mstep-num">${i + 1}</div>
      <div>
        <div class="mstep-title">${s.title}</div>
        <div class="mstep-desc">${s.desc}</div>
      </div>
    </div>`).join('')
    + data.notes.map((n) => `
    <div class="mnote ${n.type}">
      <span class="mi">${n.icon}</span>
      <span>${n.text}</span>
    </div>`).join('');
}

function openModal() {
  buildModal();
  $('#modalBackdrop').hidden = false;
}
function closeModal() { $('#modalBackdrop').hidden = true; }

/* --------------------------- preview panel --------------------------- */
function setPreviewOpen(open) {
  state.previewOpen = !!open;
  document.body.classList.toggle('preview-off', !state.previewOpen);
  const btn = $('#previewToggle');
  if (!btn) return;
  btn.setAttribute('aria-pressed', state.previewOpen ? 'true' : 'false');
  const label = $('#previewToggleLabel');
  if (label) label.textContent = t(state.previewOpen ? 'preview.hide' : 'preview.show');
  btn.title = t(state.previewOpen ? 'preview.hide.title' : 'preview.show.title');
}

/* --------------------------- language --------------------------- */
function setLanguage(next) {
  lang = next;
  document.documentElement.lang = next;
  document.title = next === 'ja'
    ? 'Clinic LINE Bridge｜病院公式LINE 自動翻訳デスク'
    : 'Clinic LINE Bridge｜병원 공식 LINE 자동번역 데스크';

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
  });
  document.querySelectorAll('.lang-toggle button').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === next);
  });
  renderAll();
  updateEngineChip();
  setPreviewOpen(state.previewOpen);
  if (!$('#modalBackdrop').hidden) buildModal();
}

/* --------------------------- wiring --------------------------- */
function init() {
  const input = $('#composerInput');

  input.addEventListener('input', () => { autoGrow(); updatePreviewSoon(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  });
  $('#sendBtn').addEventListener('click', sendMessage);

  document.querySelectorAll('.filter-row .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-row .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.filter = chip.dataset.filter;
      renderList();
    });
  });

  $('#statusSelect').addEventListener('change', (e) => {
    const c = activeCustomer();
    if (!c) return;
    c.status = e.target.value;
    $('#statusDot').style.background = STATUS_DOT[c.status] || '#1E5FBF';
    renderList();
  });

  document.querySelectorAll('.lang-toggle button').forEach((b) => {
    b.addEventListener('click', () => setLanguage(b.dataset.lang));
  });

  $('#apiBadge').addEventListener('click', openModal);
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('#modalBackdrop')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); closePhone(); }
  });

  // phone preview: collapse / expand inside the desktop layout
  $('#previewToggle').addEventListener('click', () => setPreviewOpen(!state.previewOpen));

  // phone overlay (narrow screens)
  $('#phoneToggle').addEventListener('click', () => {
    $('#phonePanel').classList.toggle('open');
    $('#scrim').classList.toggle('on', $('#phonePanel').classList.contains('open'));
  });
  $('#phoneClose').addEventListener('click', closePhone);
  $('#scrim').addEventListener('click', closePhone);

  setLanguage('ja');
  selectCustomer('kim');
  updateEngineChip();
  setPreviewOpen(true);
}

function closePhone() {
  $('#phonePanel').classList.remove('open');
  $('#scrim').classList.remove('on');
}

document.addEventListener('DOMContentLoaded', init);
