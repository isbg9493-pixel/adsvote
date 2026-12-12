/**
 * 공익광고 투표 — 공통 도구 (투표·관리자·결과·설정 화면이 함께 쓴다)
 *
 *  - 시작 신호(fbReady), 연결 표시, 알림(toast), 저장(store), 글자 안전하게(esc), 창(openModal)
 *  - 기본 학급·교직원 목록 (처음 관리자 화면에 들어오면 이 값으로 채운다)
 *  - 유튜브 주소 → 영상 ID (parseYT), 미리보기 그림·재생 주소
 *  - ⭐ 점수 계산 calcScores: 단순 득표 + 보정 점수(자기 반 몰표 보정) — 관리자 화면이 쓰고, tools/test-score.mjs로 시험한다
 *
 * 이 파일은 일반 스크립트다(모듈 아님). node에서 시험할 수 있게 맨 아래에서 module.exports도 내보낸다.
 */
'use strict';

/* ── 시작 신호: fb.js(모듈)가 연결을 마치면 풀린다 ── */
var fbReady = (typeof window !== 'undefined')
  ? new Promise(function (res, rej) { window.__fbResolve = res; window.__fbReject = rej; })
  : null;
function setConn(ok) { var c = document.getElementById('conn'); if (c) c.classList.toggle('bad', !ok); }
if (typeof window !== 'undefined') window.setConn = setConn;

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function store(k, v) {
  try {
    if (v === undefined) { var s = localStorage.getItem(k); return s == null ? null : JSON.parse(s); }
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  } catch (e) { return null; }
}
function toast(msg, ms) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
}
/** 지금 주소의 폴더 */
function baseURL() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
/** 다른 화면 주소: 기본 Firebase가 아니면 ?fb= 를 붙여 준다 */
function pageURL(page, params) {
  var p = new URLSearchParams(params || {});
  if (window.FB && window.FB.fbParam) p.set('fb', window.FB.fbParam);
  var s = p.toString();
  return baseURL() + page + (s ? '?' + s : '');
}
function pad2(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
/** 배열 섞기 (원본은 그대로) */
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
/** 창 열기: 내용 HTML → .modal 덮개. 닫기 함수를 돌려준다 */
function openModal(html, opt) {
  opt = opt || {};
  var m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = '<div class="sheet' + (opt.wide ? ' wide' : '') + '">' + (opt.noClose ? '' : '<button class="x" type="button" aria-label="닫기">✕</button>') + html + '</div>';
  document.body.appendChild(m);
  function close() { if (m.parentNode) m.parentNode.removeChild(m); if (opt.onClose) opt.onClose(); }
  var x = m.querySelector('.x'); if (x) x.onclick = close;
  if (!opt.noClose) m.addEventListener('click', function (e) { if (e.target === m) close(); });
  return { el: m, close: close };
}

/** Firebase 연결 실패 화면 */
function fbFail(err) {
  var code = String(err && (err.code || err.message) || err);
  var msg = code === 'NO_CONFIG'
    ? '이 주소에는 Firebase 연결 정보가 없어요. 선생님이 알려 준 주소(QR)로 다시 들어와 주세요. (담당 선생님이라면 setup.html에서 연결부터 해 주세요)'
    : /operation-not-allowed|admin-restricted/.test(code)
      ? 'Firebase에서 "익명 로그인"이 꺼져 있어요. 설정 안내 2단계를 확인해 주세요.'
      : '연결하지 못했어요 (' + code + '). 인터넷을 확인하고 새로고침해 주세요.';
  document.body.innerHTML = '<div class="fail"><div class="fail-ico">🗳️</div><h2>연결할 수 없어요</h2><p>' + esc(msg) + '</p>' +
    '<button class="btn main" onclick="location.reload()">새로고침</button></div>';
}

/* ────────────────────────────────────────────────────────────
   기본값 — 한려초 2026 (관리자 ⚙️ 설정에서 바꿀 수 있다)
   mode: 'ind' = 학생 한 명씩 투표 / 'tally' = 담임 선생님이 거수로 세어 한꺼번에 입력
   ──────────────────────────────────────────────────────────── */
var DEFAULT_N = 25;
var MAX_N = 40;
var DEFAULT_CLASSES = [
  ['1-1', 'tally'], ['2-1', 'tally'], ['3-1', 'tally'], ['3-2', 'tally'],
  ['4-1', 'ind'], ['4-2', 'ind'],
  ['5-1', 'ind'], ['5-2', 'ind'], ['5-3', 'ind'],
  ['6-1', 'ind'], ['6-2', 'ind']
];
/** 교직원 직책 기본 목록. 'N-M'이 들어 있으면 그 반 담임으로 보고 그 반 투표로 함께 센다 */
var DEFAULT_STAFF = [
  '교장', '교감',
  '1-1 담임', '2-1 담임', '3-1 담임', '3-2 담임', '4-1 담임', '4-2 담임',
  '5-1 담임', '5-2 담임', '5-3 담임', '6-1 담임', '6-2 담임',
  '교과전담 1', '교과전담 2', '보건교사', '영양교사', '행정실장', '행정실 주무관'
];
var DEFAULT_TOL = 2;

/** 학급 ID('5-1') → '5학년 1반' */
function clsName(cid) {
  var m = String(cid || '').match(/^(\d)-(\d{1,2})$/);
  return m ? m[1] + '학년 ' + m[2] + '반' : String(cid || '');
}
/** 직책 글에서 학급 찾기: '5-1 담임' / '5학년 1반 담임' → '5-1' */
function staffCls(role) {
  var s = String(role || '');
  var m = s.match(/([1-6])\s*-\s*(\d{1,2})/) || s.match(/([1-6])\s*학년\s*(\d{1,2})\s*반/);
  return m ? m[1] + '-' + Number(m[2]) : '';
}
/** 학급 정렬: 학년 → 반 */
function clsSort(a, b) {
  var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return pa[0] - pb[0] || pa[1] - pb[1];
}

/* ────────────────────────────────────────────────────────────
   유튜브
   ──────────────────────────────────────────────────────────── */
/** 유튜브 주소(보통·짧은 주소·쇼츠·임베드) 또는 영상 ID → 11자리 ID. 못 찾으면 '' */
function parseYT(s) {
  s = String(s || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  var m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
function ytThumb(id) { return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; }
/** 아이패드에서 화면 안에서 재생(playsinline), 끝나고 다른 채널 추천 줄이기(rel=0) */
function ytEmbed(id, autoplay) {
  return 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1&rel=0&modestbranding=1' + (autoplay ? '&autoplay=1' : '');
}

/* ────────────────────────────────────────────────────────────
   ⭐ 점수 계산
   ────────────────────────────────────────────────────────────
   입력
     works   : { 작품ID: { no, title, cls } }          cls = 출품한 반('5-1')
     ballots : [ { cls: '5-1' 또는 '', picks: [작품ID, 작품ID] } ]   학생 한 명·교직원 한 명의 투표
               (cls가 비어 있으면 어느 반에도 속하지 않는 표 → 언제나 1점)
     tallies : [ { cls: '2-1', counts: { 작품ID: 표 수 } } ]          담임 거수 일괄 입력
     tol     : 허용 배수 (기본 2)

   단순 득표(raw) : 1표 = 1점
   보정 점수(adj) : 반마다
     b  = 그 반 작품 수 ÷ 전체 작품 수                 (아무 편견 없이 골랐을 때 자기 반이 뽑힐 비율)
     r  = 그 반이 자기 반 작품에 준 표 ÷ 그 반 전체 표  (실제 자기 반 투표율)
     허용선 = min(1, tol × b)
     w  = r ≤ 허용선 이면 1, 넘으면 허용선 ÷ r        (자기 반 표 1표의 점수)
     → 자기 반에서 받는 점수는 '허용선 × 그 반 전체 표'를 넘지 못한다(몰표해도 상한선)
     다른 반 작품에 준 표는 언제나 1점.
   ──────────────────────────────────────────────────────────── */
function calcScores(works, ballots, tallies, tol) {
  works = works || {}; ballots = ballots || []; tallies = tallies || [];
  tol = Number(tol); if (!(tol > 0)) tol = DEFAULT_TOL;

  var ids = Object.keys(works);
  var totalWorks = ids.length;
  var perCls = {};                                   // 반별 작품 수
  ids.forEach(function (id) { var c = works[id].cls; perCls[c] = (perCls[c] || 0) + 1; });

  /* 1) 표를 한 줄로 펼친다: {from: 투표한 반, to: 작품ID, n: 표 수} */
  var flat = [];
  ballots.forEach(function (b) {
    var p = (b && b.picks) || [];
    if (p.length !== 2 || p[0] === p[1] || !works[p[0]] || !works[p[1]]) return;   // 비정상 투표는 빼고 센다
    flat.push({ from: b.cls || '', to: p[0], n: 1 }, { from: b.cls || '', to: p[1], n: 1 });
  });
  tallies.forEach(function (t) {
    Object.keys((t && t.counts) || {}).forEach(function (id) {
      var n = Math.max(0, Math.floor(Number(t.counts[id]) || 0));
      if (n && works[id]) flat.push({ from: t.cls || '', to: id, n: n });
    });
  });

  /* 2) 반별 자기 반 투표율 → 1표 가치 w */
  var cls = {};
  flat.forEach(function (f) {
    if (!f.from) return;
    var c = cls[f.from] || (cls[f.from] = { total: 0, own: 0 });
    c.total += f.n;
    if (works[f.to].cls === f.from) c.own += f.n;
  });
  Object.keys(cls).forEach(function (k) {
    var c = cls[k];
    c.works = perCls[k] || 0;
    c.b = totalWorks ? c.works / totalWorks : 0;
    c.allow = Math.min(1, tol * c.b);
    c.r = c.total ? c.own / c.total : 0;
    c.w = (c.r === 0 || c.r <= c.allow + 1e-9) ? 1 : c.allow / c.r;
  });

  /* 3) 작품별 점수 */
  var rows = {};
  ids.forEach(function (id) {
    var w = works[id];
    rows[id] = { id: id, no: w.no, title: w.title, cls: w.cls, raw: 0, adj: 0, own: 0, other: 0 };
  });
  flat.forEach(function (f) {
    var r = rows[f.to];
    r.raw += f.n;
    if (f.from && f.from === r.cls) { r.own += f.n; r.adj += f.n * cls[f.from].w; }
    else { r.other += f.n; r.adj += f.n; }
  });
  var list = ids.map(function (id) { var r = rows[id]; r.adj = Math.round(r.adj * 100) / 100; return r; });

  /* 4) 순위: 점수 높은 순, 같으면 작품 번호 순. 같은 점수는 같은 등수(1,1,3) */
  function ranked(key) {
    var arr = list.slice().sort(function (a, b) { return b[key] - a[key] || a.no - b.no; });
    var out = [], prev = null, rank = 0;
    arr.forEach(function (r, i) {
      if (prev === null || r[key] !== prev) { rank = i + 1; prev = r[key]; }
      out.push({ id: r.id, no: r.no, title: r.title, cls: r.cls, score: r[key], rank: rank });
    });
    return out;
  }
  function winners(rk) {
    if (!rk.length || !(rk[0].score > 0)) return { works: [], classes: [] };
    var top = rk.filter(function (r) { return r.rank === 1; });
    var cs = []; top.forEach(function (r) { if (cs.indexOf(r.cls) < 0) cs.push(r.cls); });
    return { works: top, classes: cs };
  }
  var raw = ranked('raw'), adj = ranked('adj');
  var totalVotes = 0; flat.forEach(function (f) { totalVotes += f.n; });
  return { rows: list, cls: cls, raw: raw, adj: adj, rawWin: winners(raw), adjWin: winners(adj), totalWorks: totalWorks, totalVotes: totalVotes, tol: tol };
}

/* node 시험용 (브라우저에서는 무시) */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calcScores: calcScores, parseYT: parseYT, staffCls: staffCls, clsName: clsName, clsSort: clsSort };
}
