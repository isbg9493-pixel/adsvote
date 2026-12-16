/**
 * 투표 화면 (index.html) — 만능 투표
 *
 *  여러 투표: 주소에 ?p=투표 가 있으면 그 투표로 바로. 없으면 '지금 열린 투표' 카드에서 고르기
 *   (열린 투표가 하나뿐이면 바로 들어감). 학급·직책은 학교 공통, 반 방식(cmode)은 투표마다
 *
 *  첫 화면 버튼 = 관리자가 ⚙️ 설정에서 정한 '투표 대상'(groups) 순서대로
 *   how=tally : 교직원 코드 → 반 → 작품(후보·보기)마다 손 든 학생 수 → 한 번에 제출 (담임 거수)
 *   how=ind   : 반 → 번호 → 고르기 → 투표 (학생 한 명씩, 반 아이패드를 돌려 가며)
 *   how=staff : 교직원 코드 → 직책 → 고르기 → 투표
 *
 *  투표 종류(config.type) — common.js TYPES
 *   pick  : 정해진 개수(pick)만큼 고르기          elect : 후보 1명(기호 번호)
 *   rank  : 고른 순서 = 1위·2위…(순위 점수)       survey: 질문 + 보기 고르기
 *
 *  공정성 장치
 *   - 카드에는 번호·제목(·설명)만 보인다(반·모둠 이름은 숨김)
 *   - 작품·순위 투표는 사람마다 순서를 새로 섞는다(첫 작품 쏠림 방지). 선거·설문·일괄 입력은 번호 순서
 *   - 정해진 개수를 서로 다르게 골라야 제출, 한 번 내면 못 바꿈(규칙이 막음)
 *   - 이미 투표한 번호·직책·학급은 회색으로 막힌다(voted / svoted / tallied 표시만 읽음)
 */
'use strict';

var V = {
  config: null, groups: null, classes: null, staff: null, works: null,
  voted: {}, svoted: {}, tallied: {},
  ready: false, screen: 'home', gid: '',
  pid: '', fixed: '', plist: null, cls0: null, cmode: {}, offs: [],   // 여러 투표: 지금 투표·고정 주소·목록·학급 원본·반 방식
  who: null,            // {type:'stu', cls, num} | {type:'staff', sid, r} | {type:'tally', cls}
  order: [], picks: [],
  key: store('av_sk') || ''   // 교직원 코드 (이 기기에만 기억)
};
var main = function () { return $('main'); };
function C() { return cfgOf(V.config); }

fbReady.then(boot, fbFail);

function boot() {
  V.fixed = new URLSearchParams(location.search).get('p') || '';
  // 학교 공통(학급 인원·직책)은 한 번만 구독
  FB.on('classes', function (v) { V.cls0 = v || {}; mergeMode(); if (V.ready) refresh('classes'); else tryReady(); });
  FB.on('staff', function (v) { V.staff = v || {}; if (V.ready) refresh('staff'); else tryReady(); });
  FB.on('plist', function (v) {
    V.plist = v || {};
    if (V.pid && !V.plist[V.pid]) { V.pid = ''; FB.setPoll(''); }        // 지금 투표가 지워짐
    if (!V.pid) return choose();
    if (V.screen === 'home' || V.screen === 'preview') home();   // '다른 투표' 버튼 갱신
  }, function () {
    main().innerHTML = '<section class="hero fadein"><div class="hero-ico">🛠️</div><h1>준비하고 있어요</h1><p class="muted">선생님이 투표 앱을 고치는 중이에요. 잠시 뒤에 새로고침해 주세요.</p></section>';
  });
  /* 🔌 접속 아끼기(2026-12-16): 무료 Firebase 는 동시에 100대까지만 붙는다 → 전교가 한꺼번에 투표해도 넘지 않게
     이 화면은 평소엔 끊어 두고, 고르는 화면(처음·반·번호·직책)을 누를 때와 표를 보낼 때만 잠깐 붙는다.
     작품을 고르는 동안(가장 긴 시간)은 끊겨 있다. 처음 화면에 그냥 켜 둔 기기는 40초쯤마다 잠깐 붙어 새 소식을 받는다. */
  if (FB.save) {
    FB.save();
    var NAV = { home: 1, list: 1, cls: 1, nums: 1, roles: 1, tallyPick: 1, pin: 1 }, lastPeek = Date.now(), gap = 30000 + Math.random() * 20000;
    document.addEventListener('pointerdown', function () { if (NAV[V.screen]) { lastPeek = Date.now(); FB.peek(4000); } }, true);
    setInterval(function () {
      if (!V.plist || (V.pid && !V.ready)) return FB.peek(8000);   // 아직 처음 데이터를 받는 중(느린 와이파이) → 끊지 않는다
      if (document.hidden || V.screen === 'vote' || V.screen === 'tally') return;
      if (Date.now() - lastPeek > gap) { lastPeek = Date.now(); gap = 30000 + Math.random() * 20000; FB.peek(3500); }
    }, 5000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { lastPeek = Date.now(); FB.peek(4000); } });
  }
  $('goHome').onclick = async function () {
    if (V.screen === 'vote' && V.picks.length && !await AK.confirm('고른 것이 지워져요. 처음으로 갈까요?')) return;
    if (V.pid) home(); else choose();
  };
}
/* ⏰ 자동 마감: 정한 시각이 되면 누가 데이터를 바꾸지 않아도 화면을 '닫힘'으로 (1초마다 확인) */
setInterval(function () {
  if (!V.pid || !V.config) return;
  var o = C().open;
  if (V._openWas === true && !o) refresh('config');
  V._openWas = o;
}, 1000);
function openPids() {
  var now = window.FB && FB.now ? FB.now() : Date.now();
  return Object.keys(V.plist || {}).filter(function (k) { var l = V.plist[k]; return (l.open && !(l.ca && now >= l.ca)) || l.pv; })   // ⏰ 자동 마감 시각이 지난 투표는 빼고   // 👀 미리 보기 공개도 목록에
    .sort(function (a, b) { return (V.plist[a].o || 0) - (V.plist[b].o || 0) || (V.plist[a].open ? 0 : 1) - (V.plist[b].open ? 0 : 1); });
}
/** 투표 고르기: 주소에 정해진 투표 → 그것 / 열린 투표 하나 → 바로 / 여럿 → 카드 */
function choose() {
  if (!V.plist) return;
  if (V.fixed) {
    if (V.plist[V.fixed]) return enter(V.fixed);
    V.fixed = '';
    toast('주소의 투표를 찾지 못해서 투표 목록을 보여 줄게요.', 4000);
  }
  var ids = openPids();
  if (ids.length === 1) return enter(ids[0]);
  V.screen = 'list'; V.who = null; setWho(''); hideBar(); $('appTitle').textContent = '우리 학교 투표';
  main().innerHTML = '<section class="hero fadein"><div class="hero-ico">🗳️</div><h1>' + (ids.length ? '어떤 투표를 할까요?' : '지금 열린 투표가 없어요') + '</h1>' +
    '<p class="muted">' + (ids.length ? '선생님이 알려 준 투표를 눌러 주세요.' : '선생님이 투표를 열어 주시면 여기에 나와요.') + '</p></section>' +
    '<div class="paths fadein">' + ids.map(function (k) {
      var l = V.plist[k];
      return '<button class="path' + (l.open ? '' : ' pv') + '" data-p="' + k + '"><span>' + esc(l.ico || '🗳️') + '</span><b>' + esc(l.t) + '</b><small>' + (l.open ? '🟢 투표 중' : '👀 미리 보기 (투표는 아직)') + '</small></button>';
    }).join('') + '</div>';
  main().querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { enter(b.dataset.p); }; });
}
/** 투표 하나로 들어가기: 투표마다 다른 데이터만 새로 구독 */
function enter(pid) {
  V.offs.forEach(function (off) { try { off(); } catch (e) {} }); V.offs = [];
  V.pid = pid; FB.setPoll(pid); V.ready = false;
  V.config = V.groups = V.works = null; V.cmode = null; V.voted = {}; V.svoted = {}; V.tallied = {};
  main().innerHTML = '<p class="muted center" style="margin-top:40px">불러오는 중…</p>';
  ['config', 'groups', 'cmode'].forEach(function (k) {
    V.offs.push(FB.on(k, function (v) {
      if (V.pid !== pid) return;
      if (k === 'cmode') { V.cmode = v || {}; mergeMode(); k = 'classes'; } else V[k] = v || {};
      if (k === 'config') syncWorks(pid);
      if (V.ready) refresh(k); else tryReady();
    }));
  });
  V.offs.push(function () { if (V.worksOff) { try { V.worksOff(); } catch (e) {} V.worksOff = null; } clearTimeout(V.worksRetry); });
  [['voted', 'voted'], ['svoted', 'svoted'], ['tallied', 'tallied']].forEach(function (x) {
    V.offs.push(FB.on(x[0], function (v) { if (V.pid !== pid) return; V[x[1]] = v || {}; if (V.ready) refresh(x[0]); }));
  });
}
/* 작품(works)은 규칙이 '열림 또는 미리 보기'일 때만 읽게 한다(2026-12-14) → 그때만 구독하고, 닫히면 끊고 비운다.
   규칙이 닫힌 순간 구독을 끊으면(권한 없음) onErr 로 비우고, 아직 열려 있다고 보이면 잠깐 뒤 다시 붙는다(설정·규칙 도착 차이). */
function worksWanted() { var c = V.config || {}; return c.open === true || c.preview === true; }
function syncWorks(pid) {
  clearTimeout(V.worksRetry);
  if (!worksWanted()) {
    if (V.worksOff) { try { V.worksOff(); } catch (e) {} V.worksOff = null; }
    var had = V.works && Object.keys(V.works).length; V.works = {};
    if (had && V.ready) refresh('works');
    return;
  }
  if (V.worksOff) return;
  if (!V.ready) V.works = null;   // 처음엔 작품을 받은 뒤에 화면을 그림(열린 뒤에는 받는 동안 예전 목록 유지)
  V.worksOff = FB.on('works', function (v) {
    if (V.pid !== pid) return;
    V.works = v || {};
    if (V.ready) refresh('works'); else tryReady();
  }, function () {
    if (V.pid !== pid) return;
    V.worksOff = null; V.works = {};
    if (V.ready) refresh('works'); else tryReady();
    if (worksWanted()) V.worksRetry = setTimeout(function () { if (V.pid === pid) syncWorks(pid); }, 1500);
  });
}
function tryReady() {
  if (V.ready || !V.pid) return;
  if (V.config && !worksWanted() && !V.works) V.works = {};
  if (V.config && V.groups && V.works && V.cmode && V.cls0 && V.staff) { V.ready = true; mergeMode(); home(); }
}
/** 학급(공통) + 이 투표의 반 방식 → V.classes[c].mode */
function mergeMode() {
  var out = {}, cm = V.cmode || {};
  Object.keys(V.cls0 || {}).forEach(function (c) { out[c] = { n: V.cls0[c].n, nums: V.cls0[c].nums, mode: cm[c] || 'none' }; });
  V.classes = out;
}

/** 데이터가 바뀌면 지금 화면만 다시 그린다(고르는 중에는 흐트러지지 않게 최소한만) */
function refresh(k) {
  $('appTitle').textContent = C().title;
  if (V.screen === 'home' || V.screen === 'preview') home();
  // 반·번호·코드 고르는 중에 투표가 닫히면 처음 화면으로(작품도 더는 못 읽으므로)
  else if ((k === 'config' || k === 'works') && !C().open && V.screen !== 'list') { toast('투표가 닫혔어요.'); home(); }
  else if (V.screen === 'nums' && (k === 'voted' || k === 'classes')) nums(V.who.cls);
  else if (V.screen === 'roles' && (k === 'svoted' || k === 'staff')) roles();
  else if (V.screen === 'tallyPick' && (k === 'tallied' || k === 'classes' || k === 'groups')) tallyPick();
  else if (V.screen === 'cls' && (k === 'groups' || k === 'classes')) pickClass();
  else if ((V.screen === 'vote' || V.screen === 'tally') && k === 'config') {
    if (!C().open) { toast('투표가 닫혔어요.'); home(); }
    else if (V.pickWas !== C().pick || V.typeWas !== C().type) { toast('투표 방식이 바뀌어서 처음부터 다시 해 주세요.', 4000); home(); }
  }
  else if (V.screen === 'vote' && k === 'works') {
    // 고르는 중에 작품이 바뀌면: 없어진 것은 빼고, 새것은 뒤에 붙인다(순서는 그대로)
    V.order = V.order.filter(function (id) { return V.works[id]; });
    workIds().forEach(function (id) { if (V.order.indexOf(id) < 0) V.order.push(id); });
    V.picks = V.picks.filter(function (id) { return V.works[id]; });
    drawWorks(); drawBar();
  }
  else if (V.screen === 'tally' && k === 'works') { toast('목록이 바뀌어서 처음부터 다시 넣어 주세요.', 4500); tallyScreen(V.who.cls); }
}

function isOpen() { return C().open; }
function workIds() { return Object.keys(V.works || {}).sort(function (a, b) { return secOf(V.works[a]) - secOf(V.works[b]) || V.works[a].no - V.works[b].no; }); }
/** 보여 주는 차례(모두 보기·미리 보기·담임 일괄 입력, 2026-12-15): 작품(pick·rank)은 제목 가나다순 — 등록 번호는 반 순서와 겹쳐서.
 *  선거 후보는 (부문 →) 기호 번호순, 설문 보기는 번호순. 투표 화면(pick·rank)은 이것과 따로 사람마다 섞는다 */
function listIds() {
  var t = C().type, ids = workIds();
  if (t !== 'pick' && t !== 'rank') return ids;
  return ids.slice().sort(function (a, b) { return String(V.works[a].title || '').localeCompare(String(V.works[b].title || ''), 'ko') || V.works[a].no - V.works[b].no; });
}
/** 부문 선거면 부문 이름들, 아니면 [] */
function SECS() { return C().secs; }
function secName(id) { var k = secOf(V.works[id]); return SECS()[k - 1] || ''; }
function setWho(t) { $('who').textContent = t || ''; }
function hideBar() { $('bar').classList.add('hidden'); $('bar').innerHTML = ''; }
function groupIds() { return Object.keys(V.groups || {}).sort(function (a, b) { return (V.groups[a].o || 0) - (V.groups[b].o || 0); }); }
/** 그룹에 속한 반(그 방식으로 투표하도록 설정된 반만) */
function groupCls(gid) {
  var g = V.groups[gid] || {}, mode = g.how;
  return Object.keys(g.cls || {}).filter(function (c) { return V.classes[c] && V.classes[c].mode === mode; }).sort(clsSort);
}
function lbl(no) { return optLabel(C().type, no); }
function needWord() { var c = C(); return c.type === 'elect' ? (c.secs.length ? c.secs.join('·') + ' 후보 1명씩' : '후보 1명') : c.type === 'survey' ? (c.pick > 1 ? '보기 ' + c.pick + '개' : '보기 1개') : c.T.opt + ' ' + c.pick + '개'; }

/* ───────── 처음 화면 ───────── */
function home() {
  if (C().preview) return previewScreen();
  if (!C().open && V.pl) V.pl.close();   // 미리 보기·투표가 끝났는데 영상 창이 열려 있으면 닫음
  V.screen = 'home'; V.who = null; V.picks = []; setWho(''); hideBar();
  var c = C(); $('appTitle').textContent = c.title;
  var n = workIds().length, minN = c.pick + (c.type === 'survey' ? 0 : 0);
  var gids = groupIds();
  var ct = function (ms) { var d = new Date(ms); return (d.getHours() < 12 ? '오전 ' : '오후 ') + ((d.getHours() + 11) % 12 + 1) + ':' + pad2(d.getMinutes()); };
  var state = c.ended ? '<div class="state closed">⏰ 투표가 끝났어요. 곧 개표방송이 시작돼요!</div>'
    : !c.open ? '<div class="state closed">🔒 지금은 투표 시간이 아니에요. 선생님이 열어 주시면 할 수 있어요.</div>'
    : n < Math.max(2, minN) ? '<div class="state closed">🎬 준비하고 있어요.</div>'
      : '<div class="state open">🟢 투표 중 · ' + c.T.opt + ' ' + n + '개' + (c.closeAt ? ' · ⏰ ' + ct(c.closeAt) + '까지' : '') + '</div>';
  var dis = (!c.open || n < Math.max(2, minN)) ? ' disabled' : '';
  var last = store('av_last');   // 반 아이패드: 마지막으로 고른 반으로 바로 가기
  var lastOk = !c.stuPin && last && V.classes[last] && V.classes[last].mode === 'ind' && !dis;
  main().innerHTML =
    '<section class="hero fadein"><div class="hero-ico">' + c.T.ico + '</div>' +
    '<h1>' + esc(c.title) + '</h1>' +
    (c.type === 'survey' && c.question ? '<p class="q">' + esc(c.question) + '</p>' : '<p class="muted">' + esc(needWord()) + '를 골라 주세요.</p>') + state + '</section>' +
    (lastOk ? '<button class="btn yellow big wide-btn fadein" id="goLast">➡️ ' + esc(clsName(last)) + ' 투표 이어서 하기</button>' : '') +
    '<div class="paths fadein">' + gids.map(function (g) {
      var x = V.groups[g];
      return '<button class="path" data-g="' + g + '"' + dis + '><span>' + esc(x.ico || '🗳️') + '</span><b>' + esc(x.name) + '</b><small>' + esc(x.sub || HOWS[x.how] || '') + '</small></button>';
    }).join('') + '</div>' +
    (gids.length ? '' : '<p class="muted center">투표 대상이 아직 없어요. 선생님께 알려 주세요.</p>') +
    /* 닫혀 있을 때는 작품을 보여 주지 않는다(미리 보기를 켠 때만 따로 공개) — 2026-12-14 버그: 닫혀 있어도 모두 보기가 됐음 */
    (c.open ? '<button class="btn ghost sm allv" id="allV"' + (n ? '' : ' disabled') + '>📺 ' + esc(c.T.opt) + ' 모두 보기 (연속 재생)</button>' : '') +
    (!V.fixed && openPids().filter(function (k) { return k !== V.pid; }).length ? '<button class="btn ghost sm allv" id="otherP">🗂️ 다른 투표 하기</button>' : '');
  if ($('goLast')) $('goLast').onclick = function () { nums(last); };
  if ($('otherP')) $('otherP').onclick = function () { V.offs.forEach(function (off) { try { off(); } catch (e) {} }); V.offs = []; V.pid = ''; FB.setPoll(''); V.ready = false; choose(); };
  main().querySelectorAll('.path').forEach(function (b) {
    b.onclick = function () {
      var g = V.groups[b.dataset.g]; V.gid = b.dataset.g;
      if (g.how === 'ind') { if (C().stuPin) pinScreen(); else pickClass(); }
      else if (g.how === 'tally') needKey(tallyPick);
      else needKey(roles);
    };
  });
  if ($('allV')) $('allV').onclick = function () { openPlayer(listIds(), 0, null); };
}

/* ───────── 👀 미리 보기 공개 (config.preview, 2026-12-14) ─────────
   투표를 열기 전에 후보·작품만 먼저 보여 준다(투표 단추 없음). 영상이 많아서 미리 보고,
   내 작품이 빠지거나 틀린 게 없는지 학생이 스스로 확인하게. 반·모둠 이름은 보여 주지 않는다(투표 화면과 같은 약속).
   차례는 listIds() — 작품은 제목 가나다순(번호 순서는 반 순서와 겹칠 수 있어서), 선거 후보는 기호순 + 제목 찾기 칸. */
var pvQ = '';
function previewScreen() {
  var c = C(); V.screen = 'preview'; V.who = null; V.picks = []; setWho(''); hideBar(); $('appTitle').textContent = c.title;
  var ids = listIds();
  main().innerHTML =
    '<section class="hero fadein"><div class="hero-ico">👀</div><h1>' + esc(c.title) + '</h1>' +
    '<div class="state pv">👀 미리 보기 기간이에요 · 투표는 아직 할 수 없어요</div>' +
    '<p class="muted pv-how">' + esc(c.T.opt) + ' ' + ids.length + '개를 미리 볼 수 있어요. <b>내 ' + esc(c.T.opt) + '이(가) 빠졌거나 제목·영상이 틀렸으면 선생님께 알려 주세요.</b></p></section>' +
    (ids.length ? '<div class="pv-tools"><input type="search" id="pvQ" placeholder="🔍 제목으로 찾기" value="' + esc(pvQ) + '" aria-label="제목으로 찾기">' +
      '<button class="btn ghost sm" id="pvAll">📺 모두 보기 (연속 재생)</button></div>' +
      '<div class="pv-grid" id="pvGrid"></div><p class="muted center" id="pvNone" hidden>찾는 제목이 없어요. 빠졌으면 선생님께 알려 주세요.</p>'
      : '<p class="muted center">아직 올라온 ' + esc(c.T.opt) + '이(가) 없어요.</p>') +
    (!V.fixed && openPids().filter(function (k) { return k !== V.pid; }).length ? '<button class="btn ghost sm allv" id="otherP">🗂️ 다른 투표 보기</button>' : '');
  function draw() {
    var g = $('pvGrid'); if (!g) return;
    var q = pvQ.replace(/\s+/g, '').toLowerCase();
    var shown = ids.filter(function (id) { return !q || String(V.works[id].title || '').replace(/\s+/g, '').toLowerCase().indexOf(q) >= 0; });
    g.innerHTML = shown.map(function (id) {
      var w = V.works[id];
      var pic = w.yt ? '<img src="' + ytThumb(w.yt) + '" alt="" loading="lazy"><span class="play">▶</span>' : w.img ? imgTag(w.img) : '<span class="pv-num">' + w.no + '</span>';
      return '<button class="pv-card" data-v="' + id + '"><span class="pv-pic">' + pic + '</span><span class="pv-tx"><small>' + esc(lbl(w.no)) + '</small><b>' + esc(w.title || '') + '</b>' +
        (w.desc ? '<em>' + esc(w.desc) + '</em>' : '') + '</span></button>';
    }).join('');
    $('pvNone').hidden = !!shown.length;
    g.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { openPlayer(shown, shown.indexOf(b.dataset.v), null); }; });
  }
  draw();
  if ($('pvQ')) $('pvQ').oninput = function () { pvQ = $('pvQ').value; draw(); };
  if ($('pvAll')) $('pvAll').onclick = function () { openPlayer(ids, 0, null); };
  if ($('otherP')) $('otherP').onclick = function () { V.offs.forEach(function (off) { try { off(); } catch (e) {} }); V.offs = []; V.pid = ''; FB.setPoll(''); V.ready = false; choose(); };
}

/* ───────── 🔑 학생: PIN 넣기 (config.stuPin) ─────────
   선생님이 나눠 준 숫자 6자리 → pins/{PIN} 하나만 읽어 반·번호를 알아냄.
   (pins 전체 목록은 학생이 못 읽음. 저장할 때 규칙이 PIN과 반·번호를 한 번 더 확인) */
var PIN_LEN = 6;
function pinScreen() {
  V.screen = 'pin'; V.who = null; V.picks = []; setWho((V.groups[V.gid] || {}).name || '학생 투표'); hideBar();
  var v = '', busy = false;
  main().innerHTML = '<section class="fadein pin-wrap"><h2 class="h2">🔑 내 PIN을 넣어 주세요</h2>' +
    '<p class="muted center">선생님께 받은 <b>숫자 ' + PIN_LEN + '자리</b>예요. 친구에게 보여 주지 마세요.</p>' +
    '<div class="pin-box" id="pinBox"></div>' +
    '<div class="pin-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(function (k) {
      return '<button class="pin-k' + (k === 'ok' ? ' ok' : k === 'del' ? ' del' : '') + '" data-k="' + k + '">' + (k === 'del' ? '⌫' : k === 'ok' ? '확인' : k) + '</button>';
    }).join('') + '</div><div class="center"><button class="btn ghost sm" id="pinHome">처음으로</button></div></section>';
  $('pinHome').onclick = home;
  function draw() {
    var h = ''; for (var i = 0; i < PIN_LEN; i++) h += '<span class="' + (i < v.length ? 'on' : '') + '">' + (i < v.length ? '●' : '') + '</span>';
    $('pinBox').innerHTML = h;
    main().querySelector('.pin-k.ok').disabled = v.length !== PIN_LEN || busy;
  }
  function press(k) {
    if (busy || V.screen !== 'pin') return;
    if (k === 'del') v = v.slice(0, -1);
    else if (k === 'ok') return check();
    else if (/^[0-9]$/.test(k) && v.length < PIN_LEN) v += k;
    draw();
    if (v.length === PIN_LEN) check();
  }
  function check() {
    if (v.length !== PIN_LEN || busy) return;
    busy = true; draw();
    FB.get('pins/' + v).then(function (who) {
      busy = false;
      var m = String(who || '').match(/^([1-6]-[0-9]{1,2})\/([0-9]{2})$/);
      if (!m) { toast('PIN이 맞지 않아요. 다시 넣어 주세요.'); v = ''; return draw(); }
      var cls = m[1], num = m[2], cl = V.classes[cls];
      if (!cl || cl.mode !== 'ind') { toast('이 PIN의 반은 이 투표에서 개별 투표가 아니에요. 선생님께 알려 주세요.', 4500); v = ''; return draw(); }
      if (V.voted[cls] && V.voted[cls][num]) { toast('이미 투표한 PIN이에요. 한 번만 할 수 있어요.', 4000); v = ''; return draw(); }
      var pin = v; v = ''; draw();
      var md = openModal('<div class="center"><div class="big-num">' + Number(num) + '번</div><p><b>' + esc(clsName(cls)) + ' ' + Number(num) + '번</b>이 맞나요?</p>' +
        '<p class="hint">내가 아니면 [아니요]를 누르고 선생님께 알려 주세요.</p>' +
        '<div class="row center-row"><button class="btn ghost" id="mNo">아니요</button><button class="btn main" id="mYes">네, 맞아요</button></div></div>');
      $('mNo').onclick = md.close;
      $('mYes').onclick = function () { md.close(); V.who = { type: 'stu', cls: cls, num: num, pin: pin }; setWho(clsName(cls)); voteScreen(); };
    }, function (e) { busy = false; console.warn(e); toast('확인하지 못했어요. 인터넷을 확인하고 다시 해 주세요.'); draw(); });
  }
  main().querySelectorAll('.pin-k').forEach(function (b) { b.onclick = function () { press(b.dataset.k); }; });
  // 키보드(블루투스 키보드·맥)로도 입력
  document.onkeydown = function (e) {
    if (V.screen !== 'pin' || document.querySelector('.modal')) return;
    if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') press('ok');
  };
  draw();
}

/* ───────── 학생: 반 고르기 ───────── */
function pickClass() {
  V.screen = 'cls'; var g = V.groups[V.gid] || {}; setWho(g.name || '학생 투표'); hideBar();
  var list = groupCls(V.gid);
  var byG = {};
  list.forEach(function (c) { var gr = c.split('-')[0]; (byG[gr] = byG[gr] || []).push(c); });
  main().innerHTML = '<section class="fadein"><h2 class="h2">우리 반을 골라 주세요</h2>' +
    (list.length ? Object.keys(byG).sort().map(function (gr) {
      return '<div class="grade"><b>' + gr + '학년</b><div class="grid-cls">' +
        byG[gr].map(function (c) { return '<button class="cls-btn" data-c="' + c + '">' + esc(c.split('-')[1]) + '반</button>'; }).join('') + '</div></div>';
    }).join('') : '<p class="muted center">이 투표 대상에 들어 있는 반이 없어요. 선생님께 알려 주세요.</p>') + '</section>';
  main().querySelectorAll('.cls-btn').forEach(function (b) { b.onclick = function () { store('av_last', b.dataset.c); nums(b.dataset.c); }; });
}

/* ───────── 학생: 번호 고르기 ───────── */
function nums(cls) {
  var c = V.classes[cls]; if (!c || c.mode !== 'ind') return home();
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
  $('otherCls').onclick = function () {
    // 이 반이 들어 있는 그룹으로 반 고르기 화면
    var g = groupIds().filter(function (x) { return (V.groups[x].cls || {})[cls] && V.groups[x].how === 'ind'; })[0];
    if (g) { V.gid = g; pickClass(); } else home();
  };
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
  V.screen = 'roles'; V.who = null; V.picks = []; setWho((V.groups[V.gid] || {}).name || '교직원 투표'); hideBar();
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

/* ───────── 고르기 (학생·교직원 공통) ───────── */
function voteScreen() {
  var c = C();
  V.screen = 'vote'; V.picks = []; V.pickWas = c.pick; V.typeWas = c.type;
  // 작품·순위 투표는 사람마다 순서를 섞고, 선거(기호)·설문(보기)은 번호 순서
  V.order = (c.type === 'pick' || c.type === 'rank') ? shuffle(workIds()) : workIds();
  var w = V.who;
  setWho(w.type === 'stu' ? clsName(w.cls) + ' ' + Number(w.num) + '번' : w.r);
  var head = c.type === 'survey'
    ? '<h2 class="h2 q2">' + esc(c.question || '하나를 골라 주세요') + '</h2>' + (c.pick > 1 ? '<p class="muted center">보기 <b>' + c.pick + '개</b>를 골라 주세요</p>' : '')
    : c.type === 'rank'
      ? '<h2 class="h2">좋은 순서대로 <b class="hl">' + c.pick + '개</b>를 골라 주세요</h2>'
      : c.secs.length
        ? '<h2 class="h2">' + c.secs.map(function (x) { return '<b class="hl">' + esc(x) + '</b>'; }).join(' · ') + '<br>부문마다 후보 <b class="hl">1명씩</b>, 모두 ' + c.pick + '명을 골라 주세요</h2>'
        : '<h2 class="h2">마음에 드는 ' + esc(c.T.opt) + ' <b class="hl">' + (c.type === 'elect' ? '1명' : c.pick + '개') + '</b>를 골라 주세요</h2>';
  var tips = [];
  if (anyVideo()) tips.push('영상을 눌러 끝까지 보고 골라요.');
  if (c.type === 'rank') tips.push('<b>처음 고른 것이 1위</b>예요. 1위 ' + c.pts.map(function (p, i) { return (i + 1) + '위 ' + p + '점'; }).join(' · ') + '.');
  if (c.self && hasCls()) tips.push('<b>우리 반 것만 고르면 그 반 표의 점수가 줄어들어요.</b> 정말 좋은 것을 골라 주세요!');
  if (c.secret) tips.push('🔒 비밀투표예요. 누구를 골랐는지 아무도 볼 수 없어요.');
  main().innerHTML = '<section class="fadein">' + head +
    (tips.length ? '<p class="notice">💡 ' + tips.join(' ') + '</p>' : '') +
    '<div class="grid-work' + (c.type === 'survey' && !anyMedia() ? ' plain' : gridCls()) + '" id="gw"></div></section>';
  drawWorks();
  drawBar();
}
function anyVideo() { return workIds().some(function (id) { return V.works[id].yt; }); }
function anyMedia() { return workIds().some(function (id) { return V.works[id].yt || V.works[id].img; }); }
function hasCls() { return workIds().some(function (id) { return V.works[id].cls; }); }
/** 카드 윗부분: 유튜브 썸네일(▶) / 그림 / 둘 다 없으면 큰 번호 */
function mediaHTML(wk, id, badge) {
  if (wk.yt) return '<button class="wk-thumb" data-play="' + id + '" aria-label="' + esc(lbl(wk.no)) + ' 보기"><img src="' + ytThumb(wk.yt) + '" alt="" loading="lazy"><span class="play">▶</span>' + badge + '</button>';
  if (wk.img) return '<button class="wk-thumb img" data-play="' + id + '" aria-label="' + esc(lbl(wk.no)) + ' 크게 보기">' + imgTag(wk.img, ' loading="lazy"') + '<span class="zoom">🔍</span>' + badge + '</button>';
  return '<button class="wk-thumb num" data-play="' + id + '" aria-label="' + esc(lbl(wk.no)) + ' 크게 보기"><span class="bignum">' + wk.no + '</span>' + badge + '</button>';
}
/** 카드 글 부분(번호·제목·설명) — 눌러도 크게 보기. 반반 보기면 글 크기를 칸에 맞춤 */
function infoHTML(wk, id) {
  return '<div class="wk-info" data-play="' + id + '" role="button" tabindex="0"><div class="wk-no">' + esc(lbl(wk.no)) + '</div><div class="wk-t">' + esc(wk.title) + '</div>' +
    (wk.desc ? '<div class="wk-d">' + esc(wk.desc) + '</div>' : '') + '</div>';
}
/** 반반 보기: 화면에 그린 뒤 카드마다 글 크기 맞추기 */
function fitCards(root) {
  if (C().view !== 'half' || !root) return;
  root.querySelectorAll('.wk-info').forEach(function (el) { fitText(el, 26, 13); });
}
window.addEventListener('resize', function () { clearTimeout(window._fitT); window._fitT = setTimeout(function () { fitCards($('gw') || $('tl')); var f = document.querySelector('.pl-fit'); if (f) fitText(f, 40, 15); }, 150); });
function gridCls() { return C().view === 'half' ? ' half' : ''; }
function drawWorks() {
  var c = C(), plain = c.type === 'survey' && !anyMedia(), lastSec = -1;
  $('gw').innerHTML = V.order.map(function (id) {
    // 부문 선거: 부문이 바뀌는 곳에 제목 줄(그리드 한 줄 전체)
    var head = '';
    if (c.secs.length && secOf(V.works[id]) !== lastSec) {
      lastSec = secOf(V.works[id]);
      var picked = V.picks.some(function (x) { return secOf(V.works[x]) === lastSec; });
      head = '<h3 class="sec-h">' + (picked ? '✅ ' : '🗳️ ') + esc(c.secs[lastSec - 1] || '부문 없음') + ' <small>후보 1명 고르기</small></h3>';
    }
    return head + card(id);
  }).join('');
  function card(id) {
    var wk = V.works[id], at = V.picks.indexOf(id), on = at >= 0;
    var badgeTxt = c.type === 'rank' ? (at + 1) + '위' : c.secs.length ? '✓' : String(at + 1);
    var badge = on ? '<span class="badge' + (c.type === 'rank' ? ' rk' : '') + '">' + badgeTxt + '</span>' : '';
    if (plain) {
      return '<button class="opt' + (on ? ' on' : '') + '" data-pick="' + id + '"><span class="opt-no">' + wk.no + '</span><span class="opt-t">' + esc(wk.title) + '</span>' +
        (wk.desc ? '<small>' + esc(wk.desc) + '</small>' : '') + (on ? '<span class="opt-ck">✅</span>' : '') + '</button>';
    }
    return '<article class="wk' + (on ? ' on' : '') + '" data-id="' + id + '">' + mediaHTML(wk, id, badge) +
      '<div class="wk-b">' + infoHTML(wk, id) +
      '<button class="pick' + (on ? ' on' : '') + '" data-pick="' + id + '">' + (on ? (c.type === 'rank' ? '✅ ' + badgeTxt + ' (빼기)' : '✅ 골랐어요') : '☆ 고르기') + '</button></div></article>';
  }
  $('gw').querySelectorAll('[data-play]').forEach(function (b) {
    b.onclick = function () { openPlayer(V.order, V.order.indexOf(b.dataset.play), { onPick: togglePick, isPicked: function (id) { return V.picks.indexOf(id) >= 0; } }); };
  });
  fitCards($('gw'));
  $('gw').querySelectorAll('[data-pick]').forEach(function (b) { b.onclick = function () { togglePick(b.dataset.pick); }; });
}
function togglePick(id) {
  var c = C(), i = V.picks.indexOf(id);
  if (i >= 0) V.picks.splice(i, 1);
  else if (c.secs.length) {
    // 부문 선거: 같은 부문에서 고른 것은 바꾸고, 부문 순서대로 둔다(표의 p1 = 1부문 …)
    var k = secOf(V.works[id]);
    if (!k || k > c.secs.length) { toast('이 후보는 부문이 정해지지 않았어요. 선생님께 알려 주세요.'); return false; }
    V.picks = V.picks.filter(function (x) { return secOf(V.works[x]) !== k; }).concat([id])
      .sort(function (a, b) { return secOf(V.works[a]) - secOf(V.works[b]); });
  }
  else {
    if (c.pick === 1) V.picks = [id];                    // 하나만 고르는 투표는 바로 바꿔 고르기
    else if (V.picks.length >= c.pick) {
      toast(c.pick + '개까지만 고를 수 있어요.\n하나를 빼고 다시 골라 주세요.');
      var bar = $('bar'); bar.classList.remove('shake'); void bar.offsetWidth; bar.classList.add('shake'); return false;
    } else V.picks.push(id);
  }
  drawWorks(); drawBar();
  return true;
}
function drawBar() {
  var c = C(), bar = $('bar'); bar.classList.remove('hidden');
  var chips = [];
  if (c.secs.length) {
    c.secs.forEach(function (nm, j) {
      var id = V.picks.filter(function (x) { return secOf(V.works[x]) === j + 1; })[0];
      chips.push(id ? '<span class="chip on">' + esc(nm) + ' ' + esc(lbl(V.works[id].no)) + '</span>' : '<span class="chip">' + esc(nm) + ' 아직</span>');
    });
  }
  for (var i = 0; i < c.pick && !c.secs.length; i++) {
    var id = V.picks[i], head = c.type === 'rank' ? (i + 1) + '위' : (c.pick > 1 ? (i + 1) + '.' : '');
    chips.push(id ? '<span class="chip on">' + head + ' ' + esc(lbl(V.works[id].no)) + '</span>' : '<span class="chip">' + head + ' 아직</span>');
  }
  bar.innerHTML = '<div class="bar-in"><div class="chips">' + chips.join('') + '</div>' +
    '<button class="btn main big" id="submit"' + (V.picks.length === c.pick ? '' : ' disabled') + '>투표하기 (' + V.picks.length + '/' + c.pick + ')</button></div>';
  $('submit').onclick = confirmVote;
}
function confirmVote() {
  var c = C(); if (V.picks.length !== c.pick) return;
  var m = openModal('<h3>이렇게 투표할까요?</h3>' +
    '<div class="cf' + (c.pick === 1 ? ' one' : '') + '">' + V.picks.map(function (id, i) {
      var w = V.works[id];
      var pic = w.yt ? '<img src="' + ytThumb(w.yt) + '" alt="">' : w.img ? imgTag(w.img) : '<div class="cf-num">' + w.no + '</div>';
      return '<div class="cf-w">' + pic + '<b>' + (c.type === 'rank' ? (i + 1) + '위 · ' : '') + (c.secs.length ? esc(secName(id)) + ' · ' : '') + esc(lbl(w.no)) + '</b><span>' + esc(w.title) + '</span></div>';
    }).join('') + '</div>' +
    '<p class="hint center">한 번 투표하면 바꿀 수 없어요.</p>' +
    '<div class="row center-row"><button class="btn ghost" id="cNo">다시 고르기</button><button class="btn main big" id="cYes">🗳️ 투표하기</button></div>');
  $('cNo').onclick = m.close;
  $('cYes').onclick = function () { $('cYes').disabled = true; m.close(); sendVote(); };
}
function sendVote() {
  var w = V.who, rec = { at: FB.now() };
  V.picks.forEach(function (id, i) { rec['p' + (i + 1)] = id; });
  var path, flag, flagWho;
  if (w.type === 'stu' && w.pin) rec.k = w.pin;   // PIN 투표: 규칙이 pins/{k} = '반/번호' 인지 확인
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
            : w.pin ? '저장하지 못했어요. PIN이 바뀌었거나 연결이 불안해요. 선생님께 알려 주세요.'
            : '저장하지 못했어요. 이미 투표한 번호이거나 연결이 불안해요. 다시 해 주세요.';
      toast(msg, 4500);
      if (w.type === 'staff' && isOpen() && !flagWho()) { V.key = ''; store('av_sk', null); }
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
  function go() { clearInterval(timer); if (w.type === 'stu') { if (w.pin) pinScreen(); else nums(w.cls); } else home(); }
  $('next').onclick = go;
  if (w.type === 'stu') { $('cd').textContent = '(' + t + ')'; timer = setInterval(function () { t--; if (V.screen !== 'done') return clearInterval(timer); if (t <= 0) go(); else $('cd').textContent = '(' + t + ')'; }, 1000); }
}

/* ───────── 담임 일괄 입력: 반 고르기 ───────── */
function tallyPick() {
  V.screen = 'tallyPick'; setWho((V.groups[V.gid] || {}).name || '학급 일괄 입력'); hideBar();
  var list = groupCls(V.gid);
  main().innerHTML = '<section class="fadein"><h2 class="h2">입력할 반을 골라 주세요</h2>' +
    '<p class="muted center">거수로 센 표를 반 전체 한 번에 넣어요. ✓ 표시는 이미 입력한 반이에요.</p>' +
    '<div class="grid-cls big">' + list.map(function (c) {
      var d = !!V.tallied[c];
      return '<button class="cls-btn' + (d ? ' done' : '') + '" data-c="' + c + '"' + (d ? ' disabled' : '') + '>' + esc(clsName(c)) + (d ? ' ✓' : '') + '</button>';
    }).join('') + '</div>' + (list.length ? '' : '<p class="muted center">이 투표 대상에 들어 있는 반이 없어요.</p>') + keyRow() + '</section>';
  bindKeyRow(tallyPick);
  main().querySelectorAll('.cls-btn:not(.done)').forEach(function (b) { b.onclick = function () { tallyScreen(b.dataset.c); }; });
}

/* ───────── 담임 일괄 입력: 작품마다 손 든 학생 수 ─────────
   순위 매기기는 '가장 좋은 1개에만 손 들기'(1위 점수), 그 밖은 한 사람이 pick개에 손 들기 */
function tallyScreen(cls) {
  var cl = V.classes[cls]; if (!cl) return home();
  var c = C();
  V.screen = 'tally'; V.who = { type: 'tally', cls: cls }; V.pickWas = c.pick; V.typeWas = c.type; setWho(clsName(cls) + ' 일괄 입력');
  var ids = listIds(), n = cl.n, hands = c.type === 'rank' ? 1 : c.pick, max = n * hands;
  var cnt = {}; ids.forEach(function (id) { cnt[id] = 0; });
  var how = c.type === 'rank' ? '학생 한 명이 <b>가장 좋은 1개</b>에만 손을 들어요(1위 점수로 계산).'
    : c.secs.length ? '학생 한 명이 <b>부문마다 1명</b>에게 손을 들어요(부문마다 합계 최대 ' + n + '표).'
      : '학생 한 명이 <b>' + hands + '개</b>에 손을 들어요.';
  var lastSec = -1;
  main().innerHTML = '<section class="fadein"><h2 class="h2">' + esc(clsName(cls)) + ' · 손 든 학생 수</h2>' +
    (c.type === 'survey' && c.question ? '<p class="q center">' + esc(c.question) + '</p>' : '') +
    '<div class="notice">📺 함께 본 뒤, 하나씩 손 든 학생 수를 넣어 주세요. ' + how + '<br>' +
    '학생 수 <b>' + n + '명</b> → 합계는 최대 <b>' + max + '표</b>, 하나에 최대 <b>' + n + '표</b>예요.</div>' +
    (anyVideo() ? '<div class="center" style="margin:10px 0"><button class="btn ghost sm" id="tPlay">📺 모두 보기 (연속 재생)</button></div>' : '') +
    /* 개별 투표와 같은 카드(썸네일을 누르면 영상 재생) — 아래 [☆ 고르기] 대신 − 숫자 ＋ */
    '<div class="grid-work tgrid' + gridCls() + '" id="tl">' + ids.map(function (id) {
      var w = V.works[id], sh = '';
      if (c.secs.length && secOf(w) !== lastSec) { lastSec = secOf(w); sh = '<h3 class="sec-h">🗳️ ' + esc(c.secs[lastSec - 1] || '부문 없음') + '</h3>'; }
      return sh + '<article class="wk" data-card="' + id + '">' + mediaHTML(w, id, '') +
        '<div class="wk-b">' + infoHTML(w, id) +
        '<div class="step tstep"><button data-d="-1" data-id="' + id + '" aria-label="한 명 빼기">−</button><input type="number" inputmode="numeric" min="0" max="' + n + '" value="0" data-in="' + id + '" aria-label="손 든 학생 수"><button data-d="1" data-id="' + id + '" aria-label="한 명 더하기">＋</button></div></div></article>';
    }).join('') + '</div>' + keyRow() + '</section>';
  var plOpt = { count: { get: function (id) { return cnt[id]; }, set: function (id, v) { setVal(id, v); }, max: n } };   // 영상 창에서도 − 숫자 ＋
  if ($('tPlay')) $('tPlay').onclick = function () { openPlayer(ids, 0, plOpt); };
  main().querySelectorAll('#tl [data-play]').forEach(function (b) { b.onclick = function () { openPlayer(ids, ids.indexOf(b.dataset.play), plOpt); }; });
  fitCards($('tl'));
  bindKeyRow(function () { tallyScreen(cls); });
  function sum() { var s = 0; ids.forEach(function (id) { s += cnt[id]; }); return s; }
  /** 부문 선거: 합계가 학생 수를 넘은 부문 이름 */
  function overSec() {
    if (!c.secs.length) return '';
    var per = {}; ids.forEach(function (id) { var k = secOf(V.works[id]); per[k] = (per[k] || 0) + cnt[id]; });
    return c.secs.filter(function (nm, j) { return (per[j + 1] || 0) > n; }).join(', ');
  }
  /* 아래 막대는 한 번만 만들고 글자·버튼 상태만 바꾼다.
     (통째로 다시 그리면, 숫자 칸에서 바로 [입력 완료]를 누를 때 칸을 벗어나며 막대가 바뀌어 누른 게 사라진다) */
  var b0 = $('bar'); b0.classList.remove('hidden');
  b0.innerHTML = '<div class="bar-in"><div class="chips"><span class="chip on" id="tSum"></span><span class="err" id="tOver"></span></div>' +
    '<button class="btn main big" id="tSend">입력 완료</button></div>';
  $('tSend').onclick = function () { syncInputs(); send(); };
  function bar() {
    var s = sum(), os = overSec(), over = s > max || !!os;
    $('tSum').textContent = '합계 ' + s + ' / 최대 ' + max + '표';
    $('tSum').className = 'chip ' + (over ? 'bad' : 'on');
    $('tOver').textContent = os ? os + ' 합계가 학생 수보다 많아요' : over ? '합계가 너무 많아요' : '';
    $('tSend').disabled = s === 0 || over;
  }
  function setVal(id, v, keepTyping) {
    v = Math.max(0, Math.min(n, Math.floor(Number(v) || 0)));
    cnt[id] = v;
    var inp = main().querySelector('[data-in="' + id + '"]');
    if (inp && !keepTyping && String(inp.value) !== String(v)) inp.value = v;
    var card = main().querySelector('[data-card="' + id + '"]'); if (card) card.classList.toggle('on', v > 0);   // 손 든 수가 있으면 카드 강조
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
    var s = sum(); if (!s || s > max || overSec()) return;
    var rowsH = ids.filter(function (id) { return cnt[id] > 0; }).map(function (id) { return '<li>' + esc(lbl(V.works[id].no)) + ' · ' + esc(V.works[id].title) + ' — <b>' + cnt[id] + '표</b></li>'; }).join('');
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

/* ───────── 보기 창 (이전·다음, 고르기 버튼) ─────────
   유튜브는 화면 안에서 재생, 그림은 크게, 둘 다 없으면 제목·설명 */
/* opt: { onPick, isPicked } = 개별 투표의 [고르기] / { count: {get, set, max} } = 일괄 입력의 − 숫자 ＋ / null = 보기만 */
function openPlayer(list, idx, opt) {
  opt = opt || null;
  var cn = opt && opt.count;
  var m = openModal('<div id="pl"></div>', { wide: true, onClose: function () { if (V.pl === m) V.pl = null; } });
  V.pl = m;
  function draw() {
    var id = list[idx], w = V.works[id]; if (!w) return m.close();
    var picked = opt && !cn && opt.isPicked(id);
    var half = C().view === 'half' && !w.yt;   // 영상은 넓게 봐야 하므로 반반에서 뺌
    var body = w.yt ? '<div class="vbox"><iframe src="' + ytEmbed(w.yt, true) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="' + esc(lbl(w.no)) + '"></iframe></div>'
      : w.img ? '<div class="pl-img">' + imgTag(w.img) + '</div>'
        : '<div class="pl-txt"><div class="bignum">' + w.no + '</div></div>';
    var top = half
      ? '<p class="pl-cnt muted">' + (idx + 1) + ' / ' + list.length + '</p>' +
        '<div class="pl-half"><div class="pl-l">' + (w.img ? imgTag(w.img) : '<div class="pl-txt"><div class="bignum">' + w.no + '</div></div>') + '</div>' +
        '<div class="pl-r"><div class="pl-fit"><div class="pl-no">' + esc(lbl(w.no)) + '</div><div class="pl-t">' + esc(w.title) + '</div>' +
        (w.desc ? '<div class="pl-d">' + esc(w.desc) + '</div>' : '') + '</div></div></div>'
      : '<h3>' + esc(lbl(w.no)) + ' · ' + esc(w.title) + ' <small class="muted">(' + (idx + 1) + '/' + list.length + ')</small></h3>' + body +
        (w.desc ? '<p class="pl-desc">' + esc(w.desc) + '</p>' : '');
    $('pl').innerHTML = top +
      '<div class="pl-nav"><button class="btn ghost" id="plPrev"' + (idx > 0 ? '' : ' disabled') + '>◀ 이전</button>' +
      (cn ? '<div class="step tstep plstep"><button data-pd="-1" aria-label="한 명 빼기">−</button><input type="number" inputmode="numeric" min="0" max="' + cn.max + '" value="' + cn.get(id) + '" id="plCnt" aria-label="손 든 학생 수"><button data-pd="1" aria-label="한 명 더하기">＋</button></div>'
        : opt ? '<button class="btn ' + (picked ? 'yellow' : 'main') + '" id="plPick">' + (picked ? '✅ 골랐어요 (빼기)' : '☆ 고르기') + '</button>' : '<span></span>') +
      '<button class="btn ghost" id="plNext"' + (idx < list.length - 1 ? '' : ' disabled') + '>다음 ▶</button></div>' +
      (w.yt ? '<p class="hint center">영상이 안 나오면 학교 인터넷에서 유튜브가 막혀 있는지 확인해 주세요.</p>' : '');
    if (half) {
      // 사진이 늦게 뜨면 칸 크기가 바뀔 수 있어 한 번 더 맞춤
      var fit = function () { fitText($('pl').querySelector('.pl-fit'), 40, 15); };
      fit(); var im = $('pl').querySelector('.pl-l img'); if (im && !im.complete) im.onload = fit;
    }
    $('plPrev').onclick = function () { idx--; draw(); };
    $('plNext').onclick = function () { idx++; draw(); };
    if (cn) {
      // 숫자만 바꾼다(창을 다시 그리면 보던 영상이 처음부터 다시 나오므로)
      var inp = $('plCnt');
      var put = function (v) { cn.set(id, v); inp.value = cn.get(id); };
      $('pl').querySelectorAll('[data-pd]').forEach(function (b) { b.onclick = function () { put(cn.get(id) + Number(b.dataset.pd)); }; });
      inp.onfocus = function () { inp.select(); };
      inp.onchange = function () { put(inp.value); };
    }
    else if (opt) $('plPick').onclick = function () { if (opt.onPick(id)) draw(); };
  }
  draw();
}
