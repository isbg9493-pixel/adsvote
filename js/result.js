/**
 * 결과 발표 화면 (result.html) — 교실 TV용 개표방송
 *
 *  - public/result(관리자가 [결과 공개하기]로 저장한 것)만 읽는다. 투표 원본은 읽지 못한다(규칙).
 *    ev = 표가 들어온 시간 순서대로 [처음부터 지난 초, 작품ID, 값, (일괄 입력이면 반)]
 *  - 처음 화면: 연출(📺 막대 / 🏃 달리기 / 🏊 수영 / 🏎️ 자동차)과 개표 시간 고르기 → [개표 시작]
 *  - 개표: 표를 시간 순서대로 하나씩 더한다. 실제 시간 간격(밤사이 등)은 건너뛰고 '표 순서'로 고르게 진행,
 *    처음엔 천천히 → 가운데 빠르게 → 마지막 10%는 다시 천천히(긴장감). 화면 위에 그 표가 들어온 실제 시각을 보여 준다.
 *  - 레인 연출은 '최종 1위 점수 = 결승선'이라 마지막 표에서 1위가 결승선을 밟는다. 막대 연출은 지금 1위 = 가득.
 *  - 끝나면 1위(당선·수상 학급) + 꽃가루 + 순위표. 공개가 바뀌면 처음 화면으로 돌아간다.
 */
'use strict';

var RS = { res: null, theme: '', dur: 0, raf: 0, playing: false };
var main = function () { return $('main'); };
var COLORS = ['#ff5d5d', '#3b82f6', '#ffc93c', '#22c48a', '#a855f7', '#ff8a3d', '#06b6d4', '#ec4899', '#84cc16', '#94a3b8', '#f43f5e', '#6366f1'];
var THEMES = {
  bar: { name: '📺 방송 막대 레이스', ico: '' },
  run: { name: '🏃 달리기 트랙', ico: '🏃' },
  swim: { name: '🏊 수영 레인', ico: '🏊' },
  car: { name: '🏎️ 자동차 경주', ico: '🏎️' }
};
var MAX_LANES = 10;

fbReady.then(function () {
  FB.on('public/result', function (v) {
    RS.res = v || null; stop();
    if (v) { RS.theme = RS.theme || v.theme || 'bar'; RS.dur = RS.dur || v.dur || 60; }
    idle();
  }, function () { main().innerHTML = '<div class="fail"><div class="fail-ico">🏆</div><h2>결과를 불러오지 못했어요</h2><p>새로고침해 주세요.</p></div>'; });
}, fbFail);

function stop() { RS.playing = false; cancelAnimationFrame(RS.raf); stopFx(); document.body.className = 'rbody'; }
function optName(o) { return RS.res.type === 'elect' ? '기호 ' + o.no + '번' : RS.res.type === 'survey' ? '' : '작품 ' + o.no; }
function unit() { return RS.res.unit || (RS.res.mode === 'raw' ? '표' : '점'); }
function fmt(n) { return Math.round(n * 10) / 10; }

/* ───────── 처음 화면 ───────── */
function idle() {
  var r = RS.res;
  if (!r || !r.opts) {
    main().innerHTML = '<section class="wait fadein"><div class="w-ico">🗳️</div><h1>결과 발표를 기다리고 있어요</h1><p>투표가 끝나면 이 화면에 개표방송이 나와요.</p></section>';
    return;
  }
  main().innerHTML = '<section class="wait fadein"><p class="r-tag">' + esc(r.title) + '</p>' +
    (r.question ? '<p class="r-q">' + esc(r.question) + '</p>' : '') +
    '<h1>📺 개표방송</h1><p>총 <b>' + r.total + '</b>표 · ' + (r.mode === 'raw' ? '득표수 기준' : '설정 점수 기준') + '</p>' +
    '<div class="th-pick">' + Object.keys(THEMES).map(function (k) {
      return '<button class="th' + (RS.theme === k ? ' on' : '') + '" data-th="' + k + '">' + THEMES[k].name + '</button>';
    }).join('') + '</div>' +
    '<div class="dur-pick">개표 시간 ' + [30, 60, 90, 120].map(function (s) {
      return '<button class="du' + (RS.dur === s ? ' on' : '') + '" data-du="' + s + '">' + (s < 60 ? s + '초' : (s / 60) + '분') + '</button>';
    }).join('') + '</div>' +
    '<button class="btn yellow big" id="go">▶ 개표 시작</button><button class="btn ghost sm skip" id="skip">결과만 바로 보기</button></section>';
  main().querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { RS.theme = b.dataset.th; idle(); }; });
  main().querySelectorAll('[data-du]').forEach(function (b) { b.onclick = function () { RS.dur = Number(b.dataset.du); idle(); }; });
  $('go').onclick = function () { countdown(race); };
  $('skip').onclick = finale;
}
function countdown(next) {
  var n = 3;
  (function step() {
    if (n === 0) return next();
    main().innerHTML = '<div class="cd pop">' + n + '</div>';
    n--; setTimeout(step, 850);
  })();
}

/* ───────── 개표 레이스 ───────── */
function race() {
  var r = RS.res, ids = Object.keys(r.opts).sort(function (a, b) { return r.opts[a].no - r.opts[b].no; });
  var ev = (r.ev || []).map(function (e) { return { t: e[0], id: e[1], v: Number(e[2]) || 0, box: e[3] || '' }; }).filter(function (e) { return r.opts[e.id]; });
  var final = {}; ids.forEach(function (id) { final[id] = 0; }); ev.forEach(function (e) { final[e.id] += e.v; });
  var finalMax = Math.max.apply(null, ids.map(function (id) { return final[id]; }).concat([1e-9]));
  var finalTotal = 0; ids.forEach(function (id) { finalTotal += final[id]; });
  var color = {}; ids.forEach(function (id, i) { color[id] = COLORS[i % COLORS.length]; });
  var lanes = Math.min(MAX_LANES, ids.length);
  var th = RS.theme, isBar = th === 'bar';

  document.body.className = 'rbody th-' + th;
  main().innerHTML = '<section class="live">' +
    '<header class="lv-head"><span class="lv-badge">● LIVE</span><b class="lv-title">' + esc(r.title) + '</b>' +
      '<span class="lv-clock" id="clock"></span></header>' +
    (r.question ? '<p class="lv-q">' + esc(r.question) + '</p>' : '') +
    '<div class="lv-prog"><span>개표율 <b id="pct">0%</b></span><i class="lv-bar"><i id="pbar"></i></i><span id="cnt">0 / ' + r.total + '표</span></div>' +
    '<div class="track" id="track" style="--lanes:' + lanes + '">' + 
      ids.map(function (id) {
        var o = r.opts[id];
        return '<div class="lane" data-id="' + id + '" style="--c:' + color[id] + '">' +
          '<div class="ln-name"><span class="ln-rk"></span><b>' + esc(optName(o)) + '</b> <span>' + esc(o.title) + '</span>' + (o.cls ? '<small>' + esc(clsName(o.cls)) + '</small>' : '') + '</div>' +
          '<div class="ln-road">' + (isBar ? '<i class="ln-fill"></i>' : '<i class="ln-trail"></i><span class="ln-mover">' + THEMES[th].ico + '</span>') + '</div>' +
          '<div class="ln-val"><b class="v"></b><small class="p"></small></div></div>';
      }).join('') + '</div>' +
    '<div class="ticker" id="ticker"></div>' +
    '<div class="lv-ctl"><button class="btn ghost sm" id="pause">⏸ 잠깐 멈춤</button><button class="btn ghost sm" id="fast">⏩ 결과로</button></div></section>';

  var laneEl = {}; main().querySelectorAll('.lane').forEach(function (el) { laneEl[el.dataset.id] = el; });
  var cur = {}, shown = {}; ids.forEach(function (id) { cur[id] = 0; shown[id] = 0; });
  var done = 0, leader = '', started = performance.now(), pausedAt = 0, pausedTotal = 0, lastTick = '', lastLeadTick = 0;
  // 줄 순서: 레인 연출은 실제 경기처럼 자기 레인 고정(작품이 많아 다 못 보일 때만 순위대로),
  //          막대 연출은 순위대로 — 다만 0.8초에 한 번만 바꿔서 비슷할 때 줄이 깜박이며 겹치지 않게
  var fixedLanes = !isBar && ids.length <= MAX_LANES, shownOrder = ids.slice(), lastSort = 0;
  var D = RS.dur * 1000, E = ev.length;
  RS.playing = true;

  $('pause').onclick = function () {
    if (pausedAt) { pausedTotal += performance.now() - pausedAt; pausedAt = 0; this.textContent = '⏸ 잠깐 멈춤'; }
    else { pausedAt = performance.now(); this.textContent = '▶ 계속'; }
  };
  $('fast').onclick = function () { stop(); finale(); };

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

  function frame(now) {
    if (!RS.playing) return;
    if (pausedAt) { RS.raf = requestAnimationFrame(frame); return; }
    var p = Math.min(1, (now - started - pausedTotal) / D);
    var target = E ? Math.round(curve(p) * E) : 0;
    while (done < target) {
      var e = ev[done++]; cur[e.id] += e.v;
      if (e.box) tick('📦 ' + clsName(e.box) + ' 투표함 개표! ' + optName(r.opts[e.id]) + ' +' + fmt(e.v), false);
    }
    // 화면 값은 부드럽게 따라감
    var tot = 0; ids.forEach(function (id) { shown[id] += (cur[id] - shown[id]) * 0.18; if (Math.abs(cur[id] - shown[id]) < 0.01) shown[id] = cur[id]; tot += cur[id]; });
    var order = ids.slice().sort(function (a, b) { return cur[b] - cur[a] || r.opts[a].no - r.opts[b].no; });
    var nowMax = Math.max(cur[order[0]], 1e-9);
    // 선두 바뀜 알림 (처음 10%는 자주 바뀌므로 조용히)
    if (cur[order[0]] > 0 && order[0] !== leader && (order.length < 2 || cur[order[0]] > cur[order[1]])) {
      if (leader && p > 0.1 && now - lastLeadTick > 1500) { tick('🔥 선두 교체! ' + optName(r.opts[order[0]]) + ' ' + r.opts[order[0]].title, true); lastLeadTick = now; }
      leader = order[0];
    }
    if (!fixedLanes && now - lastSort > 800) { shownOrder = order; lastSort = now; }
    var rankOf = {}; order.forEach(function (id, i) { rankOf[id] = i; });
    shownOrder.forEach(function (id, row) {
      var rank = rankOf[id];
      var el = laneEl[id], v = shown[id];
      var vis = row < lanes;
      el.style.transform = 'translateY(' + (vis ? row : lanes) * 100 + '%)';
      el.style.opacity = vis ? 1 : 0;
      el.classList.toggle('lead', rank === 0 && cur[id] > 0);
      el.querySelector('.ln-rk').textContent = (rank + 1);
      var frac = isBar ? v / nowMax : v / finalMax;
      if (isBar) el.querySelector('.ln-fill').style.width = (Math.max(0, frac) * 100) + '%';
      else { el.style.setProperty('--x', Math.max(0, Math.min(1, frac))); }
      el.querySelector('.v').textContent = (r.showScore || r.type === 'survey' ? (unit() === '표' ? Math.round(v) : fmt(v)) + unit() : '');   // 표는 정수로
      el.querySelector('.p').textContent = tot ? Math.round(cur[id] / tot * 1000) / 10 + '%' : '';
    });
    var pr = E ? done / E : 1;
    $('pct').textContent = Math.round(pr * 1000) / 10 + '%';
    $('pbar').style.width = pr * 100 + '%';
    $('cnt').textContent = Math.round(pr * r.total) + ' / ' + r.total + '표';
    $('clock').textContent = done ? clockText(ev[done - 1]) + ' 표까지' : '';
    if (p >= 1 && done >= E && ids.every(function (id) { return Math.abs(shown[id] - cur[id]) < 0.02; })) {
      RS.playing = false;
      setTimeout(function () { if (!RS.playing) finale(); }, 1600);
      tick('🏁 개표 완료!', true);
      return;
    }
    RS.raf = requestAnimationFrame(frame);
  }
  RS.raf = requestAnimationFrame(frame);
}

/* ───────── 마지막: 1위 + 순위표 ───────── */
function finale() {
  var r = RS.res; if (!r) return;
  document.body.className = 'rbody';
  var rows = r.rows || [], tops = rows.filter(function (x) { return x.rank === 1; });
  var wins = (r.winners || []).map(clsName);
  var head = r.type === 'elect' ? (tops.length > 1 ? '공동 1위' : '🎉 당선') : r.type === 'survey' ? '가장 많이 고른 답' : wins.length ? (wins.length > 1 ? '공동 1위 학급' : '최고 작품 수상 학급') : (tops.length > 1 ? '공동 1위' : '1위');
  var big = r.type === 'survey' || r.type === 'elect' || !wins.length
    ? tops.map(function (x) { return (r.type === 'elect' ? '기호 ' + x.no + '번 ' : '') + x.title; }).join(' · ')
    : wins.join(' · ');
  var sum = 0; rows.forEach(function (x) { sum += Number(x.score) || 0; });
  main().innerHTML = '<section class="rb"><p class="r-tag">' + esc(r.title) + ' · ' + (r.mode === 'raw' ? '득표수 기준' : '설정 점수 기준') + '</p>' +
    (r.question ? '<p class="r-q">' + esc(r.question) + '</p>' : '') +
    '<div class="winner pop"><div class="trophy">🏆</div><small>' + esc(head) + '</small><h1>' + esc(big || '-') + '</h1>' +
      (r.type !== 'survey' && r.type !== 'elect' ? '<div class="top-works">' + tops.map(function (x) {
        return '<div class="tw">' + esc(optName(x)) + ' · ' + esc(x.title) + (r.showScore ? ' <b>' + x.score + unit() + '</b>' : '') + '</div>';
      }).join('') + '</div>' : (r.showScore && tops[0] ? '<div class="tw"><b>' + tops[0].score + unit() + '</b></div>' : '')) +
      (r.prize ? '<p class="snack">' + esc(r.prize) + '</p>' : '') + '</div>' +
    '<div class="list">' + rows.filter(function (x) { return x.rank !== 1; }).map(function (x) {
      return '<div class="it fadein"><span class="rk">' + x.rank + '위</span><span class="t"><b>' + esc(optName(x)) + '</b> ' + esc(x.title) + '</span><span class="c">' + (x.cls ? esc(clsName(x.cls)) : '') + '</span>' +
        (r.showScore ? '<span class="s">' + x.score + unit() + '</span>' : '') + '</div>';
    }).join('') + '</div>' +
    '<div class="center-row2"><button class="btn ghost sm skip" id="again">↺ 개표방송 다시 보기</button></div></section>';
  $('again').onclick = function () { stopFx(); idle(); };
  fx();
}

/* ───────── 꽃가루 (캔버스, 7초) ───────── */
var FX = { raf: 0 };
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
