/**
 * 관리자 화면 (admin.html) — 담당 교사
 *
 *  - 로그인: hosts/{내 uid}에 비밀번호를 쓰고 규칙이 secret/pin과 같으면 관리자로 인정(골든벨·크리스마스트리와 같은 방식)
 *  - 처음 들어오면 기본 학급(1-1 … 6-2, 25명)·교직원 직책 목록·설정을 채운다
 *  - 📊 결과 : 참여 현황, 두 기준 순위(단순 득표 / 보정 점수), 반별 보정 표, 결과 공개(result.html), CSV
 *  - 🎬 작품 : 하나씩 추가·여러 개 붙여 넣기·고치기·빼기 (유튜브 일부공개 링크)
 *  - 📋 기록 : 누가 무엇을 골랐는지(실명 투표 확인용), 잘못된 표 지우기
 *  - ⚙️ 설정 : 제목·허용 배수·교직원 코드·학급(학생 수, 개별/일괄)·교직원 직책·전체 초기화
 *  - 🔗 주소 : 투표 주소 QR, 결과 페이지 주소
 */
'use strict';

var A = {
  tab: 'result', d: {}, offs: [], started: false
};
var KEYS = ['config', 'classes', 'staff', 'works', 'votes', 'svotes', 'tallies', 'voted', 'svoted', 'tallied', 'public'];
var main = function () { return $('main'); };

fbReady.then(boot, fbFail);

function boot() {
  FB.get('votes').then(function () { start(); }, function () { login(); });
}

/* ───────── 로그인 ───────── */
function login(msg) {
  main().innerHTML = '<section class="card login fadein"><div class="big-ico">🗳️</div><h1>관리자 화면</h1>' +
    '<p class="muted">관리자 비밀번호를 넣어 주세요.</p>' + (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<input id="pin" type="password" placeholder="비밀번호 (4자 이상)" autocomplete="current-password">' +
    '<div class="row" style="margin-top:12px"><button class="btn main" id="in">들어가기</button><button class="btn ghost" id="first">처음 비밀번호 정하기</button></div>' +
    '<p class="hint">이 Firebase를 처음 쓰면 [처음 비밀번호 정하기]를 눌러요. 잊어버리면 Firebase 콘솔 → Realtime Database → 데이터에서 <code>secret</code>의 <code>pin</code>을 지우고 다시 정해요.</p></section>';
  function go() {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.get('votes'); })
      .then(start, function () { login('비밀번호가 맞지 않아요.'); });
  }
  $('in').onclick = go; $('pin').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  $('first').onclick = function () {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('정할 비밀번호를 4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.set('secret/pin', p); })
      .then(start, function () { login('이미 비밀번호가 정해져 있어요. 그 비밀번호로 들어가 주세요.'); });
  };
  setTimeout(function () { if ($('pin')) $('pin').focus(); }, 50);
}

/* ───────── 시작: 기본값 채우기 → 실시간 구독 ───────── */
function start() {
  if (A.started) return; A.started = true;
  Promise.all([FB.get('config'), FB.get('classes'), FB.get('staff')]).then(function (v) {
    var up = {};
    if (!v[0]) up.config = { title: '2026 정보통신윤리 공익광고 투표', open: false, tol: DEFAULT_TOL, at: FB.now() };
    if (!v[1]) { var cs = {}; DEFAULT_CLASSES.forEach(function (c) { cs[c[0]] = classRec(DEFAULT_N, c[1]); }); up.classes = cs; }
    if (!v[2]) up.staff = staffFromLines(DEFAULT_STAFF, {}).map;
    return Object.keys(up).length ? FB.update('', up) : null;
  }).then(function () {
    KEYS.forEach(function (k) { A.offs.push(FB.on(k, function (v) { A.d[k] = v || {}; onData(k); })); });
    shell();
  }).catch(function (e) { console.error(e); toast('기본값을 넣지 못했어요: ' + (e.code || e.message)); shell(); });
}
function classRec(n, mode) {
  var nums = {}; for (var i = 1; i <= n; i++) nums[pad2(i)] = true;
  return { n: n, mode: mode, nums: nums };
}
/** 교직원 직책 줄 목록 → {sid: {r, o, cls?}}. 같은 직책 이름은 원래 번호(sid)를 그대로 쓴다(투표 기록이 이어지게) */
function staffFromLines(lines, old) {
  var byR = {}; Object.keys(old || {}).forEach(function (id) { byR[old[id].r] = id; });
  var maxN = 0; Object.keys(old || {}).forEach(function (id) { maxN = Math.max(maxN, Number(id.slice(1)) || 0); });
  var map = {}, seen = {}, dup = [];
  lines.map(function (s) { return String(s).trim().slice(0, 20); }).filter(Boolean).forEach(function (r, i) {
    if (seen[r]) { dup.push(r); return; } seen[r] = 1;
    var id = byR[r] || ('s' + pad2(++maxN));
    var rec = { r: r, o: i }; var c = staffCls(r); if (c) rec.cls = c;
    map[id] = rec;
  });
  return { map: map, dup: dup };
}

function shell() {
  main().innerHTML = '<header class="ahead"><div><b>🗳️ <span id="hTitle"></span></b><small>관리자</small></div>' +
    '<button class="open-tg" id="openTg"></button></header>' +
    '<nav class="tabs">' + [['result', '📊 결과'], ['works', '🎬 작품'], ['log', '📋 투표 기록'], ['set', '⚙️ 설정'], ['addr', '🔗 주소']].map(function (t) {
      return '<button data-t="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav><section id="tab" class="tab"></section>';
  main().querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { A.tab = b.dataset.t; drawTab(); }; });
  $('openTg').onclick = toggleOpen;
  drawHead(); drawTab();
}
function cfg() { return A.d.config || {}; }
function drawHead() {
  if (!$('hTitle')) return;
  $('hTitle').textContent = cfg().title || '공익광고 투표';
  var o = !!cfg().open, b = $('openTg');
  b.className = 'open-tg ' + (o ? 'on' : 'off');
  b.innerHTML = o ? '🟢 투표 중 <small>눌러서 닫기</small>' : '🔒 닫힘 <small>눌러서 열기</small>';
}
function toggleOpen() {
  var o = !cfg().open;
  if (o) {
    var n = Object.keys(A.d.works || {}).length;
    if (n < 2) return toast('작품을 2편 이상 넣어야 열 수 있어요.');
    if (!cfg().keyAt) toast('⚠️ 교직원 코드를 아직 안 정했어요. 교직원 투표·일괄 입력이 안 돼요(⚙️ 설정).', 5000);
  }
  if (!o && !confirm('투표를 닫을까요? 닫으면 아무도 투표할 수 없어요.')) return;
  FB.update('config', { open: o, at: FB.now() }).then(function () { toast(o ? '투표를 열었어요!' : '투표를 닫았어요.'); });
}
function onData(k) {
  if (!$('tab')) return;
  if (k === 'config') drawHead();
  // 입력 중인 화면(작품 폼·설정)은 통째로 다시 그리지 않는다
  if (A.tab === 'result' || A.tab === 'log') drawTab();
  else if (A.tab === 'works' && k === 'works') drawWorkList();
}
function drawTab() {
  main().querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === A.tab); });
  ({ result: tabResult, works: tabWorks, log: tabLog, set: tabSet, addr: tabAddr })[A.tab]();
}

/* ───────── 점수 계산 입력 만들기 ───────── */
function compute() {
  var ballots = [], tallies = [];
  var votes = A.d.votes || {};
  Object.keys(votes).forEach(function (c) { Object.keys(votes[c] || {}).forEach(function (n) { var v = votes[c][n]; ballots.push({ cls: c, picks: [v.a, v.b] }); }); });
  var sv = A.d.svotes || {}, st = A.d.staff || {};
  Object.keys(sv).forEach(function (s) { ballots.push({ cls: (st[s] && st[s].cls) || '', picks: [sv[s].a, sv[s].b] }); });
  var tl = A.d.tallies || {};
  Object.keys(tl).forEach(function (c) { tallies.push({ cls: c, counts: tl[c].counts || {} }); });
  return calcScores(A.d.works || {}, ballots, tallies, cfg().tol || DEFAULT_TOL);
}
function fmt(n) { return Math.round(n * 100) / 100; }
function pct(x) { return Math.round(x * 1000) / 10 + '%'; }

/* ───────── 📊 결과 ───────── */
function tabResult() {
  var R = compute(), cls = A.d.classes || {}, works = A.d.works || {};
  var keys = Object.keys(cls).sort(clsSort);
  // 참여 현황
  var part = keys.map(function (c) {
    var k = cls[c];
    if (k.mode === 'tally') { var t = (A.d.tallied || {})[c]; return '<div class="pt"><b>' + esc(c) + '</b><span class="pill ' + (t ? 'ok' : 'no') + '">' + (t ? '입력 완료' : '아직') + '</span><small>일괄</small></div>'; }
    var v = Object.keys((A.d.voted || {})[c] || {}).length, p = k.n ? v / k.n : 0;
    return '<div class="pt"><b>' + esc(c) + '</b><span>' + v + '/' + k.n + '</span><i class="pbar"><i style="width:' + Math.min(100, p * 100) + '%"></i></i></div>';
  }).join('');
  var sN = Object.keys(A.d.staff || {}).length, sV = Object.keys(A.d.svoted || {}).length;
  part += '<div class="pt"><b>교직원</b><span>' + sV + '/' + sN + '</span><i class="pbar"><i style="width:' + (sN ? Math.min(100, sV / sN * 100) : 0) + '%"></i></i></div>';

  function rankTable(list, win, label) {
    if (!list.length) return '<p class="muted">작품이 없어요.</p>';
    return '<table class="tb"><thead><tr><th>순위</th><th>작품</th><th>반·모둠</th><th class="num">' + label + '</th></tr></thead><tbody>' +
      list.map(function (r) {
        var w = works[r.id] || {}, top = r.rank === 1 && r.score > 0;
        return '<tr class="' + (top ? 'win' : '') + '"><td>' + (top ? '🏆 ' : '') + r.rank + '</td><td><b>' + r.no + '.</b> ' + esc(r.title) + '</td><td>' + esc(clsName(r.cls)) + (w.team ? ' · ' + esc(w.team) : '') + '</td><td class="num"><b>' + fmt(r.score) + '</b></td></tr>';
      }).join('') + '</tbody></table>';
  }
  var rw = R.rawWin.classes.map(clsName).join(', ') || '-', aw = R.adjWin.classes.map(clsName).join(', ') || '-';
  var same = rw === aw;

  var ct = Object.keys(R.cls).filter(function (c) { return R.cls[c].works > 0 || R.cls[c].own > 0; }).sort(clsSort).map(function (c) {
    var x = R.cls[c], cut = x.w < 1;
    return '<tr class="' + (cut ? 'cut' : '') + '"><td>' + esc(clsName(c)) + '</td><td class="num">' + x.works + '</td><td class="num">' + x.total + '</td><td class="num">' + x.own + '</td>' +
      '<td class="num">' + pct(x.r) + '</td><td class="num">' + pct(x.allow) + '</td><td class="num"><b>' + fmt(x.w) + '</b>' + (cut ? ' ⬇' : '') + '</td></tr>';
  }).join('');

  var pub = A.d.public && A.d.public.result;
  $('tab').innerHTML =
    '<div class="card"><h2>참여 현황 <small class="muted">총 ' + R.totalVotes + '표</small></h2><div class="parts">' + part + '</div></div>' +
    '<div class="card"><h2>1위 학급</h2><div class="wins">' +
      '<div class="wbox"><small>단순 득표</small><b>' + esc(rw) + '</b></div>' +
      '<div class="wbox adj"><small>보정 점수 (허용 ' + R.tol + '배)</small><b>' + esc(aw) + '</b></div></div>' +
      (R.totalVotes ? '<p class="hint">' + (same ? '✅ 두 기준의 1위가 같아요.' : '⚠️ 두 기준의 1위가 달라요. 아래 반별 보정 표를 보고 공개할 기준을 골라 주세요.') + ' 같은 점수면 공동 1위예요.</p>' : '') + '</div>' +
    '<div class="two">' +
      '<div class="card"><h2>단순 득표 순위 <small class="muted">1표 = 1점</small></h2>' + rankTable(R.raw, R.rawWin, '표') + '</div>' +
      '<div class="card"><h2>보정 점수 순위 <small class="muted">자기 반 몰표 보정</small></h2>' + rankTable(R.adj, R.adjWin, '점수') + '</div>' +
    '</div>' +
    '<div class="card"><h2>반별 보정 표</h2>' +
      '<p class="hint">허용선 = 허용 배수 × (그 반 작품 수 ÷ 전체 작품 수). 자기 반 투표율이 허용선을 넘으면 자기 반 1표 가치 = 허용선 ÷ 투표율. 다른 반에 준 표는 언제나 1점이에요.</p>' +
      (ct ? '<div class="scroll"><table class="tb"><thead><tr><th>반</th><th class="num">작품 수</th><th class="num">이 반 표</th><th class="num">자기 반 표</th><th class="num">자기 반 투표율</th><th class="num">허용선</th><th class="num">1표 가치</th></tr></thead><tbody>' + ct + '</tbody></table></div>' : '<p class="muted">아직 표가 없어요.</p>') + '</div>' +
    '<div class="card"><h2>📢 결과 공개</h2>' +
      '<p class="hint">공개하면 <b>결과 페이지(result.html)</b>에 지금 순위가 사진처럼 저장돼요. 투표를 닫고 공개하는 것을 추천해요.</p>' +
      '<div class="row pubrow"><label>기준 <select id="pMode"><option value="adj">보정 점수</option><option value="raw">단순 득표</option></select></label>' +
      '<label>보여 줄 순위 <select id="pTop"><option value="3">3위까지</option><option value="5">5위까지</option><option value="0">전체</option></select></label>' +
      '<label class="ck"><input type="checkbox" id="pScore" checked> 점수 보이기</label></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn yellow" id="pGo">📢 결과 공개하기</button>' +
      (pub ? '<button class="btn danger" id="pOff">공개 내리기</button><a class="btn ghost" target="_blank" href="' + esc(pageURL('result.html')) + '">결과 페이지 열기 ↗</a>' : '') +
      '<button class="btn ghost" id="csv">📥 CSV 내려받기</button></div>' +
      (pub ? '<p class="hint">지금 공개 중: ' + (pub.mode === 'raw' ? '단순 득표' : '보정 점수') + ' 기준 · ' + new Date(pub.at).toLocaleString('ko-KR') + '</p>' : '') + '</div>';

  $('pGo').onclick = function () {
    var mode = $('pMode').value, top = Number($('pTop').value), list = mode === 'raw' ? R.raw : R.adj, win = mode === 'raw' ? R.rawWin : R.adjWin;
    if (!R.totalVotes) return toast('아직 표가 없어요.');
    if (cfg().open && !confirm('투표가 아직 열려 있어요. 그래도 지금 순위로 공개할까요?')) return;
    var rows = list.filter(function (r) { return !top || r.rank <= top; }).map(function (r) { return { no: r.no, title: r.title, cls: r.cls, score: fmt(r.score), rank: r.rank }; });
    FB.set('public/result', { title: cfg().title || '공익광고 투표', mode: mode, showScore: $('pScore').checked, rows: rows, winners: win.classes, total: R.totalVotes, at: FB.now() })
      .then(function () { toast('결과를 공개했어요!'); });
  };
  if ($('pOff')) $('pOff').onclick = function () { if (confirm('결과 공개를 내릴까요?')) FB.remove('public/result').then(function () { toast('공개를 내렸어요.'); }); };
  $('csv').onclick = function () { downloadCSV(R); };
}
function downloadCSV(R) {
  var works = A.d.works || {};
  var head = ['작품번호', '제목', '반', '모둠', '단순득표', '자기반표', '다른반표', '보정점수', '단순순위', '보정순위'];
  var rr = {}, ar = {}; R.raw.forEach(function (r) { rr[r.id] = r.rank; }); R.adj.forEach(function (r) { ar[r.id] = r.rank; });
  var lines = [head].concat(R.rows.slice().sort(function (a, b) { return a.no - b.no; }).map(function (r) {
    return [r.no, r.title, clsName(r.cls), (works[r.id] || {}).team || '', r.raw, r.own, r.other, r.adj, rr[r.id], ar[r.id]];
  }));
  var csv = '﻿' + lines.map(function (l) { return l.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'vote-result.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/* ───────── 🎬 작품 ───────── */
function clsOptions(sel) {
  return Object.keys(A.d.classes || {}).sort(clsSort).map(function (c) { return '<option value="' + c + '"' + (c === sel ? ' selected' : '') + '>' + esc(clsName(c)) + '</option>'; }).join('');
}
function nextNo() { var m = 0; Object.keys(A.d.works || {}).forEach(function (id) { m = Math.max(m, A.d.works[id].no || 0); }); return m + 1; }
function anyVotes() { return Object.keys(A.d.voted || {}).length || Object.keys(A.d.svoted || {}).length || Object.keys(A.d.tallied || {}).length; }
function newId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

/* 🎬 작품 탭
   위: 🔗 링크 한꺼번에 붙여 넣기 → [읽어오기] → 썸네일 카드마다 반·모둠·제목을 채워 [모두 저장]
       (붙여 넣은 목록은 이 기기에 임시 저장 → 새로고침해도 남음. 저장하면 비움)
   가운데: 하나씩 추가(접어 둠) / 아래: 등록된 작품 목록 */
function tabWorks() {
  $('tab').innerHTML =
    '<div class="card"><h2>🔗 영상 링크 한꺼번에 넣기</h2>' +
      '<p class="hint">유튜브 링크를 한 줄에 하나씩(또는 아무렇게나 섞여 있어도) 붙여 넣고 [읽어오기]를 누르면 썸네일 카드가 생겨요. 썸네일을 눌러 영상을 보고 <b>반·제목</b>을 넣은 뒤 [모두 저장]을 눌러요. 제목은 유튜브 제목으로 미리 채워 볼게요(안 되면 비어 있어요).</p>' +
      '<textarea id="links" rows="5" placeholder="https://youtu.be/xxxxxxxxxxx&#10;https://youtube.com/shorts/xxxxxxxxxxx&#10;…"></textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn navy" id="readLinks">📥 읽어오기</button><span class="muted" id="draftInfo"></span></div>' +
      '<div id="drafts" class="drafts"></div></div>' +
    '<details class="card one"><summary><b>＋ 하나씩 추가하기</b></summary>' +
      '<div class="wform" style="margin-top:12px"><label>작품 번호<input id="fNo" type="number" min="1" max="999"></label>' +
      '<label class="grow">제목<input id="fTitle" maxlength="40" placeholder="예: 내 비밀번호는 나만!"></label>' +
      '<label>출품 반<select id="fCls">' + clsOptions(store('av_lastcls') || '4-1') + '</select></label>' +
      '<label>모둠 <small class="muted">(관리자만 봄)</small><input id="fTeam" maxlength="20" placeholder="예: 3모둠"></label>' +
      '<label class="full">유튜브 링크 <small class="muted">(일부공개)</small><input id="fYt" placeholder="https://youtu.be/…  또는  https://youtube.com/shorts/…"></label></div>' +
      '<div class="row"><div id="fPrev" class="fprev"></div><button class="btn main" id="fAdd">＋ 추가</button></div></details>' +
    '<div class="card"><h2>작품 목록 <small class="muted" id="wCount"></small></h2><div id="wList"></div></div>';
  $('fNo').value = nextNo();
  $('fYt').oninput = function () { var id = parseYT($('fYt').value); $('fPrev').innerHTML = id ? '<img src="' + ytThumb(id) + '" alt="">' : ($('fYt').value.trim() ? '<span class="err">링크를 알아볼 수 없어요</span>' : ''); };
  $('fAdd').onclick = function () {
    var no = Math.floor(Number($('fNo').value)), title = $('fTitle').value.trim(), cls = $('fCls').value, team = $('fTeam').value.trim(), yt = parseYT($('fYt').value);
    if (!(no >= 1 && no <= 999)) return toast('작품 번호를 1~999로 넣어 주세요.');
    if (!title) return toast('제목을 넣어 주세요.');
    if (!yt) return toast('유튜브 링크를 확인해 주세요.');
    if (noTaken(no)) return toast(no + '번은 이미 있어요.');
    if (ytTaken(yt)) return toast('이미 등록된 영상이에요.');
    if (anyVotes() && !confirm('이미 투표가 시작됐어요. 지금 작품을 추가하면 먼저 투표한 사람은 이 작품을 못 봤어요. 그래도 추가할까요?')) return;
    var rec = { no: no, title: title, cls: cls, yt: yt, at: FB.now() }; if (team) rec.team = team;
    store('av_lastcls', cls);
    FB.set('works/' + newId(), rec).then(function () {
      toast('추가했어요!'); $('fTitle').value = ''; $('fTeam').value = ''; $('fYt').value = ''; $('fPrev').innerHTML = ''; $('fNo').value = nextNo(); $('fTitle').focus();
    }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
  };
  $('readLinks').onclick = readLinks;
  A.drafts = store('av_drafts') || [];
  drawDrafts();
  drawWorkList();
}
function noTaken(no, exceptId) { var w = A.d.works || {}; return Object.keys(w).some(function (id) { return id !== exceptId && w[id].no === no; }); }
function ytTaken(yt) { var w = A.d.works || {}; return Object.keys(w).some(function (id) { return w[id].yt === yt; }); }

/** 붙여 넣은 글에서 유튜브 영상 ID를 모두 찾는다 (줄바꿈·쉼표·공백 상관없이, 순서 유지, 중복 제거) */
function idsFromText(text) {
  var out = [], re = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/g, m;
  while ((m = re.exec(text))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}
function saveDrafts() { store('av_drafts', A.drafts.length ? A.drafts : null); }

function readLinks() {
  var ids = idsFromText($('links').value);
  if (!ids.length) return toast('유튜브 링크를 찾지 못했어요.');
  var have = {}; A.drafts.forEach(function (d) { have[d.yt] = 1; });
  var skipReg = 0, skipDup = 0, added = 0;
  ids.forEach(function (yt) {
    if (ytTaken(yt)) { skipReg++; return; }
    if (have[yt]) { skipDup++; return; }
    have[yt] = 1; added++;
    A.drafts.push({ yt: yt, cls: '', team: '', title: '' });
    fetchTitle(yt);
  });
  saveDrafts(); $('links').value = ''; drawDrafts();
  toast(added + '편을 읽어왔어요.' + (skipReg ? '\n이미 등록된 영상 ' + skipReg + '개는 뺐어요.' : '') + (skipDup ? '\n목록에 이미 있는 영상 ' + skipDup + '개는 뺐어요.' : ''), 4000);
}
/** 유튜브 제목 미리 채우기 (noembed: 일부공개 영상도 됨). 실패하면 조용히 비워 둔다 */
function fetchTitle(yt) {
  var ctl = window.AbortController ? new AbortController() : null;
  if (ctl) setTimeout(function () { ctl.abort(); }, 6000);
  fetch('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + yt), ctl ? { signal: ctl.signal } : {})
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j || !j.title) return;
      var d = (A.drafts || []).filter(function (x) { return x.yt === yt; })[0];
      if (!d || d.title) return;                      // 이미 손으로 넣었으면 건드리지 않음
      d.title = String(j.title).slice(0, 40); saveDrafts();
      var inp = document.querySelector('.dr[data-yt="' + yt + '"] .dTitle');
      if (inp && !inp.value) inp.value = d.title;
    }).catch(function () {});
}
function drawDrafts() {
  if (!$('drafts')) return;
  var ds = A.drafts || [];
  $('draftInfo').textContent = ds.length ? '읽어온 영상 ' + ds.length + '편 · 아직 저장 안 됨' : '';
  if (!ds.length) { $('drafts').innerHTML = ''; return; }
  var start = nextNo();
  $('drafts').innerHTML = '<div class="dgrid">' + ds.map(function (d, i) {
    return '<div class="dr" data-yt="' + d.yt + '"><button class="dthumb" data-play="' + d.yt + '"><img src="' + ytThumb(d.yt) + '" alt=""><span class="dplay">▶</span><span class="dno">' + (start + i) + '번</span></button>' +
      '<div class="dfields"><select class="dCls"><option value="">반 고르기</option>' + clsOptions(d.cls) + '</select>' +
      '<input class="dTeam" maxlength="20" placeholder="모둠 (선택)" value="' + esc(d.team) + '">' +
      '<input class="dTitle" maxlength="40" placeholder="제목" value="' + esc(d.title) + '">' +
      '<div class="row dbtns"><button class="btn sm ghost dUp" title="앞으로"' + (i ? '' : ' disabled') + '>▲</button><button class="btn sm ghost dDown" title="뒤로"' + (i < ds.length - 1 ? '' : ' disabled') + '>▼</button><button class="btn sm danger dDel">빼기</button></div></div></div>';
  }).join('') + '</div>' +
  '<div class="row" style="margin-top:12px"><button class="btn main big" id="saveDrafts">💾 모두 저장 (' + ds.length + '편)</button><button class="btn ghost" id="clearDrafts">목록 비우기</button>' +
  '<span class="hint">작품 번호는 카드 순서대로 ' + start + '번부터 매겨져요. ▲▼로 순서를 바꿀 수 있어요.</span></div>';
  // 입력하면 바로 임시 저장(다시 그리지 않음 → 입력 중 커서가 튀지 않게)
  $('drafts').querySelectorAll('.dr').forEach(function (el, i) {
    var d = ds[i];
    el.querySelector('.dCls').onchange = function (e) { d.cls = e.target.value; el.classList.toggle('need', !d.cls || !d.title.trim()); saveDrafts(); };
    el.querySelector('.dTeam').oninput = function (e) { d.team = e.target.value; saveDrafts(); };
    el.querySelector('.dTitle').oninput = function (e) { d.title = e.target.value; el.classList.toggle('need', !d.cls || !d.title.trim()); saveDrafts(); };
    el.querySelector('.dUp').onclick = function () { ds.splice(i - 1, 0, ds.splice(i, 1)[0]); saveDrafts(); drawDrafts(); };
    el.querySelector('.dDown').onclick = function () { ds.splice(i + 1, 0, ds.splice(i, 1)[0]); saveDrafts(); drawDrafts(); };
    el.querySelector('.dDel').onclick = function () { ds.splice(i, 1); saveDrafts(); drawDrafts(); };
    el.querySelector('[data-play]').onclick = function () { openModal('<h3>' + (start + i) + '번 미리 보기</h3><div class="vbox"><iframe src="' + ytEmbed(d.yt, true) + '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div>', { wide: true }); };
  });
  $('saveDrafts').onclick = saveAllDrafts;
  $('clearDrafts').onclick = function () { if (confirm('읽어온 목록을 비울까요? (저장한 작품은 그대로예요)')) { A.drafts = []; saveDrafts(); drawDrafts(); } };
}
function saveAllDrafts() {
  var ds = A.drafts || [], bad = [];
  ds.forEach(function (d, i) {
    var ok = d.cls && (A.d.classes || {})[d.cls] && d.title.trim();
    var el = $('drafts').querySelectorAll('.dr')[i]; if (el) el.classList.toggle('need', !ok);
    if (!ok) bad.push(i + 1);
  });
  if (bad.length) return toast(bad.length + '편에 반이나 제목이 비어 있어요. 빨간 카드를 채워 주세요.', 4000);
  if (anyVotes() && !confirm('이미 투표가 시작됐어요. 지금 작품을 추가하면 먼저 투표한 사람은 이 작품을 못 봤어요. 그래도 추가할까요?')) return;
  var up = {}, no = nextNo(), t = FB.now();
  ds.forEach(function (d, i) {
    if (ytTaken(d.yt)) return;   // 그 사이 다른 기기에서 등록됐으면 건너뜀
    var rec = { no: no++, title: d.title.trim().slice(0, 40), cls: d.cls, yt: d.yt, at: t + i };
    var team = String(d.team || '').trim().slice(0, 20); if (team) rec.team = team;
    up['works/' + newId() + i] = rec;
  });
  var n = Object.keys(up).length;
  if (!n) { A.drafts = []; saveDrafts(); drawDrafts(); return toast('모두 이미 등록된 영상이에요.'); }
  $('saveDrafts').disabled = true;
  FB.update('', up).then(function () {
    A.drafts = []; saveDrafts(); drawDrafts(); toast(n + '편을 저장했어요!');
  }, function (e) { $('saveDrafts').disabled = false; toast('저장하지 못했어요: ' + (e.code || e.message)); });
}
function drawWorkList() {
  if (!$('wList')) return;
  var w = A.d.works || {}, ids = Object.keys(w).sort(function (a, b) { return w[a].no - w[b].no; });
  $('wCount').textContent = ids.length + '편';
  var per = {}; ids.forEach(function (id) { per[w[id].cls] = (per[w[id].cls] || 0) + 1; });
  $('wList').innerHTML = (ids.length ? '<p class="hint">반별: ' + Object.keys(per).sort(clsSort).map(function (c) { return esc(c) + ' ' + per[c] + '편'; }).join(' · ') + '</p>' : '<p class="muted">아직 작품이 없어요.</p>') +
    '<div class="wl">' + ids.map(function (id) {
      var x = w[id];
      return '<div class="wl-r"><img src="' + ytThumb(x.yt) + '" alt="" data-v="' + id + '"><div class="wl-t"><b>' + x.no + '. ' + esc(x.title) + '</b><span>' + esc(clsName(x.cls)) + (x.team ? ' · ' + esc(x.team) : '') + '</span></div>' +
        '<button class="btn sm ghost" data-v="' + id + '">▶</button><button class="btn sm ghost" data-e="' + id + '">고치기</button><button class="btn sm danger" data-d="' + id + '">빼기</button></div>';
    }).join('') + '</div>';
  $('wList').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { var x = w[b.dataset.v]; openModal('<h3>' + x.no + '. ' + esc(x.title) + '</h3><div class="vbox"><iframe src="' + ytEmbed(x.yt, true) + '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div>', { wide: true }); }; });
  $('wList').querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { editWork(b.dataset.e); }; });
  $('wList').querySelectorAll('[data-d]').forEach(function (b) {
    b.onclick = function () {
      var x = w[b.dataset.d];
      var used = usedWork(b.dataset.d);
      if (used) return toast('이 작품에 이미 ' + used + '표가 있어요. 📋 투표 기록에서 그 표들을 먼저 지워야 뺄 수 있어요.', 5000);
      if (confirm(x.no + '번 "' + x.title + '"을(를) 뺄까요?')) FB.remove('works/' + b.dataset.d).then(function () { toast('뺐어요.'); });
    };
  });
}
/** 이 작품을 고른 표 수 (빼기 전에 확인) */
function usedWork(id) {
  var n = 0, v = A.d.votes || {};
  Object.keys(v).forEach(function (c) { Object.keys(v[c] || {}).forEach(function (k) { if (v[c][k].a === id || v[c][k].b === id) n++; }); });
  var s = A.d.svotes || {}; Object.keys(s).forEach(function (k) { if (s[k].a === id || s[k].b === id) n++; });
  var t = A.d.tallies || {}; Object.keys(t).forEach(function (c) { n += Number(((t[c] || {}).counts || {})[id]) || 0; });
  return n;
}
function editWork(id) {
  var x = A.d.works[id];
  var m = openModal('<h3>작품 고치기</h3><div class="wform">' +
    '<label>작품 번호<input id="eNo" type="number" min="1" max="999" value="' + x.no + '"></label>' +
    '<label class="grow">제목<input id="eTitle" maxlength="40" value="' + esc(x.title) + '"></label>' +
    '<label>출품 반<select id="eCls">' + clsOptions(x.cls) + '</select></label>' +
    '<label>모둠<input id="eTeam" maxlength="20" value="' + esc(x.team || '') + '"></label>' +
    '<label class="full">유튜브 링크<input id="eYt" value="https://youtu.be/' + esc(x.yt) + '"></label></div>' +
    (usedWork(id) ? '<p class="hint">⚠️ 이미 표가 있는 작품이에요. 반을 바꾸면 보정 점수가 바뀌어요.</p>' : '') +
    '<div class="row" style="justify-content:flex-end"><button class="btn main" id="eSave">저장</button></div>');
  $('eSave').onclick = function () {
    var no = Math.floor(Number($('eNo').value)), title = $('eTitle').value.trim(), yt = parseYT($('eYt').value), team = $('eTeam').value.trim();
    if (!(no >= 1 && no <= 999)) return toast('작품 번호를 1~999로 넣어 주세요.');
    if (noTaken(no, id)) return toast(no + '번은 이미 있어요.');
    if (!title || !yt) return toast('제목과 유튜브 링크를 확인해 주세요.');
    var rec = { no: no, title: title, cls: $('eCls').value, yt: yt, at: x.at || FB.now() }; if (team) rec.team = team;
    FB.set('works/' + id, rec).then(function () { m.close(); toast('고쳤어요.'); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
  };
}

/* ───────── 📋 투표 기록 ───────── */
function wLabel(id) { var w = (A.d.works || {})[id]; return w ? w.no + '번' : '<span class="err">없는 작품</span>'; }
function tm(t) { var d = new Date(t || 0); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function tabLog() {
  var v = A.d.votes || {}, cls = A.d.classes || {}, st = A.d.staff || {}, sv = A.d.svotes || {}, tl = A.d.tallies || {};
  var cs = Object.keys(cls).filter(function (c) { return cls[c].mode === 'ind'; }).sort(clsSort);
  var html = '<div class="card"><h2>학생 투표</h2><p class="hint">잘못 투표한 번호(다른 친구 번호로 투표 등)는 [지우기]하면 그 번호로 다시 투표할 수 있어요.</p>' +
    cs.map(function (c) {
      var vs = v[c] || {}, ks = Object.keys(vs).sort();
      return '<details class="lg"' + (ks.length ? '' : '') + '><summary><b>' + esc(clsName(c)) + '</b> <span class="pill">' + ks.length + '/' + cls[c].n + '</span></summary>' +
        (ks.length ? '<table class="tb"><thead><tr><th>번호</th><th>고른 작품</th><th>시간</th><th></th></tr></thead><tbody>' + ks.map(function (k) {
          return '<tr><td>' + Number(k) + '번</td><td>' + wLabel(vs[k].a) + ', ' + wLabel(vs[k].b) + '</td><td class="muted">' + tm(vs[k].at) + '</td><td class="num"><button class="btn sm danger" data-dv="' + c + '/' + k + '">지우기</button></td></tr>';
        }).join('') + '</tbody></table>' : '<p class="muted">아직 없어요.</p>') + '</details>';
    }).join('') + '</div>';
  var sk = Object.keys(sv).sort(function (a, b) { return ((st[a] || {}).o || 0) - ((st[b] || {}).o || 0); });
  html += '<div class="card"><h2>교직원 투표 <span class="pill">' + sk.length + '/' + Object.keys(st).length + '</span></h2>' +
    (sk.length ? '<table class="tb"><thead><tr><th>직책</th><th>고른 작품</th><th>시간</th><th></th></tr></thead><tbody>' + sk.map(function (k) {
      return '<tr><td>' + esc((st[k] || {}).r || '(지운 직책)') + '</td><td>' + wLabel(sv[k].a) + ', ' + wLabel(sv[k].b) + '</td><td class="muted">' + tm(sv[k].at) + '</td><td class="num"><button class="btn sm danger" data-ds="' + k + '">지우기</button></td></tr>';
    }).join('') + '</tbody></table>' : '<p class="muted">아직 없어요.</p>') + '</div>';
  var tk = Object.keys(tl).sort(clsSort);
  html += '<div class="card"><h2>학급 일괄 입력</h2>' +
    (tk.length ? tk.map(function (c) {
      var cnt = tl[c].counts || {}, sum = 0, n = (cls[c] || {}).n || 0;
      var items = Object.keys(cnt).filter(function (id) { return cnt[id] > 0; }).sort(function (a, b) { return ((A.d.works || {})[a] || {}).no - ((A.d.works || {})[b] || {}).no; })
        .map(function (id) { sum += cnt[id]; return wLabel(id) + ' ' + cnt[id] + '표'; });
      return '<div class="tl-log"><b>' + esc(clsName(c)) + '</b> <span class="pill ' + (sum > n * 2 ? 'no' : '') + '">합계 ' + sum + ' / 최대 ' + (n * 2) + '</span> <span class="muted">' + tm(tl[c].at) + '</span>' +
        '<button class="btn sm danger" data-dt="' + c + '">지우기</button><p>' + (items.join(' · ') || '-') + '</p></div>';
    }).join('') : '<p class="muted">아직 없어요.</p>') + '</div>';
  $('tab').innerHTML = html;
  // 펼쳐 둔 반은 다시 그려도 펼친 채로
  $('tab').querySelectorAll('details.lg').forEach(function (d) {
    var key = d.querySelector('b').textContent; if ((A.openLog || {})[key]) d.open = true;
    d.ontoggle = function () { (A.openLog = A.openLog || {})[key] = d.open; };
  });
  $('tab').querySelectorAll('[data-dv]').forEach(function (b) { b.onclick = function () { var p = b.dataset.dv.split('/'); delVote('votes/' + b.dataset.dv, 'voted/' + b.dataset.dv, clsName(p[0]) + ' ' + Number(p[1]) + '번'); }; });
  $('tab').querySelectorAll('[data-ds]').forEach(function (b) { b.onclick = function () { delVote('svotes/' + b.dataset.ds, 'svoted/' + b.dataset.ds, ((A.d.staff || {})[b.dataset.ds] || {}).r || '교직원'); }; });
  $('tab').querySelectorAll('[data-dt]').forEach(function (b) { b.onclick = function () { delVote('tallies/' + b.dataset.dt, 'tallied/' + b.dataset.dt, clsName(b.dataset.dt) + ' 일괄 입력'); }; });
}
function delVote(path, flag, label) {
  if (!confirm(label + ' 투표를 지울까요? 지우면 다시 투표할 수 있어요.')) return;
  var up = {}; up[path] = null; up[flag] = null;
  FB.update('', up).then(function () { toast('지웠어요.'); }, function (e) { toast('지우지 못했어요: ' + (e.code || e.message)); });
}

/* ───────── ⚙️ 설정 ───────── */
function tabSet() {
  var c = cfg(), cls = A.d.classes || {}, st = A.d.staff || {};
  var ck = Object.keys(cls).sort(clsSort);
  var sLines = Object.keys(st).sort(function (a, b) { return (st[a].o || 0) - (st[b].o || 0); }).map(function (id) { return st[id].r; }).join('\n');
  $('tab').innerHTML =
    '<div class="card"><h2>기본</h2><div class="wform set1">' +
      '<label class="grow">투표 제목<input id="sTitle" maxlength="40" value="' + esc(c.title || '') + '"></label>' +
      '<label>허용 배수<input id="sTol" type="number" min="1" max="5" step="0.5" value="' + (c.tol || DEFAULT_TOL) + '"></label></div>' +
      '<p class="hint">허용 배수: 자기 반 작품을 "자연스러운 비율 × 이 값"까지 골라도 깎이지 않아요. 클수록 너그러워요(기본 2).</p>' +
      '<div class="row"><button class="btn main" id="sSave">저장</button></div></div>' +
    '<div class="card"><h2>🔑 교직원 코드</h2><p class="hint">교직원 투표와 1~3학년 담임 일괄 입력에 필요해요. 학생에게는 알려 주지 마세요. ' +
      (c.keyAt ? '<b>정해 둠</b> (' + new Date(c.keyAt).toLocaleString('ko-KR') + ') — 새로 정하면 바뀌어요.' : '<b class="err">아직 안 정했어요.</b>') + '</p>' +
      '<div class="row"><input id="sKey" type="text" maxlength="20" placeholder="4~20자" style="max-width:260px" autocomplete="off"><button class="btn navy" id="sKeyGo">코드 정하기</button></div></div>' +
    '<div class="card"><h2>학급</h2><p class="hint"><b>개별</b> = 학생 한 명씩 번호로 투표 · <b>일괄</b> = 담임 선생님이 거수로 세어 한 번에 입력. 학생 수는 1~40명.</p>' +
      '<table class="tb ctb"><thead><tr><th>반</th><th>방식</th><th>학생 수</th><th>참여</th><th></th></tr></thead><tbody id="cRows">' +
      ck.map(function (k) { return classRow(k, cls[k]); }).join('') + '</tbody></table>' +
      '<div class="row" style="margin-top:10px"><input id="nCls" placeholder="새 반 (예: 4-3)" style="max-width:160px"><button class="btn ghost" id="addCls">＋ 반 추가</button>' +
      '<span style="flex:1"></span><button class="btn main" id="cSave">학급 저장</button></div></div>' +
    '<div class="card"><h2>교직원 직책</h2><p class="hint">한 줄에 한 명. <code>5-1 담임</code>처럼 반이 들어가면 그 반 표로 함께 세요(보정 계산). 같은 직책이 두 명이면 <code>교과전담 1</code>, <code>교과전담 2</code>처럼 나눠 주세요.</p>' +
      '<textarea id="sLines" rows="10">' + esc(sLines) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn main" id="stSave">직책 저장</button></div></div>' +
    '<div class="card danger-zone"><h2>⚠️ 전체 초기화</h2><p class="hint">모든 투표·일괄 입력·공개 결과를 지워요(작품·학급·설정은 남아요). 시험 투표를 해 본 뒤 실제 투표 전에 쓰세요.</p>' +
      '<button class="btn danger" id="wipe">모든 투표 지우기</button></div>';

  $('sSave').onclick = function () {
    var t = $('sTitle').value.trim(), tol = Number($('sTol').value);
    if (!t) return toast('제목을 넣어 주세요.');
    if (!(tol >= 1 && tol <= 5)) return toast('허용 배수는 1~5 사이로 넣어 주세요.');
    FB.update('config', { title: t, tol: tol, at: FB.now() }).then(function () { toast('저장했어요.'); });
  };
  $('sKeyGo').onclick = function () {
    var k = $('sKey').value.trim(); if (k.length < 4) return toast('4자 이상 넣어 주세요.');
    FB.set('secret/staff', k).then(function () { return FB.update('config', { keyAt: FB.now() }); })
      .then(function () { $('sKey').value = ''; toast('교직원 코드를 정했어요: ' + k + '\n(잊지 않게 적어 두세요)', 6000); tabSet(); },
        function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
  };
  bindClassRows();
  $('addCls').onclick = function () {
    var k = staffCls($('nCls').value) || $('nCls').value.trim();
    if (!/^[1-6]-[0-9]{1,2}$/.test(k)) return toast('반은 4-3처럼 넣어 주세요.');
    if ($('cRows').querySelector('[data-c="' + k + '"]')) return toast('이미 있는 반이에요.');
    var g = Number(k.split('-')[0]);
    $('cRows').insertAdjacentHTML('beforeend', classRow(k, { n: DEFAULT_N, mode: g <= 3 ? 'tally' : 'ind' }));
    $('nCls').value = ''; bindClassRows(); toast('추가했어요. [학급 저장]을 눌러야 반영돼요.');
  };
  $('cSave').onclick = saveClasses;
  $('stSave').onclick = saveStaff;
  $('wipe').onclick = function () {
    if (!confirm('모든 투표를 지울까요? 되돌릴 수 없어요.')) return;
    if (prompt('정말 지우려면 "초기화"라고 써 주세요.') !== '초기화') return toast('취소했어요.');
    FB.update('', { votes: null, voted: null, svotes: null, svoted: null, tallies: null, tallied: null, 'public/result': null })
      .then(function () { toast('모든 투표를 지웠어요.'); });
  };
}
function classRow(k, c) {
  var used = c.mode === 'tally' ? ((A.d.tallied || {})[k] ? '입력함' : '-') : Object.keys((A.d.voted || {})[k] || {}).length + '명';
  return '<tr data-c="' + k + '"><td><b>' + esc(clsName(k)) + '</b></td>' +
    '<td><select class="cMode"><option value="ind"' + (c.mode === 'ind' ? ' selected' : '') + '>개별</option><option value="tally"' + (c.mode === 'tally' ? ' selected' : '') + '>일괄</option></select></td>' +
    '<td><input class="cN" type="number" min="1" max="' + MAX_N + '" value="' + c.n + '" style="width:90px"></td><td class="muted">' + used + '</td>' +
    '<td class="num"><button class="btn sm danger cDel">빼기</button></td></tr>';
}
function bindClassRows() {
  $('cRows').querySelectorAll('.cDel').forEach(function (b) { b.onclick = function () { b.closest('tr').remove(); toast('[학급 저장]을 눌러야 반영돼요.'); }; });
}
function saveClasses() {
  var out = {}, problems = [];
  var voted = A.d.voted || {}, votes = A.d.votes || {}, tallied = A.d.tallied || {}, works = A.d.works || {};
  $('cRows').querySelectorAll('tr').forEach(function (tr) {
    var k = tr.dataset.c, n = Math.floor(Number(tr.querySelector('.cN').value)), mode = tr.querySelector('.cMode').value;
    if (!(n >= 1 && n <= MAX_N)) { problems.push(clsName(k) + ' 학생 수(1~' + MAX_N + ')'); return; }
    var vk = Object.keys(voted[k] || votes[k] || {});
    var over = vk.filter(function (x) { return Number(x) > n; });
    if (over.length) problems.push(clsName(k) + ': ' + over.map(Number).join(', ') + '번이 이미 투표했어요(학생 수를 줄일 수 없음)');
    var old = (A.d.classes || {})[k];
    if (old && old.mode !== mode && (vk.length || tallied[k])) problems.push(clsName(k) + ': 이미 투표가 있어 방식을 바꿀 수 없어요');
    out[k] = classRec(n, mode);
  });
  Object.keys(A.d.classes || {}).forEach(function (k) {
    if (out[k]) return;
    if (Object.keys(voted[k] || {}).length || tallied[k]) problems.push(clsName(k) + ': 투표가 있어 뺄 수 없어요');
    if (Object.keys(works).some(function (id) { return works[id].cls === k; })) problems.push(clsName(k) + ': 출품작이 있어 뺄 수 없어요');
  });
  if (problems.length) return toast(problems.join('\n'), 6000);
  FB.set('classes', out).then(function () { toast('학급을 저장했어요.'); tabSet(); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
}
function saveStaff() {
  var lines = $('sLines').value.split(/\r?\n/);
  var r = staffFromLines(lines, A.d.staff || {});
  if (!Object.keys(r.map).length) return toast('직책을 한 줄 이상 넣어 주세요.');
  var gone = Object.keys(A.d.staff || {}).filter(function (id) { return !r.map[id] && (A.d.svoted || {})[id]; });
  if (gone.length) return toast('이미 투표한 직책은 뺄 수 없어요: ' + gone.map(function (id) { return A.d.staff[id].r; }).join(', ') + '\n(이름을 바꾸려면 📋 투표 기록에서 그 표를 먼저 지워 주세요)', 6000);
  FB.set('staff', r.map).then(function () { toast('직책 ' + Object.keys(r.map).length + '개를 저장했어요.' + (r.dup.length ? '\n같은 이름은 하나만 남겼어요: ' + r.dup.join(', ') : ''), 4500); tabSet(); },
    function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
}

/* ───────── 🔗 주소 ───────── */
function tabAddr() {
  var vote = pageURL('index.html'), res = pageURL('result.html'), setup = pageURL('setup.html');
  $('tab').innerHTML =
    '<div class="card"><h2>투표 주소 (학생·교직원)</h2><div class="addr"><div id="qr" class="qr"></div><div class="addr-t">' +
      '<code id="uVote">' + esc(vote) + '</code><div class="row"><button class="btn main" data-cp="uVote">주소 복사</button><a class="btn ghost" target="_blank" href="' + esc(vote) + '">열기 ↗</a></div>' +
      '<p class="hint">반 아이패드에서 이 주소를 열고 <b>홈 화면에 추가</b>해 두면 편해요. 한 번 반을 고르면 그 아이패드는 [○반 투표 이어서 하기]로 바로 시작해요.</p></div></div></div>' +
    '<div class="card"><h2>결과 페이지</h2><code id="uRes">' + esc(res) + '</code><div class="row"><button class="btn ghost" data-cp="uRes">주소 복사</button><a class="btn ghost" target="_blank" href="' + esc(res) + '">열기 ↗</a></div>' +
      '<p class="hint">📊 결과 탭에서 [결과 공개하기]를 눌러야 보여요. 교실 TV로 함께 보기 좋아요.</p></div>' +
    '<div class="card"><h2>다른 선생님·다른 학교</h2><code id="uSet">' + esc(setup) + '</code><div class="row"><button class="btn ghost" data-cp="uSet">주소 복사</button></div>' +
      '<p class="hint">앱 소개와 Firebase 연결 방법이 있어요.</p></div>';
  try { new QRCode($('qr'), { text: vote, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M }); } catch (e) { $('qr').textContent = 'QR을 만들지 못했어요'; }
  $('tab').querySelectorAll('[data-cp]').forEach(function (b) {
    b.onclick = function () { var t = $(b.dataset.cp).textContent; navigator.clipboard.writeText(t).then(function () { toast('복사했어요!'); }, function () { prompt('복사해 주세요', t); }); };
  });
}
