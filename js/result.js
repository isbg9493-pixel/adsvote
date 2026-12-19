/**
 * 결과 발표 화면 (result.html) — 교실 TV용 개표방송
 *
 *  - public/result(관리자가 [결과 공개하기]로 저장한 것)만 읽는다. 투표 원본은 읽지 못한다(규칙).
 *    ev = 표가 들어온 시간 순서대로 [처음부터 지난 초, 작품ID, 값, (일괄 입력이면 반)]
 *  - 🧪 샘플 미리보기: 표가 없어도 샘플 데이터(선거·작품·설문)로 개표방송을 돌려 볼 수 있다(주소 ?demo=1 또는 버튼).
 *    샘플을 보는 동안에는 공개 결과가 바뀌어도 화면을 바꾸지 않는다.
 *  - 연출: 3D(와글와글 팀게임 3D 무대, js/stage3d.js) 🏃 달리기 · 🏊 수영 · 🏎️ 자동차 + 2D 📺 방송 막대 · 🏃 달리기
 *    3D 는 WebGL·three.js 가 되고 후보가 10개 이하일 때만. 안 되면 같은 종목 2D 로 대신한다.
 *  - 개표: 표를 시간 순서대로 하나씩 더한다. 실제 시간 간격(밤사이 등)은 건너뛰고 '표 순서'로 고르게 진행,
 *    처음엔 천천히 → 가운데 빠르게 → 마지막 10%는 다시 천천히(긴장감). 화면 위에 그 표가 들어온 실제 시각을 보여 준다.
 *  - 달리기 연출은 '최종 1위 점수 = 결승선'이라 마지막 표에서 1위가 결승선을 밟는다. 막대 연출은 지금 1위 = 가득.
 *  - 끝나면 1위(당선·수상 학급) + 꽃가루 + 순위표(3D 는 시상대). 공개가 바뀌면 처음 화면으로 돌아간다.
 *  - ⏰ 함께 시작(public/result.go = 서버 시각 ms, 2026-12-14): 관리자가 시각을 정하면 이 링크를 연 모든 교실이 그 시각에
 *    같은 연출·개표 시간으로 동시에 시작한다(FB.now = 서버 시계 기준). 늦게 연 교실은 지금 진행 중인 지점부터 이어서 본다.
 *    함께 볼 때는 멈춤·결과로 단추와 '결과만 바로 보기'를 숨긴다(다른 교실보다 먼저 1위를 알지 않게).
 */
'use strict';

var FX = { raf: 0 };   // 꽃가루 (맨 위에 둬야 샘플 주소로 바로 열 때도 쓸 수 있음)
var RS = { real: null, res: null, demo: '', theme: '', dur: 0, raf: 0, playing: false, use3d: false,
  pid: '', plist: null, off: null, goT: 0, fin: false, sync: false };   // goT: 함께 시작 기다리는 타이머, fin: 마지막 화면   // 여러 투표: 지금 보는 투표·투표 목록·구독 끊기
var main = function () { return $('main'); };
var COLORS = ['#ff5d5d', '#3b82f6', '#ffc93c', '#22c48a', '#a855f7', '#ff8a3d', '#06b6d4', '#ec4899', '#84cc16', '#94a3b8', '#f43f5e', '#6366f1'];
/* 연출: 3D 셋(운동장 위 달리기·수영장·자동차 경주) + 2D 둘. swim·car(2D)는 3D 를 못 켤 때 대신 쓰는 것이라 버튼에는 안 보인다 */
var THEMES = {
  run3d: { name: '🏃 3D 달리기', kind: 'run', alt: 'run' },
  swim3d: { name: '🏊 3D 수영', kind: 'swim', alt: 'swim' },
  car3d: { name: '🏎️ 3D 자동차', kind: 'car', alt: 'car' },
  bar: { name: '📺 방송 막대', ico: '' },
  run: { name: '🏃 2D 달리기', ico: '🏃' },
  swim: { name: '🏊 2D 수영', ico: '🏊', hide: true },
  car: { name: '🏎️ 2D 자동차', ico: '🏎️', hide: true }
};
/** 예전에 저장된 연출 이름 → 지금 이름 ('3d' = 3D 달리기, 예전 수영·자동차는 3D 로) */
function normTheme(t) { return t === '3d' ? 'run3d' : t === 'swim' ? 'swim3d' : t === 'car' ? 'car3d' : THEMES[t] ? t : 'run3d'; }
var MAX_LANES = 10;
function S3() { return window.Stage3D && window.Stage3D.on ? window.Stage3D : null; }

/* 공개 결과 구독 + 샘플 주소
   여러 투표: 주소 ?p=투표 → 그 투표 결과. 없으면 가장 최근에 공개한 투표 결과(다른 결과는 처음 화면 버튼으로) */
fbReady.then(function () {
  var q = new URLSearchParams(location.search).get('p') || '';
  /* 🔌 접속 아끼기(2026-12-16): 결과 화면은 실시간 연결을 잡아 두지 않는다(무료 Firebase 동시 100대 한도 — 모든 교실·학생이 열어도 되게).
     작은 목록(plist)만 5초마다 물어보고, 공개가 바뀐 것(plist.pub)을 알았을 때만 결과를 한 번 받는다. */
  if (FB.goLite) { FB.goLite(); FB.onLive(function () { if (RS.pid != null) watch(RS.pid); }); }
  (FB.sub || FB.on)('plist', function (v) {
    RS.plist = v || {};
    if (RS.pid && RS.lite && RS.pubSeen !== pubOf(RS.pid)) pull(RS.pid);   // 공개가 새로 되었거나 바뀜 → 한 번 받기
    var want = RS.plist[q] ? q : (RS.pid && RS.plist[RS.pid] ? RS.pid : latestPub());
    if (want !== RS.pid) watch(want);
    else if (!RS.playing && !RS.demo && !RS.fin) idle();   // 다른 결과 버튼 갱신(마지막 화면은 그대로)
  }, function () { watch(''); });              // 예전 규칙(투표 하나)이면 예전 자리를 본다
}, function (e) {
  // Firebase 연결이 안 돼도 샘플 미리보기는 되게
  if (/[?&]demo=/.test(location.search)) return;
  fbFail(e);
});
window.addEventListener('stage3d', function () { if (!RS.playing && ($('thPick') || $('goTh'))) idle(); });   // 3D 가 늦게 준비되면 연출 목록을 다시 그림

/** 지금 시각(ms) — Firebase 가 붙어 있으면 서버 시계, 아니면(샘플만 볼 때) 이 기기 시계 */
function nowMs() { return window.FB && FB.now ? FB.now() : Date.now(); }
function latestPub() {
  // 📦 보관한 투표는 '가장 최근'으로 고르지 않는다(주소 ?p= 나 아래 '지난 투표' 단추로는 볼 수 있음)
  var ids = Object.keys(RS.plist || {}).filter(function (k) { return RS.plist[k].pub && !RS.plist[k].ar; });
  if (!ids.length) ids = Object.keys(RS.plist || {}).filter(function (k) { return RS.plist[k].pub; });
  ids.sort(function (a, b) { return RS.plist[b].pub - RS.plist[a].pub; });
  return ids[0] || Object.keys(RS.plist || {})[0] || '';
}
/** 투표 하나의 공개 결과를 구독(바꾸면 예전 구독은 끊음) */
function watch(pid) {
  if (RS.off) { try { RS.off(); } catch (e) {} RS.off = null; }
  RS.pid = pid; FB.setPoll(pid); RS.real = null; if (!RS.demo) { RS.theme = ''; RS.dur = 0; }
  if (pid) { var u = new URL(location.href); u.searchParams.set('p', pid); history.replaceState(null, '', u.toString()); }
  var onRes = function (v) {
    if (RS.pid !== pid) return;
    RS.real = v || null; RS.sealing = false;   // 공개가 바뀌면 잠금 받기도 처음부터
    if (RS.demo) { demoGuard(); return; }      // 샘플을 보는 중이면 그대로 둔다(단, 진짜 개표가 곧이면 demoGuard 가 돌려보냄)
    stop(); RS.solo = false; RS.goTheme = ''; setRes(RS.real); idle();
  };
  RS.lite = !!(window.FB && FB.lite);
  if (!RS.lite) { RS.off = FB.on('public/result', onRes, function () { if (!RS.demo) idle(); }); return; }
  /* 가볍게: 결과는 한 번만 받고(그림이 들어 있어 클 수 있다), 그 뒤엔 plist.pub 이 바뀔 때와
     함께 시작 시각(go, 작은 값)이 달라졌을 때만 다시 받는다 */
  RS.onRes = onRes; RS.first = true; pull(pid);   // first: 처음 받은 것은 비어 있어도 화면을 그린다(공개 전·자동 마감 기다림 화면)
  var goOff = FB.sub('public/result/go', function (g) {
    if (RS.pid !== pid || RS.pulling) return;
    if ((g || 0) !== ((RS.real && RS.real.go) || 0)) pull(pid);
  }, function () {}, 15000);
  RS.off = function () { goOff(); RS.onRes = null; };
}
function pubOf(pid) { var l = (RS.plist || {})[pid]; return (l && l.pub) || 0; }
/** (가볍게 모드) 공개 결과를 한 번 받아 화면에 반영 */
function pull(pid) {
  if (RS.pulling === pid) return; RS.pulling = pid;
  var seen = pubOf(pid);
  FB.get('public/result').then(function (v) {
    RS.pulling = ''; if (RS.pid !== pid || !RS.onRes) return;
    RS.pubSeen = seen;
    var first = RS.first; RS.first = false;
    if (!first && JSON.stringify(v || null) === JSON.stringify(stripGot(RS.real))) return;   // 달라진 게 없으면 화면을 건드리지 않는다
    RS.onRes(v);
  }, function () {
    RS.pulling = ''; if (RS.pid !== pid) return;
    if (!RS.demo && !RS.real) idle();
    setTimeout(function () { if (RS.pid === pid && RS.onRes && RS.pubSeen !== seen) pull(pid); }, 5000);   // 못 받았으면 조금 뒤 다시
  });
}
/** 잠금 풀린 순위를 합쳐 둔 결과에서 그 부분을 떼고 견주기(같은 공개인지 보려고) */
function stripGot(r) {
  if (!r) return null; if (!r._got) return r;
  var o = {}; Object.keys(r).forEach(function (k) { if (k !== '_got' && !(r.seal && (k === 'ev' || k === 'rows' || k === 'winners' || k === 'winWorks'))) o[k] = r[k]; });
  return o;
}
/* 🔒 함께 시작 잠금: public/result.seal 이면 순위·표(ev·rows·winners·winWorks)는 polls/{pid}/sealed 에 있고,
   보안 규칙이 서버 시각으로 '정한 시각 3초 전'부터만 읽게 한다 → 시각 전에는 이 화면도 1위를 모른다.
   (예전엔 결과를 처음부터 다 받아 두어서, 기기 시계를 바꾸거나 개발자 도구로 보면 미리 보였다) */
function sealNeed() { var r = RS.res; return !!(r && r.seal && !r._got && !RS.demo); }
/** 잠긴 순위·표를 받아 RS.res 에 합친다. 아직 시각 전이라 규칙이 막으면 0.7초 뒤 다시 */
function getSeal(cb) {
  if (!sealNeed()) return cb();
  if (RS.sealing) return; RS.sealing = true;
  var r = RS.res;
  FB.get('sealed').then(function (v) {
    RS.sealing = false; if (RS.res !== r) return;   // 그 사이 공개가 바뀌었으면 버림
    Object.keys(v || {}).forEach(function (k) { r[k] = v[k]; }); r._got = 1; cb();
  }, function () {
    RS.sealing = false; if (RS.res !== r) return;
    setTimeout(function () { if (RS.res === r) getSeal(cb); }, 700);
  });
}
/** 공개된 다른 투표 결과로 바꾸는 버튼 */
function otherBtns() {
  var ids = Object.keys(RS.plist || {}).filter(function (k) { return RS.plist[k].pub && k !== RS.pid; });
  if (!ids.length || RS.demo) return '';
  var btn = function (k) { return '<button class="du" data-pp="' + k + '">' + esc((RS.plist[k].ico || '') + ' ' + RS.plist[k].t) + '</button>'; };
  var live = ids.filter(function (k) { return !RS.plist[k].ar; });   // 📦 보관한 투표는 여기에 내지 않는다(2026-12-17 — 주소 ?p= 로는 열림)
  return live.length ? '<div class="demo-pick">🗂️ 다른 투표 결과 ' + live.map(btn).join('') + '</div>' : '';
}
/** 🧪 샘플 미리보기 단추 줄 — 기다리는 화면(공개 전·자동 마감)에도 낸다. 샘플 중엔 늘 돌아가는 단추 */
function demoRow() {
  return '<div class="demo-pick">🧪 개표방송 미리보기(샘플) ' + Object.keys(DEMOS).map(function (k) {
    return '<button class="du' + (RS.demo === k ? ' on' : '') + '" data-demo="' + k + '">' + DEMOS[k].name + '</button>';
  }).join('') + '</div>' + (RS.demo ? '<div class="demo-pick"><button class="du back" id="demoOff">' + backLabel() + '</button></div>' : '');
}
function backLabel() { return RS.real && RS.real.opts ? '↩ 실제 결과로' : '↩ 기다리는 화면으로'; }
function setRes(v) {
  RS.res = v;
  if (v) { RS.theme = normTheme(RS.theme || v.theme); RS.dur = RS.dur || v.dur || 60; }
}
function stop() {
  clearTimeout(RS.goT); RS.goT = 0; RS.fin = false; RS.sync = false;
  RS.playing = false; cancelAnimationFrame(RS.raf); stopFx(); document.body.className = 'rbody';
  if (S3()) { S3().show(false); S3().idle(); }
  RS.use3d = false;
}
function optName(o) { return RS.res.type === 'elect' ? '기호 ' + o.no + '번' : RS.res.type === 'survey' ? '' : '작품 ' + o.no; }
/** 캐릭터 이름표용 짧은 이름: '1번 김하늘' (번호는 기호·작품 번호 — 등수는 👑🥈🥉로 따로 보여 줌) */
function shortName(o) { var t = String(o.title || ''); return (RS.res.type === 'survey' ? '' : o.no + '번 ') + (t.length > 8 ? t.slice(0, 8) + '…' : t); }
function unit() { return RS.res.unit || (RS.res.mode === 'raw' ? '표' : '점'); }
function fmt(n) { return Math.round(n * 10) / 10; }
/** 위 HUD 아래 끝을 3D 이름표에 알려 줌(이름표가 HUD 밑으로 숨지 않게) */
function topFrom(sel) { var el = main().querySelector(sel); if (S3() && el) S3().setTop(Math.round(el.getBoundingClientRect().bottom) + 6); }
function valTxt(v) { return (unit() === '표' ? Math.round(v) : fmt(v)) + unit(); }   // 표는 정수로

/* ───────── 🧪 샘플 데이터 ─────────
   실제 투표처럼: 시간이 흐르며 표가 들어오고, 중간에 선두가 몇 번 바뀌고, 저학년 투표함(일괄)이 한꺼번에 열린다 */
var DEMOS = {
  elect: { name: '🗳️ 선거 (후보 4명)', type: 'elect', title: '2027 전교 어린이회장 선거', prize: '🎉 당선을 축하해요!',
    opts: ['김하늘', '이바다', '박구름', '최햇살'], cls: [], strength: [[5, 3, 2, 2], [3, 5, 2, 2], [3, 4, 3, 2]] },
  pick: { name: '🎬 작품 투표 (8편)', type: 'pick', title: '정보통신윤리 공익광고 투표', prize: '🍪 학급 전체에 간식을 드려요!',
    opts: ['내 비밀번호는 나만!', '악플 대신 선플', '게임은 적당히', '가짜 뉴스 멈춰!', '사진 올리기 전에', '고운 말 챌린지', '디지털 발자국', '스마트폰 쉬는 시간'],
    cls: ['4-1', '4-2', '5-1', '5-1', '5-2', '5-3', '6-1', '6-2'], strength: [[3, 2, 4, 2, 3, 2, 2, 1], [3, 2, 3, 2, 5, 2, 3, 1], [3, 2, 3, 2, 3, 2, 5, 1]] },
  many: { name: '🎬 작품 많을 때 (14편)', type: 'pick', title: '정보통신윤리 공익광고 투표', prize: '🍪 학급 전체에 간식을 드려요!',
    opts: ['내 비밀번호는 나만!', '악플 대신 선플', '게임은 적당히', '가짜 뉴스 멈춰!', '사진 올리기 전에', '고운 말 챌린지', '디지털 발자국', '스마트폰 쉬는 시간', '저작권을 지켜요', '낯선 링크 조심', '개인정보 꼭꼭', '단톡방 예절', '밤에는 폰 끄기', '친구 사진 허락받기'],
    cls: ['4-1', '4-1', '4-2', '4-2', '5-1', '5-1', '5-2', '5-2', '5-3', '5-3', '6-1', '6-1', '6-2', '6-2'],
    strength: [[3, 2, 4, 2, 3, 2, 2, 1, 2, 1, 3, 1, 2, 1], [3, 2, 3, 2, 5, 2, 3, 1, 2, 2, 3, 1, 1, 1], [3, 2, 3, 2, 3, 2, 5, 1, 2, 1, 4, 1, 1, 2]] },
  survey: { name: '📋 찬반 설문', type: 'survey', title: '쉬는 시간 설문', question: '쉬는 시간을 15분으로 늘리는 데 찬성하나요?', prize: '',
    opts: ['찬성', '반대', '잘 모르겠다'], cls: [], strength: [[5, 4, 1], [4, 5, 1], [5, 4, 1]] }
};
function makeDemo(kind) {
  var D = DEMOS[kind] || DEMOS.elect, seed = 20261212;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  function pickW(ws) { var s = 0, i; for (i = 0; i < ws.length; i++) s += ws[i]; var r = rnd() * s; for (i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; } return ws.length - 1; }
  var opts = {}, ids = D.opts.map(function (t, i) { var id = 'd' + i; opts[id] = { no: i + 1, title: t }; if (D.cls[i]) opts[id].cls = D.cls[i]; return id; });
  var ev = [], t = 0, N = 230, total = 0, boxes = ['1-1', '2-1', '3-1', '3-2'], boxAt = [0.2, 0.45, 0.7, 0.9];
  for (var k = 0; k < N; k++) {
    t += 4 + rnd() * 50;                                   // 표 사이 4~54초
    var phase = D.strength[Math.min(2, Math.floor(k / N * 3))];
    var who = pickW(phase);
    ev.push([Math.round(t * 10) / 10, ids[who], 1]); total++;
    boxAt.forEach(function (p, b) {                         // 저학년 투표함: 정해진 때 한꺼번에
      if (Math.floor(p * N) === k) {
        var cnt = {}; for (var h = 0; h < 20; h++) { var j = pickW(D.strength[1]); cnt[j] = (cnt[j] || 0) + 1; }
        Object.keys(cnt).forEach(function (j) { ev.push([Math.round(t * 10) / 10, ids[j], cnt[j], boxes[b]]); total += cnt[j]; });
      }
    });
  }
  var fin = {}; ids.forEach(function (id) { fin[id] = 0; }); ev.forEach(function (e) { fin[e[1]] += e[2]; });
  var order = ids.slice().sort(function (a, b) { return fin[b] - fin[a] || opts[a].no - opts[b].no; });
  var rows = [], prev = null, rank = 0;
  order.forEach(function (id, i) { if (fin[id] !== prev) { rank = i + 1; prev = fin[id]; } rows.push({ id: id, no: opts[id].no, title: opts[id].title, cls: opts[id].cls, score: fin[id], rank: rank }); });
  var winners = []; rows.filter(function (r) { return r.rank === 1; }).forEach(function (r) { if (r.cls && winners.indexOf(r.cls) < 0) winners.push(r.cls); });
  return { title: D.title, type: D.type, mode: 'raw', unit: '표', showScore: true, showCls: !!D.cls.length, prize: D.prize, question: D.question || '',
    theme: RS.theme || 'run3d', dur: RS.dur || 60, opts: opts, ev: ev, rows: rows, winners: winners, total: total,
    t0: new Date(2026, 11, 15, 8, 40).getTime(), at: Date.now(), demo: kind };
}
function startDemo(kind) { stop(); RS.solo = false; RS.goTheme = ''; RS.demo = kind; setRes(makeDemo(kind)); idle(); }
/** 🧪 샘플을 보다가 진짜 개표를 놓치지 않게(2026-12-17): 자동 마감 1분 전부터, 또는 ⏰ 함께 시작이 걸린 진짜 결과가 아직 안 끝났으면
    샘플을 끝내고 기다리는 화면으로 저절로 돌아간다. 1초마다 + 공개가 올 때 확인 */
function demoGuard() {
  if (!RS.demo) return;
  var lp = (RS.plist || {})[RS.pid] || {}, r = RS.real, now = nowMs();
  var autoSoon = lp.ca && (!r || (r.at || 0) < lp.ca) && lp.ca - now < 60000;
  var goLive = r && r.go && now < r.go + (r.dur || 60) * 1000;
  if (!autoSoon && !goLive) return;
  endDemo(); toast('진짜 개표방송이 곧 시작돼요 — 샘플을 끝냈어요');
}
setInterval(demoGuard, 1000);
function endDemo() { stop(); RS.demo = ''; setRes(RS.real); idle(); }

/* ───────── 처음 화면 ───────── */
function idle() {
  var r = RS.res; clearInterval(RS.awT);
  var lp = (RS.plist || {})[RS.pid] || {};
  if (!RS.demo && lp.ca && (!r || (r.at || 0) < lp.ca)) return autoWait(lp.ca);   // ⏰ 자동 마감·개표를 기다리는 중
  var demoBtns = demoRow() +
    (RS.demo ? '<div class="demo-pick">⏰ 함께 시작 시험 <button class="du" data-gt="15">15초 뒤</button><button class="du" data-gt="60">1분 뒤</button></div>' : '') + otherBtns();
  if (!r || !r.opts) {
    main().innerHTML = '<section class="wait fadein"><div class="w-ico">🗳️</div><h1>결과 발표를 기다리고 있어요</h1><p>투표가 끝나면 이 화면에 개표방송이 나와요.</p>' + demoBtns + '</section>';
    bindDemo(); return;
  }
  if (r.go && !RS.solo) return goWait();   // 샘플도 ⏰ 함께 시작 시험을 걸면 같은 화면
  var n = Object.keys(r.opts).length, can3d = !!S3();
  var th = THEMES[RS.theme].kind && !can3d ? THEMES[RS.theme].alt : RS.theme;   // 3D 를 못 켜면 같은 종목 2D 로
  main().innerHTML = '<section class="wait fadein"><p class="r-tag">' + (RS.demo ? '🧪 샘플 · ' : '') + esc(r.title) + '</p>' +
    (r.question ? '<p class="r-q">' + esc(r.question) + '</p>' : '') +
    '<h1>📺 개표방송</h1><p>총 <b>' + r.total + '</b>표 · ' + (r.mode === 'raw' ? '득표수 기준' : '설정 점수 기준') + '</p>' +
    '<div class="th-pick" id="thPick">' + Object.keys(THEMES).filter(function (k) { return !THEMES[k].hide; }).map(function (k) {
      var off = !!THEMES[k].kind && !can3d;
      return '<button class="th' + (th === k ? ' on' : '') + '" data-th="' + k + '"' + (off ? ' disabled title="이 기기에서는 3D를 켤 수 없어요"' : '') + '>' + THEMES[k].name + '</button>';
    }).join('') + '</div>' +
    (THEMES[RS.theme].kind && !can3d ? '<p class="note">3D를 준비하는 중이거나 이 기기에서 켤 수 없어요 → 2D로 보여 줄게요.</p>' : (THEMES[RS.theme].kind && n > MAX_LANES ? '<p class="note">후보가 많아서 3D는 <b>상위 ' + MAX_LANES + '개</b>만 달려요. 전체 순위는 결과 화면 옆 순위표에 나와요.</p>' : '')) +
    '<div class="dur-pick">개표 시간 ' + [30, 60, 90, 120].map(function (s) {
      return '<button class="du' + (RS.dur === s ? ' on' : '') + '" data-du="' + s + '">' + (s < 60 ? s + '초' : (s / 60) + '분') + '</button>';
    }).join('') + '</div>' +
    '<button class="btn yellow big" id="go">▶ 개표 시작</button>' + (seenRes() ? '<button class="btn ghost sm skip" id="skip">결과만 바로 보기</button>' : '') + demoBtns + '</section>';
  main().querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { RS.theme = b.dataset.th; idle(); }; });
  main().querySelectorAll('[data-du]').forEach(function (b) { b.onclick = function () { RS.dur = Number(b.dataset.du); idle(); }; });
  $('go').onclick = function () { begin(th); };
  if ($('skip')) $('skip').onclick = function () { RS.use3d = !!THEMES[th].kind && !!S3(); RS.kind = THEMES[th].kind || 'run'; finale(); };
  bindDemo();
}
/* ───────── ⏰ 자동 마감·개표 기다리기 (2026-12-16) ─────────
   관리자가 '자동 마감'을 예약하면 plist.ca = 마감 시각. 그 전엔 마감까지 남은 시간, 지나면 '개표 준비 중'.
   관리 화면이 결과를 공개하면(public/result) 보통의 ⏰ 함께 시작 화면으로 저절로 넘어간다. */
function autoWait(ca) {
  var d = new Date(ca), when = (d.getHours() < 12 ? '오전 ' : '오후 ') + ((d.getHours() + 11) % 12 + 1) + ':' + pad2(d.getMinutes());
  var title = ((RS.plist || {})[RS.pid] || {}).t || '';
  main().innerHTML = '<section class="wait fadein go-wait"><p class="r-tag">' + esc(title) + '</p><h1>📺 개표방송</h1>' +
    '<p class="go-when" id="awWhen"></p><div class="go-left" id="awLeft"></div><p class="muted small" id="awNote"></p>' + demoRow() + otherBtns() + '</section>';
  bindDemo();
  function tick() {
    if (!$('awLeft')) return clearInterval(RS.awT);
    var left = ca - nowMs();
    if (left > 0) {
      var sec = Math.ceil(left / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60;
      $('awWhen').innerHTML = '⏰ <b>' + when + '</b>에 투표가 끝나고 개표방송이 시작돼요';
      $('awLeft').textContent = (h ? h + ':' + pad2(m) : m) + ':' + pad2(s2);
      $('awNote').textContent = '이 화면을 켜 두면 저절로 시작해요.';
    } else {
      $('awWhen').innerHTML = '🗳️ <b>투표 마감!</b> 개표를 준비하고 있어요';
      $('awLeft').textContent = '…';
      $('awNote').textContent = left < -120000 ? '선생님의 투표 관리 화면이 열리면 시작해요.' : '곧 시작해요. 잠시만 기다려 주세요.';
    }
  }
  tick(); RS.awT = setInterval(tick, 500);
}
/* ───────── ⏰ 함께 시작: 정한 시각까지 기다렸다가 모든 교실이 같이 ─────────
   연출·개표 시간은 관리자가 공개할 때 고른 것으로 고정(시간이 다르면 끝나는 때가 달라지니까). */
function goWait() {
  var r = RS.res; clearTimeout(RS.goT);
  // 연출은 교실마다 바꿀 수 있다(그림만 달라지고 진행 시간은 같으니까 함께 보기에 문제없음). 개표 시간은 고정.
  RS.theme = RS.goTheme || normTheme(r.theme); RS.dur = r.dur || 60;
  var n = Object.keys(r.opts).length, can3d = !!S3();
  // 3D 는 늦게 준비될 수 있어서 시작하는 순간에 다시 정한다(처음 그릴 때 못 켰다고 끝까지 2D 로 가지 않게)
  function thNow() { var ok = !!S3(); return THEMES[RS.theme].kind && !ok ? THEMES[RS.theme].alt : RS.theme; }
  var th = thNow();
  var left = r.go - nowMs(), late = -left;
  if (late > RS.dur * 1000 + 4000) return getSeal(function () { RS.sync = true; RS.use3d = !!THEMES[th].kind && !!S3(); RS.kind = THEMES[th].kind || 'run'; finale(); });   // 이미 끝난 개표 → (잠금 풀린 순위를 받아) 결과
  if (left <= 2700) return begin(thNow(), true);                                                               // 곧 시작(또는 진행 중) → 바로 이어서
  var d = new Date(r.go), when = (d.getHours() < 12 ? '오전 ' : '오후 ') + ((d.getHours() + 11) % 12 + 1) + ':' + pad2(d.getMinutes());
  main().innerHTML = '<section class="wait fadein go-wait"><p class="r-tag">' + (RS.demo ? '🧪 샘플 · ' : '') + esc(r.title) + '</p>' +
    (r.question ? '<p class="r-q">' + esc(r.question) + '</p>' : '') +
    '<h1>📺 개표방송</h1><p class="go-when">⏰ <b>' + when + '</b>에 모든 교실이 함께 시작해요</p>' +
    '<div class="go-left" id="goLeft"></div>' +
    '<div class="th-pick" id="goTh">' + Object.keys(THEMES).filter(function (k) { return !THEMES[k].hide; }).map(function (k) {
      var off = !!THEMES[k].kind && !can3d;
      return '<button class="th' + (RS.theme === k ? ' on' : '') + '" data-gth="' + k + '"' + (off ? ' disabled title="이 기기에서는 3D를 켤 수 없어요"' : '') + '>' + THEMES[k].name + '</button>';
    }).join('') + '</div>' +
    (THEMES[RS.theme].kind && !can3d ? '<p class="note">3D를 준비하는 중이에요. 이 기기에서 켤 수 없으면 2D로 보여 줄게요.</p>' : '') +
    '<p class="note">개표 시간 ' + (RS.dur < 60 ? RS.dur + '초' : (RS.dur / 60) + '분') + ' · 총 ' + r.total + '표 · 연출은 이 교실 화면만 바뀌어요<br>화면을 켜 둔 채 기다려 주세요. 시각이 되면 저절로 시작해요.</p>' +
    (RS.demo ? '<div class="demo-pick"><button class="du" id="gtOff">↩ 함께 시작 시험 그만</button></div>' : otherBtns()) + '</section>';
  bindDemo();
  main().querySelectorAll('[data-gth]').forEach(function (b) { b.onclick = function () { RS.goTheme = b.dataset.gth; goWait(); }; });
  (function t() {
    var ms = r.go - nowMs();
    if (ms <= 2700) return begin(thNow(), true);
    var sec = Math.ceil(ms / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60;
    if ($('goLeft')) $('goLeft').textContent = (h ? h + ':' + pad2(m) : m) + ':' + pad2(s2);
    RS.goT = setTimeout(t, 250);
  })();
}
function bindDemo() {
  main().querySelectorAll('[data-pp]').forEach(function (b) { b.onclick = function () { stop(); watch(b.dataset.pp); }; });
  main().querySelectorAll('[data-demo]').forEach(function (b) { b.onclick = function () { startDemo(b.dataset.demo); }; });
  if ($('demoOff')) $('demoOff').onclick = endDemo;
  // 🧪 샘플로 ⏰ 함께 시작 시험: 지금부터 n초 뒤로 시각을 걸고 기다리는 화면부터 그대로 본다
  main().querySelectorAll('[data-gt]').forEach(function (b) { b.onclick = function () { RS.res.go = nowMs() + Number(b.dataset.gt) * 1000; RS.res.theme = RS.theme; RS.res.dur = RS.dur; RS.solo = false; idle(); /* 고른 연출·시간 그대로 */ }; });
  if ($('gtOff')) $('gtOff').onclick = function () { stop(); delete RS.res.go; idle(); };
}

/* ───────── 개표 준비: 3·2·1 (3D 는 출발선에서 몸 풀기) ───────── */
function prep() {
  var r = RS.res, ids = Object.keys(r.opts).sort(function (a, b) { return r.opts[a].no - r.opts[b].no; });
  var ev = (r.ev || []).map(function (e) { return { t: e[0], id: e[1], v: Number(e[2]) || 0, box: e[3] || '' }; }).filter(function (e) { return r.opts[e.id]; });
  var final = {}; ids.forEach(function (id) { final[id] = 0; }); ev.forEach(function (e) { final[e.id] += e.v; });
  return { ids: ids, ev: ev, final: final };
}
/** 3D 에 세울 후보: 10개까지는 모두, 넘으면 마지막 점수 상위 10개(2026-12-17) — 레인 순서는 번호순 그대로 */
function lanesOf(P) {
  if (P.ids.length <= MAX_LANES) return P.ids;
  var r = RS.res, top = P.ids.slice().sort(function (a, b) { return P.final[b] - P.final[a] || r.opts[a].no - r.opts[b].no; }).slice(0, MAX_LANES);
  return P.ids.filter(function (id) { return top.indexOf(id) >= 0; });
}
function ready3d(kind) {
  var r = RS.res, L = lanesOf(prep());
  S3().ready(L.map(function (id) { return shortName(r.opts[id]); }), L.map(function (id) { return r.opts[id].no; }), kind);
}
function begin(th, sync) {
  var P = prep(), r = RS.res, many = P.ids.length > MAX_LANES;
  RS.sync = !!sync;
  RS.use3d = !!THEMES[th].kind && !!S3(); RS.kind = THEMES[th].kind || 'run';
  if (RS.use3d) {
    document.body.className = 'rbody th-3d';
    S3().show(true); S3().setTop(4);   // show 가 body 에 s3d 를 붙인다
    // 후보가 많고 순위가 아직 잠겨 있으면(함께 시작) 누가 상위 10개인지 모른다 → 잠금이 풀린 뒤에 세운다
    if (!(many && sealNeed())) ready3d(RS.kind);
  }
  if (sync) {
    var late3d = RS.use3d && many && sealNeed();
    // 함께 시작: 숫자도 서버 시각에 맞춰서(3·2·1 이 끝나는 순간 = 정한 시각). 늦게 열었으면 지난 만큼 건너뛰고 이어서
    // 🔒 순위·표는 시각 3초 전부터 받을 수 있다 → 2.5초 전에 받으러 가고, 받은 뒤에 출발(못 받으면 '1'에서 기다림)
    (function step2() {
      var ms = r.go - nowMs();
      if (ms <= 2500 && sealNeed()) getSeal(function () { if (late3d && S3() && RS.use3d) ready3d(RS.kind); });
      if (ms <= 0 && !sealNeed()) return race(th, prep(), -(r.go - nowMs()));
      var k = Math.max(1, Math.min(3, Math.ceil(ms / 850)));
      if (!main().querySelector('.cd[data-n="' + k + '"]')) main().innerHTML = '<div class="cd pop' + (RS.use3d ? ' cd3' : '') + '" data-n="' + k + '">' + k + '</div>';
      RS.goT = setTimeout(step2, 40);
    })();
    return;
  }
  var n = 3;
  (function step() {
    if (n === 0) return race(th, P);
    main().innerHTML = '<div class="cd pop' + (RS.use3d ? ' cd3' : '') + '">' + n + '</div>';
    n--; setTimeout(step, 850);
  })();
}

/* ───────── 개표 레이스 ───────── */
function race(th, P, late) {
  var r = RS.res, ids = P.ids, ev = P.ev, final = P.final;
  var finalMax = Math.max.apply(null, ids.map(function (id) { return final[id]; }).concat([1e-9]));
  var color = {}; ids.forEach(function (id, i) { color[id] = COLORS[i % COLORS.length]; });
  var lanes = Math.min(MAX_LANES, ids.length);
  var is3d = RS.use3d, isBar = th === 'bar';
  var L = is3d ? lanesOf(P) : ids;   // 3D 레인에 선 후보(많으면 상위 10개)

  document.body.className = 'rbody th-' + th + (is3d ? ' th-3d s3d' : '');
  main().innerHTML = '<section class="live' + (is3d ? ' l3d' : '') + '">' +
    '<header class="lv-head"><span class="lv-badge">● LIVE</span><b class="lv-title">' + (RS.demo ? '🧪 ' : '') + esc(r.title) + '</b>' +
      '<span class="lv-clock" id="clock"></span></header>' +
    (r.question ? '<p class="lv-q">' + esc(r.question) + '</p>' : '') +
    '<div class="lv-prog"><span>개표율 <b id="pct">0%</b></span><i class="lv-bar"><i id="pbar"></i></i><span id="cnt">0 / ' + r.total + '표</span></div>' +
    (is3d ? '' : '<div class="track" id="track" style="--lanes:' + lanes + '">' +
      ids.map(function (id) {
        var o = r.opts[id];
        return '<div class="lane" data-id="' + id + '" style="--c:' + color[id] + '">' +
          '<div class="ln-name"><span class="ln-rk"></span><b>' + esc(optName(o)) + '</b> <span>' + esc(o.title) + '</span>' + (o.cls ? '<small>' + esc(clsName(o.cls)) + '</small>' : '') + '</div>' +
          '<div class="ln-road">' + (isBar ? '<i class="ln-fill"></i>' : '<i class="ln-trail"></i><span class="ln-mover">' + (THEMES[th].ico || '') + '</span>') + '</div>' +
          '<div class="ln-val"><b class="v"></b><small class="p"></small></div></div>';
      }).join('') + '</div>') +
    '<div class="ticker" id="ticker"></div>' +
    (RS.sync ? '' : '<div class="lv-ctl"><button class="btn ghost sm" id="pause">⏸ 잠깐 멈춤</button>' + (seenRes() ? '<button class="btn ghost sm" id="fast">⏩ 결과로</button>' : '') + '</div>') + '</section>';

  var laneEl = {}; main().querySelectorAll('.lane').forEach(function (el) { laneEl[el.dataset.id] = el; });
  if (is3d) topFrom('.lv-prog');
  var cur = {}, shown = {}; ids.forEach(function (id) { cur[id] = 0; shown[id] = 0; });
  var done = 0, leader = '', started = performance.now() - (late || 0), pausedAt = 0, pausedTotal = 0, lastTick = '', lastLeadTick = 0, last3d = 0;
  var D = RS.dur * 1000, E = ev.length;
  // 줄 순서: 레인 연출은 실제 경기처럼 자기 레인 고정(작품이 많아 다 못 보일 때만 순위대로),
  //          막대 연출은 순위대로 — 다만 0.8초에 한 번만 바꿔서 비슷할 때 줄이 깜박이며 겹치지 않게
  var fixedLanes = !isBar && ids.length <= MAX_LANES, shownOrder = ids.slice(), lastSort = 0;
  RS.playing = true;

  if ($('pause')) $('pause').onclick = function () {
    if (pausedAt) { pausedTotal += performance.now() - pausedAt; pausedAt = 0; this.textContent = '⏸ 잠깐 멈춤'; }
    else { pausedAt = performance.now(); this.textContent = '▶ 계속'; }
  };
  if ($('fast')) $('fast').onclick = function () { RS.playing = false; cancelAnimationFrame(RS.raf); finale(); };

  /* 진행 곡선: 처음 천천히 → 가운데 빠르게 → 끝 10%는 천천히 */
  function curve(p) {
    if (p < 0.15) return 0.5 * p * p / 0.15;                       // 0 → 0.075
    if (p < 0.85) return 0.075 + (p - 0.15) * (0.825 / 0.7);       // 0.075 → 0.9
    var q = (p - 0.85) / 0.15; return 0.9 + 0.1 * (1 - (1 - q) * (1 - q)); // 0.9 → 1 (느려짐)
  }
  function clockText(e) {
    if (!e || !r.t0) return '';
    var d = new Date(r.t0 + e.t * 1000);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function tick(msg, hot) {
    if (msg === lastTick) return; lastTick = msg;
    var t = $('ticker'); if (!t) return;
    var s = document.createElement('span'); s.className = 'tk' + (hot ? ' hot' : ''); s.textContent = msg;
    t.prepend(s); while (t.children.length > 3) t.removeChild(t.lastChild);
  }
  /** 3D: 머리 위에는 짧게(메달 + 번호)만 — 옆 레인 이름표와 겹쳐 가리지 않게.
      이름·표·득표율은 화면 아래 '레인 전광판'(plate3d)에 크게 */
  function medalOf(id, rank) { return cur[id] > 0 ? (rank === 0 ? '👑' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : '') : ''; }
  function tag3d(id, rank) {
    var o = r.opts[id], m = medalOf(id, rank);
    return '<b>' + (m ? m + ' ' : '') + (r.type === 'survey' ? esc(String(o.title).slice(0, 4)) : o.no) + '</b>';
  }
  function plate3d(id, rank, tot) {
    var o = r.opts[id], v = shown[id], m = medalOf(id, rank);
    var pc = tot ? Math.round(cur[id] / tot * 1000) / 10 + '%' : '0%', sc = r.showScore || r.type === 'survey' ? valTxt(v) : '';
    return '<b class="pn">' + (m ? m + ' ' : '<i class="rk">' + (rank + 1) + '</i>') + esc(shortName(o)) + '</b><span class="pv">' + (sc ? '<em>' + sc + '</em>' : '') + '<strong>' + pc + '</strong></span>' +
      '<span class="pbar"><span style="width:' + (tot ? Math.min(100, cur[id] / tot * 100) : 0).toFixed(1) + '%"></span></span>';   // 득표율 막대(2026-12-19)
  }

  function frame(now) {
    if (!RS.playing) return;
    if (pausedAt) { RS.raf = requestAnimationFrame(frame); return; }
    var p = Math.min(1, (now - started - pausedTotal) / D);
    var target = E ? Math.round(curve(p) * E) : 0;
    while (done < target) {
      var e = ev[done++]; cur[e.id] += e.v;
      if (e.box) tick('📦 ' + clsName(e.box) + ' 투표함 개표! ' + (optName(r.opts[e.id]) || r.opts[e.id].title) + ' +' + fmt(e.v), false);
    }
    // 화면 값은 부드럽게 따라감
    var tot = 0; ids.forEach(function (id) { shown[id] += (cur[id] - shown[id]) * 0.18; if (Math.abs(cur[id] - shown[id]) < 0.01) shown[id] = cur[id]; tot += cur[id]; });
    var order = ids.slice().sort(function (a, b) { return cur[b] - cur[a] || r.opts[a].no - r.opts[b].no; });
    var nowMax = Math.max(cur[order[0]], 1e-9);
    // 선두 바뀜 알림 (처음 10%는 자주 바뀌므로 조용히)
    if (cur[order[0]] > 0 && order[0] !== leader && (order.length < 2 || cur[order[0]] > cur[order[1]])) {
      if (leader && p > 0.1 && now - lastLeadTick > 1500) { tick('🔥 선두 교체! ' + (optName(r.opts[order[0]]) + ' ' + r.opts[order[0]].title).trim(), true); lastLeadTick = now; }
      leader = order[0];
    }
    var rankOf = {}; order.forEach(function (id, i) { rankOf[id] = i; });
    if (is3d) {
      if (now - last3d > 90) {   // 이름표 글은 1초에 열 번 정도만 바꿈(캐릭터 움직임은 stage3d 가 부드럽게)
        last3d = now;
        var lead = cur[order[0]] > 0 && (order.length < 2 || cur[order[0]] > cur[order[1]]) ? L.indexOf(order[0]) : -1;
        S3().race(L.map(function (id) { return shown[id]; }), finalMax, L.map(function (id) { return tag3d(id, rankOf[id]); }), lead, true, L.map(function (id) { return plate3d(id, rankOf[id], tot); }), L.map(function (id) { return rankOf[id]; }));
      }
    } else {
      if (!fixedLanes && now - lastSort > 800) { shownOrder = order; lastSort = now; }
      shownOrder.forEach(function (id, row) {
        var rank = rankOf[id], el = laneEl[id], v = shown[id];
        var vis = row < lanes;
        el.style.transform = 'translateY(' + (vis ? row : lanes) * 100 + '%)';
        el.style.opacity = vis ? 1 : 0;
        el.classList.toggle('lead', rank === 0 && cur[id] > 0);
        el.querySelector('.ln-rk').textContent = (rank + 1);
        var frac = isBar ? v / nowMax : v / finalMax;
        if (isBar) el.querySelector('.ln-fill').style.width = (Math.max(0, frac) * 100) + '%';
        else el.style.setProperty('--x', Math.max(0, Math.min(1, frac)));
        el.querySelector('.v').textContent = (r.showScore || r.type === 'survey' ? valTxt(v) : '');
        el.querySelector('.p').textContent = tot ? Math.round(cur[id] / tot * 1000) / 10 + '%' : '';
      });
    }
    var pr = E ? done / E : 1;
    $('pct').textContent = Math.round(pr * 1000) / 10 + '%';
    $('pbar').style.width = pr * 100 + '%';
    $('cnt').textContent = Math.round(pr * r.total) + ' / ' + r.total + '표';
    $('clock').textContent = done ? clockText(ev[done - 1]) + ' 표까지' : '';
    if (p >= 1 && done >= E && ids.every(function (id) { return Math.abs(shown[id] - cur[id]) < 0.02; })) {
      RS.playing = false;
      if (is3d) { var l2 = L.indexOf(order[0]); S3().race(L.map(function (id) { return cur[id]; }), finalMax, L.map(function (id) { return tag3d(id, rankOf[id]); }), l2, false, L.map(function (id) { return plate3d(id, rankOf[id], tot); }), L.map(function (id) { return rankOf[id]; })); }
      setTimeout(function () { if (!RS.playing && $('ticker')) finale(); }, 2200);
      tick('🏁 개표 완료!', true);
      return;
    }
    RS.raf = requestAnimationFrame(frame);
  }
  if (is3d && L.length < ids.length) tick('🏟️ 상위 ' + L.length + '개가 달려요 · 전체 순위는 결과 화면에서', false);
  RS.raf = requestAnimationFrame(frame);
}

/* ───────── 마지막: 1위 + 순위표 (3D 는 시상대) ───────── */
/* ⏩ 결과로·결과만 바로 보기는 이 화면에서 결과를 한 번 끝까지 본 뒤(다시 볼 때)에만 낸다(2026-12-17) —
   처음 보는 개표를 누가 눌러서 건너뛰지 않게. 공개마다(at) 이 기기에 기억, 샘플은 늘 보임 */
function seenKey() { var r = RS.res || {}; return 'av_seen_' + (RS.pid || '') + '_' + (r.at || 0); }
function seenRes() { if (RS.demo) return true; try { return localStorage.getItem(seenKey()) === '1'; } catch (e) { return false; } }
function finale() {
  var r = RS.res; if (!r) return;
  RS.fin = true;
  if (!RS.demo) { try { localStorage.setItem(seenKey(), '1'); } catch (e) {} }
  var rows = r.rows || [], tops = rows.filter(function (x) { return x.rank === 1; });
  var wins = (r.winners || []).map(clsName);
  var head = r.type === 'elect' ? (tops.length > 1 ? '공동 1위' : '🎉 당선') : r.type === 'survey' ? '가장 많이 고른 답' : wins.length ? (wins.length > 1 ? '공동 1위 학급' : '최고 작품 수상 학급') : (tops.length > 1 ? '공동 1위' : '1위');
  var big = r.type === 'survey' || r.type === 'elect' || !wins.length
    ? tops.map(function (x) { return (r.type === 'elect' ? '기호 ' + x.no + '번 ' : '') + x.title; }).join(' · ')
    : wins.join(' · ');
  var sub = r.type !== 'survey' && r.type !== 'elect' ? tops.map(function (x) {
    return '<div class="tw">' + esc(optName(x)) + ' · ' + esc(x.title) + (r.showScore ? ' <b>' + valTxt(x.score) + '</b>' : '') + '</div>';
  }).join('') : (r.showScore && tops[0] ? '<div class="tw"><b>' + valTxt(tops[0].score) + '</b></div>' : '');

  var use3d = RS.use3d && !!S3();
  if (use3d) {
    // 시상대: 마지막 점수(ev 합)로 등수 — 공개 순위표(rows)는 3위까지만 있을 수 있어서 여기서 다시 센다
    var P = prep(), rk = P.ids.slice().sort(function (a, b) { return P.final[b] - P.final[a] || r.opts[a].no - r.opts[b].no; });
    var rankOf = {}, prev = null, k = 0;
    rk.forEach(function (id, i) { if (P.final[id] !== prev) { k = i + 1; prev = P.final[id]; } rankOf[id] = k; });
    document.body.className = 'rbody th-3d';
    S3().show(true);   // show 가 body 에 s3d 를 붙인다
    var L = lanesOf(P);
    ready3d(RS.kind || 'run');
    var top = [], rest = [];
    rk.forEach(function (id) {
      var i = L.indexOf(id), o = r.opts[id], rr = rankOf[id];
      if (i < 0) return;   // 3D 에 서지 않은 후보(11위~)는 옆 순위표에만
      var html = '<b>' + (rr === 1 ? '🥇 ' : rr === 2 ? '🥈 ' : rr === 3 ? '🥉 ' : '') + esc(shortName(o)) + '</b><i>' + (r.showScore ? valTxt(P.final[id]) : rr + '위') + '</i>';
      if (rr <= 3 && top.length < 3) top.push({ i: i, r: rr, html: html }); else rest.push({ i: i, html: '<b>' + esc(shortName(o)) + '</b><i>' + rr + '위</i>' });
    });
    setTimeout(function () { if (S3() && document.body.classList.contains('th-3d')) S3().podium(top, rest, (r.rows || []).length > 1 && innerWidth > 820 ? -0.11 : 0); }, 60);   // 오른쪽 순위표 자리만큼 무대를 왼쪽으로
    main().innerHTML = '<section class="rb r3d">' +
      '<div class="winner slim pop"><span class="trophy">🏆</span><div><small>' + esc(head) + '</small><h1>' + esc(big || '-') + '</h1>' + sub +
      (r.prize ? '<p class="snack">' + esc(r.prize) + '</p>' : '') + '</div></div>' + sideRank(r) +
      '<div class="center-row2 bottom"><button class="btn ghost sm skip" id="again">↺ 개표방송 다시 보기</button>' + (RS.demo ? '<button class="btn ghost sm skip" id="demoOff">' + backLabel() + '</button>' : '') + '</div></section>';
  } else {
    document.body.className = 'rbody';
    if (S3()) S3().show(false);
    main().innerHTML = '<section class="rb"><p class="r-tag">' + (RS.demo ? '🧪 샘플 · ' : '') + esc(r.title) + ' · ' + (r.mode === 'raw' ? '득표수 기준' : '설정 점수 기준') + '</p>' +
      (r.question ? '<p class="r-q">' + esc(r.question) + '</p>' : '') +
      '<div class="winner pop"><div class="trophy">🏆</div><small>' + esc(head) + '</small><h1>' + esc(big || '-') + '</h1>' + sub +
        (r.prize ? '<p class="snack">' + esc(r.prize) + '</p>' : '') + '</div>' +
      '<div class="list">' + rows.filter(function (x) { return x.rank !== 1; }).map(function (x) {
        return '<div class="it fadein"><span class="rk">' + x.rank + '위</span><span class="t"><b>' + esc(optName(x)) + '</b> ' + esc(x.title) + '</span><span class="c">' + (x.cls ? esc(clsName(x.cls)) : '') + '</span>' +
          (r.showScore ? '<span class="s">' + valTxt(x.score) + '</span>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="center-row2"><button class="btn ghost sm skip" id="again">↺ 개표방송 다시 보기</button>' + (RS.demo ? '<button class="btn ghost sm skip" id="demoOff">' + backLabel() + '</button>' : '') + '</div></section>';
  }
  if ($('demoOff')) $('demoOff').onclick = endDemo;
  $('again').onclick = function () { if (RS.res && RS.res.go) RS.solo = true; stop(); idle(); };   // 함께 본 뒤 다시 보기는 이 교실 혼자(정한 시각과 상관없이)
  if (use3d) topFrom('.winner.slim');
  fx();
}

/** 3D 결과 화면 오른쪽 순위표(2026-12-17): 공개한 순위표(rows — 관리자가 고른 '3위까지/5위까지/전체')를 그대로.
    시상대에 못 선 작품도 여기서 등수·점수를 본다. 길면 안에서 밀기 */
function sideRank(r) {
  var rows = r.rows || []; if (rows.length < 2) return '';
  return '<aside class="r3-side fadein"><h3>📋 순위표</h3><ol>' + rows.map(function (x) {
    return '<li class="' + (x.rank <= 3 ? 'm' + x.rank : '') + '"><span class="rk">' + (x.rank === 1 ? '🥇' : x.rank === 2 ? '🥈' : x.rank === 3 ? '🥉' : x.rank) + '</span>' +
      '<span class="t">' + (r.type === 'survey' ? '' : '<b>' + x.no + '번</b> ') + esc(x.title) + '</span>' + (r.showScore ? '<span class="s">' + valTxt(x.score) + '</span>' : '') + '</li>';
  }).join('') + '</ol></aside>';
}

/* ───────── 꽃가루 (캔버스, 7초) ───────── */
function stopFx() { cancelAnimationFrame(FX.raf); var c = $('fx'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); }
function fx() {
  var c = $('fx'), g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
  var ps = []; for (var i = 0; i < 180; i++) ps.push({ x: Math.random() * W, y: -Math.random() * H, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, s: 6 + Math.random() * 8, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: COLORS[i % COLORS.length] });
  var t0 = performance.now();
  cancelAnimationFrame(FX.raf);
  (function loop(t) {
    g.clearRect(0, 0, W, H);
    var alive = t - t0 < 7000;
    ps.forEach(function (p) {
      p.x += p.vx; p.y += p.vy; p.a += p.va;
      if (p.y > H + 20 && alive) { p.y = -20; p.x = Math.random() * W; }
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    });
    if (alive || ps.some(function (p) { return p.y < H + 20; })) FX.raf = requestAnimationFrame(loop); else g.clearRect(0, 0, W, H);
  })(t0);
}

/* 주소 ?demo=1(선거) / ?demo=pick / ?demo=survey 면 바로 샘플 — 파일 맨 끝에 둬야 위의 샘플·꽃가루 정의가 준비돼 있다 */
var qDemo = (location.search.match(/[?&]demo=([a-z]+|1)/) || [])[1];
if (qDemo) {
  startDemo(qDemo === '1' ? 'elect' : qDemo);
  // ⏰ 샘플 함께 시작 시험: &go=30 (30초 뒤) · &at=1430 (오늘 14:30 — 교실 두 곳에서 같은 주소를 열어 맞는지 볼 때)
  var qGo = Number((location.search.match(/[?&]go=(\d{1,4})/) || [])[1] || 0), qAt = (location.search.match(/[?&]at=(\d{3,4})/) || [])[1];
  if (qAt) { var at = new Date(); at.setHours(Number(qAt.slice(0, -2)), Number(qAt.slice(-2)), 0, 0); RS.res.go = at.getTime(); idle(); }
  else if (qGo) { RS.res.go = Date.now() + qGo * 1000; idle(); }
}
else main().innerHTML = '<div class="fail"><div class="fail-ico">🏆</div><p>불러오는 중…</p></div>';
