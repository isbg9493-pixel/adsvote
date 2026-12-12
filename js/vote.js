/**
 * 투표 화면 (index.html)
 *
 *  세 가지 길
 *   👦 학생 투표   : 학년·반 → 번호 → 작품 2개 고르기 → 투표 (4~6학년, 반 아이패드를 돌려 가며)
 *   🧑‍🏫 교직원 투표 : 교직원 코드 → 직책 → 작품 2개 고르기 → 투표
 *   ✋ 학급 일괄 입력 : 교직원 코드 → 1~3학년 반 → 작품마다 손 든 학생 수 → 한 번에 제출
 *
 *  공정성 장치
 *   - 작품 카드에는 '작품 번호 + 제목'만 보인다(반·모둠 이름은 숨김)
 *   - 학생마다 작품 순서를 새로 섞는다(첫 작품 쏠림 방지). 일괄 입력은 TV로 함께 보며 세므로 번호 순서
 *   - 서로 다른 작품 정확히 2개, 한 번 내면 못 바꿈(규칙이 막음)
 *   - 이미 투표한 번호·직책·학급은 회색으로 막힌다(voted / svoted / tallied 표시만 읽음, 무엇을 골랐는지는 관리자만)
 */
'use strict';

var V = {
  config: null, classes: null, staff: null, works: null,
  voted: {}, svoted: {}, tallied: {},
  ready: false, screen: 'home',
  who: null,            // {type:'stu', cls, num} | {type:'staff', sid, r, cls}
  order: [], picks: [],
  key: store('av_sk') || ''   // 교직원 코드 (이 기기에만 기억)
};
var main = function () { return $('main'); };

fbReady.then(boot, fbFail);

function boot() {
  var need = { config: 0, classes: 0, staff: 0, works: 0 };
  function done(k) { return function (v) { V[k] = v || {}; need[k] = 1; if (!V.ready && need.config && need.classes && need.staff && need.works) { V.ready = true; home(); } else if (V.ready) refresh(k); }; }
  FB.on('config', done('config'));
  FB.on('classes', done('classes'));
  FB.on('staff', done('staff'));
  FB.on('works', done('works'));
  FB.on('voted', function (v) { V.voted = v || {}; if (V.ready) refresh('voted'); });
  FB.on('svoted', function (v) { V.svoted = v || {}; if (V.ready) refresh('svoted'); });
  FB.on('tallied', function (v) { V.tallied = v || {}; if (V.ready) refresh('tallied'); });
  $('goHome').onclick = function () { if (V.screen === 'vote' && V.picks.length && !confirm('고른 작품이 지워져요. 처음으로 갈까요?')) return; home(); };
}

/** 데이터가 바뀌면 지금 화면만 다시 그린다(투표 고르는 중에는 흐트러지지 않게 건드리지 않음) */
function refresh(k) {
  if (k === 'config') $('appTitle').textContent = (V.config && V.config.title) || '공익광고 투표';
  if (V.screen === 'home') home();
  else if (V.screen === 'nums' && (k === 'voted' || k === 'classes')) nums(V.who.cls);
  else if (V.screen === 'roles' && (k === 'svoted' || k === 'staff')) roles();
  else if (V.screen === 'tallyPick' && (k === 'tallied' || k === 'classes')) tallyPick();
  else if ((V.screen === 'vote' || V.screen === 'tally') && k === 'config' && !isOpen()) { toast('투표가 닫혔어요.'); home(); }
  else if (V.screen === 'vote' && k === 'works') {
    // 고르는 중에 작품이 바뀌면: 없어진 작품은 빼고, 새 작품은 뒤에 붙인다(순서는 그대로)
    V.order = V.order.filter(function (id) { return V.works[id]; });
    workIds().forEach(function (id) { if (V.order.indexOf(id) < 0) V.order.push(id); });
    V.picks = V.picks.filter(function (id) { return V.works[id]; });
    drawWorks(); drawBar();
  }
  else if (V.screen === 'tally' && k === 'works') { toast('작품 목록이 바뀌어서 처음부터 다시 넣어 주세요.', 4500); tallyScreen(V.who.cls); }
}

function isOpen() { return !!(V.config && V.config.open); }
function workIds() { return Object.keys(V.works || {}).sort(function (a, b) { return V.works[a].no - V.works[b].no; }); }
function setWho(t) { $('who').textContent = t || ''; }
function hideBar() { $('bar').classList.add('hidden'); $('bar').innerHTML = ''; }
function clsList(mode) { return Object.keys(V.classes || {}).filter(function (c) { return V.classes[c].mode === mode; }).sort(clsSort); }

/* ───────── 처음 화면 ───────── */
function home() {
  V.screen = 'home'; V.who = null; V.picks = []; setWho(''); hideBar();
  $('appTitle').textContent = (V.config && V.config.title) || '공익광고 투표';
  var n = workIds().length;
  var last = store('av_last');   // 반 아이패드: 마지막으로 고른 반으로 바로 가기
  var state = !isOpen()
    ? '<div class="state closed">🔒 지금은 투표 시간이 아니에요. 선생님이 열어 주시면 할 수 있어요.</div>'
    : n < 2 ? '<div class="state closed">🎬 작품을 준비하고 있어요.</div>'
      : '<div class="state open">🟢 투표 중 · 작품 ' + n + '편</div>';
  var dis = (!isOpen() || n < 2) ? ' disabled' : '';
  main().innerHTML =
    '<section class="hero fadein"><div class="hero-ico">🗳️</div>' +
    '<h1>' + esc((V.config && V.config.title) || '공익광고 투표') + '</h1>' +
    '<p class="muted">마음에 드는 공익광고 <b>2편</b>을 골라 주세요.</p>' + state + '</section>' +
    (last && V.classes[last] && V.classes[last].mode === 'ind' && !dis
      ? '<button class="btn yellow big wide-btn fadein" id="goLast">➡️ ' + esc(clsName(last)) + ' 투표 이어서 하기</button>' : '') +
    '<div class="paths fadein">' +
      // 배치 순서: 1~3학년 일괄 → 4~6학년 학생 → 교직원 (학년 순서대로)
      '<button class="path" id="pTally"' + dis + '><span>✋</span><b>1~3학년</b><small>담임 선생님 일괄 입력(거수)</small></button>' +
      '<button class="path" id="pStu"' + dis + '><span>👦👧</span><b>4~6학년</b><small>학생 한 명씩 투표</small></button>' +
      '<button class="path" id="pStaff"' + dis + '><span>🧑‍🏫</span><b>교직원</b><small>직책으로 투표</small></button>' +
    '</div>' +
    '<button class="btn ghost sm allv" id="allV"' + (n ? '' : ' disabled') + '>📺 작품 모두 보기 (연속 재생)</button>';
  if ($('goLast')) $('goLast').onclick = function () { nums(last); };
  $('pStu').onclick = pickClass;
  $('pStaff').onclick = function () { needKey(roles); };
  $('pTally').onclick = function () { needKey(tallyPick); };
  $('allV').onclick = function () { openPlayer(workIds(), 0, null); };
}

/* ───────── 학생: 학년·반 고르기 ───────── */
function pickClass() {
  V.screen = 'cls'; setWho('학생 투표'); hideBar();
  var list = clsList('ind');
  var byG = {};
  list.forEach(function (c) { var g = c.split('-')[0]; (byG[g] = byG[g] || []).push(c); });
  main().innerHTML = '<section class="fadein"><h2 class="h2">우리 반을 골라 주세요</h2>' +
    (list.length ? Object.keys(byG).sort().map(function (g) {
      return '<div class="grade"><b>' + g + '학년</b><div class="grid-cls">' +
        byG[g].map(function (c) { return '<button class="cls-btn" data-c="' + c + '">' + esc(c.split('-')[1]) + '반</button>'; }).join('') + '</div></div>';
    }).join('') : '<p class="muted">학생 투표 학급이 없어요. 선생님께 알려 주세요.</p>') +
    '</section>';
  main().querySelectorAll('.cls-btn').forEach(function (b) { b.onclick = function () { store('av_last', b.dataset.c); nums(b.dataset.c); }; });
}

/* ───────── 학생: 번호 고르기 ───────── */
function nums(cls) {
  var c = V.classes[cls]; if (!c) return home();
  V.screen = 'nums'; V.who = { type: 'stu', cls: cls }; V.picks = []; setWho(clsName(cls)); hideBar();
  var done = V.voted[cls] || {};
  var keys = Object.keys(c.nums || {}).sort();
  var cnt = keys.filter(function (k) { return done[k]; }).length;
  main().innerHTML = '<section class="fadein"><h2 class="h2">' + esc(clsName(cls)) + ' · 내 번호를 눌러 주세요</h2>' +
    '<p class="muted center">투표한 친구 <b>' + cnt + '</b> / ' + keys.length + '명 · ✓ 표시는 이미 투표한 번호예요</p>' +
    '<div class="grid-num">' + keys.map(function (k) {
      var d = !!done[k];
      return '<button class="num-btn' + (d ? ' done' : '') + '" data-n="' + k + '"' + (d ? ' disabled' : '') + '>' + Number(k) + (d ? '<i>✓</i>' : '') + '</button>';
    }).join('') + '</div>' +
    '<div class="center"><button class="btn ghost sm" id="otherCls">다른 반 고르기</button></div></section>';
  $('otherCls').onclick = pickClass;
  main().querySelectorAll('.num-btn:not(.done)').forEach(function (b) {
    b.onclick = function () {
      var n = Number(b.dataset.n);
      var m = openModal('<div class="center"><div class="big-num">' + n + '번</div><p>' + esc(clsName(cls)) + ' <b>' + n + '번</b>이 맞나요?</p>' +
        '<p class="hint">다른 친구 번호로 투표하면 그 친구가 투표할 수 없어요.</p>' +
        '<div class="row center-row"><button class="btn ghost" id="mNo">아니요</button><button class="btn main" id="mYes">네, 맞아요</button></div></div>');
      $('mNo').onclick = m.close;
      $('mYes').onclick = function () { m.close(); V.who = { type: 'stu', cls: cls, num: b.dataset.n }; voteScreen(); };
    };
  });
}

/* ───────── 교직원 코드 ───────── */
function needKey(next) {
  if (V.key) return next();
  var m = openModal('<h3>🔑 교직원 코드</h3><p class="muted">담당 선생님께 받은 교직원 코드를 넣어 주세요. 이 기기에 기억돼요.</p>' +
    '<input id="kIn" type="password" autocomplete="off" placeholder="교직원 코드">' +
    '<div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn main" id="kOk">확인</button></div>');
  var go = function () {
    var v = $('kIn').value.trim();
    if (v.length < 4) return toast('코드를 4자 이상 넣어 주세요.');
    V.key = v; store('av_sk', v); m.close(); next();
  };
  $('kOk').onclick = go; $('kIn').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  setTimeout(function () { $('kIn').focus(); }, 50);
}
function keyRow() { return '<div class="center"><button class="btn ghost sm" id="resetKey">교직원 코드 다시 넣기</button></div>'; }
function bindKeyRow(next) { var b = $('resetKey'); if (b) b.onclick = function () { V.key = ''; store('av_sk', null); needKey(next); }; }

/* ───────── 교직원: 직책 고르기 ───────── */
function roles() {
  V.screen = 'roles'; V.who = null; V.picks = []; setWho('교직원 투표'); hideBar();
  var ids = Object.keys(V.staff || {}).sort(function (a, b) { return (V.staff[a].o || 0) - (V.staff[b].o || 0); });
  main().innerHTML = '<section class="fadein"><h2 class="h2">직책을 골라 주세요</h2>' +
    '<p class="muted center">✓ 표시는 이미 투표한 직책이에요</p>' +
    '<div class="grid-role">' + ids.map(function (id) {
      var d = !!V.svoted[id];
      return '<button class="role-btn' + (d ? ' done' : '') + '" data-s="' + id + '"' + (d ? ' disabled' : '') + '>' + esc(V.staff[id].r) + (d ? ' ✓' : '') + '</button>';
    }).join('') + '</div>' + (ids.length ? '' : '<p class="muted center">직책 목록이 비어 있어요. 담당 선생님께 알려 주세요.</p>') +
    keyRow() + '</section>';
  bindKeyRow(roles);
  main().querySelectorAll('.role-btn:not(.done)').forEach(function (b) {
    b.onclick = function () { var s = V.staff[b.dataset.s]; V.who = { type: 'staff', sid: b.dataset.s, r: s.r }; voteScreen(); };
  });
}

/* ───────── 작품 2개 고르기 (학생·교직원 공통) ───────── */
function voteScreen() {
  V.screen = 'vote'; V.picks = [];
  V.order = shuffle(workIds());
  var w = V.who;
  setWho(w.type === 'stu' ? clsName(w.cls) + ' ' + Number(w.num) + '번' : w.r);
  main().innerHTML = '<section class="fadein"><h2 class="h2">마음에 드는 작품 <b class="hl">2개</b>를 골라 주세요</h2>' +
    '<p class="notice">💡 영상을 눌러 끝까지 보고 골라요. <b>우리 반 작품만 고르면 그 반 표의 점수가 줄어들어요.</b> 정말 좋은 작품을 골라 주세요!</p>' +
    '<div class="grid-work" id="gw"></div></section>';
  drawWorks();
  drawBar();
}
function drawWorks() {
  $('gw').innerHTML = V.order.map(function (id) {
    var wk = V.works[id], on = V.picks.indexOf(id) >= 0;
    return '<article class="wk' + (on ? ' on' : '') + '" data-id="' + id + '">' +
      '<button class="wk-thumb" data-play="' + id + '" aria-label="작품 ' + wk.no + ' 보기"><img src="' + ytThumb(wk.yt) + '" alt="" loading="lazy"><span class="play">▶</span>' +
      (on ? '<span class="badge">' + (V.picks.indexOf(id) + 1) + '</span>' : '') + '</button>' +
      '<div class="wk-b"><div class="wk-no">작품 ' + wk.no + '</div><div class="wk-t">' + esc(wk.title) + '</div>' +
      '<button class="pick' + (on ? ' on' : '') + '" data-pick="' + id + '">' + (on ? '✅ 골랐어요' : '☆ 고르기') + '</button></div></article>';
  }).join('');
  $('gw').querySelectorAll('[data-play]').forEach(function (b) { b.onclick = function () { openPlayer(V.order, V.order.indexOf(b.dataset.play), { onPick: togglePick, isPicked: function (id) { return V.picks.indexOf(id) >= 0; } }); }; });
  $('gw').querySelectorAll('[data-pick]').forEach(function (b) { b.onclick = function () { togglePick(b.dataset.pick); }; });
}
function togglePick(id) {
  var i = V.picks.indexOf(id);
  if (i >= 0) V.picks.splice(i, 1);
  else {
    if (V.picks.length >= 2) { toast('2개까지만 고를 수 있어요.\n하나를 빼고 다시 골라 주세요.'); var bar = $('bar'); bar.classList.remove('shake'); void bar.offsetWidth; bar.classList.add('shake'); return false; }
    V.picks.push(id);
  }
  drawWorks(); drawBar();
  return true;
}
function drawBar() {
  var bar = $('bar'); bar.classList.remove('hidden');
  var chips = [0, 1].map(function (i) {
    var id = V.picks[i];
    return id ? '<span class="chip on">' + (i + 1) + '. 작품 ' + V.works[id].no + '</span>' : '<span class="chip">' + (i + 1) + '. 아직</span>';
  }).join('');
  bar.innerHTML = '<div class="bar-in"><div class="chips">' + chips + '</div>' +
    '<button class="btn main big" id="submit"' + (V.picks.length === 2 ? '' : ' disabled') + '>투표하기 (' + V.picks.length + '/2)</button></div>';
  $('submit').onclick = confirmVote;
}
function confirmVote() {
  if (V.picks.length !== 2) return;
  var p = V.picks.map(function (id) { return V.works[id]; });
  var m = openModal('<h3>이 2편에 투표할까요?</h3>' +
    '<div class="cf">' + p.map(function (w) { return '<div class="cf-w"><img src="' + ytThumb(w.yt) + '" alt=""><b>작품 ' + w.no + '</b><span>' + esc(w.title) + '</span></div>'; }).join('') + '</div>' +
    '<p class="hint center">한 번 투표하면 바꿀 수 없어요.</p>' +
    '<div class="row center-row"><button class="btn ghost" id="cNo">다시 고르기</button><button class="btn main big" id="cYes">🗳️ 투표하기</button></div>');
  $('cNo').onclick = m.close;
  $('cYes').onclick = function () { $('cYes').disabled = true; m.close(); sendVote(); };
}
function sendVote() {
  var w = V.who, a = V.picks[0], b = V.picks[1];
  var rec = { a: a, b: b, at: FB.now() };
  var path, flag, flagWho;
  if (w.type === 'stu') { path = 'votes/' + w.cls + '/' + w.num; flag = 'voted/' + w.cls + '/' + w.num; flagWho = function () { return V.voted[w.cls] && V.voted[w.cls][w.num]; }; }
  else { rec.k = V.key; path = 'svotes/' + w.sid; flag = 'svoted/' + w.sid; flagWho = function () { return V.svoted[w.sid]; }; }
  $('submit').disabled = true; $('submit').textContent = '보내는 중…';
  FB.set(path, rec)
    .then(function () { return FB.set(flag, FB.now()).catch(function () {}); })   // 표시가 실패해도 투표는 이미 저장됨
    .then(doneScreen, function (e) {
      console.warn(e);
      var msg = !isOpen() ? '투표가 닫혔어요.'
        : flagWho() ? '이미 투표했어요. 한 번만 할 수 있어요.'
          : w.type === 'staff' ? '저장하지 못했어요. 교직원 코드가 맞는지 확인해 주세요.\n(이미 투표한 직책일 수도 있어요)'
            : '저장하지 못했어요. 이미 투표한 번호이거나 연결이 불안해요. 다시 해 주세요.';
      toast(msg, 4500);
      if (w.type === 'staff' && !flagWho()) { V.key = ''; store('av_sk', null); }
      drawBar();
    });
}
function doneScreen() {
  var w = V.who; hideBar(); V.screen = 'done';
  main().innerHTML = '<section class="done pop"><div class="done-ico">✅</div><h2>투표 완료!</h2><p>소중한 한 표 고마워요.</p>' +
    (w.type === 'stu'
      ? '<button class="btn yellow big" id="next">👉 다음 친구 투표하기 <span id="cd"></span></button>'
      : '<button class="btn main big" id="next">처음으로</button>') + '</section>';
  var t = 8, timer;
  function go() { clearInterval(timer); if (w.type === 'stu') nums(w.cls); else home(); }
  $('next').onclick = go;
  if (w.type === 'stu') { $('cd').textContent = '(' + t + ')'; timer = setInterval(function () { t--; if (V.screen !== 'done') return clearInterval(timer); if (t <= 0) go(); else $('cd').textContent = '(' + t + ')'; }, 1000); }
}

/* ───────── 담임 일괄 입력: 반 고르기 ───────── */
function tallyPick() {
  V.screen = 'tallyPick'; setWho('학급 일괄 입력'); hideBar();
  var list = clsList('tally');
  main().innerHTML = '<section class="fadein"><h2 class="h2">입력할 반을 골라 주세요</h2>' +
    '<p class="muted center">거수로 센 표를 반 전체 한 번에 넣어요. ✓ 표시는 이미 입력한 반이에요.</p>' +
    '<div class="grid-cls big">' + list.map(function (c) {
      var d = !!V.tallied[c];
      return '<button class="cls-btn' + (d ? ' done' : '') + '" data-c="' + c + '"' + (d ? ' disabled' : '') + '>' + esc(clsName(c)) + (d ? ' ✓' : '') + '</button>';
    }).join('') + '</div>' + (list.length ? '' : '<p class="muted center">일괄 입력 학급이 없어요.</p>') + keyRow() + '</section>';
  bindKeyRow(tallyPick);
  main().querySelectorAll('.cls-btn:not(.done)').forEach(function (b) { b.onclick = function () { tallyScreen(b.dataset.c); }; });
}

/* ───────── 담임 일괄 입력: 작품마다 손 든 학생 수 ───────── */
function tallyScreen(cls) {
  var c = V.classes[cls]; if (!c) return home();
  V.screen = 'tally'; V.who = { type: 'tally', cls: cls }; setWho(clsName(cls) + ' 일괄 입력');
  var ids = workIds(), n = c.n, max = n * 2;
  var cnt = {}; ids.forEach(function (id) { cnt[id] = 0; });
  main().innerHTML = '<section class="fadein"><h2 class="h2">' + esc(clsName(cls)) + ' · 손 든 학생 수</h2>' +
    '<div class="notice">📺 <b>작품 모두 보기</b>로 함께 본 뒤, 작품마다 손 든 학생 수를 넣어 주세요. 학생 한 명이 <b>2편</b>에 손을 들어요.<br>' +
    '학생 수 <b>' + n + '명</b> → 합계는 최대 <b>' + max + '표</b>, 한 작품은 최대 <b>' + n + '표</b>예요.</div>' +
    '<div class="center" style="margin:10px 0"><button class="btn ghost sm" id="tPlay">📺 작품 모두 보기 (연속 재생)</button></div>' +
    '<div class="tl" id="tl">' + ids.map(function (id) {
      var w = V.works[id];
      return '<div class="tl-r"><img src="' + ytThumb(w.yt) + '" alt="" loading="lazy"><div class="tl-t"><b>작품 ' + w.no + '</b><span>' + esc(w.title) + '</span></div>' +
        '<div class="step"><button data-d="-1" data-id="' + id + '">−</button><input type="number" inputmode="numeric" min="0" max="' + n + '" value="0" data-in="' + id + '"><button data-d="1" data-id="' + id + '">＋</button></div></div>';
    }).join('') + '</div>' + keyRow() + '</section>';
  $('tPlay').onclick = function () { openPlayer(ids, 0, null); };
  bindKeyRow(function () { tallyScreen(cls); });
  function sum() { var s = 0; ids.forEach(function (id) { s += cnt[id]; }); return s; }
  /* 아래 막대는 한 번만 만들고 글자·버튼 상태만 바꾼다.
     (통째로 다시 그리면, 숫자 칸에서 바로 [입력 완료]를 누를 때 칸을 벗어나며 막대가 바뀌어 누른 게 사라진다) */
  var b0 = $('bar'); b0.classList.remove('hidden');
  b0.innerHTML = '<div class="bar-in"><div class="chips"><span class="chip on" id="tSum"></span><span class="err" id="tOver"></span></div>' +
    '<button class="btn main big" id="tSend">입력 완료</button></div>';
  $('tSend').onclick = function () { syncInputs(); send(); };
  function bar() {
    var s = sum(), over = s > max;
    $('tSum').textContent = '합계 ' + s + ' / 최대 ' + max + '표';
    $('tSum').className = 'chip ' + (over ? 'bad' : 'on');
    $('tOver').textContent = over ? '합계가 너무 많아요' : '';
    $('tSend').disabled = s === 0 || over;
  }
  function setVal(id, v, keepTyping) {
    v = Math.max(0, Math.min(n, Math.floor(Number(v) || 0)));
    cnt[id] = v;
    var inp = main().querySelector('[data-in="' + id + '"]');
    if (inp && !keepTyping && String(inp.value) !== String(v)) inp.value = v;
    bar();
  }
  /** 칸에 적힌 값을 모두 다시 읽어 범위를 맞춘다(보내기 직전) */
  function syncInputs() { main().querySelectorAll('[data-in]').forEach(function (inp) { setVal(inp.dataset.in, inp.value); }); }
  main().querySelectorAll('.step button').forEach(function (b) { b.onclick = function () { setVal(b.dataset.id, cnt[b.dataset.id] + Number(b.dataset.d)); }; });
  main().querySelectorAll('[data-in]').forEach(function (inp) {
    inp.onfocus = function () { inp.select(); };
    inp.oninput = function () { setVal(inp.dataset.in, inp.value, true); };   // 치는 동안 합계만 바로 바꿈
    inp.onchange = function () { setVal(inp.dataset.in, inp.value); };      // 칸을 벗어나면 범위 맞춤(예: 99 → 학생 수)
  });
  bar();

  function send() {
    var s = sum(); if (!s || s > max) return;
    var rowsH = ids.filter(function (id) { return cnt[id] > 0; }).map(function (id) { return '<li>작품 ' + V.works[id].no + ' · ' + esc(V.works[id].title) + ' — <b>' + cnt[id] + '표</b></li>'; }).join('');
    var m = openModal('<h3>' + esc(clsName(cls)) + ' 입력을 마칠까요?</h3><ul class="cf-list">' + rowsH + '</ul>' +
      '<p class="hint">합계 ' + s + '표 · 한 번 내면 바꿀 수 없어요(잘못 넣었으면 담당 선생님께 지워 달라고 해 주세요).</p>' +
      '<div class="row center-row"><button class="btn ghost" id="sNo">다시 보기</button><button class="btn main" id="sYes">입력 완료</button></div>');
    $('sNo').onclick = m.close;
    $('sYes').onclick = function () {
      $('sYes').disabled = true; m.close();
      var counts = {}; ids.forEach(function (id) { counts[id] = cnt[id]; });
      FB.set('tallies/' + cls, { counts: counts, at: FB.now(), k: V.key })
        .then(function () { return FB.set('tallied/' + cls, FB.now()).catch(function () {}); })
        .then(function () {
          hideBar(); V.screen = 'done';
          main().innerHTML = '<section class="done pop"><div class="done-ico">✅</div><h2>' + esc(clsName(cls)) + ' 입력 완료!</h2><p>고맙습니다.</p><button class="btn main big" id="h">처음으로</button></section>';
          $('h').onclick = home;
        }, function (e) {
          console.warn(e);
          toast(!isOpen() ? '투표가 닫혔어요.' : V.tallied[cls] ? '이미 입력한 반이에요.' : '저장하지 못했어요. 교직원 코드가 맞는지 확인해 주세요.', 4500);
          if (isOpen() && !V.tallied[cls]) { V.key = ''; store('av_sk', null); }
          bar();
        });
    };
  }
}

/* ───────── 영상 보기 창 (이전·다음, 고르기 버튼) ───────── */
function openPlayer(list, idx, opt) {
  opt = opt || null;
  var m = openModal('<div id="pl"></div>', { wide: true });
  function draw() {
    var id = list[idx], w = V.works[id]; if (!w) return m.close();
    var picked = opt && opt.isPicked(id);
    $('pl').innerHTML = '<h3>작품 ' + w.no + ' · ' + esc(w.title) + ' <small class="muted">(' + (idx + 1) + '/' + list.length + ')</small></h3>' +
      '<div class="vbox"><iframe src="' + ytEmbed(w.yt, true) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="작품 ' + w.no + '"></iframe></div>' +
      '<div class="pl-nav"><button class="btn ghost" id="plPrev"' + (idx > 0 ? '' : ' disabled') + '>◀ 이전</button>' +
      (opt ? '<button class="btn ' + (picked ? 'yellow' : 'main') + '" id="plPick">' + (picked ? '✅ 골랐어요 (빼기)' : '☆ 이 작품 고르기') + '</button>' : '<span></span>') +
      '<button class="btn ghost" id="plNext"' + (idx < list.length - 1 ? '' : ' disabled') + '>다음 ▶</button></div>' +
      '<p class="hint center">영상이 안 나오면 학교 인터넷에서 유튜브가 막혀 있는지 확인해 주세요.</p>';
    $('plPrev').onclick = function () { idx--; draw(); };
    $('plNext').onclick = function () { idx++; draw(); };
    if (opt) $('plPick').onclick = function () { if (opt.onPick(id)) draw(); };
  }
  draw();
}
