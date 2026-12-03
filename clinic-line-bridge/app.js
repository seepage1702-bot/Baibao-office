/* =========================================================
   Clinic LINE Bridge — V2 demo logic
   - intake summary (rule-based extraction of MIiRAI Q3 items)
   - clinic guide kit (one-click structured cards)
   - translation with back-translation check + 3 Korean tones
   - LINE Messaging API setup wizard (honest static simulation)
   ========================================================= */

/* ------------------------- i18n ------------------------- */
const I18N = {
  ja: {
    'brand.sub': '病院公式LINE 自動翻訳デスク',
    'badge.api.demo': 'LINE Messaging API 連携状況：デモ',
    'badge.api.testing': 'LINE Messaging API 接続テスト中…',
    'badge.api.connected': 'LINE Messaging API 連携状況：テスト接続済み',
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
    'src.orig': '原文対照',

    'intake.label': 'AIインテーク要約',
    'intake.label.title': 'MIiRAI公式 予約必須4項目（Q3）＋パスポート原本を会話から自動抽出します',
    'intake.ask': '未確認を聞く',
    'intake.ask.title': '未確認の項目だけを尋ねる質問文を入力します',
    'intake.more': '詳細',
    'intake.more.open': '抽出の詳細を開く',
    'intake.more.close': '詳細を閉じる',
    'intake.field.passportName': 'パスポート英字名',
    'intake.field.birth': '生年月日',
    'intake.field.dose': '希望容量・本数',
    'intake.field.datetime': '第1〜第3希望日時',
    'intake.field.passportOrig': 'パスポート原本',
    'intake.status.ok': '確認済み',
    'intake.status.partial': '一部未確認',
    'intake.status.missing': '未確認',
    'intake.missing': '未確認',
    'intake.pop.title': '会話から抽出した予約情報',
    'intake.pop.sub': 'MIiRAI公式 予約必須項目（Q3）＋パスポート原本 — 新しいメッセージが届くと自動で更新されます。',
    'intake.pop.dir': '翻訳方向：韓国語 → 日本語（受信）／ 日本語 → 韓国語（送信）',
    'intake.pop.hint': '※ 抽出はキーワードによるルールベースです（デモ）。送信前に必ず原文をご確認ください。',
    'intake.pop.source': '根拠',
    'intake.pop.none': '会話に記載がありません',
    'intake.done': '未確認の項目だけを質問文に入力しました',

    'kit.button': '案内キット',
    'kit.popTitle': 'クリニック案内キット',
    'kit.popSub': '内容を確認して、ワンクリックで送信（日本語 → 韓国語）',
    'kit.seeKo': '韓国語も見る',
    'kit.hideKo': '韓国語を閉じる',
    'kit.send': 'この内容を送信',
    'kit.sentBadge': '案内キット',
    'kit.linkOpen': 'オンライン予約ページ',
    'kit.note': '※ 院内の運用に合わせて管理画面から編集できます。',

    'tone.label': 'トーン',
    'tone.polite': '丁寧',
    'tone.concise': '簡潔',
    'tone.caution': '注意',
    'tone.polite.title': 'ていねいな依頼調（〜해 주시기 바랍니다）',
    'tone.concise.title': '短く軽い調（〜요・短文）',
    'tone.caution.title': '注意・強調（⚠️ 〜주의해 주세요）',
    'back.label': '逆翻訳確認',
    'back.none': '逆翻訳を取得できませんでした（原文と照合してください）',

    'wz.kicker': 'LINE Messaging API 連携ウィザード',
    'wz.title': 'LINE公式アカウントとの連携設定',
    'wz.step1': '基本情報',
    'wz.step2': '認証情報',
    'wz.step3': 'Webhook・接続テスト',
    'wz.prev': '戻る',
    'wz.next': '次へ',
    'wz.finish': '閉じる',
    'wz.req': '必須',
    'wz.optional': '任意',
    'wz.s1.desc': 'まず、このデスクを運用する医院の情報を設定します。案内キットの署名やお客様画面の表示名に使われます。',
    'wz.s1.clinic': '病院名',
    'wz.s1.clinicPh': '例）みらいメディカルクリニック',
    'wz.s1.lang': 'スタッフ画面の既定言語',
    'wz.s1.langJa': '日本語',
    'wz.s1.langKo': '한국어',
    'wz.s1.langBoth': '両方',
    'wz.s1.hours': '案内に使う院名（お客様のLINE表示名）',
    'wz.s1.q14': '韓国語スタッフが常駐していない時間帯でも、日本語で入力するだけで韓国語の返信が完結します。既存のLINE公式アカウントとQRコードはそのまま使えます。',
    'wz.s1.note': 'ここで入力した内容は、このデモ画面の表示にのみ使われます。外部への送信・保存は行いません。',
    'wz.s2.desc': 'LINE Developers ＞ Messaging API で発行した値を入力します。値はこの画面（ブラウザのメモリ）にのみ保持され、どこにも送信されません。',
    'wz.s2.channelId': 'Channel ID',
    'wz.s2.channelIdHint': 'LINE Developers ＞「チャネル基本設定」のチャネルID（数字）',
    'wz.s2.secret': 'Channel Secret',
    'wz.s2.secretHint': '「チャネル基本設定」のチャネルのシークレット（32文字）',
    'wz.s2.token': 'Channel Access Token',
    'wz.s2.tokenHint': '「Messaging API設定」のチャネルアクセストークン（長期）',
    'wz.s2.show': '表示',
    'wz.s2.hide': '隠す',
    'wz.s2.sample': 'サンプル値を入力（デモ）',
    'wz.s2.secNote': '⚠️ この画面は静的デモです。入力値はサーバーに送信・保存されません。本番ではサーバー側で暗号化して保管し、ブラウザには残しません。',
    'wz.s2.helpTitle': '値の取得場所',
    'wz.s3.desc': '下の Webhook URL を LINE Official Account Manager の「Messaging API ＞ Webhook URL」に登録し、「Webhookの利用」をオンにしてください。',
    'wz.s3.webhook': 'Webhook URL（自動生成）',
    'wz.s3.webhookHint': '※ 本番では専用サーバーのドメインに置き換わります。URLはこのデモ内でのみ有効です。',
    'wz.s3.copy': 'コピー',
    'wz.s3.copied': 'コピーしました',
    'wz.s3.test': '接続テスト',
    'wz.s3.testing': '接続テスト実行中…',
    'wz.s3.testOk': 'テスト接続に成功しました（シミュレーション）',
    'wz.s3.revert': 'デモ状態に戻す',
    'wz.s3.testNote': '※ 実際のLINEサーバーへは接続していません。送信経路・署名検証・応答までの流れを画面で確認するためのシミュレーションです。',
    'wz.s3.check1': 'チャネル情報の取得',
    'wz.s3.check2': 'Channel Secret の署名検証（X-Line-Signature）',
    'wz.s3.check3': 'Webhook 疎通・200 OK 応答',
    'wz.s3.checklist': '本番導入チェックリスト',
    'wz.s3.i1': 'LINE公式アカウントの管理者権限（Messaging API への切り替え）',
    'wz.s3.i2': '個人情報の取り扱い同意・説明文（会話ログの保存期間）',
    'wz.s3.i3': '有料翻訳APIへの切り替え（DeepL等・医療用語集の登録）',
    'wz.s3.i4': '応答設定：チャット ON／Webhook ON／自動応答メッセージ OFF',
    'wz.s3.i5': 'Webhookサーバーの用意（署名検証・再送対策・ログ保存）',
    'wz.s3.i6': 'LINE料金プランの確認（プッシュ通知は課金対象）',
    'wz.status.demo': '接続状態：デモ（実際のLINEとは接続していません）',
    'wz.status.testing': '接続状態：テスト実行中（シミュレーション）',
    'wz.status.connected': '接続状態：テスト接続済み（シミュレーション／実際の送受信は行いません）'
  },
  ko: {
    'brand.sub': '병원 공식 LINE 자동번역 데스크',
    'badge.api.demo': 'LINE Messaging API 연동 상태: 데모',
    'badge.api.testing': 'LINE Messaging API 연결 테스트 중…',
    'badge.api.connected': 'LINE Messaging API 연동 상태: 테스트 연결됨',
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
    'src.orig': '원문 대조',

    'intake.label': 'AI 인테이크 요약',
    'intake.label.title': 'MIiRAI 공식 예약 필수 4항목(Q3) + 여권 원본을 대화에서 자동 추출합니다',
    'intake.ask': '미확인 항목 묻기',
    'intake.ask.title': '아직 확인되지 않은 항목만 골라 질문 문장을 입력합니다',
    'intake.more': '상세',
    'intake.more.open': '추출 상세 열기',
    'intake.more.close': '상세 닫기',
    'intake.field.passportName': '여권 영문명',
    'intake.field.birth': '생년월일',
    'intake.field.dose': '희망 용량·본수',
    'intake.field.datetime': '희망 일시 1~3지망',
    'intake.field.passportOrig': '여권 원본',
    'intake.status.ok': '확인됨',
    'intake.status.partial': '일부 미확인',
    'intake.status.missing': '미확인',
    'intake.missing': '미확인',
    'intake.pop.title': '대화에서 추출한 예약 정보',
    'intake.pop.sub': 'MIiRAI 공식 예약 필수 항목(Q3) + 여권 원본 — 새 메시지가 오면 자동으로 갱신됩니다.',
    'intake.pop.dir': '번역 방향: 한국어 → 일본어(수신) / 일본어 → 한국어(발신)',
    'intake.pop.hint': '※ 추출은 키워드 기반 규칙입니다(데모). 전송 전에 반드시 원문을 확인해 주세요.',
    'intake.pop.source': '근거',
    'intake.pop.none': '대화에 언급이 없습니다',
    'intake.done': '미확인 항목만 골라 질문 문장을 입력했습니다',

    'kit.button': '안내 킷',
    'kit.popTitle': '병원 안내 킷',
    'kit.popSub': '내용을 확인하고 원클릭으로 전송 (일본어 → 한국어)',
    'kit.seeKo': '한국어도 보기',
    'kit.hideKo': '한국어 닫기',
    'kit.send': '이 내용 전송',
    'kit.sentBadge': '안내 킷',
    'kit.linkOpen': '온라인 예약 페이지',
    'kit.note': '※ 병원 운영에 맞춰 관리 화면에서 편집할 수 있습니다.',

    'tone.label': '톤',
    'tone.polite': '정중',
    'tone.concise': '간결',
    'tone.caution': '주의',
    'tone.polite.title': '정중한 요청체 (~해 주시기 바랍니다)',
    'tone.concise.title': '짧고 가벼운 말투 (~요·짧은 문장)',
    'tone.caution.title': '주의·강조 (⚠️ ~주의해 주세요)',
    'back.label': '역번역 확인',
    'back.none': '역번역을 가져오지 못했습니다 (원문과 대조해 주세요)',

    'wz.kicker': 'LINE Messaging API 연동 마법사',
    'wz.title': 'LINE 공식 계정 연동 설정',
    'wz.step1': '기본 정보',
    'wz.step2': '인증 정보',
    'wz.step3': 'Webhook·연결 테스트',
    'wz.prev': '이전',
    'wz.next': '다음',
    'wz.finish': '닫기',
    'wz.req': '필수',
    'wz.optional': '선택',
    'wz.s1.desc': '먼저 이 데스크를 운영할 병원 정보를 설정합니다. 안내 킷 서명과 손님 화면 표시 이름에 사용됩니다.',
    'wz.s1.clinic': '병원명',
    'wz.s1.clinicPh': '예) 미라이 메디컬 클리닉',
    'wz.s1.lang': '직원 화면 기본 언어',
    'wz.s1.langJa': '日本語',
    'wz.s1.langKo': '한국어',
    'wz.s1.langBoth': '둘 다',
    'wz.s1.hours': '손님 LINE 표시 이름',
    'wz.s1.q14': '한국어 스태프가 상주하지 않는 시간대에도 일본어로 입력하기만 하면 한국어 답변이 완결됩니다. 기존 LINE 공식 계정과 QR 코드는 그대로 씁니다.',
    'wz.s1.note': '여기서 입력한 내용은 이 데모 화면 표시에만 쓰입니다. 외부로 전송·저장하지 않습니다.',
    'wz.s2.desc': 'LINE Developers ＞ Messaging API에서 발급한 값을 입력합니다. 값은 이 화면(브라우저 메모리)에만 유지되며 어디로도 전송되지 않습니다.',
    'wz.s2.channelId': 'Channel ID',
    'wz.s2.channelIdHint': 'LINE Developers ＞ 「채널 기본 설정」의 채널 ID(숫자)',
    'wz.s2.secret': 'Channel Secret',
    'wz.s2.secretHint': '「채널 기본 설정」의 채널 시크릿(32자)',
    'wz.s2.token': 'Channel Access Token',
    'wz.s2.tokenHint': '「Messaging API 설정」의 채널 액세스 토큰(장기)',
    'wz.s2.show': '표시',
    'wz.s2.hide': '숨기기',
    'wz.s2.sample': '샘플 값 입력 (데모)',
    'wz.s2.secNote': '⚠️ 이 화면은 정적 데모입니다. 입력값은 서버로 전송·저장되지 않습니다. 실제 도입 시에는 서버 측에서 암호화해 보관하고 브라우저에는 남기지 않습니다.',
    'wz.s2.helpTitle': '값을 확인하는 곳',
    'wz.s3.desc': '아래 Webhook URL을 LINE Official Account Manager의 「Messaging API ＞ Webhook URL」에 등록하고 「Webhook 사용」을 켜 주세요.',
    'wz.s3.webhook': 'Webhook URL (자동 생성)',
    'wz.s3.webhookHint': '※ 실제 도입 시에는 전용 서버 도메인으로 바뀝니다. 이 URL은 데모 안에서만 유효합니다.',
    'wz.s3.copy': '복사',
    'wz.s3.copied': '복사했습니다',
    'wz.s3.test': '연결 테스트',
    'wz.s3.testing': '연결 테스트 실행 중…',
    'wz.s3.testOk': '테스트 연결에 성공했습니다 (시뮬레이션)',
    'wz.s3.revert': '데모 상태로 되돌리기',
    'wz.s3.testNote': '※ 실제 LINE 서버에는 접속하지 않습니다. 전송 경로·서명 검증·응답까지의 흐름을 화면으로 확인하기 위한 시뮬레이션입니다.',
    'wz.s3.check1': '채널 정보 조회',
    'wz.s3.check2': 'Channel Secret 서명 검증 (X-Line-Signature)',
    'wz.s3.check3': 'Webhook 통신·200 OK 응답',
    'wz.s3.checklist': '실전 도입 체크리스트',
    'wz.s3.i1': 'LINE 공식 계정 관리자 권한 (Messaging API 전환)',
    'wz.s3.i2': '개인정보 처리 동의·설명문 (대화 로그 보관 기간)',
    'wz.s3.i3': '유료 번역 API 전환 (DeepL 등·의료 용어집 등록)',
    'wz.s3.i4': '응답 설정: 채팅 ON / Webhook ON / 자동응답 메시지 OFF',
    'wz.s3.i5': 'Webhook 서버 준비 (서명 검증·재전송 대책·로그 보관)',
    'wz.s3.i6': 'LINE 요금 플랜 확인 (푸시 알림은 과금 대상)',
    'wz.status.demo': '연결 상태: 데모 (실제 LINE과 연결되어 있지 않습니다)',
    'wz.status.testing': '연결 상태: 테스트 실행 중 (시뮬레이션)',
    'wz.status.connected': '연결 상태: 테스트 연결됨 (시뮬레이션 / 실제 송수신 없음)'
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
        ko: '한국에서 왔고 여권 원본도 가지고 있어요. 영문명은 KIM JISOO, 생년월일은 1996/03/12예요.',
        ja: '韓国から来ました。パスポート原本も持っています。英字名は KIM JISOO、生年月日は 1996/03/12 です。' },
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
  { icon: '🔗', labelJa: '予約リンク', labelKo: '예약 링크',
    ja: 'オンライン予約はこちらからお願いいたします。\nhttps://qr.digikar-smart.jp/a6c1cbfc-b09c-4b60-90ec-97ca4d795fa8/reserve\n※ お電話番号は、先頭の「0」を除いた10桁でご入力ください。',
    ko: '온라인 예약은 아래 링크에서 부탁드립니다.\nhttps://qr.digikar-smart.jp/a6c1cbfc-b09c-4b60-90ec-97ca4d795fa8/reserve\n※ 전화번호는 맨 앞 0을 뺀 10자리로 입력해 주세요.' },
  { icon: '¥', labelJa: '料金の案内', labelKo: '요금 안내',
    ja: '初診は1,650円、再診は990円です。お支払いは窓口でクレジットカードもご利用いただけます。',
    ko: '초진은 1,650엔, 재진은 990엔입니다. 결제는 창구에서 신용카드도 사용하실 수 있습니다.' },
  { icon: '✈', labelJa: 'パスポート原本', labelKo: '여권 원본',
    ja: 'ご来院の際は、パスポート（原本）を必ずお持ちください。',
    ko: '내원하실 때 여권(원본)을 꼭 지참해 주세요.' },
  { icon: '📄', labelJa: '英文処方証明書', labelKo: '영문 처방증명서',
    ja: '英文処方証明書（3,300円）をご希望の場合は、お申し付けください。',
    ko: '영문 처방증명서(3,300엔)를 원하시면 말씀해 주세요.' },
  { icon: '✓', labelJa: '予約確定', labelKo: '예약 확정',
    ja: 'ご予約を確定いたしました。当日はパスポート原本をご持参ください。',
    ko: '예약이 확정되었습니다. 당일에는 여권 원본을 지참해 주세요.' }
];

/* clinic guide kits — content follows the MIiRAI overseas-patient FAQ.
   Drug prices are NOT included on purpose: only the price list is authoritative. */
const GUIDE_KITS = {
  price: {
    icon: '📋',
    titleJa: '料金・お支払いのご案内', titleKo: '요금·결제 안내',
    descJa: '初診・再診・証明書・お支払い方法', descKo: '초진·재진·증명서·결제 방법',
    rowsJa: [
      ['初診（ご相談）', '1,650円'],
      ['再診', '990円'],
      ['英文処方証明書（ご希望の方）', '3,300円'],
      ['日本語の領収書・明細書', '無料'],
      ['お支払い', '窓口でクレジットカード可']
    ],
    rowsKo: [
      ['초진(상담)', '1,650엔'],
      ['재진', '990엔'],
      ['영문 처방증명서(희망자)', '3,300엔'],
      ['일본어 영수증·명세서', '무료'],
      ['결제', '창구에서 신용카드 가능']
    ],
    noteJa: '※ お薬代は別途です（料金表をご参照ください／受付でご案内します）。',
    noteKo: '※ 약제비는 별도입니다 (요금표 참조 또는 접수 시 안내).'
  },
  access: {
    icon: '📍',
    titleJa: 'ご予約・アクセスのご案内', titleKo: '예약·오시는 길 안내',
    descJa: 'オンライン予約・所在地・持ち物', descKo: '온라인 예약·주소·준비물',
    rowsJa: [
      ['所在地', '福岡市博多区下川端町3-1\n博多リバレインモール 1F'],
      ['アクセス', '中洲川端駅 直結'],
      ['所要時間', '30〜60分'],
      ['持ち物', 'パスポート（原本）必須']
    ],
    rowsKo: [
      ['주소', '후쿠오카시 하카타구 시모카와바타마치 3-1\n하카타 리버레인몰 1F'],
      ['오시는 길', '나카스카와바타역 직결'],
      ['소요 시간', '30~60분'],
      ['준비물', '여권(원본) 필수']
    ],
    link: 'https://qr.digikar-smart.jp/a6c1cbfc-b09c-4b60-90ec-97ca4d795fa8/reserve',
    noteJa: '※ ご予約の際、お電話番号は先頭の「0」を除いた10桁でご入力ください（海外番号の場合）。',
    noteKo: '※ 예약 시 전화번호는 맨 앞 0을 뺀 10자리로 입력해 주세요 (해외 번호인 경우).'
  },
  cold: {
    icon: '❄',
    titleJa: 'お薬の保管・お持ち帰り', titleKo: '약 보관·반입 주의사항',
    descJa: '冷蔵保管・保冷グッズ・持ち込み', descKo: '냉장 보관·보냉 용품·반입',
    rowsJa: [
      ['保管', '2〜8℃で冷蔵保管（凍結しない）'],
      ['保冷剤', '無料でお渡しします'],
      ['保冷バッグ', '地下2階（B2F）の100円ショップで購入できます'],
      ['持ち帰り数', '1名様あたりの上限があります'],
      ['入国時', '税関での申告・持ち込み制限にご注意ください']
    ],
    rowsKo: [
      ['보관', '2~8℃ 냉장 보관 (냉동 금지)'],
      ['보냉제', '무료로 드립니다'],
      ['보냉백', '지하 2층(B2F) 100엔 숍에서 구매할 수 있습니다'],
      ['반입 수량', '1인당 상한이 있습니다'],
      ['입국 시', '세관 신고·반입 제한에 주의해 주세요']
    ],
    noteJa: '※ 詳細は税関・航空会社のご案内をご確認ください。',
    noteKo: '※ 자세한 내용은 세관·항공사 안내를 확인해 주세요.'
  }
};
const KIT_ORDER = ['price', 'access', 'cold'];

const STATUS_DOT = { new: '#1E5FBF', reserved: '#3B4CB8', active: '#D08A00', done: '#8B9AAB' };

/* ------------------- translation dictionary ------------------- */
const norm = (s) => String(s || '')
  .replace(/[。．.、，,！!？?…\s\u3000「」『』（）()]/g, '')
  .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
  .toLowerCase();

const PHRASE_PAIRS = [
  ['ご予約を確定いたしました', '예약이 확정되었습니다'],
  ['ご予約を確定しました', '예약이 확정되었습니다'],
  ['ご予約を確定いたしました。当日はパスポートをご持参ください。', '예약이 확정되었습니다. 당일에는 여권을 지참해 주세요.'],
  ['ご予約を確定いたしました。当日はパスポート原本をご持参ください。', '예약이 확정되었습니다. 당일에는 여권 원본을 지참해 주세요.'],
  ['ご来院の際は、パスポート（原本）を必ずお持ちください。', '내원하실 때 여권(원본)을 꼭 지참해 주세요.'],
  ['ご来院の際はパスポート（原本）を必ずお持ちください。', '내원하실 때 여권(원본)을 꼭 지참해 주세요.'],
  ['ご来院の際はパスポート原本を必ずお持ちください。', '내원하실 때 여권 원본을 꼭 지참해 주세요.'],
  ['ご希望のお薬は在庫がございます。本日お受け取りいただけます。', '원하시는 약은 재고가 있습니다. 오늘 수령하실 수 있습니다.'],
  ['初診は1,650円、再診は990円です。お支払いは窓口でクレジットカードもご利用いただけます。', '초진은 1,650엔, 재진은 990엔입니다. 결제는 창구에서 신용카드도 사용하실 수 있습니다.'],
  ['英文処方証明書（3,300円）をご希望の場合は、お申し付けください。', '영문 처방증명서(3,300엔)를 원하시면 말씀해 주세요.'],
  ['ご希望の時間帯を確認いたします。少々お待ちください。', '희망하시는 시간대를 확인해 드리겠습니다. 잠시만 기다려 주세요.'],
  ['ご予約を承りました', '예약을 접수했습니다'],
  ['予約を承りました', '예약을 접수했습니다'],
  ['ご予約ありがとうございます', '예약해 주셔서 감사합니다'],
  ['かしこまりました', '알겠습니다'],
  ['承知いたしました', '알겠습니다'],
  ['少々お待ちください', '잠시만 기다려 주세요'],
  ['少々お待ちいただけますか', '잠시만 기다려 주실 수 있나요'],
  ['ありがとうございます', '감사합니다'],
  ['申し訳ございません', '죄송합니다'],
  ['パスポートを必ずお持ちください', '여권을 꼭 지참해 주세요'],
  ['在庫がございます', '재고가 있습니다'],
  ['ご希望のお薬は在庫がございます', '원하시는 약은 재고가 있습니다'],
  ['初診料は3,300円です', '초진료는 3,300엔입니다'],
  ['お支払いは現金またはクレジットカードがご利用いただけます', '결제는 현금 또는 신용카드로 가능합니다'],
  ['本日は満席です', '오늘은 예약이 마감되었습니다'],
  ['明日の午前は空いております', '내일 오전은 예약 가능합니다'],
  ['今週の金曜日は空いております', '이번 주 금요일은 예약 가능합니다'],
  ['何時ごろがご希望ですか', '몇 시쯤을 원하시나요'],
  ['お名前をお願いします', '성함을 부탁드립니다'],
  ['冷蔵で保管してください', '냉장 보관해 주세요'],
  ['2〜8℃での冷蔵保管をお願いします', '2~8도에서 냉장 보관해 주세요'],
  ['副作用が出た場合はすぐにご連絡ください', '부작용이 나면 바로 연락해 주세요'],
  ['予約を変更いたしました', '예약을 변경했습니다'],
  ['キャンセルを承りました', '취소 접수했습니다'],
  ['当日は保険証をご持参ください', '당일에는 보험증을 지참해 주세요'],
  ['診察は約15分です', '진찰은 약 15분입니다'],
  ['ご来院をお待ちしております', '내원하시기를 기다리겠습니다'],
  ['またのご来院をお待ちしております', '다음 내원을 기다리겠습니다'],
  ['お気をつけてお越しください', '조심해서 오세요'],
  ['写真を送っていただけますか', '사진을 보내 주실 수 있나요'],
  ['確認いたします', '확인하겠습니다'],
  ['確認しました', '확인했습니다'],
  ['大丈夫です', '괜찮습니다'],
  ['問題ありません', '문제없습니다'],
  ['はい', '네'],
  ['いいえ', '아니요'],
  ['お大事にしてください', '몸조리 잘하세요'],
  ['またご連絡ください', '다시 연락 주세요']
];

const PHRASES = {};
const REV_PHRASES = {};
PHRASE_PAIRS.forEach(([ja, ko]) => {
  PHRASES[norm(ja)] = ko;
  if (!REV_PHRASES[norm(ko)]) REV_PHRASES[norm(ko)] = ja;
});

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

const WORDS_KO = {};
Object.keys(WORDS).forEach((ja) => {
  const ko = WORDS[ja];
  if (!WORDS_KO[ko]) WORDS_KO[ko] = ja;
});

const WORD_KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);
const WORD_KO_KEYS = Object.keys(WORDS_KO).sort((a, b) => b.length - a.length);

/* --------------------- translation engine --------------------- */
const cache = new Map();
const CACHE_KEY = 'clb.trans-cache.v2';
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

function compose(text, dict, keys) {
  let out = '';
  let matched = 0;
  let i = 0;
  while (i < text.length) {
    let hit = null;
    for (const k of keys) {
      if (text.startsWith(k, i)) { hit = k; break; }
    }
    if (hit) {
      out += dict[hit];
      matched += hit.length;
      i += hit.length;
    } else {
      out += text[i];
      i += 1;
    }
  }
  const meaningful = text.replace(/[\s。．.、，,！!？?…]/g, '').length || 1;
  return { text: out.replace(/\s+/g, ' ').trim(), coverage: matched / meaningful };
}

const composeJaToKo = (text) => compose(text, WORDS, WORD_KEYS);
const composeKoToJa = (text) => compose(text, WORDS_KO, WORD_KO_KEYS);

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

/* back translation: Korean -> Japanese, verified against the original */
async function backTranslate(ko, sourceJa) {
  const clean = String(ko || '').trim();
  if (!clean) return { text: '', src: 'none' };
  const rev = REV_PHRASES[norm(clean)];
  if (rev) return { text: rev, src: 'dict' };

  const api = await myMemory(clean, 'ko', 'ja');
  if (api) return { text: api, src: 'api' };

  if (sourceJa) return { text: sourceJa, src: 'orig' };

  const comp = composeKoToJa(clean);
  if (comp.coverage >= 0.55) return { text: comp.text, src: 'fallback' };
  return { text: '', src: 'none' };
}

/* ------------------------- tone engine ------------------------- */
const TONES = ['polite', 'concise', 'caution'];

function toFormal(s) {
  return s
    .replace(/주시기\s*바랍니다/g, '주시기 바랍니다')
    .replace(/주세요/g, '주시기 바랍니다')
    .replace(/이에요/g, '입니다')
    .replace(/예요/g, '입니다')
    .replace(/있어요/g, '있습니다')
    .replace(/없어요/g, '없습니다')
    .replace(/돼요/g, '됩니다')
    .replace(/할게요/g, '하겠습니다')
    .replace(/볼게요/g, '보겠습니다')
    .replace(/갈게요/g, '가겠습니다')
    .replace(/드릴게요/g, '드리겠습니다')
    .replace(/알겠어요/g, '알겠습니다')
    .replace(/감사해요/g, '감사합니다')
    .replace(/죄송해요/g, '죄송합니다')
    .replace(/해요/g, '합니다');
}

function toHaeYo(s) {
  return s
    .replace(/주시기\s*바랍니다/g, '주세요')
    .replace(/부탁드립니다/g, '부탁드려요')
    .replace(/감사합니다/g, '감사해요')
    .replace(/죄송합니다/g, '죄송해요')
    .replace(/알겠습니다/g, '알겠어요')
    .replace(/하겠습니다/g, '할게요')
    .replace(/드리겠습니다/g, '드릴게요')
    .replace(/있습니다/g, '있어요')
    .replace(/없습니다/g, '없어요')
    .replace(/됩니다/g, '돼요')
    .replace(/입니다/g, '이에요')
    .replace(/되었습니다/g, '됐어요')
    .replace(/됐습니다/g, '됐어요')
    .replace(/습니다/g, '어요')
    .replace(/(잠시만|혹시|정말)\s*/g, '');
}

function toneText(ko, tone) {
  if (!ko) return '';
  const src = String(ko).trim();
  if (tone === 'concise') return toHaeYo(src);
  if (tone === 'caution') {
    let s = toHaeYo(src).replace(/^⚠️\s*/, '');
    if (!/(주의|유의)/.test(s)) s = s.replace(/\s*$/, '') + ' 주의해 주세요.';
    return '⚠️ ' + s;
  }
  return toFormal(src);
}

/* ------------------------- intake parser ------------------------- */
const WD_JA = ['日', '月', '火', '水', '木', '金', '土'];
const WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WD_IDX = { '일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6, '日': 0, '月': 1, '火': 2, '水': 3, '木': 4, '金': 5, '土': 6 };

function upcomingDate(wd) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  let add = (wd - d.getDay() + 7) % 7;
  if (add === 0) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

function fmtDate(d, wd) {
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = wd != null ? wd : d.getDay();
  return `${m}/${day}(${lang === 'ja' ? WD_JA[w] : WD_KO[w]})`;
}

function parseWishes(text, textJa) {
  // returns array of {dateLabel, timeLabel, full}
  const dateHits = [];
  let m;
  const reMD = /(\d{1,2})\s*[\/月월]\s*(\d{1,2})\s*[日일]?/g;
  while ((m = reMD.exec(text))) {
    const mm = Number(m[1]);
    const dd = Number(m[2]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      const wdText = text.slice(m.index, m.index + 16).match(/[（(]([月火水木金土日])[）)]/);
      const wd = wdText ? WD_IDX[wdText[1]] : null;
      dateHits.push({ mm, dd, wd });
    }
  }
  const reWD = /(?:(?:이번\s*주|다음\s*주|今週|来週)\s*)?(일|월|화|수|목|금|토|日|月|火|水|木|金|土)\s*(?:요일|曜日|曜)/g;
  while ((m = reWD.exec(text))) {
    const wd = WD_IDX[m[1]];
    const d = upcomingDate(wd);
    dateHits.push({ mm: d.getMonth() + 1, dd: d.getDate(), wd });
  }

  // explicit times HH:MM
  const times = [];
  const reHM = /(\d{1,2}):(\d{2})/g;
  while ((m = reHM.exec(text))) {
    let h = Number(m[1]);
    if (h > 23) continue;
    times.push({ h, mi: m[2], explicit: true });
  }
  const periodMatch = text.match(/(오후|오전|午後|午前)/);
  const period = periodMatch ? (periodMatch[0].includes('후') || periodMatch[0].includes('後') ? 'pm' : 'am') : null;

  if (!times.length) {
    const reH = /(오전|오후|午前|午後)?\s*(\d{1,2})\s*(?:시|時)/g;
    while ((m = reH.exec(text))) {
      let h = Number(m[2]);
      if (h > 24) continue;
      const p = m[1] ? (m[1].includes('후') || m[1].includes('後') ? 'pm' : 'am') : null;
      if (p === 'pm' && h < 12) h += 12;
      times.push({ h, mi: '00', explicit: false });
    }
  }

  const last = times[times.length - 1] || null;
  let timeLabel = '';
  let timeFull = false;
  if (last) {
    timeLabel = `${String(last.h).padStart(2, '0')}:${last.mi}`;
    timeFull = true;
  }
  const dateLabel = dateHits.length ? fmtDate({ getMonth: () => dateHits[0].mm - 1, getDate: () => dateHits[0].dd, getDay: () => dateHits[0].wd != null ? dateHits[0].wd : new Date(2026, dateHits[0].mm - 1, dateHits[0].dd).getDay() }) : '';

  return { dateLabel, timeLabel, timeFull, period, hasDate: dateHits.length > 0, count: dateHits.length };
}

function msgText(m) { return `${m.ko || ''}\n${m.ja || ''}`; }

function parseIntake(c) {
  const msgs = c.messages.filter((m) => m.from === 'customer');
  const full = [c.subJa, c.subKo].concat(msgs.map(msgText)).join('\n');
  const evFor = (re) => {
    for (const m of msgs) { if (re.test(msgText(m))) return { ko: m.ko, ja: m.ja }; }
    return null;
  };
  const missingVal = () => ({ ja: t('intake.missing'), ko: t('intake.missing') });
  const fields = [];

  /* 1. passport English name */
  let nameField;
  const nmMatch = full.match(/([A-Z][A-Z]{1,}(?:\s+[A-Z][A-Z]{1,})+)/);
  const nameCtx = /영문명|영문\s*이름|英字名|パスポートネーム|ローマ字/.test(full);
  if (nmMatch && nameCtx) {
    nameField = { st: 'ok', ja: nmMatch[1], ko: nmMatch[1], ev: evFor(/영문명|英字名/) };
  } else {
    nameField = { st: 'missing', ...missingVal(), ev: null };
  }
  fields.push({ key: 'passportName', ...nameField });

  /* 2. birth date */
  let birthField;
  const bMatch = full.match(/((?:19|20)\d{2})\s*[\/\-.년]\s*(\d{1,2})\s*[\/\-.월]\s*(\d{1,2})/);
  if (bMatch) {
    const val = `${bMatch[1]}/${String(bMatch[2]).padStart(2, '0')}/${String(bMatch[3]).padStart(2, '0')}`;
    birthField = { st: 'ok', ja: val, ko: val, ev: evFor(/생년월일|生年月日/) };
  } else {
    birthField = { st: 'missing', ...missingVal(), ev: null };
  }
  fields.push({ key: 'birth', ...birthField });

  /* 3. dose & quantity */
  let doseField;
  const doses = [];
  const reDose = /(\d{1,2}(?:\.\d)?)\s*mg/gi;
  let dm;
  while ((dm = reDose.exec(full))) { if (!doses.includes(dm[1])) doses.push(dm[1]); }
  const cntMatch = full.match(/(\d+)\s*(?:본|本|개|個|ペン)/);
  if (doses.length) {
    const doseStr = doses.map((d) => d + 'mg').join(' / ');
    const isPartial = !cntMatch;
    const countJa = cntMatch ? ` × ${cntMatch[1]}本` : '（本数未確認）';
    const countKo = cntMatch ? ` × ${cntMatch[1]}본` : ' (본수 미확인)';
    doseField = {
      st: isPartial ? 'partial' : 'ok',
      ja: doseStr + countJa, ko: doseStr + countKo,
      ev: evFor(/mg|マウンジャロ|마운자로/)
    };
  } else {
    doseField = { st: 'missing', ...missingVal(), ev: null };
  }
  fields.push({ key: 'dose', ...doseField });

  /* 4. 1st–3rd preferred date/time */
  const wish = parseWishes(full, '');
  let dtField;
  if (wish.hasDate && wish.timeFull) {
    dtField = { st: 'ok', ja: `${wish.dateLabel} ${wish.timeLabel}`, ko: `${wish.dateLabel} ${wish.timeLabel}`, ev: evFor(/\d{1,2}[:시時]|요일|曜日/) };
  } else if (wish.hasDate) {
    const suffixJa = wish.period ? '午後（時間未定）' : '（時間未定）';
    const suffixKo = wish.period ? '오후 (시간 미정)' : ' (시간 미정)';
    dtField = {
      st: 'partial',
      ja: `${wish.dateLabel} ${wish.period ? '午後' : ''}（時間未定）`.replace(/\s+/g, ' '),
      ko: `${wish.dateLabel} ${wish.period ? '오후 ' : ''}(시간 미정)`.replace(/\s+/g, ' '),
      ev: evFor(/\d{1,2}[:시時]|요일|曜日/)
    };
    if (!wish.period) { dtField.ja = `${wish.dateLabel}（時間未定）`; dtField.ko = `${wish.dateLabel} (시간 미정)`; }
  } else if (wish.period && wish.timeFull) {
    dtField = { st: 'partial', ja: `${wish.timeLabel}（日付未定）`, ko: `${wish.timeLabel} (날짜 미정)`, ev: evFor(/\d{1,2}[:시時]/) };
  } else {
    dtField = { st: 'missing', ...missingVal(), ev: null };
  }
  fields.push({ key: 'datetime', ...dtField });

  /* 5. passport original bring */
  let origField;
  const passportMention = /여권|パスポート/.test(full);
  const noPassport = /(여권|パスポート)[^。\n]{0,12}(없|ない|없이|준비\s*못)/.test(full);
  if (!passportMention) {
    origField = { st: 'missing', ...missingVal(), ev: null };
  } else if (noPassport) {
    origField = { st: 'missing', ja: 'なし（要確認）', ko: '없음 (확인 필요)', ev: evFor(/여권|パスポート/) };
  } else if (/원본|原本/.test(full)) {
    origField = { st: 'ok', ja: '原本持参 OK', ko: '원본 지참 OK', ev: evFor(/원본|原本/) };
  } else if (/챙길|챙겨|持って|持参|가지고|지참/.test(full)) {
    origField = { st: 'ok', ja: '原本持参 OK', ko: '원본 지참 OK', ev: evFor(/여권|パスポート/) };
  } else {
    origField = { st: 'partial', ja: '所持のみ確認', ko: '소지만 확인', ev: evFor(/여권|パスポート/) };
  }
  fields.push({ key: 'passportOrig', ...origField });

  return fields;
}

const ASK_ITEMS = {
  passportName: { ja: 'パスポートの英字名（ローマ字表記）', ko: '여권 영문명(로마자 표기)' },
  birth: { ja: '生年月日（YYYY/MM/DD）', ko: '생년월일(YYYY/MM/DD)' },
  dose: { ja: 'ご希望の容量と本数（例：2.5mg × 1本）', ko: '희망 용량과 본수 (예: 2.5mg × 1본)' },
  datetime: { ja: 'ご希望の日時（第1〜第3希望まで／例：12/4(金) 14:00）', ko: '희망 일시(1~3지망까지 / 예: 12/4(금) 14:00)' },
  passportOrig: { ja: 'パスポート原本のご持参', ko: '여권 원본 지참' }
};

function buildAskQuestion(fields) {
  const need = fields.filter((f) => f.st !== 'ok').map((f) => f.key);
  const jaIntro = 'お手数をおかけいたします。ご予約の確定に必要な情報を確認させていただきます。以下をお教えいただけますでしょうか。';
  const koIntro = '번거롭게 해 드려 죄송합니다. 예약 확정에 필요한 정보를 확인하고자 합니다. 아래 내용을 알려 주실 수 있을까요?';
  const jaLines = need.map((k) => '・' + ASK_ITEMS[k].ja);
  const koLines = need.map((k) => '・' + ASK_ITEMS[k].ko);
  return {
    ja: jaIntro + '\n' + jaLines.join('\n'),
    ko: koIntro + '\n' + koLines.join('\n'),
    need
  };
}

/* --------------------------- state --------------------------- */
const state = { activeId: 'kim', filter: 'all', sending: false, previewOpen: true, tone: 'polite', kitOpen: false, intakeOpen: false };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const findCustomer = (id) => CUSTOMERS.find((c) => c.id === id);
const activeCustomer = () => findCustomer(state.activeId);
const lastMsg = (c) => c.messages[c.messages.length - 1] || { time: '' };
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/* --------------------------- render --------------------------- */
function customerName(c) { return lang === 'ja' ? c.ja : c.ko; }
function customerAltName(c) { return lang === 'ja' ? c.ko : c.ja; }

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

/* --- guide kit card markup --- */
function kitRowsHtml(key, cardLang) {
  const kit = GUIDE_KITS[key];
  const rows = cardLang === 'ja' ? kit.rowsJa : kit.rowsKo;
  return rows.map(([k, v]) => `
    <div class="kc-row"><span class="kc-k">${esc(k)}</span><span class="kc-v">${esc(v).replace(/\n/g, '<br>')}</span></div>`).join('');
}

function kitCardHtml(key, cardLang, opts) {
  const kit = GUIDE_KITS[key];
  const compact = opts && opts.compact;
  const note = cardLang === 'ja' ? kit.noteJa : kit.noteKo;
  const linkHtml = kit.link ? `
    <a class="kc-link" href="${kit.link}" target="_blank" rel="noopener">
      <span class="kc-link-ico" aria-hidden="true">🔗</span>
      <span><b>${esc(t('kit.linkOpen'))}</b><small>${esc(kit.link)}</small></span>
    </a>` : '';
  return `
    <div class="kit-card ${compact ? 'compact' : ''}">
      <div class="kc-head"><span class="kc-ico" aria-hidden="true">${kit.icon}</span><b>${esc(cardLang === 'ja' ? kit.titleJa : kit.titleKo)}</b></div>
      ${linkHtml}
      <div class="kc-rows">${kitRowsHtml(key, cardLang)}</div>
      <div class="kc-note">${esc(note)}</div>
    </div>`;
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
    if (m.type === 'kit') {
      return `
      <div class="msg staff ${grouped ? 'grouped' : ''} ${grouped ? 'time-only' : ''}" data-idx="${idx}">
        <div class="msg-body">
          <div class="msg-meta">
            ${grouped ? '' : `<span class="badge-kit">${esc(t('kit.sentBadge'))}</span>`}
            <span class="msg-time">${esc(m.time)}</span>
          </div>
          <div class="bubble kit">
            ${kitCardHtml(m.kit, 'ja')}
            <div class="bubble-sub">
              <span class="sub-label">${esc(t('msg.delivered'))}</span>
              ${kitCardHtml(m.kit, 'ko')}
            </div>
          </div>
          <div class="msg-status"><span class="tick">✓✓</span> ${esc(t('msg.sent'))}</div>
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
    if (m.type === 'kit') {
      return `
      <div class="lm them kit-msg">
        <div class="lm-avatar">み</div>
        <div class="lm-body">
          <div class="lm-row">
            <div class="lm-bubble kit">${kitCardHtml(m.kit, 'ko', { compact: true })}</div>
            <span class="lm-time">${esc(m.time)}</span>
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

/* --- intake bar --- */
let intakeFieldsCache = [];

function statusClass(st) {
  return st === 'ok' ? 'ok' : st === 'partial' ? 'partial' : 'missing';
}

function renderIntake() {
  const c = activeCustomer();
  const chips = $('#intakeChips');
  if (!c) { chips.innerHTML = ''; return; }
  const fields = parseIntake(c);
  intakeFieldsCache = fields;

  chips.innerHTML = fields.map((f) => {
    const val = lang === 'ja' ? f.ja : f.ko;
    const mark = f.st === 'ok' ? '✓' : f.st === 'partial' ? '~' : '?';
    return `<span class="ib-chip ${statusClass(f.st)}" title="${esc(t('intake.field.' + f.key) + '：' + val)}">
      <span class="ibc-k">${esc(t('intake.field.' + f.key))}</span>
      <span class="ibc-v">${esc(val)}</span>
      <span class="ibc-mark" aria-hidden="true">${mark}</span>
    </span>`;
  }).join('');

  const need = fields.filter((f) => f.st !== 'ok').length;
  const ask = $('#intakeAsk');
  ask.classList.toggle('has-need', need > 0);
  ask.disabled = need === 0;
  ask.title = t('intake.ask.title');
  $('#intakeAskN').textContent = String(need);
  $('#intakeAskN').style.display = need > 0 ? '' : 'none';

  const label = $('#intakeLabel');
  label.title = t('intake.label.title');

  if (state.intakeOpen) renderIntakePop(fields);
}

function renderIntakePop(fields) {
  const pop = $('#intakePop');
  const list = fields || intakeFieldsCache;
  pop.innerHTML = `
    <div class="ip-head">
      <div>
        <div class="ip-title">${esc(t('intake.pop.title'))}</div>
        <div class="ip-sub">${esc(t('intake.pop.sub'))}</div>
      </div>
      <span class="ip-q3">Q3</span>
    </div>
    <div class="ip-grid">
      ${list.map((f) => {
        const val = lang === 'ja' ? f.ja : f.ko;
        const ev = f.ev ? (lang === 'ja' ? f.ev.ja : f.ev.ko) : t('intake.pop.none');
        const evShort = ev && ev.length > 64 ? ev.slice(0, 64) + '…' : ev;
        return `
        <div class="ip-field ${statusClass(f.st)}">
          <div class="ip-k">${esc(t('intake.field.' + f.key))}<span class="ip-st">${esc(t('intake.status.' + f.st))}</span></div>
          <div class="ip-v">${esc(val)}</div>
          <div class="ip-src"><span>${esc(t('intake.pop.source'))}</span>${esc(evShort)}</div>
        </div>`;
      }).join('')}
    </div>
    <div class="ip-foot">
      <span>${esc(t('intake.pop.dir'))}</span>
      <span class="ip-hint">${esc(t('intake.pop.hint'))}</span>
    </div>`;
}

function toggleIntakePop(open) {
  state.intakeOpen = typeof open === 'boolean' ? open : !state.intakeOpen;
  const pop = $('#intakePop');
  const btn = $('#intakeMore');
  pop.hidden = !state.intakeOpen;
  btn.setAttribute('aria-expanded', state.intakeOpen ? 'true' : 'false');
  btn.title = t(state.intakeOpen ? 'intake.more.close' : 'intake.more.open');
  if (state.intakeOpen) renderIntakePop(intakeFieldsCache);
}

/* --- tone switch --- */
function renderToneSwitch() {
  const box = $('#toneSwitch');
  box.innerHTML = TONES.map((tn) => `
    <button type="button" class="tone-btn ${state.tone === tn ? 'active' : ''}" data-tone="${tn}" title="${esc(t('tone.' + tn + '.title'))}">${esc(t('tone.' + tn))}</button>`).join('');
  box.querySelectorAll('.tone-btn').forEach((b) => {
    b.addEventListener('click', () => setTone(b.dataset.tone));
  });
}

/* --- kit popover --- */
function renderKitPop() {
  const list = $('#kpList');
  if (!state.kitOpen) { list.innerHTML = ''; return; }
  list.innerHTML = KIT_ORDER.map((key) => {
    const kit = GUIDE_KITS[key];
    return `
    <div class="kc" data-kit="${key}">
      <div class="kc-top">
        <span class="kc-icon" aria-hidden="true">${kit.icon}</span>
        <div class="kc-title">
          <b>${esc(lang === 'ja' ? kit.titleJa : kit.titleKo)}</b>
          <small>${esc(lang === 'ja' ? kit.descJa : kit.descKo)}</small>
        </div>
        <button class="kc-toggle" type="button" data-act="toggle-ko" data-kit="${key}">${esc(t('kit.seeKo'))}</button>
      </div>
      <div class="kc-body">${kitCardHtml(key, 'ja')}</div>
      <div class="kc-ko" hidden>
        <div class="kc-ko-label">${esc(t('msg.delivered'))}</div>
        ${kitCardHtml(key, 'ko')}
      </div>
      <div class="kc-actions">
        <button class="kc-send" type="button" data-act="send" data-kit="${key}">
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M4 12l16-8-5.5 16-3-6.5L4 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
          ${esc(t('kit.send'))}
        </button>
      </div>
    </div>`;
  }).join('');

  list.querySelectorAll('[data-act="send"]').forEach((b) => {
    b.addEventListener('click', (e) => { e.stopPropagation(); sendKit(b.dataset.kit); });
  });
  list.querySelectorAll('[data-act="toggle-ko"]').forEach((b) => {
    b.addEventListener('click', () => {
      const wrap = b.closest('.kc');
      const ko = wrap.querySelector('.kc-ko');
      const show = ko.hidden;
      ko.hidden = !show;
      b.textContent = t(show ? 'kit.hideKo' : 'kit.seeKo');
      if (show) ko.scrollIntoView({ block: 'nearest' });
    });
  });
}

function setKitOpen(open) {
  state.kitOpen = typeof open === 'boolean' ? open : !state.kitOpen;
  const pop = $('#kitPop');
  const btn = $('#kitBtn');
  pop.hidden = !state.kitOpen;
  btn.setAttribute('aria-expanded', state.kitOpen ? 'true' : 'false');
  btn.classList.toggle('active', state.kitOpen);
  renderKitPop();
}

function renderAll() {
  renderList();
  renderChat();
  renderPhone();
  renderQuickReplies();
  renderIntake();
  renderToneSwitch();
  renderKitPop();
}

/* --------------------------- actions --------------------------- */
function selectCustomer(id) {
  const changed = state.activeId !== id;
  state.activeId = id;
  const c = findCustomer(id);
  if (c) c.unread = 0;
  state.intakeOpen = false;
  toggleIntakePop(false);
  if (changed) {
    // never keep another patient's draft in the composer
    const input = $('#composerInput');
    if (input) { input.value = ''; autoGrow(); showPreview('', ''); }
  }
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
let backTimer = null;
let previewSeq = 0;
const previewState = { source: '', baseKo: '', src: '', backSeq: 0 };

function currentKo() {
  return previewState.baseKo ? toneText(previewState.baseKo, state.tone) : '';
}

function paintPreview() {
  const wrap = $('#composerPreview');
  const ko = currentKo();
  if (!previewState.baseKo) { wrap.hidden = true; return; }
  $('#composerPreviewText').textContent = ko;
  $('#composerPreviewSrc').textContent = previewState.src ? t('src.' + previewState.src) : '';
  wrap.hidden = false;
}

function setBack(text, src) {
  const row = $('#composerBack');
  const el = $('#composerBackText');
  const srcEl = $('#composerBackSrc');
  row.classList.remove('busy');
  if (!text) {
    el.textContent = t('back.none');
    el.classList.add('none');
    srcEl.textContent = '';
    return;
  }
  el.classList.remove('none');
  el.textContent = text;
  srcEl.textContent = src ? t('src.' + src) : '';
  row.classList.toggle('orig', src === 'orig');
}

function setBackBusy() {
  const row = $('#composerBack');
  row.classList.add('busy');
  row.classList.remove('orig');
  $('#composerBackText').classList.remove('none');
  $('#composerBackText').textContent = '…';
  $('#composerBackSrc').textContent = '';
}

async function refreshBack() {
  const ko = currentKo();
  const seq = ++previewState.backSeq;
  if (!ko) { setBack('', ''); return; }
  const res = await backTranslate(ko, previewState.source);
  if (seq !== previewState.backSeq) return;
  setBack(res.text, res.src);
}

function showPreview(baseKo, src, source) {
  previewState.baseKo = baseKo || '';
  previewState.src = src || '';
  previewState.source = typeof source === 'string' ? source : '';
  paintPreview();
  clearTimeout(backTimer);
  if (!previewState.baseKo) { setBack('', ''); return; }
  setBackBusy();
  backTimer = setTimeout(refreshBack, 380);
}

function updatePreviewSoon() {
  const text = $('#composerInput').value.trim();
  clearTimeout(previewTimer);
  if (!text) { previewSeq++; showPreview('', ''); return; }
  const seq = ++previewSeq;
  previewTimer = setTimeout(async () => {
    const res = await translateJaToKo(text);
    if (seq !== previewSeq) return;
    if (res.ok) showPreview(res.text, res.src, text);
    else showPreview('—', 'none', text);
  }, 520);
}

function setTone(tone) {
  if (!TONES.includes(tone)) return;
  state.tone = tone;
  try { localStorage.setItem('clb.tone', tone); } catch (e) { /* ignore */ }
  renderToneSwitch();
  paintPreview();
  if (previewState.baseKo) {
    clearTimeout(backTimer);
    backTimer = setTimeout(refreshBack, 260);
  }
}

async function sendMessage() {
  const input = $('#composerInput');
  const text = input.value.trim();
  if (!text || state.sending) return;

  const c = activeCustomer();
  if (!c) return;

  state.sending = true;
  const base = previewState.source === text && previewState.baseKo && previewState.baseKo !== '—'
    ? previewState.baseKo
    : null;
  const baseSrc = base ? previewState.src : '';
  const msg = { from: 'staff', ja: text, ko: '', time: nowHHMM(), pending: true };
  c.messages.push(msg);
  input.value = '';
  autoGrow();
  showPreview('', '');
  if (c.status === 'new') c.status = 'active';

  renderChat();
  renderPhone();
  renderList();
  renderIntake();

  const res = base
    ? { ok: true, text: base, src: baseSrc }
    : await translateJaToKo(text);
  msg.pending = false;
  if (res.ok) {
    msg.ko = toneText(res.text, state.tone);
    msg.src = res.src;
  } else {
    msg.failed = true;
  }
  state.sending = false;
  renderChat();
  renderPhone();
  renderList();
  renderIntake();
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
  if (res.ok) { msg.ko = toneText(res.text, state.tone); msg.src = res.src; } else { msg.failed = true; }
  renderChat();
  renderPhone();
  renderList();
  updateEngineChip();
}

function sendKit(key) {
  const c = activeCustomer();
  if (!c || !GUIDE_KITS[key]) return;
  const kit = GUIDE_KITS[key];
  c.messages.push({
    from: 'staff', type: 'kit', kit: key,
    ja: `【${kit.titleJa}】`, ko: `【${kit.titleKo}】`,
    time: nowHHMM()
  });
  if (c.status === 'new') c.status = 'active';
  setKitOpen(false);
  renderChat();
  renderPhone();
  renderList();
}

function askMissing() {
  const c = activeCustomer();
  if (!c) return;
  const fields = parseIntake(c);
  const q = buildAskQuestion(fields);
  if (!q.need.length) return;
  const input = $('#composerInput');
  input.value = q.ja;
  input.focus();
  autoGrow();
  input.setSelectionRange(input.value.length, input.value.length);
  showPreview(q.ko, 'dict', q.ja);
  showToast(t('intake.done'));
}

let toastTimer = null;
function showToast(text) {
  const input = $('#composerInput');
  let toast = $('#miniToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'miniToast';
    toast.className = 'mini-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = text;
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('on'), 2400);
  input.focus();
}

function updateEngineChip() {
  const chip = $('#engineChip');
  if (!chip) return;
  const offline = Date.now() < apiState.blockedUntil;
  chip.classList.toggle('offline', offline);
  chip.title = offline
    ? (lang === 'ja' ? '翻訳APIに接続できないため、内蔵辞書で翻訳しています' : '번역 API에 연결할 수 없어 내장 사전으로 번역합니다')
    : 'MyMemory (ja↔ko) + curated medical dictionary';
}

/* --------------------------- wizard --------------------------- */
const wizard = {
  step: 1,
  clinic: 'みらいメディカルクリニック',
  lineName: 'みらいメディカルクリニック',
  staffLang: 'ja',
  channelId: '',
  secret: '',
  token: '',
  webhookId: 'whk_' + Math.random().toString(16).slice(2, 12),
  testState: 'idle',
  checks: [false, false, false],
  connected: false
};

const webhookUrl = () => `https://line-bridge.example.com/webhook/${wizard.webhookId}`;

function renderStepper() {
  const steps = [
    [1, t('wz.step1')], [2, t('wz.step2')], [3, t('wz.step3')]
  ];
  $('#wzStepper').innerHTML = steps.map(([n, label]) => {
    const stateCls = wizard.step === n ? 'active' : (wizard.step > n ? 'done' : '');
    return `<div class="wz-st ${stateCls}">
      <span class="wz-n">${wizard.step > n ? '✓' : n}</span>
      <span class="wz-l">${esc(label)}</span>
    </div>`;
  }).join('<span class="wz-line"></span>');
}

function fieldRow(opts) {
  return `
    <label class="wz-field">
      <span class="wz-lab">${esc(opts.label)}${opts.req ? ` <em>${esc(t('wz.req'))}</em>` : ''}</span>
      <span class="wz-input">
        <input type="${opts.type || 'text'}" data-wz="${opts.key}" value="${esc(opts.value || '')}" placeholder="${esc(opts.ph || '')}" autocomplete="off" spellcheck="false">
        ${opts.peek ? `<button type="button" class="wz-peek" data-act="peek" data-key="${opts.key}">${esc(t('wz.s2.show'))}</button>` : ''}
      </span>
      <span class="wz-hint">${esc(opts.hint || '')}</span>
    </label>`;
}

function renderWizardBody() {
  const b = $('#wzBody');
  if (wizard.step === 1) {
    b.innerHTML = `
      <p class="wz-desc">${esc(t('wz.s1.desc'))}</p>
      <div class="wz-fields">
        ${fieldRow({ label: t('wz.s1.clinic'), key: 'clinic', value: wizard.clinic, ph: t('wz.s1.clinicPh'), req: true, hint: '' })}
        ${fieldRow({ label: t('wz.s1.hours'), key: 'lineName', value: wizard.lineName, hint: '' })}
        <div class="wz-field">
          <span class="wz-lab">${esc(t('wz.s1.lang'))}</span>
          <div class="wz-seg" role="group">
            <button type="button" data-act="staff-lang" data-lang="ja" class="${wizard.staffLang === 'ja' ? 'active' : ''}">${esc(t('wz.s1.langJa'))}</button>
            <button type="button" data-act="staff-lang" data-lang="ko" class="${wizard.staffLang === 'ko' ? 'active' : ''}">${esc(t('wz.s1.langKo'))}</button>
            <button type="button" data-act="staff-lang" data-lang="both" class="${wizard.staffLang === 'both' ? 'active' : ''}">${esc(t('wz.s1.langBoth'))}</button>
          </div>
        </div>
      </div>
      <div class="mnote info"><span class="mi">💬</span><span>${esc(t('wz.s1.q14'))}</span></div>`;
  } else if (wizard.step === 2) {
    b.innerHTML = `
      <p class="wz-desc">${esc(t('wz.s2.desc'))}</p>
      <div class="wz-fields">
        ${fieldRow({ label: t('wz.s2.channelId'), key: 'channelId', value: wizard.channelId, req: true, hint: t('wz.s2.channelIdHint'), ph: '2006xxxxxx' })}
        ${fieldRow({ label: t('wz.s2.secret'), key: 'secret', value: wizard.secret, req: true, type: 'password', hint: t('wz.s2.secretHint'), peek: true })}
        ${fieldRow({ label: t('wz.s2.token'), key: 'token', value: wizard.token, req: true, type: 'password', hint: t('wz.s2.tokenHint'), peek: true })}
      </div>
      <div class="wz-actions">
        <button type="button" class="wz-sample" data-act="sample">${esc(t('wz.s2.sample'))}</button>
      </div>
      <div class="mnote warn"><span class="mi">⚠</span><span>${esc(t('wz.s2.secNote'))}</span></div>`;
  } else {
    const testing = wizard.testState === 'testing';
    const ok = wizard.testState === 'ok';
    const checks = [t('wz.s3.check1'), t('wz.s3.check2'), t('wz.s3.check3')];
    const items = [t('wz.s3.i1'), t('wz.s3.i2'), t('wz.s3.i3'), t('wz.s3.i4'), t('wz.s3.i5'), t('wz.s3.i6')];
    b.innerHTML = `
      <p class="wz-desc">${esc(t('wz.s3.desc'))}</p>
      <div class="wz-field">
        <span class="wz-lab">${esc(t('wz.s3.webhook'))}</span>
        <span class="wz-copy">
          <code>${esc(webhookUrl())}</code>
          <button type="button" class="wz-copy-btn" data-act="copy">${esc(t('wz.s3.copy'))}</button>
        </span>
        <span class="wz-hint">${esc(t('wz.s3.webhookHint'))}</span>
      </div>
      <div class="wz-test">
        <button type="button" class="wz-test-btn ${ok ? 'ok' : ''}" data-act="test" ${testing ? 'disabled' : ''}>
          <span class="wt-dot"></span>
          ${esc(testing ? t('wz.s3.testing') : ok ? t('wz.s3.testOk') : t('wz.s3.test'))}
        </button>
        <div class="wz-checks">
          ${checks.map((label, i) => `
            <div class="wz-check-row ${wizard.checks[i] ? 'done' : testing ? 'running' : ''}">
              <span class="wz-ck">${wizard.checks[i] ? '✓' : testing ? '' : '–'}</span>
              <span>${esc(label)}</span>
            </div>`).join('')}
        </div>
        <div class="wz-testnote">${esc(t('wz.s3.testNote'))}</div>
        ${wizard.connected ? `<button type="button" class="wz-revert" data-act="revert">${esc(t('wz.s3.revert'))}</button>` : ''}
      </div>
      <div class="wz-checklist">
        <div class="wz-check-title">${esc(t('wz.s3.checklist'))}</div>
        <ul>${items.map((it) => `<li><span class="wz-box" aria-hidden="true"></span>${esc(it)}</li>`).join('')}</ul>
      </div>`;
  }
}

function renderWizardFooter() {
  const prev = $('#wzPrev');
  const next = $('#wzNext');
  prev.disabled = wizard.step === 1;
  next.textContent = wizard.step === 3 ? t('wz.finish') : t('wz.next');
  const statusKey = wizard.testState === 'testing' ? 'wz.status.testing' : (wizard.connected ? 'wz.status.connected' : 'wz.status.demo');
  $('#wzStatus').innerHTML = `<span class="api-dot"></span><span>${esc(t(statusKey))}</span>`;
}

function renderWizard() {
  renderStepper();
  renderWizardBody();
  renderWizardFooter();
  updateBadge();
}

function updateBadge() {
  const dot = $('#apiDot');
  const text = $('#apiBadgeText');
  const badge = $('#apiBadge');
  const testing = wizard.testState === 'testing';
  const key = testing ? 'badge.api.testing' : (wizard.connected ? 'badge.api.connected' : 'badge.api.demo');
  let label = t(key);
  if (wizard.connected && wizard.channelId) label += (lang === 'ja' ? `（ID ${wizard.channelId}）` : ` (ID ${wizard.channelId})`);
  text.textContent = label;
  badge.classList.toggle('testing', testing);
  badge.classList.toggle('connected', wizard.connected && !testing);
  dot.classList.toggle('test', testing);
}

function setWizardStep(n) {
  wizard.step = Math.max(1, Math.min(3, n));
  renderWizard();
}

function openWizard() {
  $('#modalBackdrop').hidden = false;
  $('#modalTitle').textContent = t('wz.title');
  renderWizard();
}

function closeWizard() { $('#modalBackdrop').hidden = true; }

async function runConnectionTest() {
  if (wizard.testState === 'testing') return;
  wizard.testState = 'testing';
  wizard.checks = [false, false, false];
  wizard.connected = false;
  renderWizard();
  for (let i = 0; i < 3; i++) {
    await sleep(520);
    wizard.checks[i] = true;
    if (!$('#modalBackdrop').hidden && wizard.step === 3) renderWizard();
  }
  await sleep(280);
  wizard.testState = 'ok';
  wizard.connected = true;
  renderWizard();
}

async function copyWebhook(btn) {
  const txt = webhookUrl();
  let done = false;
  try {
    await navigator.clipboard.writeText(txt);
    done = true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done = true;
    } catch (e2) { done = false; }
  }
  if (done) {
    btn.textContent = t('wz.s3.copied');
    btn.classList.add('done');
    setTimeout(() => { btn.textContent = t('wz.s3.copy'); btn.classList.remove('done'); }, 1800);
  }
}

function wireWizard() {
  $('#modalClose').addEventListener('click', closeWizard);
  $('#modalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('#modalBackdrop')) closeWizard();
  });
  $('#wzPrev').addEventListener('click', () => setWizardStep(wizard.step - 1));
  $('#wzNext').addEventListener('click', () => {
    if (wizard.step < 3) setWizardStep(wizard.step + 1);
    else closeWizard();
  });

  $('#wzBody').addEventListener('input', (e) => {
    const el = e.target.closest('[data-wz]');
    if (!el) return;
    wizard[el.dataset.wz] = el.value;
    if (el.dataset.wz === 'clinic' || el.dataset.wz === 'lineName') {
      const name = wizard.lineName || wizard.clinic;
      const foot = $('#clinicNameFoot');
      const lineName = $('#lineClinicName');
      if (foot) foot.textContent = wizard.clinic || name;
      if (lineName) lineName.innerHTML = `${esc(name)}<span class="official">公式</span>`;
    }
  });

  $('#wzBody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'staff-lang') {
      wizard.staffLang = btn.dataset.lang;
      renderWizardBody();
    } else if (act === 'peek') {
      const input = $(`#wzBody input[data-wz="${btn.dataset.key}"]`);
      if (!input) return;
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      btn.textContent = hidden ? t('wz.s2.hide') : t('wz.s2.show');
    } else if (act === 'sample') {
      wizard.channelId = '2006123456';
      wizard.secret = '1a2b3c4d5e6f7g8h9i0j1k2l3m4n5o6p';
      wizard.token = 'eyJhbGciOiJIUzI1NiJ9.demo-access-token-sample-0001';
      renderWizardBody();
    } else if (act === 'copy') {
      copyWebhook(btn);
    } else if (act === 'test') {
      runConnectionTest();
    } else if (act === 'revert') {
      wizard.connected = false;
      wizard.testState = 'idle';
      wizard.checks = [false, false, false];
      renderWizard();
    }
  });
}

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
  const statusSel = $('#statusSelect');
  if (statusSel) statusSel.setAttribute('aria-label', next === 'ja' ? '対応ステータス' : '대응 상태');
  renderAll();
  updateEngineChip();
  updateBadge();
  setPreviewOpen(state.previewOpen);
  paintPreview();
  if (previewState.baseKo) refreshBack();
  if (!$('#modalBackdrop').hidden) {
    $('#modalTitle').textContent = t('wz.title');
    renderWizard();
  }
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

  $('#apiBadge').addEventListener('click', openWizard);
  wireWizard();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#modalBackdrop').hidden) closeWizard();
      else if (state.kitOpen) setKitOpen(false);
      else if (state.intakeOpen) toggleIntakePop(false);
      closePhone();
    }
  });

  $('#previewToggle').addEventListener('click', () => setPreviewOpen(!state.previewOpen));

  $('#phoneToggle').addEventListener('click', () => {
    $('#phonePanel').classList.toggle('open');
    $('#scrim').classList.toggle('on', $('#phonePanel').classList.contains('open'));
  });
  $('#phoneClose').addEventListener('click', closePhone);
  $('#scrim').addEventListener('click', closePhone);

  $('#intakeAsk').addEventListener('click', askMissing);
  $('#intakeMore').addEventListener('click', () => toggleIntakePop());
  $('#kitBtn').addEventListener('click', (e) => { e.stopPropagation(); setKitOpen(); });
  $('#kitClose').addEventListener('click', () => setKitOpen(false));
  document.addEventListener('click', (e) => {
    if (state.kitOpen && !e.target.closest('.kit-wrap')) setKitOpen(false);
    if (state.intakeOpen && !e.target.closest('.intake-bar') && !e.target.closest('.intake-pop')) toggleIntakePop(false);
  });

  try {
    const savedTone = localStorage.getItem('clb.tone');
    if (TONES.includes(savedTone)) state.tone = savedTone;
  } catch (e) { /* ignore */ }

  setLanguage('ja');
  selectCustomer('kim');
  updateEngineChip();
  setPreviewOpen(true);
  updateBadge();
}

function closePhone() {
  $('#phonePanel').classList.remove('open');
  $('#scrim').classList.remove('on');
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('DOMContentLoaded', init);
}
