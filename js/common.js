/**
 * 만능 투표 — 공통 도구 (투표·관리자·결과·설정 화면이 함께 쓴다)
 *
 *  - 시작 신호(fbReady), 연결 표시, 알림(toast), 저장(store), 글자 안전하게(esc), 창(openModal)
 *  - 투표 종류(TYPES)와 설정 읽기(cfgOf): 선거·N개 고르기·순위 매기기·설문
 *  - 기본 학급·투표 대상(첫 화면 버튼)·교직원 목록 (처음 관리자 화면에 들어오면 이 값으로 채운다)
 *  - 유튜브 주소 → 영상 ID (parseYT), 미리보기 그림·재생 주소
 *  - ⭐ 점수 계산 calcScores: 단순 득표 + 설정 반영 점수(순위 점수 × 그룹 가중치 × 자기 반 몰표 보정)
 *    + 개표방송용 시간순 사건(events) — 관리자 화면이 쓰고, tools/test-score.cjs로 시험한다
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
/** 오류를 사람 말로 — 원래 코드는 콘솔에만 남긴다 (2026-12-20 디자인 검토) */
function errWhy(e) {
  try { console.warn(e); } catch (x) {}
  var c = String((e && (e.code || e.message)) || e || '');
  if (/permission/i.test(c)) return '권한이 없어요. ⚙️ 설정에서 보안 규칙을 새로 게시해 주세요';
  if (/network|unavailable|offline|failed to fetch|timeout/i.test(c)) return '인터넷 연결을 확인하고 다시 시도해 주세요';
  return '잠시 뒤 다시 시도해 주세요';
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
   투표 종류
   pick  : 정해진 개수(1~5)만큼 고르기 (작품 투표 등)
   elect : 선거 — 후보 1명, 화면에 '기호 ○번', 기본 비밀투표(관리자 화면에도 누가 누구를 골랐는지 안 보임)
           부문 선거(config.secs = '차기 6학년,차기 5학년'): 부문마다 1명씩 → 고를 개수 = 부문 수.
           후보마다 works.sec = 부문 번호(1부터). 표의 p1 = 1부문 후보, p2 = 2부문 후보 …(규칙이 확인)
   rank  : 순위 매기기 — 고른 순서대로 1위·2위… 순위 점수
   survey: 설문 — 질문 하나에 보기 고르기(찬반·객관식), 결과는 % 위주
   ──────────────────────────────────────────────────────────── */
var TYPES = {
  pick:   { name: '작품·후보 고르기', ico: '🎬', opt: '작품', desc: '정해진 개수만큼 고르기 (예: 공익광고 2편)' },
  elect:  { name: '선거',             ico: '🗳️', opt: '후보', desc: '후보 1명 고르기 · 기호 번호 · 비밀투표' },
  rank:   { name: '순위 매기기',      ico: '🥇', opt: '작품', desc: '고른 순서대로 1위·2위… 순위 점수' },
  survey: { name: '찬반·설문',        ico: '📋', opt: '보기', desc: '질문 하나에 보기 고르기 (찬성/반대 등)' }
};
var MAX_PICK = 5;
var DEFAULT_N = 25;
var MAX_N = 40;
var DEFAULT_TOL = 2;

/** config를 읽기 쉬운 모양으로 (빈 값은 기본값으로 채움 — 예전 공익광고 설정도 그대로 읽힌다) */
function cfgOf(c) {
  c = c || {};
  var type = TYPES[c.type] ? c.type : 'pick';
  var secs = type === 'elect' ? secsOf(c.secs) : [];
  var pick = type === 'elect' ? Math.max(1, secs.length) : Math.max(1, Math.min(MAX_PICK, Math.floor(Number(c.pick) || (type === 'survey' ? 1 : 2))));
  var pts = String(c.rankPts || '').split(/[^0-9.]+/).map(Number).filter(function (x) { return x > 0; });
  if (type === 'rank') { while (pts.length < pick) pts.push(Math.max(1, pick - pts.length)); pts = pts.slice(0, pick); }
  else pts = [];
  // ⏰ 자동 마감(2026-12-16): closeAt(서버 시각 ms)이 지나면 open 이어도 닫힌 것으로 본다(보안 규칙도 그 뒤 표를 거절)
  var closeAt = Number(c.closeAt) || 0, nowT = (typeof window !== 'undefined' && window.FB && window.FB.now) ? window.FB.now() : Date.now();
  var ended = !!(closeAt && nowT >= closeAt);
  return {
    title: c.title || '우리 학교 투표',
    open: !!c.open && !ended, closeAt: closeAt, ended: !!c.open && ended, type: type, T: TYPES[type], pick: pick, pts: pts,
    preview: !c.open && !!c.preview,                               // 👀 미리 보기 공개: 닫혀 있을 때만 — 후보·작품만 보고 투표는 못 함
    secs: secs,                                                    // 부문 이름들(부문 선거일 때만 2개 이상, 아니면 [])
    self: c.self === undefined ? type === 'pick' : !!c.self,      // 자기 반 몰표 보정 (예전 설정은 켜짐)
    tol: Number(c.tol) > 0 ? Number(c.tol) : DEFAULT_TOL,
    useW: !!c.useW,                                                // 그룹별 가중치
    secret: c.secret === undefined ? type === 'elect' : !!c.secret,
    question: c.question || '',
    prize: c.prize === undefined ? (type === 'elect' ? '🎉 당선을 축하해요!' : '🍪 학급 전체에 간식을 드려요!') : String(c.prize),
    stuPin: !!c.stuPin,                                            // 학생 PIN 투표(반·번호 대신 PIN 6자리, 규칙이 pins 와 비교)
    view: c.view === 'half' ? 'half' : 'card',                     // 후보 보기: card(사진 위·글 아래) | half(사진 왼쪽·글 오른쪽 반반)
    keyAt: c.keyAt || 0
  };
}
/** 부문 글 '차기 6학년, 차기 5학년' → ['차기 6학년','차기 5학년'] (2~5개일 때만 부문 선거) */
function secsOf(t) {
  var a = String(t || '').split(/[,\n]/).map(function (x) { return x.trim().slice(0, 20); }).filter(Boolean).slice(0, MAX_PICK);
  return a.length >= 2 ? a : [];
}
/** 후보의 부문 번호(1부터, 없으면 0) */
function secOf(w) { var n = Math.floor(Number(w && w.sec) || 0); return n > 0 ? n : 0; }
/** 순위 점수 문자열 기본값: 3개면 "3,2,1" */
function defaultPts(k) { var a = []; for (var i = k; i >= 1; i--) a.push(i); return a.join(','); }

/* ────────────────────────────────────────────────────────────
   기본값 — 한려초 2026 (관리자 ⚙️ 설정에서 바꿀 수 있다)
   ──────────────────────────────────────────────────────────── */
var DEFAULT_CLASSES = ['1-1', '2-1', '3-1', '3-2', '4-1', '4-2', '5-1', '5-2', '5-3', '6-1', '6-2'];
/** 투표 대상(첫 화면 버튼). how: tally=담임 거수 일괄 입력 / ind=학생 한 명씩 번호로 / staff=교직원 직책으로 */
var DEFAULT_GROUPS = [
  { name: '1~3학년', sub: '담임 선생님 일괄 입력(거수)', ico: '✋', how: 'tally', cls: ['1-1', '2-1', '3-1', '3-2'], w: 1 },
  { name: '4~6학년', sub: '학생 한 명씩 투표', ico: '👦👧', how: 'ind', cls: ['4-1', '4-2', '5-1', '5-2', '5-3', '6-1', '6-2'], w: 1 },
  { name: '교직원', sub: '직책으로 투표', ico: '🧑‍🏫', how: 'staff', cls: [], w: 1 }
];
var HOWS = { tally: '담임 일괄 입력(거수)', ind: '학생 한 명씩(번호)', staff: '교직원(직책)' };
/** 교직원 직책 기본 목록. 'N-M'이 들어 있으면 그 반 담임으로 보고 몰표 보정 때 그 반 표로 함께 센다 */
var DEFAULT_STAFF = [
  '교장', '교감',
  '1-1 담임', '2-1 담임', '3-1 담임', '3-2 담임', '4-1 담임', '4-2 담임',
  '5-1 담임', '5-2 담임', '5-3 담임', '6-1 담임', '6-2 담임',
  '교과전담 1', '교과전담 2', '보건교사', '영양교사', '행정실장', '행정실 주무관'
];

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
/** 투표 기록 하나에서 고른 것들(순서대로) 꺼내기 — p1…p5, 예전 기록(a, b)도 읽는다 */
function picksOf(v) {
  if (!v) return [];
  if (v.p1) { var out = []; for (var i = 1; i <= MAX_PICK; i++) if (v['p' + i]) out.push(v['p' + i]); return out; }
  return [v.a, v.b].filter(Boolean);
}
/** 작품 라벨: 선거는 '기호 3번', 그 밖은 '작품 3' / '보기 3' */
function optLabel(type, no) { return type === 'elect' ? '기호 ' + no + '번' : (TYPES[type] || TYPES.pick).opt + ' ' + no; }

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
   📷 사진 첨부
   GitHub(공개 저장소)에 올리지 않고, 작게 줄인 JPEG 글자(data:image/jpeg;base64,…)로
   works/{id}/img 에 바로 저장한다. 모든 아이패드가 works 를 읽으므로 크기를 꼭 줄인다.
   ──────────────────────────────────────────────────────────── */
var PHOTO_MAX = 480;        // 긴 변 최대 px — 카드·개표방송에 충분
var PHOTO_LIMIT = 190000;   // 글자 수 상한 (규칙은 200000)
/** 파일 → Promise<data URL>. 가로세로 비율 유지, 너무 크면 화질을 낮춰 다시 줄임 */
function shrinkPhoto(file) {
  return new Promise(function (ok, no) {
    if (!file || !/^image\//.test(file.type || 'image/')) return no(new Error('사진 파일이 아니에요.'));
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      URL.revokeObjectURL(url);
      var w = im.naturalWidth, h = im.naturalHeight;
      if (!w || !h) return no(new Error('사진을 읽지 못했어요.'));
      var side = PHOTO_MAX, q = 0.82, out = '';
      // 큰 사진·복잡한 사진은 화질 → 크기 순으로 낮춰 상한 안에 들게 함
      for (var tries = 0; tries < 6; tries++) {
        var s = Math.min(1, side / Math.max(w, h)), cw = Math.round(w * s), ch = Math.round(h * s);
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);   // 투명 PNG 배경이 검게 되지 않게
        g.drawImage(im, 0, 0, cw, ch);
        out = cv.toDataURL('image/jpeg', q);
        if (out.length <= PHOTO_LIMIT) return ok(out);
        if (q > 0.6) q -= 0.12; else side = Math.round(side * 0.8);
      }
      no(new Error('사진이 너무 커요. 다른 사진을 골라 주세요.'));
    };
    im.onerror = function () { URL.revokeObjectURL(url); no(new Error('이 사진 형식은 열 수 없어요. JPG·PNG로 골라 주세요.')); };
    im.src = url;
  });
}
/** 그림 값이 저장 가능한지: 첨부 사진(data:) 또는 https 주소 */
function isImgVal(s) { return /^data:image\/jpeg;base64,/.test(s) ? s.length <= PHOTO_LIMIT : /^https:\/\//.test(s) && s.length <= 500; }
/** 글이 상자(el) 높이·너비에 꼭 맞게 글자 크기를 max→min px 사이에서 줄인다(반반 보기용).
 *  상자는 높이가 정해져 있어야 함(CSS). 글이 짧으면 크게, 길면 작게 */
function fitText(el, max, min) {
  if (!el || !el.clientHeight) return;
  var lo = min, hi = max;
  el.style.fontSize = hi + 'px';
  if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) return;
  // 이분 탐색: 넘치지 않는 가장 큰 크기
  for (var i = 0; i < 8; i++) {
    var mid = (lo + hi) / 2; el.style.fontSize = mid + 'px';
    if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) lo = mid; else hi = mid;
  }
  el.style.fontSize = Math.floor(lo) + 'px';
}
/** <img> 태그 — 외부 주소는 출처(Referer)를 안 보내야 네이버 블로그 등 사진이 안 깨짐 */
function imgTag(src, extra) { return '<img src="' + esc(src) + '" alt="" referrerpolicy="no-referrer"' + (extra || '') + '>'; }

/* ────────────────────────────────────────────────────────────
   ⭐ 점수 계산
   ────────────────────────────────────────────────────────────
   입력
     works   : { 작품ID: { no, title, cls? } }               cls = 출품(소속) 반. 없으면 몰표 보정 대상 아님
     ballots : [ { cls, w, picks:[작품ID…], at } ]             학생·교직원 한 명의 표 (picks는 고른 순서)
               cls = 투표한 사람의 반(교직원은 담임 반 또는 ''), w = 그룹 가중치
     tallies : [ { cls, w, counts:{작품ID: 손 든 수}, at } ]    담임 거수 일괄 입력
     opt     : { pick, pts:[1위 점수, 2위 점수…], self, tol, useW }

   단순 득표(raw)  : 고른 횟수. 1번 고르면 1. (순위·가중치·보정 없음)
   설정 점수(score): 한 번 고를 때마다  순위 점수(순위 매기기일 때, 아니면 1) × 그룹 가중치(useW일 때, 아니면 1)
                    × 자기 반 보정 w (self일 때)
     자기 반 보정 — 반마다
       b  = 그 반 작품 수 ÷ 전체 작품 수                    (아무 편견 없이 골랐을 때 자기 반이 뽑힐 비율)
       r  = 그 반이 자기 반 작품에 준 점수 ÷ 그 반이 준 전체 점수
       허용선 = min(1, tol × b)
       w  = r ≤ 허용선 이면 1, 넘으면 허용선 ÷ r      → 자기 반에서 받는 점수에 상한선이 생긴다(몰표해도 소용없음)
   거수 입력: 순위 매기기에서는 '가장 좋은 1개에 손 들기' = 1위 점수, 그 밖에는 손 하나 = 1번 고름.

   돌려주는 것: rows(작품별), cls(반별 보정 표), raw·score 순위와 1위,
   events(개표방송: 시간순 [시각, 작품ID, raw, score, 투표한 반, 일괄 입력이면 1])
   ──────────────────────────────────────────────────────────── */
function calcScores(works, ballots, tallies, opt) {
  works = works || {}; ballots = ballots || []; tallies = tallies || [];
  if (typeof opt !== 'object' || opt === null) opt = { tol: opt, self: true, pick: 2 };   // 예전 호출 방식(tol 숫자)
  var tol = Number(opt.tol) > 0 ? Number(opt.tol) : DEFAULT_TOL;
  var pts = opt.pts && opt.pts.length ? opt.pts : null;
  var pick = opt.pick || 2;
  var nSec = opt.secs || 0;   // 부문 선거: 부문 수(표의 i번째 = i+1 부문 후보여야 함), 순위·1위도 부문마다

  var ids = Object.keys(works);
  var totalWorks = ids.length;
  var perCls = {};
  ids.forEach(function (id) { var c = works[id].cls; if (c) perCls[c] = (perCls[c] || 0) + 1; });

  /* 1) 표를 한 줄씩 펼친다: {from, to, n(고른 횟수), base(가중치·순위 반영 점수), at} */
  var flat = [];
  ballots.forEach(function (b) {
    var p = (b && b.picks) || [];
    var seen = {}, ok = p.length === pick && p.every(function (id, i) { if (seen[id] || !works[id] || (nSec && secOf(works[id]) !== i + 1)) return false; seen[id] = 1; return true; });
    if (!ok) return;                                                 // 비정상 투표는 빼고 센다
    var w = opt.useW ? (Number(b.w) > 0 ? Number(b.w) : 1) : 1;
    p.forEach(function (id, i) { flat.push({ from: b.cls || '', to: id, n: 1, base: (pts ? pts[i] : 1) * w, at: b.at || 0 }); });
  });
  tallies.forEach(function (t) {
    var w = opt.useW ? (Number(t.w) > 0 ? Number(t.w) : 1) : 1;
    Object.keys((t && t.counts) || {}).forEach(function (id) {
      var n = Math.max(0, Math.floor(Number(t.counts[id]) || 0));
      if (n && works[id]) flat.push({ from: t.cls || '', to: id, n: n, base: n * (pts ? pts[0] : 1) * w, at: t.at || 0, tally: true });
    });
  });

  /* 2) 반별 자기 반 투표율 → 자기 반 1점의 가치 w (점수 기준) */
  var cls = {};
  flat.forEach(function (f) {
    if (!f.from) return;
    var c = cls[f.from] || (cls[f.from] = { total: 0, own: 0, votes: 0, ownVotes: 0 });
    c.total += f.base; c.votes += f.n;
    if (works[f.to].cls && works[f.to].cls === f.from) { c.own += f.base; c.ownVotes += f.n; }
  });
  Object.keys(cls).forEach(function (k) {
    var c = cls[k];
    c.works = perCls[k] || 0;
    c.b = totalWorks ? c.works / totalWorks : 0;
    c.allow = Math.min(1, tol * c.b);
    c.r = c.total ? c.own / c.total : 0;
    c.w = (!opt.self || c.r === 0 || c.r <= c.allow + 1e-9) ? 1 : c.allow / c.r;
  });

  /* 3) 작품별 점수 + 개표방송 사건 */
  var rows = {};
  ids.forEach(function (id) {
    var w = works[id];
    rows[id] = { id: id, no: w.no, title: w.title, cls: w.cls || '', sec: secOf(w), raw: 0, score: 0, own: 0, other: 0 };
  });
  var events = [];
  flat.forEach(function (f) {
    var r = rows[f.to], own = f.from && r.cls && f.from === r.cls;
    var s = own ? f.base * cls[f.from].w : f.base;
    r.raw += f.n; r.score += s;
    if (own) r.own += f.n; else r.other += f.n;
    events.push([f.at, f.to, f.n, Math.round(s * 1000) / 1000, f.from, f.tally ? 1 : 0]);
  });
  events.sort(function (a, b) { return a[0] - b[0]; });
  var list = ids.map(function (id) { var r = rows[id]; r.score = Math.round(r.score * 100) / 100; r.adj = r.score; return r; });

  /* 4) 순위: 점수 높은 순, 같으면 작품 번호 순. 같은 점수는 같은 등수(1,1,3)
        부문 선거는 부문마다 따로 1위부터(부문 순서대로 이어 붙임) */
  function ranked(key) {
    var arr = list.slice().sort(function (a, b) { return (nSec ? a.sec - b.sec : 0) || b[key] - a[key] || a.no - b.no; });
    var out = [], prev = null, rank = 0, sec = -1, start = 0;
    arr.forEach(function (r, i) {
      if (nSec && r.sec !== sec) { sec = r.sec; start = i; prev = null; }
      if (prev === null || r[key] !== prev) { rank = i - start + 1; prev = r[key]; }
      out.push({ id: r.id, no: r.no, title: r.title, cls: r.cls, sec: r.sec, score: r[key], rank: rank });
    });
    return out;
  }
  function winners(rk) {
    var top = rk.filter(function (r) { return r.rank === 1 && r.score > 0; });
    if (!top.length) return { works: [], classes: [] };
    var cs = []; top.forEach(function (r) { if (r.cls && cs.indexOf(r.cls) < 0) cs.push(r.cls); });
    return { works: top, classes: cs };
  }
  var raw = ranked('raw'), score = ranked('score');
  var totalVotes = 0; flat.forEach(function (f) { totalVotes += f.n; });
  return {
    rows: list, cls: cls, raw: raw, score: score, adj: score, rawWin: winners(raw), scoreWin: winners(score), adjWin: winners(score),
    events: events, totalWorks: totalWorks, totalVotes: totalVotes, tol: tol
  };
}

/* node 시험용 (브라우저에서는 무시) */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calcScores: calcScores, secsOf: secsOf, secOf: secOf, parseYT: parseYT, staffCls: staffCls, clsName: clsName, clsSort: clsSort, cfgOf: cfgOf, picksOf: picksOf };
}
