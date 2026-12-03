/* 스킨케어 사이클 — 루틴 계산 로직 v2 (동적 상태 대응)
   브라우저에서는 window.SKINCARE_PLAN, Node에서는 module.exports로 쓴다.
   모든 문구는 "왜 이 순서·이 규칙인지"를 같이 설명하는 것을 원칙으로 한다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SKINCARE_PLAN = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var START_DEFAULT = '2026-12-03';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { return new Date(s + 'T00:00:00'); }
  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function weekIndex(startStr, d) {
    var diff = Math.floor((d - parseDay(startStr)) / 86400000);
    return Math.max(1, Math.floor(diff / 7) + 1);
  }

  /* 밤 종류: anua(기본) / mask(화·금 루루룬) / pack(토 악센다) / clay(격주 토 클레이) */
  function nightType(week, dow) {
    if (dow === 2 || dow === 5) return 'mask';
    if (dow === 6) return (week === 3 || (week >= 4 && week % 2 === 1)) ? 'clay' : 'pack';
    return 'anua';
  }

  var NIGHT_INFO = {
    anua: { label: '아누아 15% 밤', short: '아누아 15%', anua: true },
    mask: { label: '루루룬 수분 마스크 밤 (아누아 쉼)', short: '마스크 · 아누아 쉼', anua: false },
    pack: { label: '악센다 슬리핑팩 밤 (아누아 쉼)', short: '슬리핑팩 · 아누아 쉼', anua: false },
    clay: { label: '비오레 클레이 밤 (아누아 쉼)', short: '클레이 · 아누아 쉼', anua: false }
  };

  var GUARDRAILS = [
    {
      h: '따가우면 그 제품만 줄이기',
      b: '따가움이 5분 넘게 남거나 코 옆 각질이 보이면, 그 제품만 격일로 줄이세요 — 아침 오바지는 양을 절반으로, 저녁 아누아는 이틀에 한 번.'
    },
    {
      h: '새 트러블·볼 따가움 3일 = 중단',
      b: '볼 따가움 3일 이상 · 코 옆 각질 · 새 트러블 중 하나라도 생기면 가장 최근에 추가한 제품 1개만 빼고 2주 유지하세요. 빼는 순서는 오바지 → 아누아예요.'
    },
    {
      h: '주근깨 기대치는 "진해지지 않게"',
      b: '유전적 색소는 화장품으로 없앨 수 없어요. 목표는 진해지지 않게(선크림 덧바름) + 톤 균일. 야외 일정이면 선크림 2~3시간마다 덧바르는 게 세럼보다 효과가 커요.'
    }
  ];

  var SUPPLEMENTS = [
    { id: 'c', name: '트랜시노 화이트C 클리어', dose: '4정', note: '비타민C — 저녁 식후로 나누면 아침 처방약과 겹치지 않아요' },
    { id: 'mv', name: '네이처메이드 슈퍼 멀티비타민&미네랄', dose: '1정', note: '철 4mg 포함 — 다른 철분제와 중복 주의' },
    { id: 'fish', name: '피쉬오일', dose: '표기량', note: '지용성이라 식후가 흡수에 유리' }
  ];

  /* ── 크림 슬롯 ───────────────────────────────── */
  function creamStep(o) {
    var estra = o.cream === 'estra';
    if (o.barrier) {
      return {
        id: o.night ? 'n-cream' : 'm-cream',
        title: '에스트라 아토베리어 365 크림 — 진정 모드',
        amount: '콩알 한 알 반 (평소보다 듬뿍)',
        area: '얼굴 전체 · 특히 볼',
        tag: '진정',
        kind: 'barrier',
        why: '자극받은 날은 세라마이드·판테놀 계열로 장벽을 덮는 게 먼저예요. 오늘은 이 크림이 "액티브를 대신하는" 단계라 평소보다 넉넉히 발라야 합니다.'
      };
    }
    return {
      id: o.night ? 'n-cream' : 'm-cream',
      title: estra ? '에스트라 아토베리어 365 크림' : '구달 청귤 크림 (소진 중)',
      amount: estra ? '콩알 반~한 알' : '콩알 반쪽',
      area: '볼 넉넉히 · T존은 손에 남은 것만',
      why: '크림은 세럼을 "덮어서" 자극을 낮추고 수분 증발을 막는 단계예요. T존에 많이 바르면 피지와 섞여 모공이 막히니, T존은 손에 남은 것만 얇게 펴는 정도가 맞아요.' +
        (estra ? '' : ' 지금은 구달을 쓰고 있고, 다 쓰면 에스트라로 넘어갑니다.')
    };
  }

  /* ── 아침 ───────────────────────────────────── */
  function morningSteps(st) {
    var s = [];
    s.push({
      id: 'm-wash',
      title: '미논 젠틀 워시 휩 세안',
      amount: '거품 30초',
      area: '얼굴 전체 · 코 옆은 5초 더',
      tag: '매일',
      timers: [{ sec: 30, label: '30초' }],
      why: '물세안만 하면 밤새 올라온 T존 피지가 그대로 남아요. 반대로 60초 넘게 문지르면 각질층이 물러서 뒤에 바르는 오바지가 따갑게 느껴집니다. 약산성·아미노산계라 세안 후 당김이 적은 것도 아침에 이걸 쓰는 이유예요.'
    });
    s.push({
      id: 'm-toner',
      title: '무인양품 발효 도입화장액',
      amount: '손바닥 2회 겹쳐 흡수',
      area: '얼굴 전체',
      why: '화장솜으로 닦토하면 각질이 물리적으로 밀려 나가면서 볼이 붉어져요. 이 제품은 닦는 게 아니라 다음 단계가 들어갈 물길을 만드는 부스터라, 손으로 눌러 흡수시키는 게 맞습니다. 물기가 살짝 남았을 때 흡수가 가장 잘 돼요.'
    });

    if (!st.sensitive) {
      s.push({
        id: 'm-vitc',
        title: '오바지 C10',
        amount: '3~4방울 (1펌프) · 적응기엔 절반',
        area: '볼 위주 얇게 · 코는 손에 남은 것만 · 눈가·입가 피하기',
        tag: '매일',
        timers: [{ sec: 60, label: '1분 건조' }],
        kind: 'active',
        why: '순수 비타민C 10%는 pH가 낮아서, 앞 단계가 마르지 않은 상태에 올리면 자극이 커지고 흡수도 들쭉날쭉해져요. 1분 완전 건조가 다음 크림이 밀리지 않는 기준입니다. 에탄올이 두 번째 성분이라 볼이 건조한 날은 따가울 수 있어 눈가·입가는 피합니다.'
      });
    }

    s.push(creamStep({ cream: st.cream, barrier: st.sensitive, night: false }));

    s.push({
      id: 'm-sun',
      title: '로토 스킨아쿠아 선크림',
      amount: '손가락 두 마디 양 (얼굴+목)',
      area: '얼굴 전체 → 목·귀 → 헤어라인',
      tag: '매일',
      timers: [{ sec: 120, label: '2분 정착' }],
      why: '선크림은 바르자마자 메이크업을 올리면 도포막이 깨져서 메베가 밀려요. 챱챱 두드리면 막이 더 빨리 깨지고, 손바닥으로 10초 감싸 체온으로 정착시킨 뒤 1~2분 기다려야 덜 밀립니다. 자극받은 날에도 선크림은 빼지 마세요 — 예민해진 피부는 자외선에 더 취약해요.'
    });
    return s;
  }

  /* ── 밤 ─────────────────────────────────────── */
  function nightSteps(st) {
    var s = [];
    var kind = st.kind;

    if (st.makeup) {
      s.push({
        id: 'n-oil',
        title: '팬클 블랙&스무스 클렌징 오일',
        amount: '2펌프 · 유화 60~90초',
        area: '마른 손·마른 얼굴 전체',
        tag: '메베 날',
        why: '메이크업 베이스와 파우더는 폼 계면활성제만으로는 남아요. 오일이 먼저 지용성 성분을 녹이고, 물을 조금씩 더해 하얗게 유화시켜야 물로 씻겨 나갑니다. 문지르면 마찰이 커지니 손바닥으로 굴리듯 60~90초만.'
      });
    }

    s.push({
      id: 'n-wash',
      title: st.makeup ? '미논 젠틀 워시 휩 세안 (2차)' : '미논 젠틀 워시 휩 세안 (오일 생략)',
      amount: '거품 30초',
      area: '얼굴 전체',
      tag: st.makeup ? '2차' : '오일 X',
      timers: [{ sec: 30, label: '30초' }],
      why: st.makeup
        ? '오일이 남긴 유분과 유화 잔여물을 씻어내는 단계예요. 이걸 빼면 오일이 모공에 남아 다음 날 코가 번들거립니다.'
        : '베이스를 안 바른 날은 폼만으로 충분해요. 습관적으로 오일을 매일 쓰면 남은 오일이 피지를 더 끌어올릴 수 있어서, 안 바른 날은 빼는 게 오히려 코·나비존에 좋습니다.'
    });

    s.push({
      id: 'n-toner',
      title: '무인양품 발효 도입화장액',
      amount: '손바닥 2회',
      area: '얼굴 전체',
      why: '세안 직후 3분 안에 물기를 채워야 각질층이 부드러워져서, 뒤에 바르는 액티브가 덜 따갑게 느껴져요.'
    });

    if (st.oilyT) {
      s.push({
        id: 'n-karami',
        title: '로토 카라미 노세범 로션 (T존만)',
        amount: '코·나비존에 아주 얇게',
        area: 'T존만 · 볼은 피하기',
        tag: '선택',
        why: '칼라민·실리카가 피지를 흡착하는 제품인데 에탄올이 세 번째 성분이에요. 그래서 T존만, 그리고 아누아 바로 위에 겹치면 따가울 수 있으니 따가우면 아누아 앞에 먼저 바르세요. 볼에 바르면 건조해집니다.'
      });
    }

    if (kind === 'anua' && !st.sensitive) {
      s.push({
        id: 'n-anua',
        title: '아누아 아젤라익 15% 세럼',
        amount: '완두콩만큼',
        area: '코·나비존 위주 + 볼은 얇게 · 눈가·입가 피하기',
        tag: '액티브',
        why: '아젤라익산 15% + 소량 살리실산(BHA) + 나이아신아마이드 조합이에요. 피지·블랙헤드는 코·나비존, 톤은 볼에 얇게. 각질제거 성분이 이미 들어 있어서 크림으로 덮어 자극을 낮추는 순서가 필요합니다.'
      });
      s.push(creamStep({ cream: st.cream, barrier: false, night: true }));
    } else if (kind === 'mask') {
      s.push({
        id: 'n-mask',
        title: '루루룬 하이드라 EX 마스크',
        amount: '1매 · 5~10분 (10분 넘기지 않기)',
        area: '얼굴 전체',
        tag: '수분',
        timers: [{ sec: 300, label: '5분' }, { sec: 600, label: '10분 알람' }],
        kind: 'mask',
        lululun: true,
        why: '보습형 시트팩이라 "미백 팩"이 아니라 수분·진정 슬롯이에요. 시트가 마르면 역으로 수분을 빼앗아 가니 10분을 넘기지 마세요. 팩으로 각질층이 물을 머금은 직후엔 아누아 같은 산이 세게 들어가서, 팩 날은 아누아를 하루 쉬는 게 안전합니다.'
      });
      s.push(creamStep({ cream: st.cream, barrier: st.sensitive, night: true }));
      s[s.length - 1].amount = '콩알 한 알 (팩 후엔 두껍게)';
    } else if (kind === 'pack' && !st.sensitive) {
      s.push({
        id: 'n-pack',
        title: '악센다 루티너 슬리핑팩',
        amount: '볼에 얇게 1겹',
        area: '볼(U존)만 · 코·나비존 회피',
        tag: '나이트팩',
        kind: 'pack',
        why: '밀폐형 나이트팩이라 코에 덮으면 피지가 갇혀 모공이 막혀요. 볼 건조를 잡는 게 목적이니 U존만 바릅니다. 오늘은 이게 크림 역할을 하니 크림은 따로 바르지 않아요.'
      });
    } else if (kind === 'clay' && !st.sensitive) {
      s.push({
        id: 'n-clay',
        title: '비오레 딥클레이 세안',
        amount: '코·나비존에만 · 1~2분',
        area: '코·나비존만 · 볼은 피하기',
        tag: '격주',
        timers: [{ sec: 120, label: '2분' }],
        kind: 'clay',
        why: '점토가 피지를 흡착하는 동안 볼까지 덮으면 건조한 볼이 더 당겨요. 마르기 전에 헹구는 게 기준(1~2분). 클레이 하는 밤엔 아누아 금지 — 건조와 산이 겹쳐 따가워집니다.'
      });
      s.push(creamStep({ cream: st.cream, barrier: false, night: true }));
      s[s.length - 1].amount = '콩알 한 알 반 (클레이 후 듬뿍)';
    } else if (st.sensitive) {
      /* 진정 모드: 액티브·팩 전부 빼고 장벽만 */
      s.push(creamStep({ cream: 'estra', barrier: true, night: true }));
    }
    return s;
  }

  /* ── 운동 후 ────────────────────────────────── */
  function workoutSteps(st) {
    return [
      {
        id: 'w-wash',
        title: '미논 젠틀 워시 휩으로 가볍게 헹굼',
        amount: '30초 이내 · 미지근한 물',
        area: '얼굴 전체 (특히 이마·코)',
        tag: '운동 후',
        timers: [{ sec: 30, label: '30초' }],
        why: '땀·피지·메베 잔여물이 섞인 채로 두면 모공이 막히고 뾰루지가 나요. 기준은 운동 후 30분 안. 마찰을 줄이려고 오일은 생략하고 폼만 30초로 끝냅니다.'
      },
      {
        id: 'w-toner',
        title: '무인양품 발효 도입화장액',
        amount: '손바닥 2회',
        area: '얼굴 전체',
        why: '땀으로 수분이 빠진 상태라 세안 직후 물기를 채워야 당김이 없어요.'
      },
      {
        id: 'w-cream',
        title: '장벽 크림 얇게',
        amount: '콩알 반쪽',
        area: '볼 위주 · T존은 거의 안',
        why: '운동 직후엔 피부 온도가 높아 수분이 빨리 날아가요. 얇게 덮어 두면 붉은 기가 덜 올라옵니다. 이미 헹궜다면 오늘 밤 1차 세안은 폼만으로 마무리해도 돼요.'
      }
    ];
  }

  /* ── 전체 계획 ──────────────────────────────── */
  function buildPlan(date, state) {
    var st = state || {};
    var start = st.start || START_DEFAULT;
    var week = weekIndex(start, date);
    var dow = date.getDay();
    var kind = nightType(week, dow);
    var week2 = week <= 2;

    var ctx = {
      kind: kind,
      makeup: st.makeup !== false,
      sensitive: !!st.sensitive,
      workout: !!st.workout,
      oilyT: !!st.oilyT && !st.sensitive,
      cream: st.cream === 'estra' ? 'estra' : 'goodal'
    };

    var morning = morningSteps(ctx);
    var night = nightSteps(ctx);
    var workout = st.workout ? workoutSteps(ctx) : [];

    /* 뺀 것과 그 이유: 화면에서 "왜 오늘은 없지?"가 남지 않게 */
    var removed = [];
    if (ctx.sensitive) {
      removed.push({
        title: '오바지 C10 (아침)',
        why: '따가움·붉어짐 신호가 있을 때 순수 비타민C 10%는 pH가 낮아 자극을 키워요. 48시간 비우면 대부분 가라앉습니다.'
      });
      if (kind === 'anua') {
        removed.push({
          title: '아누아 아젤라익 15% (밤)',
          why: '아젤라익산 + 소량 BHA가 각질층을 더 얇게 만들어요. 회복될 때까지 빼고, 다시 넣을 땐 이틀에 한 번부터.'
        });
      }
      if (kind === 'pack' || kind === 'clay') {
        removed.push({
          title: kind === 'clay' ? '비오레 딥클레이 (밤)' : '악센다 슬리핑팩 (밤)',
          why: '점토·밀폐 팩은 건조하거나 자극을 가두는 슬롯이라, 예민한 날엔 크림만 바르는 게 낫습니다.'
        });
      }
    }

    var alerts = [];
    if (ctx.sensitive) {
      alerts.push({
        level: 'warn',
        text: '진정 모드 — 오늘은 비타민C·각질제거를 전부 빼고 장벽만 채워요. 보통 48시간이면 가라앉고, 그 뒤 빼둔 제품을 격일로 다시 넣으세요.'
      });
    }
    if (ctx.sensitive && ctx.oilyT) {
      alerts.push({ level: 'info', text: '진정 모드에선 카라미 노세범 로션도 빼는 게 좋아요 — 칼라민과 산이 겹치면 따가울 수 있습니다.' });
    }
    if (ctx.sensitive && kind === 'mask') {
      alerts.push({ level: 'info', text: '수분 시트팩은 진정 모드에서도 괜찮아요 — 5~10분만 두고, 크림은 에스트라로 덮어 주세요.' });
    }
    if (kind === 'mask' && week2) {
      alerts.push({ level: 'info', text: '적응 1~2주차엔 마스크를 5분만, 크림을 두껍게. 산을 막 시작한 시기라 수분 위주가 안전해요.' });
    }

    var changes = [];
    if (ctx.makeup) changes.push('메베+파우더 ON → 밤 1차에 팬클 오일이 들어갑니다');
    else changes.push('메베+파우더 OFF → 오일 생략, 미논 폼 단독 (안 바른 날은 폼으로 충분)');
    if (ctx.sensitive) changes.push('따가움·붉어짐 ON → 오바지·아누아·나이트팩을 빼고 수분·진정만');
    if (ctx.workout) changes.push('운동 직후 ON → 운동 후 헹굼·수분·장벽 크림 3단계가 추가됩니다');
    if (ctx.oilyT) changes.push('T존 유분 심함 ON → 밤에 카라미 노세범 로션(코·나비존만) 추가');

    /* 오늘의 조합 — 성분 충돌·시너지 배지 */
    var conflicts = [];
    if (ctx.sensitive) {
      conflicts.push({ k: 'warn', t: '산·비타민C 전면 휴식', d: '자극 신호가 있을 때는 오바지·아누아·클레이를 모두 빼고 장벽 크림만. 48시간 뒤 격일로 복귀하세요.' });
    } else {
      if (kind === 'anua') conflicts.push({ k: 'good', t: '비타민C(아침) ↔ 아젤라익(밤) 시간 분리', d: 'pH대가 달라 같은 날 써도 직접 충돌은 없어요. 아침 1분 건조 + 밤 크림 마감이 세트.' });
      if (kind === 'mask') conflicts.push({ k: 'warn', t: '밀봉 팩 + 살리실산 = 충돌 방지', d: '시트팩으로 각질층이 물을 머금은 직후엔 아젤라익산 침투가 세게 올라가요. 오늘 아누아는 쉬고 수분·크림으로 마무리.' });
      if (kind === 'pack') conflicts.push({ k: 'warn', t: '나이트팩 + 산 = 충돌 방지', d: '밀폐형 슬리핑팩은 15% 산을 더 밀어 올려요. 오늘은 팩이 크림 역할을 하고 아누아는 쉼.' });
      if (kind === 'clay') conflicts.push({ k: 'warn', t: '클레이 + 산 = 건조 충돌', d: '점토가 피지를 흡착한 뒤 산을 올리면 당김·따가움이 커져요. 오늘 아누아는 쉼.' });
      conflicts.push({ k: 'good', t: '크림은 “자극을 덮는” 마감 단계', d: '세럼 다음 크림은 보습만이 아니라 산 자극을 낮추는 마감이에요. 이 순서를 지켜야 따가움이 줄어요.' });
    }
    conflicts.push({ k: 'info', t: '오바지 → 1분 건조 (pH·밀림 방지)', d: '앞 단계 물기가 남으면 산이 국소에 몰려 따갑고, 다음 크림이 밀려요.' });
    conflicts.push({ k: 'info', t: '선크림 → 2분 정착 (차단막 보호)', d: '두드리면 도포막이 깨져 메베가 밀려요. 손바닥 10초 감싸기 → 1~2분 대기.' });
    if (ctx.makeup) conflicts.push({ k: 'good', t: '오일 → 폼 2단 세안', d: '메베·파우더는 지용성이라 오일이 먼저 녹이고, 폼이 잔여물을 씻어내는 순서예요.' });
    if (ctx.workout) conflicts.push({ k: 'info', t: '운동 후엔 오일 대신 폼 30초', d: '땀 섞인 상태에서 오일까지 쓰면 마찰·시간이 늘어요. 30분 안에 폼만.' });

    var duration = '약 8분';
    if (kind === 'mask') duration = '약 15분 (팩 5~10분 포함)';
    if (kind === 'pack') duration = '약 6분';
    if (kind === 'clay') duration = '약 10분';

    return {
      week: week,
      dow: dow,
      dowName: DOW[dow],
      kind: kind,
      kindInfo: NIGHT_INFO[kind],
      nightLabel: NIGHT_INFO[kind].label,
      nightShort: NIGHT_INFO[kind].short,
      anua: NIGHT_INFO[kind].anua,
      adapt: week2,
      morning: morning,
      night: night,
      workout: workout,
      removed: removed,
      alerts: alerts,
      changes: changes,
      conflicts: conflicts,
      duration: duration,
      morningDuration: '약 5분',
      guardrails: GUARDRAILS
    };
  }

  return {
    START_DEFAULT: START_DEFAULT,
    DOW: DOW,
    dayKey: dayKey,
    parseDay: parseDay,
    addDays: addDays,
    weekIndex: weekIndex,
    nightType: nightType,
    NIGHT_INFO: NIGHT_INFO,
    buildPlan: buildPlan,
    GUARDRAILS: GUARDRAILS,
    SUPPLEMENTS: SUPPLEMENTS
  };
});
