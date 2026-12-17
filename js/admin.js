/**
 * 관리자 화면 (admin.html) — 만능 투표, 담당 교사
 *
 *  - 로그인: hosts/{내 uid}에 비밀번호를 쓰고 규칙이 secret/pin과 같으면 관리자로 인정(골든벨·크리스마스트리와 같은 방식)
 *  - 여러 투표: 맨 위 [투표 고르기]로 바꾼다. 투표마다 설정·투표 대상·후보·표가 따로(polls/{pid}),
 *    학급 인원·교직원 직책·교직원 코드는 학교 공통(모든 투표가 같이 씀)
 *  - 처음 들어오면 기본 학급(1-1 … 6-2, 25명)·교직원 직책과 첫 투표를 만든다
 *    (예전 '투표 하나' 데이터가 있으면 그대로 첫 투표로 옮긴다 — migrateOld)
 *  - 📊 결과 : 참여 현황, 두 기준 순위(단순 득표 / 설정 점수), 반별 보정 표, 개표방송 공개(result.html), CSV
 *  - 🎬 후보·작품 : 링크 한꺼번에 읽어오기, 하나씩 추가(유튜브·그림·설명), 고치기·빼기
 *  - 📋 기록 : 누가 무엇을 골랐는지(비밀투표면 숨김), 잘못된 표 지우기, 실명 기록 지우기(익명화)
 *  - ⚙️ 설정 : 제목·투표 종류·점수 방식·투표 대상(첫 화면 버튼)·교직원 코드·학급·직책·전체 초기화
 *  - 🔗 주소 : 투표 주소 QR, 결과 페이지 주소
 */
'use strict';

var A = { tab: 'result', d: {}, started: false, drafts: [], pid: '', plist: {}, cls0: {}, offs: [] };
var SHARED = ['classes', 'staff'];   // 학교 공통
var PKEYS = ['config', 'groups', 'cmode', 'works', 'votes', 'svotes', 'tallies', 'anon', 'voted', 'svoted', 'tallied', 'public', 'sealed'];   // 투표마다 (sealed = ⏰ 함께 시작 때 시각 전까지 잠가 두는 순위·표)
var main = function () { return $('main'); };

fbReady.then(boot, fbFail);

function boot() {
  // 새 규칙(여러 투표)이 게시됐는지 먼저 본다: plist 를 못 읽으면 예전 규칙
  FB.get('plist').then(function () {
    FB.get('adm').then(function () { start(); }, function () { login(); });
  }, rulesOld);
}
/** 예전 보안 규칙일 때: 로그인 전에 규칙부터 새로 게시하게 안내(규칙 파일은 원래 공개라 로그인 없이 복사해도 됨) */
function rulesOld() {
  main().innerHTML = '<section class="card login fadein"><div class="big-ico">🛡️</div><h1>보안 규칙을 새로 게시해 주세요</h1>' +
    '<p class="muted">앱이 <b>여러 투표</b>를 할 수 있게 바뀌었어요. Firebase 규칙을 새것으로 바꿔야 들어갈 수 있어요.</p>' +
    '<p class="hint"><b>① [규칙 복사]</b> → <b>② [Firebase 규칙 열기]</b> → 규칙 칸을 모두 지우고 붙여넣기 → <b>[게시]</b> → 이 화면 새로고침.<br>' +
    '예전 투표(후보·표·설정)는 지워지지 않아요. 새로 들어오면 자동으로 첫 번째 투표로 옮겨져요.</p>' +
    '<div class="row" style="margin-top:12px"><button class="btn main" id="rCopy">📋 ① 규칙 복사</button>' +
    '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(RULES_URL()) + '">🔥 ② Firebase 규칙 열기 ↗</a>' +
    '<button class="btn ghost" onclick="location.reload()">🔄 새로고침</button></div></section>';
  $('rCopy').onclick = copyRules;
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
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.get('adm'); })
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

/* ───────── 시작: 학교 공통 기본값 → 예전 데이터 옮기기 → 투표 고르기 → 실시간 구독 ───────── */
function start() {
  if (A.started) return; A.started = true;
  Promise.all([FB.get('classes'), FB.get('staff')]).then(function (v) {
    var up = {};
    if (!v[0]) { var cs = {}; DEFAULT_CLASSES.forEach(function (c) { cs[c] = classRec(DEFAULT_N); }); up.classes = cs; A.cls0 = cs; } else A.cls0 = v[0];
    if (!v[1]) up.staff = staffFromLines(DEFAULT_STAFF, {}).map;
    return Object.keys(up).length ? FB.update('', up) : null;
  }).then(migrateOld).then(function () { return FB.get('plist'); }).then(function (pl) {
    A.plist = pl || {};
    if (Object.keys(A.plist).length) return null;
    return createPoll('우리 학교 투표', null).then(function (pid) { A.plist[pid] = { t: '우리 학교 투표', o: 0 }; });
  }).then(function () {
    SHARED.forEach(function (k) { FB.on(k, function (v) { if (k === 'classes') { A.cls0 = v || {}; mergeMode(); } else A.d[k] = v || {}; onData(k); }); });
    FB.on('plist', function (v) { A.plist = v || {}; drawPollBar(); drawHead(); if (A.pid && !A.plist[A.pid]) selectPoll(firstPid()); });
    var q = new URLSearchParams(location.search).get('p'), saved = store('av_pid');
    shell();
    selectPoll(A.plist[q] ? q : A.plist[saved] ? saved : firstPid());
    setInterval(autoTick, 2000);   // ⏰ 자동 마감·개표 시각을 지켜본다
  }).catch(function (e) { console.error(e); toast('시작하지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)', 6000); });
}
function pidsSorted() { return Object.keys(A.plist).sort(function (a, b) { return (A.plist[a].o || 0) - (A.plist[b].o || 0) || (a < b ? -1 : 1); }); }
function firstPid() { var l = pidsSorted(); return l.filter(function (k) { return !A.plist[k].ar; })[0] || l[0] || ''; }   // 보관 안 한 것부터
function isArch(pid) { return !!((A.plist || {})[pid || A.pid] || {}).ar; }
/** 📦 보관하기 / 보관 풀기 (2026-12-15): 끝난 투표를 고르기 목록 아래 '보관함'으로 옮긴다. 데이터는 그대로 —
 *  결과·기록·CSV·개표방송 공개는 보관한 뒤에도 그대로 볼 수 있다. 학생 첫 화면엔 안 나오고(닫힌 투표라), 결과 페이지는 '지난 투표'로 따로 */
async function toggleArchive() {
  var c = C(), ar = !isArch();
  if (ar) {
    if (c.open) return toast('투표를 닫은 뒤에 보관할 수 있어요.');
    if (!await AK.confirm('"' + c.title + '" 투표를 보관할까요?\n투표 고르기 목록 아래 📦 보관함으로 옮겨져요.\n결과·기록은 그대로 남아서 언제든 다시 볼 수 있어요.')) return;
  }
  var up = { ar: ar ? true : null };
  (ar && c.preview ? FB.update('config', { preview: false, at: FB.now() }) : Promise.resolve()).then(function () {
    return FB.update('plist/' + A.pid, up);
  }).then(function () { toast(ar ? '📦 보관했어요. 목록 아래 보관함에서 다시 볼 수 있어요.' : '보관을 풀었어요.'); },
    function (e) { toast(/permission/i.test(String(e && e.message)) ? '저장이 거절됐어요. ⚙️ 설정 → 🛡️ 보안 규칙을 새로 게시해 주세요.' : '바꾸지 못했어요: ' + (e.code || e.message), 5000); });
}

/** 투표 고르기: 투표마다 다른 데이터의 구독을 끊고 새 투표로 다시 구독(학교 공통은 그대로) */
function selectPoll(pid) {
  if (!pid) return;
  A.offs.forEach(function (off) { try { off(); } catch (e) {} }); A.offs = [];
  PKEYS.forEach(function (k) { A.d[k] = {}; });
  A.pid = pid; FB.setPoll(pid); store('av_pid', pid);
  var u = new URL(location.href); u.searchParams.set('p', pid); history.replaceState(null, '', u.toString());
  mergeMode(); drawPollBar(); drawHead();
  if ($('tab')) $('tab').innerHTML = '<p class="muted center">불러오는 중…</p>';
  // 모든 데이터가 한 번씩 오면 지금 탭을 한 번 다시 그린다(설정 탭처럼 데이터가 와도 안 다시 그리는 탭 때문)
  var wait = {}; PKEYS.forEach(function (k) { wait[k] = 1; });
  PKEYS.forEach(function (k) {
    A.offs.push(FB.on(k, function (v) {
      if (A.pid !== pid) return;
      A.d[k] = v || {};
      if (wait[k]) { delete wait[k]; if (!Object.keys(wait).length) { mergeMode(); syncList(); drawHead(); drawTab(); } if (Object.keys(wait).length) return; }
      if (k === 'cmode') mergeMode();
      if (k === 'config') syncList();
      onData(k === 'cmode' ? 'classes' : k);
    }));
  });
}
/** 학급(공통: 인원·번호) + 이 투표의 방식(cmode) → 화면이 쓰는 classes[c].mode */
function mergeMode() {
  var out = {}, cm = A.d.cmode || {};
  Object.keys(A.cls0 || {}).forEach(function (c) { out[c] = { n: A.cls0[c].n, nums: A.cls0[c].nums, mode: cm[c] || 'none' }; });
  A.d.classes = out;
}
/** 투표 목록(plist: 학생 첫 화면·결과 페이지가 읽음)의 제목·열림을 이 투표 설정에 맞춘다 */
function syncList() {
  var c = A.d.config; if (!c || !c.title || !A.pid) return;
  var l = A.plist[A.pid] || {}, T = TYPES[c.type] || TYPES.pick, up = {};
  if (l.t !== c.title) up.t = String(c.title).slice(0, 40);
  if (!!l.open !== !!c.open) up.open = !!c.open;
  var pv = !c.open && !!c.preview; if (!!l.pv !== pv) up.pv = pv;
  var ca = c.open && Number(c.closeAt) ? Number(c.closeAt) : 0; if ((l.ca || 0) !== ca) up.ca = ca || null;   // ⏰ 자동 마감 시각 → 학생 목록·결과 페이지가 봄   // 👀 미리 보기 공개 → 학생 첫 화면 목록에
  if (l.ico !== T.ico) up.ico = T.ico;
  if (l.o === undefined) up.o = 0;
  if (Object.keys(up).length) FB.update('plist/' + A.pid, up).catch(function (e) { console.warn('[plist]', e); });
}
/** 기본 투표 대상(첫 화면 버튼) + 반 방식 */
function defaultGroups() {
  var groups = {};
  DEFAULT_GROUPS.forEach(function (g, i) {
    var cm = {}; (g.cls || []).forEach(function (c) { if (A.cls0[c]) cm[c] = true; });
    var rec = { name: g.name, sub: g.sub, ico: g.ico, how: g.how, w: g.w, o: i }; if (g.how !== 'staff' && Object.keys(cm).length) rec.cls = cm;
    groups['g' + (i + 1)] = rec;
  });
  return groups;
}
function cmodeOf(groups) {
  var cm = {};
  Object.keys(groups || {}).forEach(function (g) { if (groups[g].how !== 'staff') Object.keys(groups[g].cls || {}).forEach(function (c) { if (A.cls0[c]) cm[c] = groups[g].how; }); });
  return cm;
}
/** 새 투표 만들기. from = {config, groups} 를 주면 그 설정·투표 대상을 복사(표·후보는 복사 안 함) */
function createPoll(title, from) {
  var pid = 'p' + Date.now().toString(36);
  var cfg = from && from.config ? JSON.parse(JSON.stringify(from.config)) : { type: 'pick', pick: 2, self: true, tol: DEFAULT_TOL };
  cfg.title = String(title).slice(0, 40); cfg.open = false; cfg.at = FB.now();
  if (!cfg.keyAt && A.d.config && A.d.config.keyAt) cfg.keyAt = A.d.config.keyAt;   // 교직원 코드는 학교 공통이라 '정해 둠' 표시를 이어 받음
  var groups = from && from.groups && Object.keys(from.groups).length ? JSON.parse(JSON.stringify(from.groups)) : defaultGroups();
  var o = 0; Object.keys(A.plist).forEach(function (k) { o = Math.max(o, (A.plist[k].o || 0) + 1); });
  var up = {};
  up['polls/' + pid + '/config'] = cfg;
  up['polls/' + pid + '/groups'] = groups;
  var cm = cmodeOf(groups); if (Object.keys(cm).length) up['polls/' + pid + '/cmode'] = cm;
  up['plist/' + pid] = { t: cfg.title, o: o, open: false, ico: (TYPES[cfg.type] || TYPES.pick).ico, at: FB.now() };
  return FB.update0('', up).then(function () { return pid; });
}
async function newPoll() {
  var t = await AK.prompt('새 투표 제목을 넣어 주세요. (예: 2027 전교 어린이회 선거)', '');
  if (t === null) return; t = t.trim(); if (!t) return toast('제목을 넣어 주세요.');
  var copy = A.d.config && await AK.confirm('지금 투표(' + (A.d.config.title || '') + ')의 종류·점수 방식·투표 대상을 그대로 복사할까요?\n\n[확인] 복사해서 만들기   [취소] 기본값으로 만들기\n(후보·작품과 표는 복사하지 않아요)');
  createPoll(t, copy ? { config: A.d.config, groups: A.d.groups } : null).then(function (pid) {
    toast('새 투표를 만들었어요: ' + t, 3500); A.tab = 'set'; selectPoll(pid);
  }, function (e) { toast('만들지 못했어요: ' + (e.code || e.message)); });
}
async function deletePoll() {
  var ids = pidsSorted(), c = C();
  if (ids.length < 2) return toast('투표가 하나뿐이라 지울 수 없어요. [모든 투표 지우기]로 비워서 다시 쓰세요.', 4500);
  if (c.open) return toast('투표를 닫은 뒤에 지울 수 있어요.');
  if (!await AK.confirm('"' + c.title + '" 투표를 통째로 지울까요?\n설정·후보·표·공개 결과가 모두 없어지고 되돌릴 수 없어요.')) return;
  if (await AK.prompt('정말 지우려면 "삭제"라고 써 주세요.', { ok: '지우기', danger: true }) !== '삭제') return toast('취소했어요.');
  var pid = A.pid, up = {}; up['polls/' + pid] = null; up['plist/' + pid] = null;
  var next = ids.filter(function (x) { return x !== pid; })[0];
  FB.update0('', up).then(function () { toast('투표를 지웠어요.'); A.tab = 'result'; selectPoll(next); }, function (e) { toast('지우지 못했어요: ' + (e.code || e.message)); });
}
/** 맨 위 투표 고르기 줄 */
function drawPollBar() {
  var sel = $('pSel'); if (!sel) return;
  var opt = function (k) { var l = A.plist[k]; return '<option value="' + k + '"' + (k === A.pid ? ' selected' : '') + '>' + (l.ar ? '📦 ' : l.open ? '🟢 ' : '🔒 ') + esc(l.t || '(제목 없음)') + '</option>'; };
  var all = pidsSorted(), live = all.filter(function (k) { return !A.plist[k].ar; }), arch = all.filter(function (k) { return A.plist[k].ar; });
  sel.innerHTML = (arch.length ? '<optgroup label="진행·준비 중인 투표">' + live.map(opt).join('') + '</optgroup><optgroup label="📦 보관함 (' + arch.length + ')">' + arch.map(opt).join('') + '</optgroup>' : live.map(opt).join(''));
  var nOpen = Object.keys(A.plist).filter(function (k) { return A.plist[k].open; }).length;
  $('pInfo').textContent = '투표 ' + live.length + '개 · 열림 ' + nOpen + '개' + (arch.length ? ' · 📦 보관 ' + arch.length + '개' : '');
  var ab = $('pArch'); if (ab) { var ar = isArch(); ab.textContent = ar ? '↩ 보관 풀기' : '📦 보관하기'; ab.title = ar ? '보관함에서 꺼내 목록 위로' : '끝난 투표를 보관함으로'; }
}

/* ───────── 예전(투표 하나) 데이터 → 첫 투표(polls/p1)로 옮기기 ─────────
   규칙이 표마다 '실제 작품인지·개수가 맞는지'를 보므로 차례로 쓴다:
   ① 설정·투표 대상·반 방식·후보 → ② 표·일괄 입력·익명 표·공개 결과 → ③ ✓ 표시 → ④ 예전 자리 지우기(다 됐을 때만) */
function migrateOld() {
  var OLD = ['config', 'groups', 'works', 'votes', 'voted', 'svotes', 'svoted', 'tallies', 'tallied', 'anon', 'public'];
  return FB.get0('config').then(function (cfg0) {
    if (!cfg0) return null;
    return Promise.all(OLD.map(function (k) { return FB.get0(k).catch(function () { return null; }); })).then(function (v) {
      var o = {}; OLD.forEach(function (k, i) { o[k] = v[i]; });
      var pid = 'p1', base = 'polls/' + pid + '/';
      var cfg = o.config;
      if (!cfg.type) cfg.type = 'pick';
      if (!cfg.pick) cfg.pick = cfg.type === 'elect' ? 1 : 2;
      if (cfg.self === undefined && cfg.type === 'pick') cfg.self = true;
      if (!cfg.title) cfg.title = '우리 학교 투표';
      var groups = o.groups || defaultGroups();
      // 예전에는 반 방식이 classes/{c}/mode 에 있었다 → 이 투표의 cmode 로
      var cm = {}; Object.keys(A.cls0).forEach(function (c) { if (A.cls0[c].mode && A.cls0[c].mode !== 'none') cm[c] = A.cls0[c].mode; });
      if (!Object.keys(cm).length) cm = cmodeOf(groups);
      var u1 = {};
      u1[base + 'config'] = cfg; u1[base + 'groups'] = groups;
      if (Object.keys(cm).length) u1[base + 'cmode'] = cm;
      if (o.works) u1[base + 'works'] = o.works;
      u1['plist/' + pid] = { t: String(cfg.title).slice(0, 40), o: 0, open: !!cfg.open, ico: (TYPES[cfg.type] || TYPES.pick).ico, at: FB.now() };
      if (o.public && o.public.result) u1['plist/' + pid].pub = o.public.result.at || FB.now();
      // 예전 표가 a/b 모양이면 p1/p2 로
      var fixP = function (r) { var x = { at: r.at || 0 }; if (r.k) x.k = r.k; picksOf(r).forEach(function (id, i) { x['p' + (i + 1)] = id; }); return x; };
      var u2 = {}, n2 = 0;
      Object.keys(o.votes || {}).forEach(function (c) { Object.keys(o.votes[c] || {}).forEach(function (n) { u2[base + 'votes/' + c + '/' + n] = fixP(o.votes[c][n]); n2++; }); });
      Object.keys(o.svotes || {}).forEach(function (sid) { u2[base + 'svotes/' + sid] = fixP(o.svotes[sid]); n2++; });
      Object.keys(o.tallies || {}).forEach(function (c) { u2[base + 'tallies/' + c] = o.tallies[c]; n2++; });
      if (o.anon) u2[base + 'anon'] = o.anon;
      if (o.public) u2[base + 'public'] = o.public;
      var u3 = {};
      if (o.voted) u3[base + 'voted'] = o.voted;
      if (o.svoted) u3[base + 'svoted'] = o.svoted;
      if (o.tallied) u3[base + 'tallied'] = o.tallied;
      var u4 = {}; OLD.forEach(function (k) { u4[k] = null; });
      Object.keys(A.cls0).forEach(function (c) { if (A.cls0[c].mode !== undefined) u4['classes/' + c + '/mode'] = null; });
      toast('예전 투표를 첫 번째 투표로 옮기는 중이에요…', 3000);
      return FB.update0('', u1)
        .then(function () { return Object.keys(u2).length ? FB.update0('', u2) : null; })
        .then(function () { return Object.keys(u3).length ? FB.update0('', u3) : null; })
        .then(function () { return FB.update0('', u4); })
        .then(function () { toast('예전 투표(' + cfg.title + ')를 첫 번째 투표로 옮겼어요. 표 ' + n2 + '개 그대로예요.', 5000); },
          function (e) {
            // 옮기다 막히면 예전 자리는 지우지 않는다(데이터 보존). 다시 들어오면 또 시도함
            console.error('[migrate]', e);
            toast('⚠️ 예전 투표를 옮기다 멈췄어요(' + (e.code || e.message) + '). 예전 데이터는 그대로 있어요. 새로고침해서 다시 시도해 보고, 계속 안 되면 알려 주세요.', 9000);
          });
    });
  }, function () { return null; });
}
function classRec(n) {
  var nums = {}; for (var i = 1; i <= n; i++) nums[pad2(i)] = true;
  return { n: n, nums: nums };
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

function C() { return cfgOf(A.d.config); }
function shell() {
  main().innerHTML = '<div class="pollbar"><label>🗂️ 투표 고르기 <select id="pSel"></select></label><small class="muted" id="pInfo"></small>' +
    '<span style="flex:1"></span><button class="btn ghost sm" id="pArch">📦 보관하기</button><button class="btn main sm" id="pNew">＋ 새 투표 만들기</button></div>' +
    '<div class="arch-note" id="archNote" hidden>📦 <b>보관한 투표예요.</b> 결과·기록은 그대로 볼 수 있어요. 다시 쓰려면 [↩ 보관 풀기]를 눌러 주세요.</div>' +
    '<header class="ahead"><div><b><span id="hIco"></span> <span id="hTitle"></span></b><small id="hType">관리자</small></div>' +
    '<div class="tg-col"><button class="open-tg" id="openTg"></button><button class="pv-tg" id="pvTg" title="투표는 못 하고 후보·작품만 학생에게 보여 줘요"></button></div></header>' +
    '<nav class="tabs">' + [['result', '📊 결과'], ['works', '🎬 후보·작품'], ['log', '📋 투표 기록'], ['set', '⚙️ 설정'], ['addr', '🔗 주소']].map(function (t) {
      return '<button data-t="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</nav><section id="tab" class="tab"></section>';
  main().querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { A.tab = b.dataset.t; drawTab(); }; });
  $('openTg').onclick = toggleOpen;
  $('pvTg').onclick = togglePreview;
  $('pSel').onchange = function () { selectPoll($('pSel').value); };
  $('pNew').onclick = newPoll;
  $('pArch').onclick = toggleArchive;
  drawPollBar();
}
function drawHead() {
  if (!$('hTitle')) return;
  var c = C();
  $('hTitle').textContent = c.title; $('hIco').textContent = c.T.ico;
  if ($('archNote')) $('archNote').hidden = !isArch();
  drawPollBar();
  $('hType').textContent = '관리자 · ' + c.T.name + (c.type === 'elect' ? '' : ' ' + c.pick + '개') + (c.secret ? ' · 🔒 비밀투표' : '');
  var tw = main().querySelector('.tabs [data-t=works]'); if (tw) tw.textContent = '🎬 ' + (c.type === 'elect' ? '후보' : c.type === 'survey' ? '보기' : '작품');
  var b = $('openTg');
  b.className = 'open-tg ' + (c.open ? 'on' : 'off');
  b.innerHTML = c.open ? '🟢 투표 중 <small>' + (c.closeAt ? '⏰ ' + goText(c.closeAt) + ' 자동 마감' : '눌러서 닫기') + '</small>' : c.ended ? '⏰ 마감됨 <small>개표 준비 중</small>' : '🔒 닫힘 <small>눌러서 열기</small>';
  // 👀 미리 보기 공개: 닫혀 있을 때만 쓸 수 있다(열면 저절로 꺼짐)
  var pb = $('pvTg'); if (!pb) return;
  pb.hidden = !!c.open;
  pb.className = 'pv-tg ' + (c.preview ? 'on' : 'off');
  pb.innerHTML = c.preview ? '👀 미리 보기 공개 중 <small>눌러서 끄기</small>' : '👀 미리 보기 <small>투표 없이 작품만 공개</small>';
}
async function togglePreview() {
  var c = C(), v = !c.preview;
  if (c.open) return toast('투표가 열려 있을 때는 미리 보기를 따로 켤 필요가 없어요.');
  if (v && isArch()) return toast('보관한 투표예요. [↩ 보관 풀기]를 먼저 눌러 주세요.');
  if (v && !Object.keys(A.d.works || {}).length) return toast(c.T.opt + '을(를) 먼저 넣어 주세요.');
  if (v && !await AK.confirm('후보·작품을 학생들에게 미리 보여 줄까요?\n투표는 할 수 없고, 보기만 해요. (반·모둠 이름은 안 보여요)')) return;
  FB.update('config', { preview: v, at: FB.now() }).then(function () { toast(v ? '미리 보기를 공개했어요. 학생 화면에서 볼 수 있어요.' : '미리 보기를 껐어요.'); }, function (e) { toast(/permission/i.test(String(e && e.message)) ? '보안 규칙을 새로 게시해 주세요(⚙️ 설정 → 규칙 복사).' : '저장하지 못했어요.', 5000); });
}
async function toggleOpen() {
  var c = C(), raw = A.d.config || {}, o = !c.open;
  if (c.ended) {   // ⏰ 자동 마감 시각이 지났는데 아직 개표 전
    if (!await AK.confirm('⏰ 자동 마감 시각이 지나 투표가 닫혔어요.\n자동 개표 예약을 끄고 투표를 다시 열까요?')) return;
    return FB.update('config', { open: true, closeAt: null, auto: null, at: FB.now() }).then(function () { toast('투표를 다시 열었어요(자동 마감 예약은 꺼졌어요).'); });
  }
  if (o && isArch()) {
    if (!await AK.confirm('보관한 투표예요. 보관을 풀고 다시 열까요?')) return;
    FB.update('plist/' + A.pid, { ar: null }).catch(function () {});
  }
  if (o) {
    var n = Object.keys(A.d.works || {}).length;
    if (n < Math.max(2, c.pick)) return toast(c.T.opt + '을(를) ' + Math.max(2, c.pick) + '개 이상 넣어야 열 수 있어요.');
    if (c.secs.length) {
      var ws = A.d.works || {}, empty = c.secs.filter(function (nm, j) { return !Object.keys(ws).some(function (id) { return secOf(ws[id]) === j + 1; }); });
      var none = Object.keys(ws).filter(function (id) { var k = secOf(ws[id]); return !k || k > c.secs.length; });
      if (empty.length) return toast('후보가 없는 부문이 있어요: ' + empty.join(', ') + '\n(🎬 후보 탭에서 후보마다 부문을 골라 주세요)', 5000);
      if (none.length) return toast('부문이 정해지지 않은 후보가 ' + none.length + '명 있어요. 🎬 후보 탭에서 골라 주세요.', 5000);
    }
    if (!c.keyAt && hasHow('staff', 'tally')) toast('⚠️ 교직원 코드를 아직 안 정했어요. 교직원 투표·일괄 입력이 안 돼요(⚙️ 설정).', 5000);
  }
  if (!o && !await AK.confirm('투표를 닫을까요? 닫으면 아무도 투표할 수 없어요.')) return;
  var up = { open: o, at: FB.now() }; if (o && c.preview) up.preview = false;
  if (o && raw.closeAt && raw.closeAt <= FB.now()) { up.closeAt = null; up.auto = null; }   // 지난 마감 시각이 남아 있으면 새로 열 때 지움(규칙이 표를 막지 않게)
  if (!o && raw.auto) toast('⏰ 자동 개표 예약은 그대로예요. ' + goText(raw.closeAt) + '에 개표방송이 시작돼요(그만두려면 📊 결과 탭에서 예약 취소).', 5000);   // 투표를 열면 미리 보기는 끔(닫은 뒤 다시 미리 보기로 돌아가지 않게)
  FB.update('config', up).then(function () { toast(o ? '투표를 열었어요!' : '투표를 닫았어요.'); });
}
function hasHow() { var hs = [].slice.call(arguments), g = A.d.groups || {}; return Object.keys(g).some(function (k) { return hs.indexOf(g[k].how) >= 0; }); }
function onData(k) {
  if (!$('tab') || !A.pid || !A.d.config) return;
  if (k === 'config') { drawHead(); autoTick(); }
  // 입력 중인 화면(작품 폼·설정)은 통째로 다시 그리지 않는다
  if (A.tab === 'result' || A.tab === 'log') drawTab();
  else if (A.tab === 'works' && k === 'works') drawWorkList();
}
function drawTab() {
  main().querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === A.tab); });
  ({ result: tabResult, works: tabWorks, log: tabLog, set: tabSet, addr: tabAddr })[A.tab]();
}
function anyVotes() { return Object.keys(A.d.voted || {}).length || Object.keys(A.d.svoted || {}).length || Object.keys(A.d.tallied || {}).length || Object.keys(A.d.anon || {}).length; }

/* ───────── 점수 계산 입력 만들기 ───────── */
/** 반 → 그 반이 들어 있는 투표 대상의 가중치, 교직원 → 교직원 대상의 가중치 */
function weights() {
  var g = A.d.groups || {}, byCls = {}, staffW = 1;
  Object.keys(g).forEach(function (k) {
    var w = Number(g[k].w); if (!(w >= 0)) w = 1;
    if (g[k].how === 'staff') staffW = w;
    Object.keys(g[k].cls || {}).forEach(function (c) { byCls[c] = w; });
  });
  return { byCls: byCls, staff: staffW };
}
function compute() {
  var c = C(), W = weights(), ballots = [], tallies = [];
  function wc(cl) { return W.byCls[cl] == null ? 1 : W.byCls[cl]; }
  var votes = A.d.votes || {};
  Object.keys(votes).forEach(function (cl) { Object.keys(votes[cl] || {}).forEach(function (n) { var v = votes[cl][n]; ballots.push({ cls: cl, w: wc(cl), picks: picksOf(v), at: v.at }); }); });
  var an = A.d.anon || {};
  Object.keys(an).forEach(function (k) { var v = an[k]; ballots.push({ cls: v.c || '', w: v.s ? W.staff : wc(v.c), picks: picksOf(v), at: v.at }); });
  var sv = A.d.svotes || {}, st = A.d.staff || {};
  Object.keys(sv).forEach(function (s) { ballots.push({ cls: (st[s] && st[s].cls) || '', w: W.staff, picks: picksOf(sv[s]), at: sv[s].at }); });
  var tl = A.d.tallies || {};
  Object.keys(tl).forEach(function (cl) { tallies.push({ cls: cl, w: wc(cl), counts: tl[cl].counts || {}, at: tl[cl].at }); });
  return calcScores(A.d.works || {}, ballots, tallies, { pick: c.pick, pts: c.pts, self: c.self, tol: c.tol, useW: c.useW, secs: c.secs.length });
}
function fmt(n) { return Math.round(n * 100) / 100; }
function pct(x) { return Math.round(x * 1000) / 10 + '%'; }
function scoreName() {
  var c = C(), parts = [];
  if (c.type === 'rank') parts.push('순위 점수');
  if (c.useW) parts.push('가중치');
  if (c.self) parts.push('몰표 보정');
  return parts.length ? '설정 점수 (' + parts.join('·') + ')' : '설정 점수 (= 단순 득표)';
}

/* ───────── 📊 결과 ───────── */
function tabResult() {
  // 표가 들어올 때마다 이 화면을 다시 그린다 → 공개 칸에서 고르던 값이 처음으로 돌아가지 않게 적어 두었다가 되돌림
  var keepV = {}, keepC = {};
  ['pMode', 'pTheme', 'pDur', 'pTop', 'pAt', 'acAt', 'pSec'].forEach(function (id) { if ($(id)) keepV[id] = $(id).value; });
  ['pScore', 'pCls'].forEach(function (id) { if ($(id)) keepC[id] = $(id).checked; });
  var c = C(), R = compute(), cls = A.d.classes || {}, works = A.d.works || {}, groups = A.d.groups || {};
  // 참여 현황: 투표 대상 순서대로
  var gk = Object.keys(groups).sort(function (a, b) { return (groups[a].o || 0) - (groups[b].o || 0); });
  var part = gk.map(function (g) {
    var x = groups[g];
    if (x.how === 'staff') {
      var sN = Object.keys(A.d.staff || {}).length, sV = Object.keys(A.d.svoted || {}).length;
      return '<div class="pgroup"><b>' + esc(x.ico || '') + ' ' + esc(x.name) + '</b><div class="parts"><div class="pt"><b>직책</b><span>' + sV + '/' + sN + '</span><i class="pbar"><i style="width:' + (sN ? Math.min(100, sV / sN * 100) : 0) + '%"></i></i></div></div></div>';
    }
    return '<div class="pgroup"><b>' + esc(x.ico || '') + ' ' + esc(x.name) + '</b><div class="parts">' + Object.keys(x.cls || {}).filter(function (k) { return cls[k]; }).sort(clsSort).map(function (k) {
      if (x.how === 'tally') { var t = (A.d.tallied || {})[k]; return '<div class="pt"><b>' + esc(k) + '</b><span class="pill ' + (t ? 'ok' : 'no') + '">' + (t ? '입력 완료' : '아직') + '</span></div>'; }
      var v = Object.keys((A.d.voted || {})[k] || {}).length, n = cls[k].n;
      return '<div class="pt"><b>' + esc(k) + '</b><span>' + v + '/' + n + '</span><i class="pbar"><i style="width:' + Math.min(100, n ? v / n * 100 : 0) + '%"></i></i></div>';
    }).join('') + '</div></div>';
  }).join('');

  function rankTable(list, label) {
    if (!list.length) return '<p class="muted">아직 ' + esc(c.T.opt) + '이(가) 없어요.</p>';
    // 부문 선거: 부문마다 비율(그 부문 합계 기준)과 부문 이름 줄
    var tot = {}; list.forEach(function (r) { tot[r.sec] = (tot[r.sec] || 0) + r.score; });
    var lastSec = -1, ns = c.secs.length;
    return '<table class="tb"><thead><tr><th>순위</th><th>' + esc(c.T.opt) + '</th><th>반·모둠</th><th class="num">' + label + '</th><th class="num">비율</th></tr></thead><tbody>' +
      list.map(function (r) {
        var w = works[r.id] || {}, top = r.rank === 1 && r.score > 0;
        var sh = '';
        if (ns && r.sec !== lastSec) { lastSec = r.sec; sh = '<tr class="sec-row"><td colspan="5">🗳️ ' + esc(c.secs[r.sec - 1] || '부문 없음') + '</td></tr>'; }
        return sh + '<tr class="' + (top ? 'win' : '') + '"><td>' + (top ? '🏆 ' : '') + r.rank + '</td><td><b>' + esc(optLabel(c.type, r.no)) + '</b> ' + esc(r.title) + '</td><td>' + (r.cls ? esc(clsName(r.cls)) : '-') + (w.team ? ' · ' + esc(w.team) : '') + '</td>' +
          '<td class="num"><b>' + fmt(r.score) + '</b></td><td class="num muted">' + (tot[r.sec] ? pct(r.score / tot[r.sec]) : '-') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function winName(win) {
    if (!win.works.length) return '-';
    if (win.classes.length && c.type !== 'elect' && c.type !== 'survey') return win.classes.map(clsName).join(', ');
    if (c.secs.length) return win.works.map(function (r) { return (c.secs[r.sec - 1] || '') + ': ' + optLabel(c.type, r.no) + ' ' + r.title; }).join(' / ');
    return win.works.map(function (r) { return optLabel(c.type, r.no) + ' ' + r.title; }).join(', ');
  }
  var rw = winName(R.rawWin), sw = winName(R.scoreWin), same = rw === sw;
  var showCls = c.self && Object.keys(works).some(function (id) { return works[id].cls; });
  var ct = showCls ? Object.keys(R.cls).filter(function (k) { return R.cls[k].works > 0 || R.cls[k].own > 0; }).sort(clsSort).map(function (k) {
    var x = R.cls[k], cut = x.w < 1;
    return '<tr class="' + (cut ? 'cut' : '') + '"><td>' + esc(clsName(k)) + '</td><td class="num">' + x.works + '</td><td class="num">' + fmt(x.total) + '</td><td class="num">' + fmt(x.own) + '</td>' +
      '<td class="num">' + pct(x.r) + '</td><td class="num">' + pct(x.allow) + '</td><td class="num"><b>' + fmt(x.w) + '</b>' + (cut ? ' ⬇' : '') + '</td></tr>';
  }).join('') : '';

  var pub = A.d.public && A.d.public.result;
  $('tab').innerHTML =
    '<div class="card"><h2>참여 현황 <small class="muted">총 ' + R.totalVotes + '표</small></h2>' + (part || '<p class="muted">투표 대상이 없어요(⚙️ 설정).</p>') + '</div>' +
    '<div class="card"><h2>1위' + (c.type === 'elect' ? ' (당선)' : '') + '</h2><div class="wins">' +
      '<div class="wbox"><small>단순 득표</small><b>' + esc(rw) + '</b></div>' +
      '<div class="wbox adj"><small>' + esc(scoreName()) + '</small><b>' + esc(sw) + '</b></div></div>' +
      (R.totalVotes ? '<p class="hint">' + (same ? '✅ 두 기준의 1위가 같아요.' : '⚠️ 두 기준의 1위가 달라요. 아래를 보고 공개할 기준을 골라 주세요.') + ' 같은 점수면 공동 1위예요.</p>' : '') + '</div>' +
    '<div class="two">' +
      '<div class="card"><h2>단순 득표 순위 <small class="muted">1번 고름 = 1표</small></h2>' + rankTable(R.raw, '표') + '</div>' +
      '<div class="card"><h2>' + esc(scoreName()) + '</h2>' + rankTable(R.score, '점수') + '</div>' +
    '</div>' +
    (showCls ? '<div class="card"><h2>반별 몰표 보정 표 <small class="muted">허용 ' + c.tol + '배</small></h2>' +
      '<p class="hint">허용선 = 허용 배수 × (그 반 작품 수 ÷ 전체 작품 수). 자기 반에 준 점수 비율이 허용선을 넘으면 자기 반 1점 가치 = 허용선 ÷ 비율. 다른 반에 준 표는 깎이지 않아요.</p>' +
      (ct ? '<div class="scroll"><table class="tb"><thead><tr><th>반</th><th class="num">작품 수</th><th class="num">이 반이 준 점수</th><th class="num">자기 반에</th><th class="num">자기 반 비율</th><th class="num">허용선</th><th class="num">1점 가치</th></tr></thead><tbody>' + ct + '</tbody></table></div>' : '<p class="muted">아직 표가 없어요.</p>') + '</div>' : '') +
    '<div class="card"><h2>📺 개표방송으로 결과 공개</h2>' +
      '<p class="hint">공개하면 <b>결과 페이지(result.html)</b>에서 표가 들어온 시간 순서대로 개표방송처럼 다시 보여 줘요. 투표를 닫고 공개하는 것을 추천해요.</p>' +
      '<div class="row pubrow">' +
        (c.secs.length ? '<label>부문 <select id="pSec">' + secOptions(1) + '</select></label>' : '') +
        '<label>기준 <select id="pMode"><option value="score">' + esc(scoreName()) + '</option><option value="raw">단순 득표</option></select></label>' +
        '<label>연출 <select id="pTheme"><option value="run3d">🏃 3D 달리기</option><option value="swim3d">🏊 3D 수영</option><option value="car3d">🏎️ 3D 자동차</option><option value="bar">📺 방송 막대</option><option value="run">🏃 2D 달리기</option></select></label>' +
        '<label>개표 시간 <select id="pDur"><option value="30">30초</option><option value="60" selected>1분</option><option value="90">1분 30초</option><option value="120">2분</option></select></label>' +
        '<label>마지막 순위표 <select id="pTop"><option value="3">3위까지</option><option value="5">5위까지</option><option value="0">전체</option></select></label>' +
        '<label class="ck"><input type="checkbox" id="pScore" checked> 점수 보이기</label>' +
        '<label class="ck"><input type="checkbox" id="pCls"' + (c.type === 'pick' || c.type === 'rank' ? ' checked' : '') + '> 반 이름 보이기</label>' +
        '<label>⏰ 함께 시작 <input type="time" id="pAt"></label></div>' +
      '<p class="hint">⏰ <b>함께 시작</b>: 시각을 정하면 결과 페이지 링크를 연 <b>모든 교실이 그 시각에 같이</b> 시작해요(연출·개표 시간은 여기서 고른 대로, 멈춤 단추 없음). 비워 두면 교실마다 [개표 시작]을 눌러요.</p>' +
      '<p class="hint">결과 화면에서도 연출과 개표 시간을 바꿀 수 있어요.' + (c.secs.length ? ' <b>부문 선거는 부문마다 하나씩 공개해요</b>(예: 차기 6학년 공개 → 개표방송 → 차기 5학년 공개 → 개표방송).' : '') + '</p>' +
      '<div class="row" style="margin-top:12px"><button class="btn yellow" id="pGo">📢 결과 공개하기</button>' +
      (pub ? '<button class="btn danger" id="pOff">공개 내리기</button><a class="btn ghost" target="_blank" href="' + esc(pageURL('result.html', { p: A.pid })) + '">결과 페이지 열기 ↗</a>' : '') +
      '<button class="btn ghost" id="csv">📥 CSV 내려받기</button><a class="btn ghost" target="_blank" href="' + esc(pageURL('result.html', { demo: '1' })) + '">🧪 샘플로 개표방송 미리보기 ↗</a>' +
      '<button class="btn ghost" id="goDemo">⏰ 샘플로 함께 시작 시험 ↗</button></div>' + autoHtml(c) +
      (pub ? '<p class="hint">지금 공개 중: ' + (pub.mode === 'raw' ? '단순 득표' : '설정 점수') + ' 기준 · ' + new Date(pub.at).toLocaleString('ko-KR') + '</p>' +
        '<div class="row go-row"><b>' + (pub.go ? '⏰ ' + goText(pub.go) + ' 함께 시작' + (pub.go < FB.now() ? ' (지났어요)' : '') : '⏰ 함께 시작 안 함 — 교실마다 시작') + '</b>' +
        '<button class="btn ghost sm" id="goSet">⏰ 위 시각으로 바꾸기</button>' + (pub.go ? '<button class="btn ghost sm" id="goOff">함께 시작 끄기</button>' : '') + '</div>' : '') + '</div>';
  if (pub) { $('pTheme').value = ({ '3d': 'run3d', swim: 'swim3d', car: 'car3d' })[pub.theme] || pub.theme || 'run3d'; $('pDur').value = String(pub.dur || 60); }
  if (pub && pub.go) { var gd = new Date(pub.go); $('pAt').value = pad2(gd.getHours()) + ':' + pad2(gd.getMinutes()); }
  Object.keys(keepV).forEach(function (id) { if ($(id)) $(id).value = keepV[id]; });
  Object.keys(keepC).forEach(function (id) { if ($(id)) $(id).checked = keepC[id]; });
  if ($('goSet')) $('goSet').onclick = function () {
    var go = goFrom(); if (go === false) return;
    if (!go) return toast('⏰ 함께 시작 칸에 시각을 먼저 넣어 주세요.');
    var full = fullPub(); full.go = go;
    pubWrite(full).then(function () { toast('⏰ ' + goText(go) + '에 모든 결과 화면이 함께 시작해요.', 4000); }, function (e) { toast(failText('바꾸지 못했어요', e), 5000); });
  };
  // ⏰ 샘플 함께 시작 시험: 함께 시작 칸에 시각이 있으면 그 시각(at=HHMM — 이 주소를 다른 교실에도 보내 맞는지 볼 수 있음), 없으면 30초 뒤
  $('goDemo').onclick = function () {
    var v = $('pAt').value, q = { demo: 'pick' };
    if (v) q.at = v.replace(':', ''); else q.go = '30';
    window.open(pageURL('result.html', q), '_blank');
  };
  if ($('goOff')) $('goOff').onclick = function () {
    var full = fullPub(); delete full.go;
    pubWrite(full).then(function () { $('pAt').value = ''; toast('함께 시작을 껐어요. 교실마다 [개표 시작]을 눌러요.'); }, function (e) { toast(failText('끄지 못했어요', e), 5000); });
  };

  $('pGo').onclick = function () { publish(R); };
  autoBind();
  if ($('pOff')) $('pOff').onclick = async function () { if (await AK.confirm('결과 공개를 내릴까요?')) FB.update('', { 'public/result': null, sealed: null }).then(function () { FB.remove('plist/' + A.pid + '/pub').catch(function () {}); toast('공개를 내렸어요.'); }); };
  $('csv').onclick = function () { downloadCSV(R); };
}
/* ───────── 🔒 함께 시작 잠금 (2026-12-14) ─────────
   예전엔 함께 시작이어도 순위·표(ev·rows·winners·winWorks)를 public/result 에 다 넣어서,
   결과 링크를 연 화면이 시각 전에 이미 1위를 들고 있었다(시각·기기 시계를 바꾸거나 개발자 도구로 보면 미리 보임).
   이제 함께 시작이면 그 네 가지를 polls/{pid}/sealed 에 따로 두고, 보안 규칙이 서버 시각(now)으로
   '정한 시각 3초 전'부터만 읽게 한다. public/result 에는 seal:1 표시만 남는다. 관리자는 언제나 읽음. */
var SEAL_KEYS = ['ev', 'rows', 'winners', 'winWorks'];
/** 공개 결과(전부) → go 가 있으면 public/result + sealed 로 나눠 한 번에 저장, 없으면 통째로 public/result */
function pubWrite(full) {
  var pub = {}, seal = null;
  Object.keys(full).forEach(function (k) { if (k !== 'seal' && full[k] !== undefined && full[k] !== null) pub[k] = full[k]; });
  if (pub.go) {
    seal = {};
    SEAL_KEYS.forEach(function (k) { if (pub[k] !== undefined) { seal[k] = pub[k]; delete pub[k]; } });
    pub.seal = 1;
  }
  // 두 곳을 한 번에(중간 상태가 안 생기게). 그 뒤 목록의 pub(공개 도장)을 새로 찍는다 —
  // 결과 화면은 실시간 연결 대신 이 작은 목록만 몇 초마다 물어보다가, 도장이 바뀌면 결과를 다시 받는다(접속 아끼기)
  return FB.update('', { 'public/result': pub, sealed: seal }).then(function () {
    return FB.update('plist/' + A.pid, { pub: FB.now() }).catch(function () {});
  });
}
/** 지금 공개 중인 결과를 잠금 풀린 모양(전부)으로 다시 합친다 — 함께 시작 시각을 바꾸거나 끌 때 */
function fullPub() {
  var p = JSON.parse(JSON.stringify((A.d.public && A.d.public.result) || {})), s = A.d.sealed || {};
  SEAL_KEYS.forEach(function (k) { if (s[k] !== undefined) p[k] = s[k]; });
  delete p.seal; return p;
}
function failText(head, e) { return /permission/i.test(String(e && (e.code || e.message))) ? head + ': 보안 규칙을 새로 게시해 주세요(⚙️ 설정 → 규칙 복사).' : head + ': ' + (e.code || e.message); }
/** 결과 공개: 결과 페이지는 투표 원본을 읽지 못하므로, 필요한 것(작품·시간순 사건·마지막 순위)만 사진처럼 저장 */
/** ⏰ 함께 시작 칸 → 오늘 그 시각(서버 시각 ms). 비었으면 0, 이미 지났으면 false(안내) */
function goFrom() {
  var v = $('pAt') && $('pAt').value; if (!v) return 0;
  var m = v.split(':'), d = new Date(FB.now()); d.setHours(Number(m[0]), Number(m[1]), 0, 0);
  if (d.getTime() < FB.now() + 15000) { toast('⏰ 함께 시작 시각이 이미 지났거나 너무 가까워요. 조금 뒤 시각으로 정해 주세요.', 4500); return false; }
  return d.getTime();
}
function goText(ms) { var d = new Date(ms); return (d.getHours() < 12 ? '오전 ' : '오후 ') + ((d.getHours() + 11) % 12 + 1) + ':' + pad2(d.getMinutes()); }
/** 결과 공개(화면의 선택으로) */
async function publish(R) {
  var c = C();
  if (!R.totalVotes) return toast('아직 표가 없어요.');
  var go = goFrom(); if (go === false) return;
  if (c.open && !await AK.confirm('투표가 아직 열려 있어요. 그래도 지금까지의 결과로 공개할까요?')) return;
  publishWith(R, pubOpts(go)).then(function (data) { toast(data.go ? '결과를 공개했어요! ' + goText(data.go) + '에 결과 링크를 연 모든 화면이 함께 시작해요.' : '결과를 공개했어요! 결과 페이지에서 [개표 시작]을 눌러 주세요.', 5000); },
    function (e) { toast(failText('공개하지 못했어요', e), 6000); });
}
/** 공개 칸에서 지금 고른 것 → 공개 설정 (⏰ 자동 개표 예약도 이것을 저장해 둔다) */
function pubOpts(go) {
  return { mode: $('pMode').value, top: Number($('pTop').value), cls: $('pCls').checked, score: $('pScore').checked, theme: $('pTheme').value, dur: Number($('pDur').value), sec: $('pSec') ? Number($('pSec').value) : 0, go: go || 0 };
}
/** 결과 공개: 결과 페이지는 투표 원본을 읽지 못하므로, 필요한 것(작품·시간순 사건·마지막 순위)만 사진처럼 저장 → 저장한 data 를 돌려줌 */
function publishWith(R, o) {
  var c = C(), mode = o.mode === 'raw' ? 'raw' : 'score', top = Number(o.top) || 0, list = mode === 'raw' ? R.raw : R.score, win = mode === 'raw' ? R.rawWin : R.scoreWin;
  var works = A.d.works || {}, showCls = !!o.cls, opts = {};
  // 부문 선거: 고른 부문의 후보·표만 공개(결과 페이지는 한 번에 한 부문)
  var sec = Number(o.sec) || 0, secNm = sec ? c.secs[sec - 1] : '';
  if (sec) {
    list = list.filter(function (r) { return r.sec === sec; });
    win = { works: win.works.filter(function (r) { return r.sec === sec; }), classes: [] };
  }
  Object.keys(works).forEach(function (id) {
    if (sec && secOf(works[id]) !== sec) return;
    var w = works[id], x = { no: w.no, title: w.title };
    if (showCls && w.cls) x.cls = w.cls;
    if (w.yt) x.yt = w.yt; else if (w.img) x.img = w.img;
    opts[id] = x;
  });
  // 사건: [처음 표부터 지난 시간(초, 소수 1자리), 작품ID, 그 기준의 값]
  var evs = sec ? R.events.filter(function (e) { return opts[e[1]]; }) : R.events;
  var t0 = evs.length ? evs[0][0] : 0;
  // 일괄 입력(거수)은 반 단위 '투표함'으로 한꺼번에 열리므로 반 이름을 붙인다(개인 표에는 붙이지 않음 — 비밀 보장)
  var ev = evs.map(function (e) { var x = [Math.round((e[0] - t0) / 100) / 10, e[1], mode === 'raw' ? e[2] : e[3]]; if (e[5]) x.push(e[4]); return x; });
  var rows = list.filter(function (r) { return !top || r.rank <= top; }).map(function (r) { var x = { id: r.id, no: r.no, title: r.title, score: fmt(r.score), rank: r.rank }; if (showCls && r.cls) x.cls = r.cls; return x; });
  var data = {
    title: c.title + (secNm ? ' · ' + secNm : ''), type: c.type, mode: mode, showScore: o.score !== false, showCls: showCls,
    prize: c.prize || '', question: c.type === 'survey' ? c.question : '',
    theme: o.theme || 'run3d', dur: Number(o.dur) || 60,
    opts: opts, ev: ev, rows: rows, winners: showCls ? win.classes : [], winWorks: win.works.map(function (r) { return r.id; }),
    unit: mode === 'raw' || (c.type !== 'rank' && !c.useW && !c.self) ? '표' : '점',
    go: o.go || null,
    total: sec ? R.rows.filter(function (r) { return r.sec === sec; }).reduce(function (a, r) { return a + r.raw; }, 0) : R.totalVotes, t0: t0, at: FB.now()
  };
  if (!data.go) delete data.go;   // Firebase 는 null 필드를 안 받는 곳이 있어 아예 뺌
  return pubWrite(data).then(function () { return data; });
}
/* ───────── ⏰ 자동 마감·개표 (2026-12-16) ─────────
   선생님이 바빠서 [투표 닫기]·[결과 공개]를 누를 틈이 없을 때: 정한 시각(config.closeAt)이 되면
   ① 보안 규칙이 서버 시각으로 새 표를 거절하고(누가 화면을 켜 두지 않아도) 학생 화면은 '닫힘'
   ② 이 관리 화면이 열려 있는 기기가 3초 뒤 투표를 닫고, 예약할 때 고른 설정(config.auto)으로 결과를 공개 — 30초 뒤 모든 결과 화면이 함께 개표
   결과 계산에는 투표 원본이 필요하고 원본은 관리자만 읽을 수 있어서, ②는 관리 화면이 켜져 있어야 한다(꺼져 있으면 다음에 열 때 바로). */
var AUTO_LEAD = 30000;   // 마감 → 개표 시작까지(결과 링크를 연 화면들이 받아 둘 시간)
function autoTick() {
  var raw = A.d.config || {}; if (!raw.closeAt || !raw.auto || A.autoBusy || !A.pid) return;
  if (FB.now() < raw.closeAt + 3000) return;   // 마감 직전에 보낸 표가 들어올 틈
  A.autoBusy = true; var pid = A.pid, o = {};
  try { o = JSON.parse(raw.auto) || {}; } catch (e) { o = {}; }
  // 먼저 예약(auto)을 지워서 다른 관리 화면이 또 공개하지 않게 한다
  FB.update('config', { open: false, auto: null, at: FB.now() }).then(function () {
    if (A.pid !== pid) { A.autoBusy = false; return; }
    var R = compute();
    if (!R.totalVotes) { A.autoBusy = false; toast('⏰ 자동 마감했어요. 표가 하나도 없어서 결과는 공개하지 않았어요.', 6000); return; }
    o.go = Math.max(raw.closeAt + AUTO_LEAD, FB.now() + 20000);
    return publishWith(R, o).then(function (data) { A.autoBusy = false; toast('⏰ 투표를 마감하고 결과를 공개했어요. ' + goText(data.go) + '에 모든 결과 화면이 함께 개표를 시작해요.', 7000); });
  }).catch(function (e) { A.autoBusy = false; toast(failText('⏰ 자동 개표를 하지 못했어요', e), 6000); });
}
function autoHtml(c) {
  var raw = A.d.config || {};
  if (c.secs.length) return '<div class="auto-box"><b>⏰ 자동 마감·개표</b> <span class="muted">부문 선거는 부문마다 공개해야 해서 자동 개표를 쓸 수 없어요.</span></div>';
  if (raw.closeAt && raw.auto) {
    var o = {}; try { o = JSON.parse(raw.auto) || {}; } catch (e) {}
    var past = raw.closeAt <= FB.now();
    return '<div class="auto-box on"><b>⏰ ' + goText(raw.closeAt) + ' 자동 마감 → ' + goText(raw.closeAt + AUTO_LEAD) + ' 개표 시작</b>' +
      '<p class="hint">' + (past ? '마감 시각이 지났어요. 이 화면이 곧 결과를 공개해요.' : '그 시각이 되면 투표가 저절로 닫히고(그 뒤 표는 받지 않아요), 마감까지 들어온 표로 결과를 공개해요. 결과 링크를 연 모든 교실이 같이 시작해요.') +
      '</p><p class="hint"><b>예약할 때 고른 설정</b>(아래 고르는 칸을 바꿔도 예약은 그대로 — 바꾸려면 예약 취소 뒤 다시): ' + (o.mode === 'raw' ? '단순 득표' : '설정 점수') + ' · 연출 ' + esc(o.theme || '') + ' · 개표 ' + (o.dur || 60) + '초 · 순위표 <b>' + (Number(o.top) ? o.top + '위까지' : '전체') + '</b> · 점수 ' + (o.score ? '보임' : '숨김') + ' · 반 이름 ' + (o.cls ? '보임' : '숨김') + '</p>' +
      '<p class="hint warn">⚠️ <b>이 관리 화면을(이 투표를 고른 채로) 그 시각에 켜 두세요</b> — 교실 컴퓨터 탭 하나면 돼요. 꺼져 있으면 투표는 닫히지만 결과는 다음에 이 화면을 열 때 공개돼요.</p>' +
      '<div class="row"><button class="btn ghost sm" id="acOff">예약 취소</button></div></div>';
  }
  return '<div class="auto-box"><b>⏰ 자동 마감·개표</b> <label>마감 시각 <input type="time" id="acAt"></label> <button class="btn sm" id="acSet">예약하기</button>' +
    '<p class="hint">바쁠 때: 정한 시각에 투표가 저절로 닫히고, 위에서 고른 기준·연출·개표 시간으로 ' + (AUTO_LEAD / 1000) + '초 뒤 모든 결과 화면이 함께 개표를 시작해요. (관리 화면을 켜 두어야 해요)</p></div>';
}
function autoBind() {
  if ($('acSet')) $('acSet').onclick = function () {
    var c = C(), v = $('acAt').value; if (!v) return toast('마감 시각을 넣어 주세요.');
    if (!c.open) return toast('투표를 먼저 열어 주세요. 자동 마감은 열려 있는 투표를 닫아요.');
    var m = v.split(':'), d = new Date(FB.now()); d.setHours(Number(m[0]), Number(m[1]), 0, 0);
    if (d.getTime() < FB.now() + 60000) return toast('마감 시각은 지금보다 1분 이상 뒤로 정해 주세요(오늘 시각).');
    var o = pubOpts(0); delete o.go; delete o.sec;
    FB.update('config', { closeAt: d.getTime(), auto: JSON.stringify(o), at: FB.now() }).then(function () { toast('⏰ ' + goText(d.getTime()) + '에 투표가 저절로 닫히고 개표방송이 시작돼요. 이 화면을 켜 두세요.', 6000); },
      function (e) { toast(failText('예약하지 못했어요', e), 6000); });
  };
  if ($('acOff')) $('acOff').onclick = async function () {
    if (!await AK.confirm('자동 마감·개표 예약을 취소할까요? (투표는 열린 그대로예요)')) return;
    var raw = A.d.config || {}, up = { closeAt: null, auto: null, at: FB.now() };
    if (raw.closeAt && raw.closeAt <= FB.now() && raw.open) up.open = true;
    FB.update('config', up).then(function () { toast('예약을 취소했어요.'); });
  };
}
function downloadCSV(R) {
  var c = C(), works = A.d.works || {};
  var head = (c.secs.length ? ['부문'] : []).concat(['번호', '제목', '반', '모둠', '단순득표', '자기반표', '다른표', '설정점수', '단순순위', '설정순위']);
  var rr = {}, sr = {}; R.raw.forEach(function (r) { rr[r.id] = r.rank; }); R.score.forEach(function (r) { sr[r.id] = r.rank; });
  var lines = [head].concat(R.rows.slice().sort(function (a, b) { return a.sec - b.sec || a.no - b.no; }).map(function (r) {
    return (c.secs.length ? [c.secs[r.sec - 1] || ''] : []).concat([optLabel(c.type, r.no), r.title, r.cls ? clsName(r.cls) : '', (works[r.id] || {}).team || '', r.raw, r.own, r.other, r.score, rr[r.id], sr[r.id]]);
  }));
  var csv = '﻿' + lines.map(function (l) { return l.map(function (x) { x = String(x == null ? '' : x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'vote-result.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/* ───────── 🎬 후보·작품 ─────────
   위: 🔗 링크 한꺼번에 붙여 넣기 → [읽어오기] → 썸네일 카드마다 반·모둠·제목을 채워 [모두 저장]
       (붙여 넣은 목록은 이 기기에 임시 저장 → 새로고침해도 남음. 저장하면 비움)
   가운데: 하나씩 추가(유튜브·그림·설명 모두 선택) / 아래: 등록된 목록 */
function clsOptions(sel, none) {
  return (none ? '<option value="">' + none + '</option>' : '') +
    Object.keys(A.d.classes || {}).sort(clsSort).map(function (c) { return '<option value="' + c + '"' + (c === sel ? ' selected' : '') + '>' + esc(clsName(c)) + '</option>'; }).join('');
}
function needCls() { return C().self; }   // 몰표 보정을 쓰면 반이 꼭 있어야 함
/** 다음 번호(부문 선거는 부문마다 기호 1번부터) */
function nextNo(sec) { var m = 0; Object.keys(A.d.works || {}).forEach(function (id) { if (!sec || secOf(A.d.works[id]) === sec) m = Math.max(m, A.d.works[id].no || 0); }); return m + 1; }
/** 부문 고르기 칸(부문 선거일 때만) */
function secOptions(sel) { return C().secs.map(function (nm, j) { return '<option value="' + (j + 1) + '"' + (Number(sel) === j + 1 ? ' selected' : '') + '>' + esc(nm) + '</option>'; }).join(''); }
function secLabel(w) { var nm = C().secs[secOf(w) - 1]; return C().secs.length ? (nm || '부문 없음') : ''; }
function newId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function noTaken(no, exceptId, sec) { var w = A.d.works || {}; return Object.keys(w).some(function (id) { return id !== exceptId && w[id].no === no && (!sec || secOf(w[id]) === sec); }); }
function ytTaken(yt, exceptId) { var w = A.d.works || {}; return !!yt && Object.keys(w).some(function (id) { return id !== exceptId && w[id].yt === yt; }); }
async function lateWarn() { return !anyVotes() || await AK.confirm('이미 투표가 시작됐어요. 지금 추가하면 먼저 투표한 사람은 이것을 못 봤어요. 그래도 추가할까요?'); }

function tabWorks() {
  var c = C(), opt = c.T.opt;
  $('tab').innerHTML =
    '<div class="card"><h2>🔗 영상 링크 한꺼번에 넣기</h2>' +
      '<p class="hint">유튜브 링크를 한 줄에 하나씩(또는 아무렇게나 섞여 있어도) 붙여 넣고 [읽어오기]를 누르면 썸네일 카드가 생겨요. 썸네일을 눌러 영상을 보고 ' + (needCls() ? '<b>반·제목</b>' : '<b>제목</b>(반은 선택)') + '을 넣은 뒤 [모두 저장]을 눌러요. 제목은 유튜브 제목으로 미리 채워 볼게요(안 되면 비어 있어요).</p>' +
      '<textarea id="links" rows="4" placeholder="https://youtu.be/xxxxxxxxxxx&#10;https://youtube.com/shorts/xxxxxxxxxxx&#10;…"></textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn navy" id="readLinks">📥 읽어오기</button><span class="muted" id="draftInfo"></span></div>' +
      '<div id="drafts" class="drafts"></div></div>' +
    '<details class="card one"' + (c.type === 'elect' || c.type === 'survey' || c.type === 'rank' ? ' open' : '') + '><summary><b>＋ ' + esc(opt) + ' 하나씩 추가하기</b> <small class="muted">(영상 없이 이름·설명만, 그림 주소도 돼요)</small></summary>' +
      '<div class="wform" style="margin-top:12px">' + (c.secs.length ? '<label>부문<select id="fSec">' + secOptions(store('av_lastsec') || 1) + '</select></label>' : '') +
      '<label>번호<input id="fNo" type="number" min="1" max="999"></label>' +
      '<label class="grow">' + (c.type === 'elect' ? '후보 이름' : c.type === 'survey' ? '보기 (예: 찬성)' : '제목') + '<input id="fTitle" maxlength="40"></label>' +
      '<label>반<select id="fCls">' + clsOptions(store('av_lastcls') || '', needCls() ? '' : '반 없음') + '</select></label>' +
      '<label>모둠 <small class="muted">(관리자만)</small><input id="fTeam" maxlength="20"></label>' +
      '<label class="full">설명 <small class="muted">(선택 · ' + (c.type === 'elect' ? '공약 등' : '한두 줄') + ', 200자)</small><textarea id="fDesc" rows="2" maxlength="200"></textarea></label>' +
      '<label class="full">유튜브 링크 <small class="muted">(선택)</small><input id="fYt" placeholder="https://youtu.be/…"></label>' +
      '<div class="full photo-row"><span class="plabel">사진 <small class="muted">(선택)</small></span>' +
        '<label class="btn navy pbtn">📷 사진 첨부<input id="fFile" type="file" accept="image/*" hidden></label>' +
        '<button type="button" class="btn ghost" id="fPicDel" hidden>사진 빼기</button>' +
        '<span class="muted" id="fPicInfo"></span></div>' +
      '<label class="full">또는 그림 주소 <small class="muted">(선택 · https://로 시작)</small><input id="fImg" placeholder="https://…/poster.png"></label></div>' +
      '<div class="row"><div id="fPrev" class="fprev"></div><button class="btn main" id="fAdd">＋ 추가</button></div></details>' +
    '<div class="card"><div class="row between"><h2>' + esc(opt) + ' 목록 <small class="muted" id="wCount"></small></h2><button class="btn ghost sm" id="ytList">📋 영상 링크 모아 보기</button></div><div id="wList"></div></div>';
  $('ytList').onclick = ytLinksModal;
  var fSec = function () { return $('fSec') ? Number($('fSec').value) : 0; };
  $('fNo').value = nextNo(fSec());
  if ($('fSec')) $('fSec').onchange = function () { $('fNo').value = nextNo(fSec()); };
  var fPic = '';   // 첨부한 사진(data URL) — 주소보다 먼저 씀
  function prev() {
    var id = parseYT($('fYt').value), img = fPic || $('fImg').value.trim();
    $('fPrev').innerHTML = id ? '<img src="' + ytThumb(id) + '" alt="">' : isImgVal(img) ? imgTag(img) : ($('fYt').value.trim() ? '<span class="err">링크를 알아볼 수 없어요</span>' : '');
  }
  function setPic(v) {
    fPic = v; $('fPicDel').hidden = !v;
    $('fPicInfo').textContent = v ? '첨부됨 (' + Math.round(v.length * 0.75 / 1024) + 'KB)' : '';
    prev();
  }
  $('fYt').oninput = prev; $('fImg').oninput = prev;
  bindPhoto($('fFile'), $('fPicInfo'), setPic);
  $('fPicDel').onclick = function () { setPic(''); };
  $('fAdd').onclick = async function () {
    var no = Math.floor(Number($('fNo').value)), title = $('fTitle').value.trim(), cls = $('fCls').value, team = $('fTeam').value.trim(),
      desc = $('fDesc').value.trim(), ytRaw = $('fYt').value.trim(), yt = parseYT(ytRaw), img = fPic || $('fImg').value.trim();
    if (!(no >= 1 && no <= 999)) return toast('번호를 1~999로 넣어 주세요.');
    if (!title) return toast('제목(이름)을 넣어 주세요.');
    if (needCls() && !cls) return toast('몰표 보정을 쓰고 있어서 반을 꼭 골라야 해요.');
    if (ytRaw && !yt) return toast('유튜브 링크를 확인해 주세요.');
    if (img && !isImgVal(img)) return toast('그림 주소는 https://로 시작해야 해요.');
    if (yt && fPic) return toast('영상과 사진 중 하나만 넣어 주세요. (사진 빼기 또는 링크 지우기)');
    if (noTaken(no, '', fSec())) return toast(no + '번은 이미 있어요.');
    if (ytTaken(yt)) return toast('이미 등록된 영상이에요.');
    if (!await lateWarn()) return;
    var rec = { no: no, title: title.slice(0, 40), at: FB.now() };
    if (fSec()) { rec.sec = fSec(); store('av_lastsec', fSec()); }
    if (cls) rec.cls = cls; if (team) rec.team = team; if (desc) rec.desc = desc.slice(0, 200); if (yt) rec.yt = yt; else if (img) rec.img = img;
    store('av_lastcls', cls);
    FB.set('works/' + newId(), rec).then(function () {
      toast('추가했어요!');
      ['fTitle', 'fTeam', 'fYt', 'fImg', 'fDesc'].forEach(function (k) { $(k).value = ''; });
      setPic(''); $('fFile').value = '';
      $('fPrev').innerHTML = ''; $('fNo').value = nextNo(fSec()); $('fTitle').focus();
    }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)'); });
  };
  $('readLinks').onclick = readLinks;
  A.drafts = store('av_drafts') || [];
  drawDrafts();
  drawWorkList();
}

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
function draftOk(d) { return (!needCls() || (d.cls && (A.d.classes || {})[d.cls])) && String(d.title || '').trim(); }
function drawDrafts() {
  if (!$('drafts')) return;
  var ds = A.drafts || [];
  $('draftInfo').textContent = ds.length ? '읽어온 영상 ' + ds.length + '편 · 아직 저장 안 됨' : '';
  if (!ds.length) { $('drafts').innerHTML = ''; return; }
  var start = nextNo();
  $('drafts').innerHTML = '<div class="dgrid">' + ds.map(function (d, i) {
    return '<div class="dr" data-yt="' + d.yt + '"><button class="dthumb" data-play="' + d.yt + '"><img src="' + ytThumb(d.yt) + '" alt=""><span class="dplay">▶</span><span class="dno">' + (start + i) + '번</span></button>' +
      '<div class="dfields"><select class="dCls">' + clsOptions(d.cls, needCls() ? '반 고르기' : '반 없음') + '</select>' +
      '<input class="dTeam" maxlength="20" placeholder="모둠 (선택)" value="' + esc(d.team) + '">' +
      '<input class="dTitle" maxlength="40" placeholder="제목" value="' + esc(d.title) + '">' +
      '<div class="row dbtns"><button class="btn sm ghost dUp" title="앞으로"' + (i ? '' : ' disabled') + '>▲</button><button class="btn sm ghost dDown" title="뒤로"' + (i < ds.length - 1 ? '' : ' disabled') + '>▼</button><button class="btn sm danger dDel">빼기</button></div></div></div>';
  }).join('') + '</div>' +
  '<div class="row" style="margin-top:12px"><button class="btn main big" id="saveDrafts">💾 모두 저장 (' + ds.length + '편)</button><button class="btn ghost" id="clearDrafts">목록 비우기</button>' +
  '<span class="hint">번호는 카드 순서대로 ' + start + '번부터 매겨져요. ▲▼로 순서를 바꿀 수 있어요.</span></div>';
  // 입력하면 바로 임시 저장(다시 그리지 않음 → 입력 중 커서가 튀지 않게)
  $('drafts').querySelectorAll('.dr').forEach(function (el, i) {
    var d = ds[i];
    el.querySelector('.dCls').onchange = function (e) { d.cls = e.target.value; el.classList.toggle('need', !draftOk(d)); saveDrafts(); };
    el.querySelector('.dTeam').oninput = function (e) { d.team = e.target.value; saveDrafts(); };
    el.querySelector('.dTitle').oninput = function (e) { d.title = e.target.value; el.classList.toggle('need', !draftOk(d)); saveDrafts(); };
    el.querySelector('.dUp').onclick = function () { ds.splice(i - 1, 0, ds.splice(i, 1)[0]); saveDrafts(); drawDrafts(); };
    el.querySelector('.dDown').onclick = function () { ds.splice(i + 1, 0, ds.splice(i, 1)[0]); saveDrafts(); drawDrafts(); };
    el.querySelector('.dDel').onclick = function () { ds.splice(i, 1); saveDrafts(); drawDrafts(); };
    el.querySelector('[data-play]').onclick = function () { openModal('<h3>' + (start + i) + '번 미리 보기</h3><div class="vbox"><iframe src="' + ytEmbed(d.yt, true) + '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div>', { wide: true }); };
  });
  $('saveDrafts').onclick = saveAllDrafts;
  $('clearDrafts').onclick = async function () { if (await AK.confirm('읽어온 목록을 비울까요? (저장한 것은 그대로예요)')) { A.drafts = []; saveDrafts(); drawDrafts(); } };
}
async function saveAllDrafts() {
  var ds = A.drafts || [], bad = 0;
  ds.forEach(function (d, i) {
    var ok = draftOk(d), el = $('drafts').querySelectorAll('.dr')[i];
    if (el) el.classList.toggle('need', !ok);
    if (!ok) bad++;
  });
  if (bad) return toast(bad + '편에 ' + (needCls() ? '반이나 제목' : '제목') + '이 비어 있어요. 빨간 카드를 채워 주세요.', 4000);
  if (!await lateWarn()) return;
  var up = {}, no = nextNo(), t = FB.now();
  ds.forEach(function (d, i) {
    if (ytTaken(d.yt)) return;   // 그 사이 다른 기기에서 등록됐으면 건너뜀
    var rec = { no: no++, title: d.title.trim().slice(0, 40), yt: d.yt, at: t + i };
    if (d.cls) rec.cls = d.cls;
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
/** 📋 등록된 영상 링크를 번호 순서대로 한 줄에 하나씩 (2026-12-14) — 창 안 글 칸에 보여 주고 [복사]
 *  ('번호·제목 같이'를 켜면 '1번 제목 링크'). 클립보드가 막힌 기기도 글 칸에서 직접 골라 복사할 수 있다 */
function ytLinksModal() {
  var c = C(), w = A.d.works || {};
  var ids = Object.keys(w).filter(function (id) { return w[id].yt; }).sort(function (a, b) { return secOf(w[a]) - secOf(w[b]) || w[a].no - w[b].no; });
  if (!ids.length) return toast('유튜브 링크가 있는 ' + c.T.opt + '이 없어요.');
  var text = function (full) {
    return ids.map(function (id) { var x = w[id], u = 'https://youtu.be/' + x.yt; return full ? optLabel(c.type, x.no) + ' ' + (x.title || '') + ' ' + u : u; }).join('\n');
  };
  var m = openModal('<h3>📋 영상 링크 ' + ids.length + '개</h3><label class="ck"><input type="checkbox" id="ylFull"> 번호·제목 같이</label>' +
    '<textarea id="ylTxt" rows="14" style="width:100%;font-size:13px" readonly></textarea>' +
    '<div class="row" style="margin-top:8px"><button class="btn main" id="ylCopy">📋 복사</button><span class="muted">번호 순서대로예요.</span></div>', { wide: true });
  var fill = function () { $('ylTxt').value = text($('ylFull').checked); };
  fill(); $('ylFull').onchange = fill;
  $('ylCopy').onclick = function () {
    var t = $('ylTxt'); t.select();
    (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function () { toast('복사했어요.'); }, function () {
      try { document.execCommand('copy'); toast('복사했어요.'); } catch (e) { toast('글 칸을 길게 눌러 직접 복사해 주세요.'); }
    });
  };
  return m;
}
function thumbOf(x) { return x.yt ? '<img src="' + ytThumb(x.yt) + '" alt="">' : x.img ? imgTag(x.img) : '<div class="wl-num">' + x.no + '</div>'; }
function drawWorkList() {
  if (!$('wList')) return;
  var c = C(), w = A.d.works || {}, ids = Object.keys(w).sort(function (a, b) { return secOf(w[a]) - secOf(w[b]) || w[a].no - w[b].no; });
  $('wCount').textContent = ids.length + '개';
  var per = {}; ids.forEach(function (id) { var k = c.secs.length ? secLabel(w[id]) : (w[id].cls || '반 없음'); per[k] = (per[k] || 0) + 1; });
  $('wList').innerHTML = (ids.length ? '<p class="hint">' + (c.secs.length ? '부문별' : '반별') + ': ' + Object.keys(per).sort().map(function (k) { return esc(k) + ' ' + per[k] + '개'; }).join(' · ') + '</p>' : '<p class="muted">아직 없어요.</p>') +
    '<div class="wl">' + ids.map(function (id) {
      var x = w[id];
      return '<div class="wl-r"><div class="wl-pic" data-v="' + id + '">' + thumbOf(x) + '</div><div class="wl-t"><b>' + (c.secs.length ? '<span class="pill' + (secOf(x) && secOf(x) <= c.secs.length ? '' : ' no') + '">' + esc(secLabel(x)) + '</span> ' : '') + esc(optLabel(c.type, x.no)) + ' · ' + esc(x.title) + '</b><span>' + (x.cls ? esc(clsName(x.cls)) : '반 없음') + (x.team ? ' · ' + esc(x.team) : '') + (x.desc ? ' · ' + esc(x.desc.slice(0, 40)) : '') + '</span></div>' +
        '<button class="btn sm ghost" data-v="' + id + '">보기</button><button class="btn sm ghost" data-e="' + id + '">고치기</button><button class="btn sm danger" data-d="' + id + '">빼기</button></div>';
    }).join('') + '</div>';
  $('wList').querySelectorAll('[data-v]').forEach(function (b) {
    b.onclick = function () {
      var x = w[b.dataset.v];
      var body = x.yt ? '<div class="vbox"><iframe src="' + ytEmbed(x.yt, true) + '" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe></div>' : x.img ? imgTag(x.img, ' style="max-width:100%"') : '';
      openModal('<h3>' + esc(optLabel(c.type, x.no)) + ' · ' + esc(x.title) + '</h3>' + body + (x.desc ? '<p style="white-space:pre-line">' + esc(x.desc) + '</p>' : ''), { wide: true });
    };
  });
  $('wList').querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { editWork(b.dataset.e); }; });
  $('wList').querySelectorAll('[data-d]').forEach(function (b) {
    b.onclick = async function () {
      var x = w[b.dataset.d], used = usedWork(b.dataset.d);
      if (used) return toast('이미 ' + used + '표가 있어요. 📋 투표 기록에서 그 표들을 먼저 지워야 뺄 수 있어요.', 5000);
      if (await AK.confirm(x.no + '번 "' + x.title + '"을(를) 뺄까요?')) FB.remove('works/' + b.dataset.d).then(function () { toast('뺐어요.'); });
    };
  });
}
/** 이것을 고른 표 수 (빼기 전에 확인) */
function usedWork(id) {
  var n = 0, v = A.d.votes || {};
  Object.keys(v).forEach(function (c) { Object.keys(v[c] || {}).forEach(function (k) { if (picksOf(v[c][k]).indexOf(id) >= 0) n++; }); });
  [A.d.svotes || {}, A.d.anon || {}].forEach(function (s) { Object.keys(s).forEach(function (k) { if (picksOf(s[k]).indexOf(id) >= 0) n++; }); });
  var t = A.d.tallies || {}; Object.keys(t).forEach(function (c) { n += Number(((t[c] || {}).counts || {})[id]) || 0; });
  return n;
}
/** 📷 파일 고르기 → 줄이기 → done(data URL). 줄이는 동안 '줄이는 중…' 표시 */
function bindPhoto(input, info, done) {
  input.onchange = function () {
    var f = input.files && input.files[0]; if (!f) return;
    info.textContent = '사진 줄이는 중…';
    shrinkPhoto(f).then(done, function (e) { info.textContent = ''; toast(e.message); input.value = ''; });
  };
}
function editWork(id) {
  var x = A.d.works[id];
  var secs = C().secs;
  var m = openModal('<h3>고치기</h3><div class="wform">' +
    (secs.length ? '<label>부문<select id="eSec">' + (secOf(x) && secOf(x) <= secs.length ? '' : '<option value="">고르기</option>') + secOptions(secOf(x)) + '</select></label>' : '') +
    '<label>번호<input id="eNo" type="number" min="1" max="999" value="' + x.no + '"></label>' +
    '<label class="grow">제목<input id="eTitle" maxlength="40" value="' + esc(x.title) + '"></label>' +
    '<label>반<select id="eCls">' + clsOptions(x.cls || '', needCls() ? '' : '반 없음') + '</select></label>' +
    '<label>모둠<input id="eTeam" maxlength="20" value="' + esc(x.team || '') + '"></label>' +
    '<label class="full">설명<textarea id="eDesc" rows="2" maxlength="200">' + esc(x.desc || '') + '</textarea></label>' +
    '<label class="full">유튜브 링크<input id="eYt" value="' + (x.yt ? 'https://youtu.be/' + esc(x.yt) : '') + '"></label>' +
    '<div class="full photo-row"><span class="plabel">사진</span>' +
      '<label class="btn navy pbtn">📷 ' + (x.img ? '사진 바꾸기' : '사진 첨부') + '<input id="eFile" type="file" accept="image/*" hidden></label>' +
      '<button type="button" class="btn ghost" id="ePicDel"' + (x.img ? '' : ' hidden') + '>사진 빼기</button>' +
      '<span class="muted" id="ePicInfo"></span></div>' +
    '<div class="fprev" id="ePrev">' + (x.img ? imgTag(x.img) : '') + '</div>' +
    '<label class="full">또는 그림 주소<input id="eImg" value="' + esc(x.img && !/^data:/.test(x.img) ? x.img : '') + '"></label></div>' +
    (usedWork(id) ? '<p class="hint">⚠️ 이미 표가 있어요. 반을 바꾸면 보정 점수가 바뀌어요.</p>' : '') +
    '<div class="row" style="justify-content:flex-end"><button class="btn main" id="eSave">저장</button></div>');
  // 지금 사진: 첨부 사진이면 그대로 들고 있다가, 새 사진을 고르거나 빼면 바뀜
  var ePic = x.img && /^data:/.test(x.img) ? x.img : '';
  function ePrev() { var v = ePic || $('eImg').value.trim(); $('ePrev').innerHTML = isImgVal(v) ? imgTag(v) : ''; $('ePicDel').hidden = !(ePic || $('eImg').value.trim()); }
  bindPhoto($('eFile'), $('ePicInfo'), function (v) { ePic = v; $('ePicInfo').textContent = v ? '새 사진 (' + Math.round(v.length * 0.75 / 1024) + 'KB)' : ''; ePrev(); });
  $('ePicDel').onclick = function () { ePic = ''; $('eImg').value = ''; $('ePicInfo').textContent = ''; $('eFile').value = ''; ePrev(); };
  $('eImg').oninput = function () { if ($('eImg').value.trim()) ePic = ''; ePrev(); };
  $('eSave').onclick = function () {
    var no = Math.floor(Number($('eNo').value)), title = $('eTitle').value.trim(), ytRaw = $('eYt').value.trim(), yt = parseYT(ytRaw),
      img = ePic || $('eImg').value.trim(), team = $('eTeam').value.trim(), desc = $('eDesc').value.trim(), cls = $('eCls').value;
    if (!(no >= 1 && no <= 999)) return toast('번호를 1~999로 넣어 주세요.');
    var sec = $('eSec') ? Number($('eSec').value) || 0 : 0;
    if (secs.length && !sec) return toast('부문을 골라 주세요.');
    if (sec !== secOf(x) && usedWork(id)) return toast('이미 표가 있어서 부문을 바꿀 수 없어요.');
    if (noTaken(no, id, sec)) return toast(no + '번은 이미 있어요.');
    if (!title) return toast('제목을 넣어 주세요.');
    if (ytRaw && !yt) return toast('유튜브 링크를 확인해 주세요.');
    if (img && !isImgVal(img)) return toast('그림 주소는 https://로 시작해야 해요.');
    if (yt && ePic) return toast('영상과 사진 중 하나만 넣어 주세요. (사진 빼기 또는 링크 지우기)');
    if (ytTaken(yt, id)) return toast('이미 등록된 영상이에요.');
    if (needCls() && !cls) return toast('반을 골라 주세요.');
    var rec = { no: no, title: title, at: x.at || FB.now() };
    if (sec) rec.sec = sec;
    if (cls) rec.cls = cls; if (team) rec.team = team; if (desc) rec.desc = desc.slice(0, 200); if (yt) rec.yt = yt; else if (img) rec.img = img;
    FB.set('works/' + id, rec).then(function () { m.close(); toast('고쳤어요.'); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
  };
}

/* ───────── 📋 투표 기록 ───────── */
function wLabel(id) { var w = (A.d.works || {})[id]; return w ? w.no + '번' : '<span class="err">없음</span>'; }
function pickTxt(v) { return picksOf(v).map(function (id, i) { return (C().type === 'rank' ? (i + 1) + '위 ' : '') + wLabel(id); }).join(', '); }
function tm(t) { var d = new Date(t || 0); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function tabLog() {
  var c = C(), v = A.d.votes || {}, cls = A.d.classes || {}, st = A.d.staff || {}, sv = A.d.svotes || {}, tl = A.d.tallies || {}, an = A.d.anon || {};
  var sec = c.secret;
  var cs = Object.keys(cls).filter(function (k) { return cls[k].mode === 'ind'; }).sort(clsSort);
  var nAnon = Object.keys(an).length;
  var html = (sec ? '<div class="card secret"><h2>🔒 비밀투표</h2><p class="hint">누가 무엇을 골랐는지 이 화면에 보이지 않아요. 다만 Firebase 데이터에는 번호와 함께 남아 있어요. 투표를 닫은 뒤 [실명 기록 지우기]를 누르면 반·시간만 남기고 번호(직책)와 고른 것의 연결을 지워요(결과·개표방송은 그대로).</p>' +
      '<div class="row"><button class="btn navy" id="anonGo"' + (c.open ? ' disabled' : '') + '>🧹 실명 기록 지우기</button>' + (c.open ? '<span class="muted">투표를 닫아야 할 수 있어요</span>' : '') + (nAnon ? '<span class="pill">익명 표 ' + nAnon + '개</span>' : '') + '</div></div>' : '') +
    '<div class="card"><h2>학생 투표</h2><p class="hint">잘못 투표한 번호(다른 친구 번호로 투표 등)는 [지우기]하면 그 번호로 다시 투표할 수 있어요.</p>' +
    cs.map(function (k) {
      var vs = v[k] || {}, ks = Object.keys(vs).sort(), done = Object.keys((A.d.voted || {})[k] || {}).length;
      return '<details class="lg"><summary><b>' + esc(clsName(k)) + '</b> <span class="pill">' + done + '/' + cls[k].n + '</span></summary>' +
        (ks.length ? '<table class="tb"><thead><tr><th>번호</th><th>고른 것</th><th>시간</th><th></th></tr></thead><tbody>' + ks.map(function (n) {
          return '<tr><td>' + Number(n) + '번</td><td>' + (sec ? '🔒' : pickTxt(vs[n])) + '</td><td class="muted">' + tm(vs[n].at) + '</td><td class="num"><button class="btn sm danger" data-dv="' + k + '/' + n + '">지우기</button></td></tr>';
        }).join('') + '</tbody></table>' : '<p class="muted">' + (done ? '실명 기록을 지웠어요(투표 ' + done + '명).' : '아직 없어요.') + '</p>') + '</details>';
    }).join('') + '</div>';
  var sk = Object.keys(sv).sort(function (a, b) { return ((st[a] || {}).o || 0) - ((st[b] || {}).o || 0); });
  html += '<div class="card"><h2>교직원 투표 <span class="pill">' + Object.keys(A.d.svoted || {}).length + '/' + Object.keys(st).length + '</span></h2>' +
    (sk.length ? '<table class="tb"><thead><tr><th>직책</th><th>고른 것</th><th>시간</th><th></th></tr></thead><tbody>' + sk.map(function (k) {
      return '<tr><td>' + esc((st[k] || {}).r || '(지운 직책)') + '</td><td>' + (sec ? '🔒' : pickTxt(sv[k])) + '</td><td class="muted">' + tm(sv[k].at) + '</td><td class="num"><button class="btn sm danger" data-ds="' + k + '">지우기</button></td></tr>';
    }).join('') + '</tbody></table>' : '<p class="muted">아직 없어요.</p>') + '</div>';
  var tk = Object.keys(tl).sort(clsSort);
  html += '<div class="card"><h2>학급 일괄 입력</h2>' +
    (tk.length ? tk.map(function (k) {
      var cnt = tl[k].counts || {}, sum = 0, n = (cls[k] || {}).n || 0, max = n * (c.type === 'rank' ? 1 : c.pick);
      var items = Object.keys(cnt).filter(function (id) { return cnt[id] > 0; }).sort(function (a, b) { return ((A.d.works || {})[a] || {}).no - ((A.d.works || {})[b] || {}).no; })
        .map(function (id) { sum += cnt[id]; return wLabel(id) + ' ' + cnt[id] + '표'; });
      return '<div class="tl-log"><b>' + esc(clsName(k)) + '</b> <span class="pill ' + (sum > max ? 'no' : '') + '">합계 ' + sum + ' / 최대 ' + max + '</span> <span class="muted">' + tm(tl[k].at) + '</span>' +
        '<button class="btn sm danger" data-dt="' + k + '">지우기</button><p>' + (items.join(' · ') || '-') + '</p></div>';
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
  if ($('anonGo')) $('anonGo').onclick = anonymize;
}
async function delVote(path, flag, label) {
  if (!await AK.confirm(label + ' 투표를 지울까요? 지우면 다시 투표할 수 있어요.')) return;
  var up = {}; up[path] = null; up[flag] = null;
  FB.update('', up).then(function () { toast('지웠어요.'); }, function (e) { toast('지우지 못했어요: ' + (e.code || e.message)); });
}
/** 실명 기록 지우기: votes·svotes → anon/{무작위}로 옮기며 번호·직책을 뺀다(반·교직원 여부·시간·고른 것만 남김).
    voted·svoted(✓ 표시)는 남겨서 다시 투표하지 못하게 한다. 섞어서 넣어 키 순서로도 알 수 없게. */
async function anonymize() {
  var c = C(); if (c.open) return toast('투표를 닫은 뒤에 해 주세요.');
  var v = A.d.votes || {}, sv = A.d.svotes || {}, st = A.d.staff || {}, list = [];
  Object.keys(v).forEach(function (k) { Object.keys(v[k] || {}).forEach(function (n) { list.push({ c: k, v: v[k][n] }); }); });
  Object.keys(sv).forEach(function (s) { list.push({ c: (st[s] && st[s].cls) || '', s: true, v: sv[s] }); });
  if (!list.length) return toast('지울 실명 기록이 없어요.');
  if (!await AK.confirm(list.length + '개 표의 번호·직책 연결을 지울까요? 되돌릴 수 없어요.\n(결과·개표방송은 그대로예요. 이후로는 잘못된 표를 하나씩 지울 수 없어요)')) return;
  var up = { votes: null, svotes: null };
  shuffle(list).forEach(function (x) {
    var rec = { at: x.v.at || 0 }; if (x.c) rec.c = x.c; if (x.s) rec.s = true;
    picksOf(x.v).forEach(function (id, i) { rec['p' + (i + 1)] = id; });
    up['anon/a' + Math.random().toString(36).slice(2, 12)] = rec;
  });
  FB.update('', up).then(function () { toast('실명 기록을 지웠어요.'); }, function (e) { toast('하지 못했어요: ' + (e.code || e.message)); });
}

/* ───────── ⚙️ 설정 ───────── */
function tabSet() {
  var raw = A.d.config || {}, c = C(), cls = A.d.classes || {}, st = A.d.staff || {};
  var ck = Object.keys(cls).sort(clsSort);
  var sLines = Object.keys(st).sort(function (a, b) { return (st[a].o || 0) - (st[b].o || 0); }).map(function (id) { return st[id].r; }).join('\n');
  var locked = !!anyVotes();
  $('tab').innerHTML =
    '<div class="card"><h2>🗳️ 투표 종류</h2>' + (locked ? '<p class="hint err">이미 표가 있어서 종류·개수는 바꿀 수 없어요(⚠️ 이 투표 초기화 뒤에 바꿀 수 있어요).</p>' : '') +
      '<label class="lab">설문 제목<input id="sTitle" maxlength="40" value="' + esc(c.title) + '"></label>' +
      '<div class="types">' + Object.keys(TYPES).map(function (t) {
        return '<label class="type' + (c.type === t ? ' on' : '') + '"><input type="radio" name="sType" value="' + t + '"' + (c.type === t ? ' checked' : '') + (locked ? ' disabled' : '') + '><span>' + TYPES[t].ico + '</span><b>' + TYPES[t].name + '</b><small>' + TYPES[t].desc + '</small></label>';
      }).join('') + '</div>' +
      '<div class="wform set2">' +
        '<label id="lSecs" class="full">부문 <small class="muted">(선거만 · 부문마다 1명씩 뽑을 때 쉼표로. 예: 차기 6학년, 차기 5학년 · 비우면 후보 1명만)</small><input id="sSecs" maxlength="120"' + (locked ? ' disabled' : '') + ' value="' + esc(c.secs.join(', ')) + '" placeholder="예: 차기 6학년, 차기 5학년"></label>' +
        '<label id="lPick">고를 개수<select id="sPick"' + (locked ? ' disabled' : '') + '>' + [1, 2, 3, 4, 5].map(function (k) { return '<option' + (c.pick === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
        '<label id="lPts">순위 점수 <small class="muted">(1위부터, 쉼표로)</small><input id="sPts" value="' + esc(raw.rankPts || defaultPts(c.pick)) + '"></label>' +
        '<label id="lQ" class="full">질문<input id="sQ" maxlength="120" value="' + esc(c.question) + '" placeholder="예: 쉬는 시간을 15분으로 늘리는 데 찬성하나요?"></label>' +
        '<label class="full">1위 안내 문구 <small class="muted">(결과 발표 때, 비워도 돼요)</small><input id="sPrize" maxlength="60" value="' + esc(c.prize) + '"></label></div>' +
      '<label class="ck"><input type="checkbox" id="sSecret"' + (c.secret ? ' checked' : '') + '> 🔒 비밀투표 — 관리자 화면에도 누가 무엇을 골랐는지 숨김</label>' +
      '<label class="ck"><input type="checkbox" id="sStuPin"' + (c.stuPin ? ' checked' : '') + '> 🔑 학생 PIN 투표 — 반·번호를 고르는 대신 선생님이 나눠 준 PIN(숫자 6자리)을 넣으면 반·번호가 자동으로 정해져요. 다른 친구 번호로 투표할 수 없어요. <small class="muted">(개별 투표 반만 · PIN은 🔗 주소 탭에서 만들고 인쇄)</small></label>' +
      '<div class="lab">🖼️ 후보 보기 방식 <small class="muted">(투표 화면 카드와, 눌렀을 때 크게 보는 창)</small>' +
        '<div class="row" style="gap:16px;margin-top:6px">' +
        '<label class="ck" style="margin:0"><input type="radio" name="sView" value="card"' + (c.view !== 'half' ? ' checked' : '') + '> 기본 — 사진 위, 글 아래</label>' +
        '<label class="ck" style="margin:0"><input type="radio" name="sView" value="half"' + (c.view === 'half' ? ' checked' : '') + '> 반반 — 사진 왼쪽, 글 오른쪽 (글 크기 자동)</label></div></div>' +
      '<h3 class="h3">⚖️ 점수 산출 방식</h3><p class="hint">결과 탭에는 언제나 <b>단순 득표</b>(1번 고름 = 1표)와 아래 설정을 반영한 <b>설정 점수</b>가 나란히 나와요. 공개할 때 둘 중 하나를 골라요.</p>' +
      '<label class="ck"><input type="checkbox" id="sSelf"' + (c.self ? ' checked' : '') + '> 자기 반 몰표 보정 — 자기 반 것을 지나치게 많이 고른 반의 자기 반 표 가치를 줄임 (반이 있는 작품만)</label>' +
      '<label class="lab inl">허용 배수 <input id="sTol" type="number" min="1" max="5" step="0.5" value="' + c.tol + '" style="width:90px"> <small class="muted">클수록 너그러워요(기본 2)</small></label>' +
      '<label class="ck"><input type="checkbox" id="sUseW"' + (c.useW ? ' checked' : '') + '> 투표 대상(그룹)별 가중치 — 아래 [투표 대상]의 가중치를 곱함 (예: 교직원 ×2)</label>' +
      '<p class="hint" id="ptsHint"></p>' +
      '<div class="row"><button class="btn main" id="sSave">저장</button></div></div>' +
    '<div class="card"><h2>👥 투표 대상 <small class="muted">(첫 화면 버튼)</small></h2><p class="hint">버튼 순서·이름·설명·아이콘·방식을 정해요. 반은 한 대상에만 넣을 수 있어요. 어디에도 없는 반은 투표하지 않아요.</p>' +
      '<div id="gRows" class="grows"></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn ghost" id="gAdd">＋ 투표 대상 추가</button><span style="flex:1"></span><button class="btn main" id="gSave">투표 대상 저장</button></div></div>' +
    '<div class="card"><h2>🔑 교직원 코드 <small class="muted">· 🏫 학교 공통</small></h2><p class="hint">교직원 투표와 담임 일괄 입력에 필요해요. 학생에게는 알려 주지 마세요. ' +
      (c.keyAt ? '<b>정해 둠</b> (' + new Date(c.keyAt).toLocaleString('ko-KR') + ') — 새로 정하면 바뀌어요.' : '<b class="err">아직 안 정했어요.</b>') + '</p>' +
      '<div class="row"><input id="sKey" type="text" maxlength="20" placeholder="4~20자" style="max-width:260px" autocomplete="off"><button class="btn navy" id="sKeyGo">코드 정하기</button></div></div>' +
    '<div class="card"><h2>🏫 학급 <small class="muted">· 🏫 학교 공통(모든 투표가 같이 써요)</small></h2><p class="hint">학생 수(1~40명)를 정해요. 방식(개별·일괄)은 투표마다 위 [투표 대상]에서 정해져요.</p>' +
      '<table class="tb ctb"><thead><tr><th>반</th><th>투표 대상</th><th>학생 수</th><th>참여</th><th></th></tr></thead><tbody id="cRows">' +
      ck.map(function (k) { return classRow(k, cls[k]); }).join('') + '</tbody></table>' +
      '<div class="row" style="margin-top:10px"><input id="nCls" placeholder="새 반 (예: 4-3)" style="max-width:160px"><button class="btn ghost" id="addCls">＋ 반 추가</button>' +
      '<span style="flex:1"></span><button class="btn main" id="cSave">학급 저장</button></div></div>' +
    '<div class="card"><h2>🧑‍🏫 교직원 직책 <small class="muted">· 🏫 학교 공통</small></h2><p class="hint">한 줄에 한 명. <code>5-1 담임</code>처럼 반이 들어가면 몰표 보정 때 그 반 표로 함께 세요. 같은 직책이 두 명이면 <code>교과전담 1</code>, <code>교과전담 2</code>처럼 나눠 주세요.</p>' +
      '<textarea id="sLines" rows="8">' + esc(sLines) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn main" id="stSave">직책 저장</button></div></div>' +
    '<div class="card" id="rulesCard"><h2>🛡️ 보안 규칙 <span class="pill" id="rvPill">확인 중…</span></h2>' +
      '<p class="hint">앱을 고친 뒤 규칙이 바뀌면 Firebase에 다시 게시해야 저장이 돼요. 앱이 직접 게시할 수는 없어서 두 번만 눌러 주세요: ' +
      '<b>① [규칙 복사]</b> → <b>② [Firebase 규칙 열기]</b> → 규칙 칸을 모두 지우고 붙여넣기 → <b>[게시]</b>.</p>' +
      '<div class="row"><button class="btn main" id="rCopy">📋 ① 규칙 복사</button>' +
      '<a class="btn ghost" id="rOpen" target="_blank" rel="noopener" href="' + esc(RULES_URL()) + '">🔥 ② Firebase 규칙 열기 ↗</a>' +
      '<button class="btn ghost" id="rCheck">🔄 다시 확인</button></div></div>' +
    '<div class="card danger-zone"><h2>⚠️ 이 투표 초기화</h2><p class="hint">지금 고른 투표의 표·일괄 입력·공개 결과를 지워요(후보·작품·설정은 남아요. 다른 투표는 그대로). 시험 투표를 해 본 뒤, 또는 새 투표를 시작하기 전에 쓰세요.</p>' +
      '<div class="row"><button class="btn danger" id="wipe">이 투표의 표 모두 지우기</button><button class="btn danger" id="wipeAll">투표 + 후보·작품까지 지우기</button></div>' +
      '<p class="hint" style="margin-top:14px">이 투표를 목록에서 아예 없애려면(설정·후보·표·결과 모두): </p>' +
      '<div class="row"><button class="btn danger" id="pDel">🗑️ 이 투표 통째로 지우기</button></div></div>';

  // 종류에 따라 보이는 칸
  function sync() {
    var t = (main().querySelector('[name=sType]:checked') || {}).value || c.type;
    main().querySelectorAll('.type').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); });
    $('lPick').classList.toggle('hidden', t === 'elect');
    $('lSecs').classList.toggle('hidden', t !== 'elect');
    $('lPts').classList.toggle('hidden', t !== 'rank');
    $('lQ').classList.toggle('hidden', t !== 'survey');
    $('ptsHint').textContent = t === 'rank' ? '순위 매기기: 고른 순서대로 위의 순위 점수를 줘요. 담임 거수 입력은 "가장 좋은 1개" = 1위 점수예요.' : '';
  }
  main().querySelectorAll('[name=sType]').forEach(function (r) {
    r.onchange = function () {
      if (r.value === 'elect') { $('sSecret').checked = true; $('sSelf').checked = false; }
      if (r.value === 'survey') { $('sSelf').checked = false; $('sPick').value = '1'; }
      if (r.value === 'rank') { if ($('sPick').value === '1') $('sPick').value = '3'; $('sPts').value = defaultPts(Number($('sPick').value)); }
      sync();
    };
  });
  $('sPick').onchange = function () { if (((main().querySelector('[name=sType]:checked') || {}).value) === 'rank') $('sPts').value = defaultPts(Number($('sPick').value)); };
  sync();
  $('sSave').onclick = saveConfig;
  drawGroups();
  $('gAdd').onclick = function () { readGroups(); A.gEdit.push({ id: '', name: '새 대상', sub: '', ico: '🗳️', how: 'ind', w: 1, cls: {} }); drawGroupRows(); };
  $('gSave').onclick = saveGroups;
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
    $('cRows').insertAdjacentHTML('beforeend', classRow(k, { n: DEFAULT_N, mode: 'none' }));
    $('nCls').value = ''; bindClassRows(); toast('추가했어요. [학급 저장] 뒤, [투표 대상]에서 이 반을 넣어 주세요.', 4500);
  };
  $('cSave').onclick = saveClasses;
  $('stSave').onclick = saveStaff;
  $('rCopy').onclick = copyRules;
  $('rCheck').onclick = checkRules;
  checkRules();
  $('wipe').onclick = function () { wipe(false); };
  $('wipeAll').onclick = function () { wipe(true); };
  $('pDel').onclick = deletePoll;
}
function saveConfig() {
  var c = C(), t = (main().querySelector('[name=sType]:checked') || {}).value || c.type;
  // 부문 선거: 부문이 2개 이상이면 고를 개수 = 부문 수(부문마다 1명)
  var secs = t === 'elect' ? secsOf($('sSecs').value) : [];
  if (t === 'elect' && $('sSecs').value.trim() && !secs.length) return toast('부문은 2개 이상 쉼표로 나눠 넣어 주세요. (부문이 하나면 비워 두세요)', 4500);
  var pick = t === 'elect' ? Math.max(1, secs.length) : Math.floor(Number($('sPick').value)) || 1;
  var title = $('sTitle').value.trim(), tol = Number($('sTol').value);
  var pts = $('sPts').value.split(/[^0-9.]+/).map(Number).filter(function (x) { return x > 0; });
  if (!title) return toast('제목을 넣어 주세요.');
  if (!(tol >= 1 && tol <= 5)) return toast('허용 배수는 1~5 사이로 넣어 주세요.');
  if (t === 'rank' && pick < 2) return toast('순위 매기기는 2개 이상 골라야 해요.');
  if (t === 'rank' && pts.length < pick) return toast('순위 점수를 ' + pick + '개 넣어 주세요. (예: ' + defaultPts(pick) + ')');
  if (t === 'survey' && !$('sQ').value.trim()) return toast('질문을 넣어 주세요.');
  if (anyVotes() && (t !== c.type || pick !== c.pick)) return toast('이미 표가 있어서 종류·개수(부문 수)를 바꿀 수 없어요.');
  var n = Object.keys(A.d.works || {}).length;
  var up = {
    title: title, type: t, pick: pick, rankPts: t === 'rank' ? pts.slice(0, pick).join(',') : '',
    question: $('sQ').value.trim().slice(0, 120), prize: $('sPrize').value.trim().slice(0, 60),
    view: ((main().querySelector('[name=sView]:checked') || {}).value) === 'half' ? 'half' : 'card',
    stuPin: $('sStuPin').checked,
    secret: $('sSecret').checked, self: $('sSelf').checked, useW: $('sUseW').checked, tol: tol, at: FB.now(),
    secs: secs.length ? secs.join(',') : null       // 부문 선거가 아니면 지움(규칙이 secs 가 있으면 부문을 확인함)
  };
  FB.update('config', up).then(function () {
    if (up.stuPin) FB.get('pins').then(function (p) { if (!p || !Object.keys(p).length) toast('🔑 학생 PIN을 켰어요. 🔗 주소 탭에서 PIN을 만들어 나눠 주세요.\n(PIN이 없으면 학생이 투표할 수 없어요)', 6000); }, function () {});
    toast('저장했어요.' + (secs.length ? '\n🎬 후보 탭에서 후보마다 부문을 골라 주세요.' : n && n < pick ? '\n⚠️ 고를 개수(' + pick + ')보다 등록된 것이 적어요.' : ''), 4000); tabSet();
  }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)', 5000); });
}

/* 투표 대상 편집: 화면에서 고친 내용은 A.gEdit에 모아 두고 [투표 대상 저장] 때 한 번에 쓴다 */
function drawGroups() {
  var g = A.d.groups || {};
  A.gEdit = Object.keys(g).sort(function (a, b) { return (g[a].o || 0) - (g[b].o || 0); }).map(function (id) {
    var x = g[id]; return { id: id, name: x.name, sub: x.sub || '', ico: x.ico || '', how: x.how, w: x.w == null ? 1 : x.w, cls: JSON.parse(JSON.stringify(x.cls || {})) };
  });
  drawGroupRows();
}
function readGroups() {
  $('gRows').querySelectorAll('.grow').forEach(function (el, i) {
    var g = A.gEdit[i]; if (!g) return;
    g.ico = el.querySelector('.gIco').value.trim(); g.name = el.querySelector('.gName').value.trim(); g.sub = el.querySelector('.gSub').value.trim();
    g.how = el.querySelector('.gHow').value; g.w = Number(el.querySelector('.gW').value);
    g.cls = {}; el.querySelectorAll('.gC input:checked').forEach(function (cb) { g.cls[cb.value] = true; });
  });
}
function drawGroupRows() {
  var ck = Object.keys(A.d.classes || {}).sort(clsSort);
  $('gRows').innerHTML = A.gEdit.map(function (g, i) {
    return '<div class="grow"><div class="g-top"><span class="g-no">' + (i + 1) + '</span>' +
      '<input class="gIco" maxlength="12" value="' + esc(g.ico) + '" title="아이콘(이모지)">' +
      '<input class="gName" maxlength="20" value="' + esc(g.name) + '" placeholder="버튼 이름">' +
      '<input class="gSub" maxlength="40" value="' + esc(g.sub) + '" placeholder="작은 설명">' +
      '<select class="gHow">' + Object.keys(HOWS).map(function (h) { return '<option value="' + h + '"' + (g.how === h ? ' selected' : '') + '>' + HOWS[h] + '</option>'; }).join('') + '</select>' +
      '<label class="gwl">가중치 ×<input class="gW" type="number" min="0" max="10" step="0.5" value="' + g.w + '"></label>' +
      '<button class="btn sm ghost gUp"' + (i ? '' : ' disabled') + '>▲</button><button class="btn sm ghost gDown"' + (i < A.gEdit.length - 1 ? '' : ' disabled') + '>▼</button><button class="btn sm danger gDel">빼기</button></div>' +
      '<div class="gC' + (g.how === 'staff' ? ' hidden' : '') + '">' + ck.map(function (c) {
        return '<label class="chipck"><input type="checkbox" value="' + c + '"' + (g.cls[c] ? ' checked' : '') + '> ' + c + '</label>';
      }).join('') + '</div>' + (g.how === 'staff' ? '<p class="hint">교직원 직책 목록(아래)으로 투표해요.</p>' : '') + '</div>';
  }).join('') || '<p class="muted">투표 대상이 없어요. [＋ 투표 대상 추가]를 눌러 주세요.</p>';
  $('gRows').querySelectorAll('.grow').forEach(function (el, i) {
    el.querySelector('.gHow').onchange = function () { readGroups(); drawGroupRows(); };
    el.querySelector('.gUp').onclick = function () { readGroups(); A.gEdit.splice(i - 1, 0, A.gEdit.splice(i, 1)[0]); drawGroupRows(); };
    el.querySelector('.gDown').onclick = function () { readGroups(); A.gEdit.splice(i + 1, 0, A.gEdit.splice(i, 1)[0]); drawGroupRows(); };
    el.querySelector('.gDel').onclick = function () { readGroups(); A.gEdit.splice(i, 1); drawGroupRows(); };
  });
}
function saveGroups() {
  readGroups();
  var list = A.gEdit, problems = [], owner = {}, cls = A.d.classes || {};
  list.forEach(function (g) {
    if (!g.name) problems.push('이름이 빈 투표 대상이 있어요');
    if (!(g.w >= 0 && g.w <= 10)) problems.push(g.name + ': 가중치는 0~10');
    if (g.how !== 'staff') Object.keys(g.cls).forEach(function (c) { if (owner[c]) problems.push(c + '반이 "' + owner[c] + '"과(와) "' + g.name + '"에 같이 들어 있어요'); owner[c] = g.name; });
  });
  if (list.filter(function (g) { return g.how === 'staff'; }).length > 1) problems.push('교직원(직책) 대상은 하나만 둘 수 있어요');
  // 반의 방식이 바뀌면 그 반의 표와 섞이므로, 표가 있는 반은 방식을 못 바꿈
  var modes = {};
  Object.keys(cls).forEach(function (c) { modes[c] = 'none'; });
  list.forEach(function (g) { if (g.how !== 'staff') Object.keys(g.cls).forEach(function (c) { modes[c] = g.how; }); });
  Object.keys(modes).forEach(function (c) {
    var had = Object.keys((A.d.voted || {})[c] || {}).length || (A.d.tallied || {})[c];
    if (had && cls[c] && cls[c].mode !== modes[c]) problems.push(clsName(c) + ': 이미 표가 있어서 방식을 바꿀 수 없어요');
  });
  if (problems.length) return toast(problems.join('\n'), 6000);
  var maxN = 0; list.forEach(function (g) { if (g.id) maxN = Math.max(maxN, parseInt(g.id.slice(1), 36) || 0); });
  var out = {};
  list.forEach(function (g, i) {
    var id = g.id || ('g' + (++maxN).toString(36));
    while (out[id]) id = 'g' + (++maxN).toString(36);
    var rec = { name: g.name.slice(0, 20), sub: g.sub.slice(0, 40), ico: g.ico.slice(0, 12) || '🗳️', how: g.how, w: g.w, o: i };
    if (g.how !== 'staff' && Object.keys(g.cls).length) rec.cls = g.cls;
    out[id] = rec;
  });
  var up = { groups: out };
  // 반 방식은 이 투표에만(cmode) — 다른 투표의 같은 반은 그대로
  Object.keys(modes).forEach(function (c) { if (cls[c].mode !== modes[c]) up['cmode/' + c] = modes[c] === 'none' ? null : modes[c]; });
  FB.update('', up).then(function () { toast('투표 대상을 저장했어요.'); tabSet(); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)', 5000); });
}
function groupOf(c) {
  var g = A.d.groups || {}, hit = Object.keys(g).filter(function (k) { return (g[k].cls || {})[c]; })[0];
  return hit ? g[hit].name : '';
}
function classRow(k, c) {
  var used = c.mode === 'tally' ? ((A.d.tallied || {})[k] ? '입력함' : '-') : c.mode === 'ind' ? Object.keys((A.d.voted || {})[k] || {}).length + '명' : '-';
  var gname = groupOf(k);
  return '<tr data-c="' + k + '" data-mode="' + c.mode + '"><td><b>' + esc(clsName(k)) + '</b></td>' +
    '<td>' + (gname ? esc(gname) + ' <small class="muted">(' + (c.mode === 'tally' ? '일괄' : c.mode === 'ind' ? '개별' : '-') + ')</small>' : '<span class="muted">투표 안 함</span>') + '</td>' +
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
    var k = tr.dataset.c, n = Math.floor(Number(tr.querySelector('.cN').value));
    if (!(n >= 1 && n <= MAX_N)) { problems.push(clsName(k) + ' 학생 수(1~' + MAX_N + ')'); return; }
    var vk = Object.keys(voted[k] || votes[k] || {});
    var over = vk.filter(function (x) { return Number(x) > n; });
    if (over.length) problems.push(clsName(k) + ': ' + over.map(Number).join(', ') + '번이 이미 투표했어요(학생 수를 줄일 수 없음)');
    out[k] = classRec(n);
  });
  Object.keys(A.d.classes || {}).forEach(function (k) {
    if (out[k]) return;
    if (Object.keys(voted[k] || {}).length || tallied[k]) problems.push(clsName(k) + ': 이 투표에 표가 있어 뺄 수 없어요');
    if (Object.keys(works).some(function (id) { return works[id].cls === k; })) problems.push(clsName(k) + ': 이 반 후보·작품이 있어 뺄 수 없어요');
  });
  if (problems.length) return toast(problems.join('\n'), 6000);
  // 뺀 반은 투표 대상에서도 빼 준다
  var up = { classes: out }, g = A.d.groups || {};
  Object.keys(g).forEach(function (gid) { Object.keys(g[gid].cls || {}).forEach(function (c) { if (!out[c]) up['groups/' + gid + '/cls/' + c] = null; }); });
  Object.keys(A.d.cmode || {}).forEach(function (c) { if (!out[c]) up['cmode/' + c] = null; });
  FB.update('', up).then(function () { toast('학급을 저장했어요.'); tabSet(); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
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
/* ── 🛡️ 보안 규칙: 복사 + 콘솔 링크 + 최신인지 확인 ──
 * 규칙 파일에 _rv/RULES_VER 만 읽을 수 있게 해 두었다.
 * 읽기가 되면 = 지금 게시된 규칙이 이 버전 → ✅, 거절되면 = 예전 규칙 → ⚠️ 다시 게시 */
var RULES_VER = 'r20261216a';   // database.rules.json 의 _rv 와 같아야 함(규칙 바꿀 때 함께 올림)
function RULES_URL() {
  var pid = (window.FB && FB.projectId) || '';
  return 'https://console.firebase.google.com/project/' + encodeURIComponent(pid) + '/database/' + encodeURIComponent(pid) + '-default-rtdb/rules';
}
function checkRules() {
  var pill = $('rvPill'); if (!pill) return;
  pill.textContent = '확인 중…'; pill.className = 'pill';
  FB.get('_rv/' + RULES_VER).then(function () {
    if (!$('rvPill')) return;
    pill.textContent = '✅ 최신 규칙'; pill.className = 'pill ok';
  }, function () {
    if (!$('rvPill')) return;
    pill.textContent = '⚠️ 다시 게시 필요'; pill.className = 'pill y';
  });
}
function copyRules() {
  // 같은 사이트의 database.rules.json 을 그대로 가져와 복사(캐시 피하려고 시각을 붙임)
  fetch('database.rules.json?t=' + Date.now()).then(function (r) {
    if (!r.ok) throw new Error(r.status); return r.text();
  }).then(function (txt) {
    return navigator.clipboard.writeText(txt).then(function () {
      toast('규칙을 복사했어요. ② [Firebase 규칙 열기]에서 모두 지우고 붙여넣은 뒤 [게시]를 눌러 주세요.', 6000);
    }, function () {
      // 클립보드가 막힌 기기: 창에 띄워서 직접 복사
      openModal('<h2>규칙 복사</h2><p class="hint">아래를 모두 선택해서 복사해 주세요.</p><textarea rows="14" style="width:100%;font-family:monospace;font-size:12px" readonly>' + esc(txt) + '</textarea>', { wide: true });
    });
  }).catch(function (e) { toast('규칙 파일을 읽지 못했어요: ' + (e.message || e)); });
}

async function wipe(all) {
  if (!await AK.confirm(all ? '모든 투표와 후보·작품을 지울까요? 되돌릴 수 없어요.' : '모든 투표를 지울까요? 되돌릴 수 없어요.')) return;
  if (await AK.prompt('정말 지우려면 "초기화"라고 써 주세요.', { ok: '초기화', danger: true }) !== '초기화') return toast('취소했어요.');
  var up = { votes: null, voted: null, svotes: null, svoted: null, tallies: null, tallied: null, anon: null, 'public/result': null, sealed: null };
  if (all) up.works = null;
  FB.update('', up).then(function () { toast(all ? '투표와 후보·작품을 모두 지웠어요.' : '모든 투표를 지웠어요.'); tabSet(); });
}

/* ───────── 🔑 학생 PIN ─────────
   polls/{pid}/pins/{PIN 6자리} = '반/번호'(예 '6-1/07'). 관리자만 전체 읽기, 학생은 자기 PIN 하나만 읽기.
   투표 기록 votes 에 k(PIN)가 함께 저장되고 규칙이 맞는지 확인. 실명 기록 지우기 때 k 도 같이 사라짐. */
function pinTargets() {
  // 이 투표에서 개별 투표(ind)인 반의 번호들 → ['6-1/01', …]
  var out = [], cls = A.d.classes || {}, cm = A.d.cmode || {};
  Object.keys(cls).sort(clsSort).forEach(function (c) {
    if (cm[c] !== 'ind') return;
    Object.keys(cls[c].nums || {}).sort().forEach(function (n) { out.push(c + '/' + n); });
  });
  return out;
}
function newPin(used) {
  // 겹치지 않는 숫자 6자리(첫 자리 0 없음 — 엑셀·인쇄에서 0이 사라지는 것 막기)
  var a = new Uint32Array(1);
  for (var i = 0; i < 1000; i++) {
    crypto.getRandomValues(a);
    var p = String(100000 + (a[0] % 900000));
    if (!used[p]) { used[p] = true; return p; }
  }
  throw new Error('PIN을 만들지 못했어요');
}
function pinCardInit() {
  var pins = null;
  function load() {
    return FB.get('pins').then(function (p) {
      pins = p || {};
      if (!$('pinCnt')) return;
      var t = pinTargets(), has = {}; Object.keys(pins).forEach(function (k) { has[pins[k]] = k; });
      var miss = t.filter(function (x) { return !has[x]; }).length;
      $('pinCnt').textContent = '(' + Object.keys(pins).length + '개' + (miss ? ' · 빠진 번호 ' + miss + '명' : '') + ')';
      var cs = {}; Object.keys(pins).forEach(function (k) { cs[pins[k].split('/')[0]] = 1; });
      $('pinCls').innerHTML = '<option value="">모든 반</option>' + Object.keys(cs).sort(clsSort).map(function (c) { return '<option value="' + c + '">' + esc(clsName(c)) + '</option>'; }).join('');
    }, function (e) { toast('PIN을 읽지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)', 5000); });
  }
  load();
  $('pinMake').onclick = function () {
    if (!pins) return;
    var t = pinTargets();
    if (!t.length) return toast('개별 투표로 정한 반이 없어요. ⚙️ 설정의 투표 대상에서 반 방식을 확인해 주세요.', 4500);
    var used = {}, has = {}, up = {};
    Object.keys(pins).forEach(function (k) { used[k] = true; has[pins[k]] = true; });
    t.forEach(function (x) { if (!has[x]) up[newPin(used)] = x; });
    var n = Object.keys(up).length;
    if (!n) return toast('모든 번호에 PIN이 있어요.');
    FB.update('pins', up).then(function () { toast('PIN ' + n + '개를 만들었어요.'); load(); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message) + '\n(보안 규칙을 새로 게시했는지 확인해 주세요)', 5000); });
  };
  $('pinRenew').onclick = async function () {
    if (!pins) return;
    if (anyVotes()) return toast('이미 표가 있어서 모두 새로 만들 수 없어요. (빠진 번호만 만들 수 있어요)', 4500);
    if (!await AK.confirm('PIN을 모두 새로 만들까요?\n이미 나눠 준 PIN 카드는 쓸 수 없게 돼요.')) return;
    var used = {}, all = {};
    pinTargets().forEach(function (x) { all[newPin(used)] = x; });
    if (!Object.keys(all).length) return toast('개별 투표로 정한 반이 없어요.');
    FB.set('pins', all).then(function () { toast('PIN을 모두 새로 만들었어요. 카드를 다시 인쇄해 주세요.', 4000); load(); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
  };
  $('pinPrint').onclick = function () {
    if (!pins || !Object.keys(pins).length) return toast('먼저 PIN을 만들어 주세요.');
    var only = $('pinCls').value;
    // 창은 클릭하자마자 열어야 아이패드 사파리가 막지 않음
    var w = window.open('', '_blank');
    if (!w) return toast('새 창이 막혔어요. 팝업 차단을 꺼 주세요.');
    w.document.write(pinPrintHTML(pins, only));
    w.document.close();
  };
}
/** 인쇄용 카드: 반마다 새 쪽, 한 쪽에 3×6 카드, 점선 따라 자르기 */
function pinPrintHTML(pins, only) {
  var rows = Object.keys(pins).map(function (k) { var a = pins[k].split('/'); return { pin: k, c: a[0], n: a[1] }; })
    .filter(function (r) { return !only || r.c === only; })
    .sort(function (a, b) { return clsSort(a.c, b.c) || (a.n < b.n ? -1 : 1); });
  var by = {}; rows.forEach(function (r) { (by[r.c] = by[r.c] || []).push(r); });
  var title = esc(C().title), url = esc(pageURL('index.html', { p: A.pid }));
  var body = Object.keys(by).sort(clsSort).map(function (c) {
    return '<section><h2>' + esc(clsName(c)) + ' · ' + title + ' <small>(' + by[c].length + '명)</small></h2><div class="g">' + by[c].map(function (r) {
      return '<div class="k"><div class="t">' + title + '</div><div class="w">' + esc(clsName(c)) + ' <b>' + Number(r.n) + '번</b></div>' +
        '<div class="p">' + r.pin.slice(0, 3) + ' ' + r.pin.slice(3) + '</div><div class="s">🔑 투표 화면에서 이 숫자를 넣어요 · 친구에게 보여 주지 마세요</div></div>';
    }).join('') + '</div></section>';
  }).join('');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>학생 PIN 카드 - ' + title + '</title><style>' +
    '@page{size:A4;margin:10mm}body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:0;color:#111}' +
    '.bar{padding:12px;background:#eef;display:flex;gap:10px;align-items:center}.bar button{font-size:16px;padding:8px 16px}' +
    'section{page-break-after:always;padding:6px}section:last-child{page-break-after:auto}h2{font-size:15px;margin:4px 0 8px}h2 small{color:#666;font-weight:400}' +
    '.g{display:grid;grid-template-columns:repeat(3,1fr)}.k{border:1px dashed #999;padding:9px 10px;height:40mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;break-inside:avoid}' +
    '.t{font-size:11px;color:#555}.w{font-size:16px}.p{font-size:30px;font-weight:800;letter-spacing:4px;font-family:Menlo,Consolas,monospace;text-align:center}.s{font-size:9.5px;color:#666}' +
    '@media print{.bar{display:none}}</style></head><body>' +
    '<div class="bar"><button onclick="print()">🖨️ 인쇄하기</button><span>점선을 따라 잘라서 나눠 주세요. 투표 주소: ' + url + '</span></div>' + body + '</body></html>';
}

/* ───────── 🔗 주소 ───────── */
function tabAddr() {
  var all = pageURL('index.html'), vote = pageURL('index.html', { p: A.pid }), res = pageURL('result.html', { p: A.pid }), setup = pageURL('setup.html');
  $('tab').innerHTML =
    '<div class="card"><h2>이 투표 주소 <small class="muted">(' + esc(C().title) + ')</small></h2><div class="addr"><div id="qr" class="qr"></div><div class="addr-t">' +
      '<code id="uVote">' + esc(vote) + '</code><div class="row"><button class="btn main" data-cp="uVote">주소 복사</button><a class="btn ghost" target="_blank" href="' + esc(vote) + '">열기 ↗</a></div>' +
      '<p class="hint">이 QR·주소는 <b>이 투표로 바로</b> 들어가요. 투표마다 주소가 달라요.</p></div></div></div>' +
    '<div class="card"><h2>모든 투표 주소 (목록)</h2><code id="uAll">' + esc(all) + '</code><div class="row"><button class="btn ghost" data-cp="uAll">주소 복사</button><a class="btn ghost" target="_blank" href="' + esc(all) + '">열기 ↗</a></div>' +
      '<p class="hint">지금 <b>열린 투표</b>가 카드로 나와서 골라 들어가요(열린 투표가 하나면 바로 들어가요). 반 아이패드에서 이 주소를 <b>홈 화면에 추가</b>해 두면 투표가 바뀌어도 계속 쓸 수 있어요.</p></div>' +
    '<div class="card"><h2>이 투표 결과 페이지 (개표방송)</h2><code id="uRes">' + esc(res) + '</code><div class="row"><button class="btn ghost" data-cp="uRes">주소 복사</button><a class="btn ghost" target="_blank" href="' + esc(res) + '">열기 ↗</a></div>' +
      '<p class="hint">📊 결과 탭에서 [결과 공개하기]를 눌러야 보여요. 교실 TV로 함께 보기 좋아요.</p></div>' +
    '<div class="card" id="pinCard"><h2>🔑 학생 PIN <small class="muted" id="pinCnt"></small></h2>' +
      '<p class="hint">' + (C().stuPin ? '✅ 이 투표는 <b>학생 PIN 투표</b>가 켜져 있어요.' : '⚠️ 지금은 꺼져 있어요(⚙️ 설정 → 🔑 학생 PIN 투표). PIN을 미리 만들어 둘 수는 있어요.') +
      ' <b>개별 투표</b>로 정한 반의 번호마다 숫자 6자리 PIN을 만들어요. 학생은 PIN만 넣으면 반·번호가 정해져서 바로 투표해요. PIN은 이 투표에서만 쓰여요.</p>' +
      '<div class="row"><button class="btn main" id="pinMake">＋ 빠진 번호 PIN 만들기</button><button class="btn navy" id="pinPrint">🖨️ 나눠 줄 PIN 카드 인쇄</button>' +
      '<select id="pinCls"><option value="">모든 반</option></select><button class="btn ghost" id="pinRenew">♻️ 모두 새로 만들기</button></div></div>' +
    '<div class="card"><h2>다른 선생님·다른 학교</h2><code id="uSet">' + esc(setup) + '</code><div class="row"><button class="btn ghost" data-cp="uSet">주소 복사</button></div>' +
      '<p class="hint">앱 소개와 Firebase 연결 방법이 있어요.</p></div>';
  pinCardInit();
  try { new QRCode($('qr'), { text: vote, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M }); } catch (e) { $('qr').textContent = 'QR을 만들지 못했어요'; }
  $('tab').querySelectorAll('[data-cp]').forEach(function (b) {
    b.onclick = function () { var t = $(b.dataset.cp).textContent; navigator.clipboard.writeText(t).then(function () { toast('복사했어요!'); }, async function () { await AK.prompt('복사해 주세요', t); }); };
  });
}
