/**
 * 결과 발표 화면 (result.html) — 교실 TV용
 *
 *  - public/result(관리자가 [결과 공개하기]로 저장한 순위)만 읽는다. 투표 원본은 읽지 못한다(규칙).
 *  - [🥁 결과 발표] → 3·2·1 → 아래 등수부터 한 장씩 → 1위 학급 + 꽃가루
 *  - 공개가 바뀌면(다시 공개·내리기) 자동으로 처음 화면으로 돌아간다
 */
'use strict';

var RS = { res: null, timers: [] };
var main = function () { return $('main'); };

fbReady.then(function () {
  FB.on('public/result', function (v) { RS.res = v || null; clearTimers(); stopFx(); idle(); },
    function () { main().innerHTML = '<div class="fail"><div class="fail-ico">🏆</div><h2>결과를 불러오지 못했어요</h2><p>새로고침해 주세요.</p></div>'; });
}, fbFail);

function clearTimers() { RS.timers.forEach(clearTimeout); RS.timers = []; }
function later(fn, ms) { RS.timers.push(setTimeout(fn, ms)); }

function idle() {
  var r = RS.res;
  if (!r || !r.rows || !r.rows.length) {
    main().innerHTML = '<section class="wait fadein"><div class="w-ico">🗳️</div><h1>결과 발표를 기다리고 있어요</h1><p>투표가 끝나면 이 화면에 결과가 나와요.</p></section>';
    return;
  }
  main().innerHTML = '<section class="wait fadein"><p class="r-tag">' + esc(r.title) + '</p><h1>두구두구… 결과 발표!</h1>' +
    '<p>총 <b>' + r.total + '</b>표가 모였어요.</p><button class="btn yellow big" id="go">🥁 결과 발표</button>' +
    '<button class="btn ghost sm skip" id="skip">바로 보기</button></section>';
  $('go').onclick = countdown;
  $('skip').onclick = function () { board(true); };
}

function countdown() {
  var n = 3;
  function step() {
    if (n === 0) return board(false);
    main().innerHTML = '<div class="cd pop">' + n + '</div>';
    n--; later(step, 900);
  }
  step();
}

/** 순위판: 아래 등수부터 한 장씩 보여 주고 마지막에 1위 학급 */
function board(instant) {
  var r = RS.res, rows = r.rows.slice();
  var tops = rows.filter(function (x) { return x.rank === 1; });
  var rest = rows.filter(function (x) { return x.rank !== 1; });
  var wins = (r.winners || []).map(clsName);
  main().innerHTML = '<section class="rb"><p class="r-tag">' + esc(r.title) + ' · ' + (r.mode === 'raw' ? '득표수 기준' : '공정 보정 점수 기준') + '</p>' +
    '<div class="winner hide" id="win"><div class="trophy">🏆</div><small>' + (wins.length > 1 ? '공동 1위 학급' : '최고 작품 수상 학급') + '</small>' +
      '<h1>' + wins.map(esc).join(' · ') + '</h1>' +
      '<div class="top-works">' + tops.map(function (x) { return '<div class="tw">작품 ' + x.no + ' · ' + esc(x.title) + (r.showScore ? ' <b>' + x.score + (r.mode === 'raw' ? '표' : '점') + '</b>' : '') + '</div>'; }).join('') + '</div>' +
      '<p class="snack">🍪 학급 전체에 간식을 드려요! 축하합니다!</p></div>' +
    '<div class="list" id="list">' + rest.slice().reverse().map(function (x, i) {
      return '<div class="it hide" data-i="' + i + '"><span class="rk">' + x.rank + '위</span><span class="t"><b>작품 ' + x.no + '</b> ' + esc(x.title) + '</span><span class="c">' + esc(clsName(x.cls)) + '</span>' +
        (r.showScore ? '<span class="s">' + x.score + (r.mode === 'raw' ? '표' : '점') + '</span>' : '') + '</div>';
    }).join('') + '</div></section>';
  var items = main().querySelectorAll('.it');
  if (instant) { items.forEach(function (el) { el.classList.remove('hide'); }); $('win').classList.remove('hide'); fx(); return; }
  items.forEach(function (el, i) { later(function () { el.classList.remove('hide'); el.classList.add('pop'); }, 500 + i * 1100); });
  later(function () { $('win').classList.remove('hide'); $('win').classList.add('pop'); fx(); }, 500 + items.length * 1100 + 900);
}

/* ───────── 꽃가루 (캔버스, 7초) ───────── */
var FX = { raf: 0 };
function stopFx() { cancelAnimationFrame(FX.raf); var c = $('fx'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); }
function fx() {
  var c = $('fx'), g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
  var cols = ['#ffc93c', '#3b5bdb', '#ff6b6b', '#22c48a', '#ffffff', '#9b7bff'];
  var ps = []; for (var i = 0; i < 180; i++) ps.push({ x: Math.random() * W, y: -Math.random() * H, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, s: 6 + Math.random() * 8, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: cols[i % cols.length] });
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
