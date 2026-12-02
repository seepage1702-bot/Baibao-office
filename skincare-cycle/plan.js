/* 스킨케어 사이클 — 루틴 계산 로직 (화면과 분리)
   브라우저에서는 window.SKINCARE_PLAN, Node에서는 module.exports로 쓴다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SKINCARE_PLAN = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var START_DEFAULT = '2026-12-03';
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) { return new Date(s + 'T00:00:00'); }

  function weekIndex(startStr, d) {
    var diff = Math.floor((d - parseDay(startStr)) / 86400000);
    return Math.max(1, Math.floor(diff / 7) + 1);
  }

  /* 밤 종류: anua(기본) / mask(루루룬 화·금) / pack(악센다 토) / clay(격주 토) */
  function nightType(week, dow) {
    if (dow === 2 || dow === 5) return 'mask';
    if (dow === 6) return (week === 3 || (week >= 4 && week % 2 === 1)) ? 'clay' : 'pack';
    return 'anua';
  }

  var NIGHT_INFO = {
    anua: { label: '아누아 15% 밤', short: '아누아', anua: true },
    mask: { label: '루루룬 마스크 밤 (아누아 쉼)', short: '마스크 · 아누아 쉼', anua: false },
    pack: { label: '악센다 슬리핑팩 밤 (아누아 쉼)', short: '슬리핑팩 · 아누아 쉼', anua: false },
    clay: { label: '비오레 클레이 밤 (아누아 쉼)', short: '클레이 · 아누아 쉼', anua: false }
  };

  var ANUA_REST_WHY =
    '시트팩·슬리핑팩은 피부를 밀봉해서 아누아의 각질제거 성분(살리실산) 작용이 세게 올라가요. ' +
    '겹치면 따가움·붉어짐이 커지니, 팩 날은 수분만 채우고 아누아는 하루 쉬어요.';

  var GUARDRAILS = [
    {
      h: '첫 1~2주는 적응 기간이에요',
      b: '따가움이 5분 넘게 남거나 코 옆 각질이 보이면 그 제품만 격일로 줄이세요 — 아침 오바지는 양을 절반으로, 저녁 아누아는 이틀에 한 번.'
    },
    {
      h: '중단 규칙',
      b: '볼 따가움 3일 이상 · 코 옆 각질 · 새 트러블 중 하나라도 생기면 가장 최근에 추가한 제품 1개만 빼고 2주 유지해요. 빼는 순서는 오바지 → 아누아예요.'
    }
  ];

  function morningSteps(week) {
    var adapt = week <= 2;
    return [
      { t: '미논 젠틀 워시 휩 세안', d: '거품 30초만 가볍게 · 미지근한 물 · 수건으로 톡톡' },
      { t: '무지 발효 도입화장액', d: '물기 살짝 있을 때 손으로 2번 겹쳐 흡수 (화장솜 X)' },
      {
        t: '오바지 C10 1펌프 (3~4방울)',
        d: '볼에 얇게 펴 바르고 1분 완전히 말리기 · 눈가 피하기' +
          (adapt ? ' · 적응 1~2주: 따가우면 격일, 양은 절반' : ''),
        tag: '매일'
      },
      { t: '크림', d: '구달 청귤 콩알 반쪽 · 볼 위주, T존은 손에 남은 것만 (다 쓰면 에스트라 아토베리어 365)' },
      { t: '로토 스킨아쿠아 선크림', d: '2~3분 쫀쫀해질 때까지 기다린 뒤 메이크업' }
    ];
  }

  function nightSteps(opts) {
    var week = opts.week, dow = opts.dow, makeup = opts.makeup !== false;
    var kind = nightType(week, dow);
    var steps = [];
    if (makeup) {
      steps.push({ t: '팬클 블랙&스무스 클렌징 오일', d: '30~60초 유화 철저히 (선크림·메이크업 날)' });
      steps.push({ t: '미논 젠틀 워시 휩 세안', d: '2차 세안' });
    } else {
      steps.push({ t: '미논 젠틀 워시 휩 세안', d: '운동만 한 날은 이걸로 끝' });
    }
    steps.push({ t: '무지 발효 도입화장액', d: '세안 직후 바로' });

    if (kind === 'anua') {
      steps.push({
        t: '아누아 아젤라익 15',
        d: '코·나비존 위주 + 광대 옅게 · 눈·입가 피하기' +
          (week <= 2 ? ' · 적응 1~2주: 따가우면 이틀에 한 번' : ''),
        tag: '매일'
      });
      steps.push({ t: '크림', d: '구달 청귤 콩알 반쪽 (다 쓰면 에스트라 아토베리어 365)' });
    } else if (kind === 'mask') {
      steps.push({ t: '루루룬 하이드라 EX 마스크', d: '5~10분 · 10분 넘기지 않기 · 아누아는 오늘 쉼', tag: '팩 날' });
      steps.push({ t: '크림 두껍게', d: '에스트라 아토베리어 365로 보습 밀봉' });
    } else if (kind === 'pack') {
      steps.push({ t: '악센다 슬리핑팩', d: '볼(U존)만 얇게 · 오늘은 이게 크림 역할 · 아누아는 쉼', tag: '팩 날' });
    } else {
      steps.push({ t: '비오레 딥클레이', d: '코·나비존만 1~2분 후 헹구기 · 아누아는 오늘 쉼', tag: '격주' });
      steps.push({ t: '크림', d: '에스트라 아토베리어 365 듬뿍 (구달 잔여 시 구달)' });
    }
    return { kind: kind, steps: steps };
  }

  function buildPlan(date, opts) {
    opts = opts || {};
    var start = opts.start || START_DEFAULT;
    var makeup = opts.makeup !== false;
    var week = weekIndex(start, date);
    var dow = date.getDay();
    var night = nightSteps({ week: week, dow: dow, makeup: makeup });
    var info = NIGHT_INFO[night.kind];
    return {
      week: week,
      dow: dow,
      dowName: DOW[dow],
      morning: morningSteps(week),
      night: night.steps,
      nightKind: night.kind,
      nightLabel: info.label,
      nightShort: info.short,
      anua: info.anua,
      note: info.anua ? null : ANUA_REST_WHY,
      guardrails: GUARDRAILS,
      adapt: week <= 2
    };
  }

  return {
    START_DEFAULT: START_DEFAULT,
    DOW: DOW,
    dayKey: dayKey,
    weekIndex: weekIndex,
    nightType: nightType,
    buildPlan: buildPlan,
    GUARDRAILS: GUARDRAILS,
    ANUA_REST_WHY: ANUA_REST_WHY
  };
});
