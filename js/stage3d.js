/**
 * 만능 투표 — 개표방송 3D 운동장 (window.Stage3D, 모듈)
 *
 * 와글와글 팀게임(teamgamewagle)의 3D 무대(js/stage3d.js)를 가져와 개표방송에 맞게 줄인 것.
 *  - 밤 운동장(관중석·조명탑·만국기·별) + 후보(작품)마다 꼬마 캐릭터 한 명
 *  - 개표 중: 옆에서 보는 경기장 — 왼쪽 출발 → 오른쪽 도착으로 달린다. 최종 1위 점수 = 결승선이라 마지막 표에서 1위가 결승선을 밟는다
 *    레인 전광판(이름·표·득표율)은 화면 왼쪽 세로 줄, 레인마다 그 높이에
 *  - 끝나면 시상대: 3등 → 2등 → 1등 차례로 단이 솟고, 1위는 왕관
 *  - 캐릭터는 번호로 모양이 정해짐(머리 10종 × 머리색 × 피부 × 소품), 윗옷 = 색 + 등번호(작품·기호 번호)
 * 종목(theme): run 달리기 · swim 수영(물에 잠기고 자유형, 레인 로프·출발대·도착 벽) · car 자동차(차에 타고 운전, 아스팔트·연석)
 * 쓰는 법(result.js): Stage3D.on 이 true 일 때만
 *   Stage3D.ready(labels, nums, theme) → Stage3D.race(values, max, tags, live) → Stage3D.podium(top, rest) / Stage3D.idle()
 *   tags = 캐릭터 머리 위 이름표 HTML 배열(result.js 가 만든다). 점수·순위 계산은 하지 않는다(받은 값만 그림).
 * 못 켜는 때(three.js 못 받음·WebGL 없음·작은 화면·주소 ?3d=0): Stage3D.on = false → result.js 가 2D 달리기로 그린다.
 */
/* three.js 0.170: 저장소 안 파일(vendor/)을 먼저 — 학교망이 외부 주소를 막아도 3D 가 켜지게(2026-12-16). 못 읽으면 예전처럼 CDN */
const CDN = [new URL('../vendor/three.module.min.js', import.meta.url).href, 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', 'https://unpkg.com/three@0.170.0/build/three.module.js'];
const Stage3D = (window.Stage3D = { on: false });
/* Stage3D._S = 내부 상태(시험에서 위치·속도를 읽으려고) — S 선언 뒤에 붙임 */
let THREE, renderer, scene, camera, clock, tagLayer, GRAD, G = {};
const S = { key: '', visible: false, n: 0, names: [], chars: [], mode: '', steps: [], trackG: null, laneW: 1.6,
  cam: { p: [0, 4, 16], l: [0, 2, 0], tp: [0, 4, 16], tl: [0, 2, 0] }, shift: [0, 0], tshift: [0, 0], t: 0, final: null };
Stage3D._S = S;
/* 개표 경기장은 옆에서 본다: 왼쪽(START_X) 출발 → 오른쪽(FINISH_X) 도착. 레인은 앞뒤(z)로 쌓임 — 1번 레인이 맨 뒤(화면 위) */
const START_X = -15, FINISH_X = 15;   // 트랙 길이 30 (짧으면 어색해서 길게)
const BACK_Z = -9;                     // 쉬는 화면에서 캐릭터가 물러나 서는 곳

/* ---------- 작은 도구 ---------- */
const lerp = (a, b, k) => a + (b - a) * k;
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const col = (hex) => new THREE.Color(hex);
const teamCol = (i, n) => new THREE.Color().setHSL(((Math.round(i * 360 / n) + 18) % 360) / 360, 0.85, 0.62, THREE.SRGBColorSpace);   // common.js teamColor 와 같은 색
const toon = (c, o) => { const m = new THREE.MeshToonMaterial(Object.assign({ color: c, gradientMap: GRAD }, o)); m.userData.base = m.color.clone(); return m; };
const basic = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
const mesh = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); return o; };
function canvasTex(w, hgt, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt; draw(cv.getContext('2d'), w, hgt);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- 운동장 ---------- */
function buildWorld() {
  scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (c, w, hh) => { const g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#070d2e'); g.addColorStop(0.55, '#12227a'); g.addColorStop(1, '#2a43b8'); c.fillStyle = g; c.fillRect(0, 0, w, hh); });
  scene.fog = new THREE.Fog(0x121f6b, 34, 80);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1d4a36, 1.25));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.7); sun.position.set(-7, 13, 9); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x7f9dff, 0.7); rim.position.set(9, 6, -12); scene.add(rim);
  // 잔디 + 멀리 관중석
  const grass = mesh(new THREE.PlaneGeometry(160, 120), toon(0x1f7a4d)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; scene.add(grass);
  const crowd = canvasTex(512, 96, (c, w, hh) => {
    c.fillStyle = '#0d1647'; c.fillRect(0, 0, w, hh); const R = rng(7), cs = ['#ffd23f', '#ff5a45', '#36d99a', '#f5f7ff', '#6f8cff', '#ff9ecb'];
    for (let i = 0; i < 900; i++) { c.fillStyle = cs[(R() * cs.length) | 0]; c.globalAlpha = 0.35 + R() * 0.5; c.beginPath(); c.arc(R() * w, 10 + R() * (hh - 16), 2 + R() * 2.2, 0, 7); c.fill(); }
  });
  crowd.wrapS = THREE.RepeatWrapping; crowd.repeat.x = 3;
  const stand = mesh(new THREE.BoxGeometry(90, 7, 3), basic(0xffffff, { map: crowd }), 0, 3.2, -24); stand.rotation.x = -0.18; scene.add(stand);
  scene.add(mesh(new THREE.BoxGeometry(90, 1.2, 0.4), toon(0xf5f7ff), 0, 0.6, -21.4));   // 관중석 앞 흰 담
  // 조명탑 두 개 (빛 번짐은 더하기 섞기 판)
  const glow = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,240,190,.55)'); g.addColorStop(1, 'rgba(255,240,190,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  [-1, 1].forEach((s) => {
    scene.add(mesh(new THREE.CylinderGeometry(0.18, 0.28, 14, 8), toon(0x55608f), s * 19, 7, -20));
    scene.add(mesh(new THREE.BoxGeometry(3.4, 1.6, 0.5), basic(0xfff6c9), s * 19, 14.4, -20));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }));
    sp.position.set(s * 19, 14.4, -19.5); sp.scale.set(15, 15, 1); scene.add(sp);
  });
  // 별
  const sg = new THREE.BufferGeometry(), sp = [], R = rng(3);
  for (let i = 0; i < 260; i++) sp.push((R() - 0.5) * 150, 14 + R() * 40, -30 - R() * 30);
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.8, fog: false })));
  // 만국기 두 줄
  const flagC = [0xffd23f, 0xff5a45, 0x36d99a, 0xf5f7ff, 0x6f8cff];
  [[-19, 9.6, 19, 9.6, -19.8, 1.5], [-19, 8.3, 19, 8.3, -19.6, 1.3]].forEach((L, li) => {   // 관중석 바로 위에 낮게 — 제목 글자와 겹치지 않게
    const N = 34, pts = [];
    for (let k = 0; k <= N; k++) { const u = k / N; pts.push(new THREE.Vector3(lerp(L[0], L[2], u), lerp(L[1], L[3], u) - Math.sin(u * Math.PI) * L[5], L[4])); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf5f7ff })));
    for (let k = 0; k < N; k++) {
      const a = pts[k], b = pts[k + 1], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([a.x + 0.12, a.y, a.z, b.x - 0.12, b.y, b.z, (a.x + b.x) / 2, (a.y + b.y) / 2 - 0.8, a.z], 3));
      scene.add(new THREE.Mesh(g, basic(flagC[(k + li * 2) % flagC.length], { side: THREE.DoubleSide })));
    }
  });
  // 시상대 세 단 (평소에는 땅속)
  const stepGeo = new THREE.BoxGeometry(1.9, 1, 1.5); stepGeo.translate(0, 0.5, 0);
  [[0, 1.75, '1', 0xffd23f], [-2.0, 1.25, '2', 0xdfe6f5], [2.0, 0.9, '3', 0xe8a56b]].forEach((d, k) => {
    const face = canvasTex(128, 128, (c) => { c.fillStyle = '#' + col(d[3]).getHexString(); c.fillRect(0, 0, 128, 128); c.fillStyle = '#0b1440'; c.font = '900 96px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d[2], 64, 70); });
    const side = toon(d[3]), front = toon(0xffffff, { map: face });
    const m = new THREE.Mesh(stepGeo, [side, side, toon(0xfffdf2), side, front, side]);
    m.position.set(d[0], 0, 0); m.scale.y = 0.001; m.visible = false; scene.add(m);
    S.steps.push({ m, x: d[0], full: d[1], h: 0, th: 0 });
  });
}
/** 레인 z 자리 (1번 = 맨 뒤) */
function laneZ(i) { return -S.n * S.laneW / 2 + (i + 0.5) * S.laneW; }
/** 경기장: 레인 수·종목(run 달리기 · swim 수영 · car 자동차)이 바뀌면 다시 만든다.
    옆에서 보는 경기장 — 왼쪽 출발, 오른쪽 도착. 뒤쪽에 '출발'·'도착' 간판, 앞쪽 바닥에 큰 글자 */
const OV = { SLN: 20, R0: 5, LW: 1.4, zc: -4 };   // 개표: 후보 수에 따라 레인 폭·가운데를 정함(관중석 담 z=-21.4 안쪽)
/* ---------- 🏟️ 타원(원형) 트랙 공용 (2026-12-20, 이어달리기·와글와글·개표 같은 모양) ----------
   위에서 보면 경기장 트랙: 앞 직선(카메라 쪽) 가운데가 출발·도착선, 오른쪽(+x)으로 달려 반대쪽으로 돌아 한 바퀴.
   OV = {SLN 직선 길이, R0 가장 안쪽 반지름, LW 레인 폭, zc 타원 가운데 z} — 앱마다 정함. 1번이 가장 안쪽 레인 */
function ovalAt(r, p) {   // 반지름 r 길 위 p(0~1) 자리 → {x, z(가운데 기준), hx, hz(진행 방향), curve}
  const SLN = OV.SLN, P = 2 * SLN + 2 * Math.PI * r, h = SLN / 2;
  let d = ((p % 1) + 1) % 1 * P;
  if (p >= 1) d = P;
  if (d <= h) return { x: d, z: r, hx: 1, hz: 0, curve: 0 };
  d -= h; if (d <= Math.PI * r) { const a = d / r; return { x: h + r * Math.sin(a), z: r * Math.cos(a), hx: Math.cos(a), hz: -Math.sin(a), curve: 1 }; }
  d -= Math.PI * r; if (d <= SLN) return { x: h - d, z: -r, hx: -1, hz: 0, curve: 0 };
  d -= SLN; if (d <= Math.PI * r) { const a = d / r; return { x: -h - r * Math.sin(a), z: -r * Math.cos(a), hx: -Math.cos(a), hz: Math.sin(a), curve: 1 }; }
  d -= Math.PI * r; return { x: -h + d, z: r, hx: 1, hz: 0, curve: 0 };
}
const ovLen = (r) => 2 * OV.SLN + 2 * Math.PI * r;
const ovLaneR = (i) => OV.R0 + (i + 0.5) * OV.LW;
const ovOut = (n) => OV.R0 + n * OV.LW;
function ovalPts(r) { const pts = []; for (let k = 0; k < 160; k++) { const q = ovalAt(r, k / 160); pts.push(new THREE.Vector2(q.x, -q.z)); } return pts; }
/** 타원 띠(r0~r1)를 눕혀 g 에 붙임 — r0 가 0 이면 꽉 찬 타원 */
function ovalBand(g, r0, r1, m, y) {
  const sh = new THREE.Shape(ovalPts(r1)); if (r0 > 0) sh.holes.push(new THREE.Path(ovalPts(r0)));
  const o = new THREE.Mesh(new THREE.ShapeGeometry(sh, 48), m); o.rotation.x = -Math.PI / 2; o.position.y = y; g.add(o); return o;
}
/** 캐릭터를 c.pr(진행 비율)·c.lane 자리에 놓고 진행 방향을 본다. 반환 = 곡선 여부 */
function ovPlace(c) {
  const q = ovalAt(ovLaneR(c.lane || 0), c.pr || 0);
  c.x = q.x; c.z = OV.zc + q.z; c.hx = q.hx; c.hz = q.hz; c.tyaw = Math.atan2(q.hx, q.hz); return q.curve;
}
/** 진행 방향 기준 카메라 구도: chase = 뒤에서 바짝, hero = 앞에서 얼굴, low = 앞쪽 트랙 밖 땅바닥 */
function ovShot(kind, f, n) {
  const hx = f.hx || 1, hz = f.hz || 0, ox = -hz, oz = hx;
  if (kind === 'chase') return { fast: 1, p: [f.x - hx * 5.2 + ox * 2.4, 2.6, f.z - hz * 5.2 + oz * 2.4], l: [f.x + hx * 3.5, 0.9, f.z + hz * 3.5], s: [0, 0] };
  if (kind === 'hero') return { fast: 1, p: [f.x + hx * 6 + ox * 2.6, 2.4, f.z + hz * 6 + oz * 2.6], l: [f.x - hx * 1.5, 0.9, f.z - hz * 1.5], s: [0, 0] };
  const q = ovalAt(ovOut(n) + 2.4, (f.pr || 0) + 0.07); return { p: [q.x, 0.6, OV.zc + q.z], l: [f.x, 1.0, f.z], s: [0, -0.02] };
}
/** 타원 전체가 한 화면에 들어오는 앞쪽 위 구도 */
function ovWide(n, extra) {
  const Ro = ovOut(n), w = OV.SLN + 2 * Ro + 3, tn = Math.tan(camera.fov * Math.PI / 360), d = Math.max(w / 2 / tn / camera.aspect, (2 * Ro + 2) / 2 / tn) * (extra || 0.95);
  return { p: [0, d * 0.62, OV.zc + d * 0.8], l: [0, 0, OV.zc + 1.5], s: [0, 0.06] };
}
const pFac = (i) => 0.88 + ((i * 37) % 7) / 6 * 0.24;   // 🏃 저마다 타고난 빠르기(0.88~1.12) — 자리는 점수 그대로, 달리는 맛만 다르게
/** 🏟️ 타원 경기장(달리기 = 흙빛 트랙, 자동차 = 아스팔트 + 빨강·하양 연석) — 2026-12-20, 수영은 직선 수영장 그대로 */
function buildOval(n, theme) {
  OV.LW = Math.max(0.95, Math.min(1.4, 12 / n)); S.laneW = OV.LW;
  const Ro = ovOut(n); OV.zc = -21 + Ro + 0.6;
  const g = (S.trackG = new THREE.Group()); g.position.z = OV.zc;
  const ds = { side: THREE.DoubleSide }, car = theme === 'car';
  ovalBand(g, OV.R0 - 0.35, Ro + 0.45, toon(car ? 0x3b3f47 : 0xc9623c, ds), 0.004);
  ovalBand(g, 0, OV.R0 - 0.35, toon(0x2a8a55, ds), 0.003);
  const white = basic(0xf5f7ff, ds);
  if (car) {   // 연석: 안쪽·바깥 가장자리에 빨강·하양 토막
    const kb = new THREE.BoxGeometry(0.62, 0.06, 0.32), km = [basic(0xe23d3d), basic(0xf5f7ff)];
    [OV.R0 - 0.2, Ro + 0.3].forEach((r) => { const N = Math.round(ovLen(r) / 0.65); for (let k = 0; k < N; k++) { const q = ovalAt(r, k / N), b = mesh(kb, km[k % 2], q.x, 0.03, q.z); b.rotation.y = Math.atan2(q.hx, q.hz) + Math.PI / 2; g.add(b); } });
    for (let k = 1; k < n; k++) { const r = OV.R0 + k * OV.LW, N = Math.round(ovLen(r) / 1.4); for (let j = 0; j < N; j++) { const q = ovalAt(r, j / N), b = mesh(new THREE.PlaneGeometry(0.08, 0.7), white, q.x, 0.008, q.z); b.rotation.x = -Math.PI / 2; b.rotation.z = Math.atan2(q.hx, q.hz) + Math.PI / 2; g.add(b); } }   // 점선
  } else for (let k = 0; k <= n; k++) ovalBand(g, OV.R0 + k * OV.LW - 0.035, OV.R0 + k * OV.LW + 0.035, white, 0.008);
  const chk = canvasTex(16, 64, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#0b1440' : '#f5f7ff'; c.fillRect(x * 8, y * 8, 8, 8); } });
  chk.wrapT = THREE.RepeatWrapping; chk.repeat.y = Math.max(2, Math.round(n * OV.LW / 1.2)); chk.magFilter = THREE.NearestFilter;
  const line = mesh(new THREE.PlaneGeometry(0.6, n * OV.LW), basic(0xffffff, { map: chk })); line.rotation.x = -Math.PI / 2; line.position.set(0, 0.012, OV.R0 + n * OV.LW / 2); g.add(line);
  const post = new THREE.CylinderGeometry(0.1, 0.1, 3.4, 10), pm = toon(0xf5f7ff), zb = OV.R0 + n * OV.LW / 2;
  g.add(mesh(post, pm, 0, 1.7, OV.R0 - 0.5), mesh(post, pm, 0, 1.7, Ro + 0.5));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.2, n * OV.LW + 1.2), toon(0xffd23f), 0, 3.35, zb));
  const ban = canvasTex(360, 112, (c, w, hh) => { c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(4, 4, w - 8, hh - 8, 22); c.fill(); c.lineWidth = 8; c.strokeStyle = '#0b1440'; c.stroke(); c.fillStyle = '#0b1440'; c.font = '900 56px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏁 출발 · 도착', w / 2, hh / 2 + 4); });
  g.add(mesh(new THREE.PlaneGeometry(3.3, 1.0), basic(0xffffff, { map: ban, transparent: true, side: THREE.DoubleSide }), 0, 4.0, zb));
  scene.add(g);
}
function buildTrack(n, theme) {
  if (S.trackG) { scene.remove(S.trackG); S.trackG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  S.waterTex = null; S.oval = theme !== 'swim';
  if (S.oval) return buildOval(n, theme);
  const g = (S.trackG = new THREE.Group()), lw = (S.laneW = Math.max(1.3, Math.min(1.9, 14 / Math.max(1, n)))), W = n * lw;
  const L = FINISH_X - START_X, len = L + 5, midX = (START_X + FINISH_X) / 2;
  /** 바닥 판: w = 가로(x) 길이, d = 앞뒤(z) 길이 */
  const flat = (w, d, m, x, z, y) => { const o = mesh(new THREE.PlaneGeometry(w, d), m, x, y || 0.001, z); o.rotation.x = -Math.PI / 2; g.add(o); return o; };
  const white = basic(0xf5f7ff);
  const chkTex = (rep) => { const t = canvasTex(16, 64, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#0b1440' : '#f5f7ff'; c.fillRect(x * 8, y * 8, 8, 8); } }); t.wrapT = THREE.RepeatWrapping; t.repeat.y = rep; t.magFilter = THREE.NearestFilter; return t; };
  const chk = chkTex(Math.max(2, Math.round(W / 1.2)));
  /** 바닥에 칠한 큰 글자 (카메라 쪽에서 바로 읽히게) */
  const paint = (txt, x, z, color) => {
    const t = canvasTex(512, 160, (c) => { c.fillStyle = color; c.font = '900 120px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 256, 86); });
    flat(3.6, 1.1, basic(0xffffff, { map: t, transparent: true, depthWrite: false }), x, z, 0.012);
  };
  const apron = W / 2 + 0.95;   // 앞쪽 가장자리(글자 칠할 곳)
  if (theme === 'swim') {
    const tile = canvasTex(64, 64, (c) => { c.fillStyle = '#e8f1fb'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#b9cbe2'; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); });
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set((len + 4) / 1.2, (W + 5) / 1.2);
    flat(len + 4, W + 5, toon(0xffffff, { map: tile }), midX, 0);
    const wl = L + 0.6, wx = (START_X + 0.3 + FINISH_X + 0.9) / 2;
    flat(wl, W, toon(0x0f5fae), wx, 0, 0.004);
    const wt = canvasTex(256, 256, (c) => {
      const gg = c.createLinearGradient(0, 0, 256, 0); gg.addColorStop(0, '#39a7f0'); gg.addColorStop(1, '#1d86d8'); c.fillStyle = gg; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; for (let k = 0; k < 9; k++) { c.beginPath(); for (let y = 0; y <= 256; y += 16) c.lineTo(k * 30 + 10 + Math.sin(y / 20 + k) * 6, y); c.stroke(); }
    });
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(wl / 4, W / 4); S.waterTex = wt;
    const water = flat(wl, W, basic(0xffffff, { map: wt, transparent: true, opacity: 0.78, depthWrite: false }), wx, 0, 0.34);
    water.renderOrder = 2;   // 사람보다 나중에 그려서 몸이 물에 잠겨 보이게
    const ropeG = new THREE.SphereGeometry(0.07, 8, 6), rc = [basic(0xe23d3d), basic(0xf5f7ff), basic(0x2f6fe0)];
    for (let i = 1; i < n; i++) for (let x = START_X + 0.5, k = 0; x < FINISH_X + 0.9; x += 0.32, k++) g.add(mesh(ropeG, rc[Math.floor(k / 3) % 3], x, 0.36, -W / 2 + i * lw));
    const blk = new THREE.BoxGeometry(0.6, 0.3, lw * 0.55);
    for (let i = 0; i < n; i++) g.add(mesh(blk, toon(0xf5f7ff), START_X - 0.15, 0.15, -W / 2 + (i + 0.5) * lw));
    g.add(mesh(new THREE.BoxGeometry(0.25, 0.5, W), basic(0xffffff, { map: chkTex(Math.round(W / 1.2)) }), FINISH_X + 0.95, 0.25, 0));   // 도착 벽(체크무늬 터치판)
    paint('출발 ▶', START_X + 1.6, apron + 0.6, '#1d4f9c'); paint('도착', FINISH_X - 1.6, apron + 0.6, '#c0392b');
  } else if (theme === 'car') {
    flat(len, W + 0.5, toon(0x3b3f47), midX, 0);
    for (let i = 1; i < n; i++) for (let x = START_X + 0.9; x < FINISH_X; x += 1.4) flat(0.7, 0.08, white, x, -W / 2 + i * lw, 0.004);
    const kerb = canvasTex(64, 16, (c) => { for (let x = 0; x < 4; x++) { c.fillStyle = x % 2 ? '#f5f7ff' : '#e23d3d'; c.fillRect(x * 16, 0, 16, 16); } });
    kerb.wrapS = THREE.RepeatWrapping; kerb.repeat.x = len / 1.6;
    [-1, 1].forEach((sd) => flat(len, 0.45, basic(0xffffff, { map: kerb }), midX, sd * (W / 2 + 0.45), 0.003));
    flat(0.14, W, white, START_X + 0.9, 0, 0.005);
    flat(0.6, W, basic(0xffffff, { map: chk }), FINISH_X + 0.35, 0, 0.006);
    paint('출발 ▶', START_X + 1.8, apron + 0.4, '#ffd23f'); paint('도착', FINISH_X - 1.6, apron + 0.4, '#ffd23f');
  } else {
    flat(len, W + 0.5, toon(0xc9623c), midX, 0);
    for (let i = 0; i <= n; i++) flat(len, 0.07, white, midX, -W / 2 + i * lw, 0.004);
    flat(0.14, W, white, START_X + 0.5, 0, 0.005);
    flat(0.5, W, basic(0xffffff, { map: chk }), FINISH_X + 0.35, 0, 0.006);
    flat(len, 1.2, toon(0xb5552f), midX, apron, 0.002);   // 앞쪽 흙 가장자리(글자 자리)
    paint('출발 ▶', START_X + 1.6, apron, '#f5f7ff'); paint('도착', FINISH_X - 1.6, apron, '#ffd23f');
  }
  // 간판: 뒤쪽(레인 너머)에 기둥 둘 + 글자 판 — 카메라를 정면으로 봄
  const sign = (x, txt, bg, fg) => {
    const z = -W / 2 - 0.9, w = 3.8, h = 1.25, y = 2.3;
    [-1, 1].forEach((sd) => g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, y + h / 2, 8), toon(0xf5f7ff), x + sd * (w / 2 - 0.2), (y + h / 2) / 2, z)));
    const t = canvasTex(640, 210, (c) => {
      c.fillStyle = bg; c.fillRect(0, 0, 640, 210);
      for (let k = 0; k < 40; k++) for (let r = 0; r < 2; r++) { c.fillStyle = (k + r) % 2 ? '#0b1440' : '#f5f7ff'; c.fillRect(k * 16, r * 10, 16, 10); c.fillRect(k * 16, 190 + r * 10, 16, 10); }
      c.fillStyle = fg; c.font = '900 104px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 320, 112);
    });
    g.add(mesh(new THREE.BoxGeometry(w, h, 0.1), [toon(0xf5f7ff), toon(0xf5f7ff), toon(0xf5f7ff), toon(0xf5f7ff), basic(0xffffff, { map: t }), toon(0xf5f7ff)], x, y, z));
  };
  sign(START_X, '출발 START', '#36a3ff', '#ffffff');
  sign(FINISH_X + 0.3, '🏁 도착', '#ffd23f', '#0b1440');
  // 도착선 양 끝 체크무늬 기둥(앞·뒤)
  const pole = new THREE.CylinderGeometry(0.09, 0.09, 2.6, 10), pm = basic(0xffffff, { map: chkTex(6) });
  [-1, 1].forEach((sd) => g.add(mesh(pole, pm, FINISH_X + 0.35, 1.3, sd * (W / 2 + 0.35))));
  scene.add(g);
}

/* ---------- 꼬마 캐릭터 ---------- */
const SKINS = [0xffe0cc, 0xf8cfae, 0xe9b189, 0xcfa06e, 0x9a6642];
const HAIRS = [0x4a2f20, 0x1d1d26, 0xf2cf6b, 0xf0863a, 0x8a5a36, 0x9a6fe0, 0x4fc3c9, 0xff9ecb, 0x2c3d7a, 0xb7733f];
const BOTTOMS = [0x2c3d7a, 0xf5f7ff, 0x3a6fb5, 0x5a4636, 0xff8fb3, 0x3f8a5a];
const SHOES = [0xf5f7ff, 0xff7a3d, 0x2c3d7a, 0xffd23f, 0xff9ecb, 0x7a5a3a];
function geos() {
  G.torso = new THREE.CapsuleGeometry(0.235, 0.2, 6, 14); G.hips = new THREE.SphereGeometry(0.25, 14, 10); G.skirt = new THREE.CylinderGeometry(0.2, 0.36, 0.24, 16);
  G.leg = new THREE.CapsuleGeometry(0.085, 0.15, 4, 8); G.shoe = new THREE.SphereGeometry(0.12, 12, 8); G.arm = new THREE.CapsuleGeometry(0.068, 0.19, 4, 8); G.hand = new THREE.SphereGeometry(0.085, 10, 8);
  G.head = new THREE.SphereGeometry(0.42, 28, 20); G.ear = new THREE.SphereGeometry(0.09, 10, 8); G.eye = new THREE.SphereGeometry(0.07, 12, 10); G.dot = new THREE.SphereGeometry(0.024, 8, 6);
  G.blush = new THREE.CircleGeometry(0.075, 16); G.arc = new THREE.TorusGeometry(0.06, 0.016, 6, 14, Math.PI); G.mouth = new THREE.SphereGeometry(0.06, 12, 8);
  G.cap = new THREE.SphereGeometry(0.445, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.54); G.ball = new THREE.SphereGeometry(1, 14, 10); G.cone = new THREE.ConeGeometry(0.1, 0.26, 7);
  G.ring = new THREE.TorusGeometry(0.1, 0.014, 6, 18); G.band = new THREE.TorusGeometry(0.44, 0.03, 6, 28); G.shadow = new THREE.CircleGeometry(0.42, 20); G.bib = new THREE.PlaneGeometry(0.24, 0.24);
  G.crownB = new THREE.CylinderGeometry(0.2, 0.17, 0.14, 12, 1, true); G.crownP = new THREE.ConeGeometry(0.055, 0.14, 5);
  G.carBody = new THREE.BoxGeometry(0.95, 0.4, 1.5); G.carNose = new THREE.BoxGeometry(0.7, 0.24, 0.5); G.carWing = new THREE.BoxGeometry(1.0, 0.08, 0.3); G.carPost = new THREE.BoxGeometry(0.06, 0.3, 0.06);
  G.wheel = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 16); G.rim = new THREE.CylinderGeometry(0.1, 0.1, 0.19, 10);
}
function makeChar(i, n, bibNo) {
  const bib = String(bibNo == null ? i + 1 : bibNo);
  const R = rng(i * 97 + 11), root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const girl = i % 2 === 1, style = (i * 3 + (girl ? 2 : 0)) % 10;
  const M = { skin: toon(SKINS[(i * 2 + 1) % SKINS.length]), hair: toon(HAIRS[(i * 7 + 3) % HAIRS.length]), top: toon(teamCol(i, n)),
    bottom: toon(BOTTOMS[(i * 5 + (girl ? 4 : 0)) % BOTTOMS.length]), shoe: toon(SHOES[(i * 3 + 1) % SHOES.length]), white: toon(0xffffff) };
  const dark = basic(0x4a2f20), pink = basic(0xff8fa3, { transparent: true, opacity: 0.55, depthWrite: false }), wht = basic(0xffffff), red = basic(0xc0392b);
  const ball = (m, x, y, z, sx, sy, sz) => { const o = mesh(G.ball, m, x, y, z); o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz); return o; };
  // 몸
  rig.add(mesh(G.torso, M.top, 0, 0.6, 0));
  if (girl && R() < 0.6) rig.add(mesh(G.skirt, M.bottom, 0, 0.4, 0)); else { const hp = mesh(G.hips, M.bottom, 0, 0.4, 0); hp.scale.set(1, 0.62, 0.92); rig.add(hp); }
  const num = canvasTex(64, 64, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, 56, 56, 14); c.fill(); c.fillStyle = '#0b1440'; c.font = '900 ' + (bib.length > 1 ? 34 : 42) + 'px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(bib, 32, 35); });
  M.bib = toon(0xffffff, { map: num, transparent: true }); rig.add(mesh(G.bib, M.bib, 0, 0.62, 0.242));
  const limb = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); rig.add(p); return p; };
  const legL = limb(-0.12, 0.36), legR = limb(0.12, 0.36), armL = limb(-0.29, 0.8), armR = limb(0.29, 0.8);
  [legL, legR].forEach((p) => { p.add(mesh(G.leg, M.skin, 0, -0.16, 0)); const s = mesh(G.shoe, M.shoe, 0, -0.31, 0.045); s.scale.set(1, 0.72, 1.55); p.add(s); });
  [armL, armR].forEach((p) => { const sl = mesh(G.arm, M.top, 0, -0.1, 0); sl.scale.set(1.25, 0.6, 1.25); p.add(sl); p.add(mesh(G.arm, M.skin, 0, -0.2, 0)); p.add(mesh(G.hand, M.skin, 0, -0.36, 0)); });
  // 머리·얼굴
  const head = new THREE.Group(); head.position.set(0, 1.22, 0); rig.add(head);
  const sk = mesh(G.head, M.skin); sk.scale.set(1, 0.95, 0.95); head.add(sk);
  head.add(mesh(G.ear, M.skin, -0.41, -0.03, 0), mesh(G.ear, M.skin, 0.41, -0.03, 0));
  const eyes = new THREE.Group(), happy = new THREE.Group(), sleep = new THREE.Group(); head.add(eyes, happy, sleep);
  [-1, 1].forEach((s) => {
    const e = mesh(G.eye, dark, s * 0.155, -0.03, 0.365); e.scale.set(1, 1.28, 0.5); eyes.add(e); eyes.add(mesh(G.dot, wht, s * 0.155 + 0.022, 0.005, 0.402));
    const a = mesh(G.arc, dark, s * 0.155, -0.05, 0.385); happy.add(a);                      // ∩ 웃는 눈
    const z = mesh(G.arc, dark, s * 0.155, -0.02, 0.385); z.rotation.z = Math.PI; sleep.add(z);   // ‿ 감은 눈
    const b = mesh(G.blush, pink, s * 0.26, -0.14, 0.325); b.rotation.y = s * 0.62; head.add(b);
  });
  const smile = mesh(G.arc, dark, 0, -0.13, 0.392); smile.rotation.z = Math.PI; smile.scale.set(0.8, 0.7, 1); head.add(smile);
  const open = mesh(G.mouth, red, 0, -0.17, 0.385); open.scale.set(1, 0.85, 0.4); head.add(open);
  // 머리 모양 10가지 (그림판의 삐죽 머리·양갈래·당고·포니테일·곱슬·비니·긴 머리·단발 …)
  const hair = new THREE.Group(); head.add(hair);
  const cap = mesh(G.cap, M.hair, 0, 0.02, -0.01); cap.rotation.x = -0.34; hair.add(cap);
  const bangs = (k) => { for (let j = 0; j < k; j++) { const u = k === 1 ? 0 : j / (k - 1) * 2 - 1; hair.add(ball(M.hair, u * 0.27, 0.27 - Math.abs(u) * 0.07, 0.3 - Math.abs(u) * 0.07, 0.15, 0.1, 0.1)); } };
  if (style === 0) bangs(3);
  else if (style === 1) { bangs(2); for (let j = 0; j < 7; j++) { const a = j / 7 * 6.283, c = mesh(G.cone, M.hair, Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2 - 0.05); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); hair.add(c); } hair.add(mesh(G.cone, M.hair, 0, 0.5, -0.04)); }
  else if (style === 2) { bangs(4); [-1, 1].forEach((s) => { const t = ball(M.hair, s * 0.5, -0.1, -0.06, 0.15, 0.27, 0.15); t.rotation.z = s * 0.35; hair.add(t, ball(M.white, s * 0.43, 0.13, -0.03, 0.06)); }); }
  else if (style === 3) { bangs(3); hair.add(ball(M.hair, 0, 0.5, -0.1, 0.17)); }
  else if (style === 4) { bangs(3); const t = ball(M.hair, 0, 0.12, -0.52, 0.13, 0.3, 0.13); t.rotation.x = -0.5; hair.add(t, ball(M.top, 0, 0.3, -0.4, 0.07)); }
  else if (style === 5) { cap.scale.setScalar(1.12); for (let j = 0; j < 11; j++) { const a = j / 11 * 6.283; hair.add(ball(M.hair, Math.cos(a) * 0.36, 0.3 + (j % 2) * 0.1, Math.sin(a) * 0.34 - 0.08, 0.17)); } hair.add(ball(M.hair, 0, 0.5, -0.06, 0.2)); }
  else if (style === 6) { cap.material = M.top; cap.scale.setScalar(1.04); const b = mesh(G.band, M.white, 0, 0.19, -0.03); b.rotation.x = Math.PI / 2 - 0.34; b.scale.set(1, 1, 2.2); hair.add(b, ball(M.white, 0, 0.52, -0.14, 0.1)); for (let j = -1; j <= 1; j++) hair.add(ball(M.hair, j * 0.2, 0.13, 0.36, 0.11, 0.07, 0.06)); }
  else if (style === 7) { bangs(4); hair.add(ball(M.hair, 0, -0.2, -0.24, 0.43, 0.5, 0.24)); }
  else if (style === 8) { cap.scale.setScalar(1.05); bangs(5); [-1, 1].forEach((s) => hair.add(ball(M.hair, s * 0.4, -0.12, 0.03, 0.12, 0.3, 0.22))); }
  else { bangs(3); [-1, 1].forEach((s) => hair.add(ball(M.hair, s * 0.3, 0.43, -0.06, 0.16))); }
  // 소품: 안경·머리띠·고양이 귀 (팀마다 정해짐)
  const acc = R();
  if (acc < 0.16) [-1, 1].forEach((s) => head.add(mesh(G.ring, dark, s * 0.155, -0.03, 0.41)));
  else if (acc < 0.3 && style !== 6) { const b = mesh(G.band, M.top, 0, 0.1, 0); b.rotation.x = Math.PI / 2 - 0.2; head.add(b); }
  else if (acc < 0.42 && style !== 1) [-1, 1].forEach((s) => { const e = mesh(G.cone, M.hair, s * 0.24, 0.46, 0); e.scale.set(1.1, 0.8, 0.6); e.rotation.z = -s * 0.35; head.add(e); });
  // 왕관(1등만)·발밑 그림자
  const crown = new THREE.Group(); crown.position.set(0, 0.5, 0); crown.visible = false; head.add(crown);
  const gold = toon(0xffd23f); crown.add(mesh(G.crownB, gold)); for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283; crown.add(mesh(G.crownP, gold, Math.cos(a) * 0.18, 0.13, Math.sin(a) * 0.18)); }
  const shadow = mesh(G.shadow, basic(0x000000, { transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.012, 0); shadow.rotation.x = -Math.PI / 2; root.add(shadow);
  // 🏎️ 자동차(자동차 경주에서만 보임): 팀 색 차체 + 바퀴 넷 + 뒤 날개 + 앞 번호판(등번호 그림을 같이 씀)
  const car = new THREE.Group(); car.visible = false; root.add(car);
  const carM = toon(teamCol(i, n)), tyre = toon(0x1d1d26), rimM = toon(0xdfe6f5);
  car.add(mesh(G.carBody, carM, 0, 0.36, 0));
  const nose = mesh(G.carNose, carM, 0, 0.3, 0.78); car.add(nose);
  car.add(mesh(G.carWing, toon(0x1d1d26), 0, 0.72, -0.72));
  [-1, 1].forEach((sd) => car.add(mesh(G.carPost, toon(0x1d1d26), sd * 0.3, 0.6, -0.72)));
  const wheels = [];
  [[-0.55, 0.55], [0.55, 0.55], [-0.55, -0.5], [0.55, -0.5]].forEach((w) => { const wh = new THREE.Group(); wh.position.set(w[0], 0.22, w[1]); const t = mesh(G.wheel, tyre); t.rotation.z = Math.PI / 2; wh.add(t); const r2 = mesh(G.rim, rimM); r2.rotation.z = Math.PI / 2; wh.add(r2); car.add(wh); wheels.push(wh); });
  const carPlate = mesh(G.bib, M.bib, 0, 0.36, 0.995); carPlate.scale.setScalar(1.15); car.add(carPlate);
  scene.add(root);
  const tag = document.createElement('div'); tag.className = 's3-tag'; tag.style.setProperty('--c', '#' + teamCol(i, n).getHexString(THREE.SRGBColorSpace)); tagLayer.appendChild(tag);
  // 레인 전광판: 개표 중에는 이름·표·득표율을 화면 아래 자기 레인 칸에(머리 위 이름표끼리 겹쳐 가리는 일 없게)
  const plate = document.createElement('div'); plate.className = 's3-plate'; plate.style.setProperty('--c', '#' + teamCol(i, n).getHexString(THREE.SRGBColorSpace)); plate.style.display = 'none'; tagLayer.appendChild(plate);
  const mats = Object.keys(M).map((k) => M[k]).concat([gold, carM]);
  return { i, root, rig, head, armL, armR, legL, legR, car, wheels, plate, plateHtml: '', eyes, happy, sleep, smile, open, crown, shadow, tag, mats, ph: R() * 6.28,
    x: 0, y: 0, z: -3, tx: 0, ty: 0, tz: 0, yaw: 0, tyaw: 0, anim: 'idle', face: '', dim: 0, tdim: 0, sc: 1, tsc: 1, step: -1, speed: 1, tagHtml: '', tagOn: true, hop: 0 };
}
function setFace(c, f) {
  if (c.face === f) return; c.face = f;
  c.eyes.visible = f === 'normal'; c.happy.visible = f === 'happy'; c.sleep.visible = f === 'sleep'; c.open.visible = f === 'happy'; c.smile.visible = f !== 'happy';
}
/** 이름표 글·모양. cls 에 'ft' 가 있으면 머리 위가 아니라 발밑 번호판으로 붙는다. 바뀌면 크기를 다시 잰다(겹침 풀기용) */
function setTag(c, html, cls) {
  const k = html + '|' + (cls || ''); if (c.tagHtml === k) return;
  c.tagHtml = k; c.tag.innerHTML = html; c.tag.className = 's3-tag ' + (cls || ''); c.foot = /\bft\b/.test(cls || ''); c.tagW = 0;
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));


/* ---------- 화면별 ---------- */
/** labels·nums(등번호)가 바뀌면 캐릭터를 새로 만든다 */
function ensureN(labels, nums, theme) {
  theme = theme || 'run';
  const key = labels.join('|') + '#' + (nums || []).join(',') + '#' + theme;
  if (key !== S.key) {
    S.chars.forEach((c) => { scene.remove(c.root); c.tag.remove(); c.plate.remove(); c.mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
    S.chars = []; S.n = labels.length; S.key = key; S.theme = theme; buildTrack(S.n, theme);
    for (let i = 0; i < S.n; i++) { const c = makeChar(i, S.n, nums && nums[i]); c.x = c.tx = START_X - 2; c.z = c.tz = laneZ(i); S.chars.push(c); }
  }
  S.chars.forEach((c) => { c.root.visible = true; });
  S.names = labels.slice();
}
const hideSteps = () => S.steps.forEach((s) => { s.th = 0; });
function setCam(p, l, shift) { S.cam.tp = p; S.cam.tl = l; S.tshift = shift || [0, 0]; }
Stage3D.idle = function () { S.racing = false;
  S.mode = 'idle'; hideSteps();
  S.chars.forEach((c) => { gear(c, false); c.tagOn = false; c.tz = BACK_Z; c.tdim = 0.6; c.anim = 'idle'; c.step = -1; c.ty = 0; c.crown.visible = false; });
  setCam([0, 3.4, 17], [0, 3.2, 0]);
};
/** 출발선에서 몸 풀기 (3·2·1 동안) */
Stage3D.ready = function (labels, nums, theme) { S.racing = false;
  ensureN(labels, nums, theme); S.mode = 'ready'; hideSteps(); if (S.trackG) S.trackG.visible = true;
  // 출발선을 오른쪽 앞에서 비스듬히 — 줄 선 선수들이 한눈에(오른쪽을 보고 서 있음)
  const W = S.n * S.laneW, a = Math.max(1, 1.78 / camera.aspect);
  if (S.oval) { const zb = OV.zc + OV.R0 + W / 2, zf = OV.zc + ovOut(S.n), d = Math.max(9, W * 1.15) * a; setCam([4.5, 3.2 + d * 0.12, zf + d * 0.75], [0, 1.0, zb], [0, -0.03]); }   // 🏟️ 출발선을 앞쪽에서 비스듬히
  else setCam([START_X + 6.5 * a, 3.2 + W * 0.18, W / 2 + 6.5 * a], [START_X + 0.6, 1.1, 0], [0, -0.03]);
  S.chars.forEach((c, i) => {
    lane(c, i); c.tx = START_X; c.anim = 'ready'; c.tdim = 0; c.tyaw = Math.PI / 2; c.tagOn = true; c.crown.visible = false; setFace(c, 'normal'); setTag(c, '<b>' + esc(labels[i]) + '</b>');
    gear(c, true);
    if (S.theme === 'swim') { c.tx = START_X - 0.15; c.ty = 0.3; }   // 출발대 위
    if (S.theme === 'car') { c.anim = 'drive'; c.tx = START_X + 0.3; }
    if (S.oval) { c.pr = 0; const q = ovalAt(ovLaneR(i), 0); c.tx = q.x - (S.theme === 'car' ? 0.2 : 0.4); c.tz = OV.zc + q.z; }   // 타원 출발선에 줄 서기
  });
};
/** 종목 장비: 자동차면 차에 태우고(다리 숨김), 아니면 내림 */
function gear(c, on) {
  const inCar = on && S.theme === 'car';
  c.car.visible = inCar; c.legL.visible = c.legR.visible = !inCar; c.shadow.visible = !(on && S.theme === 'swim');
}
function lane(c, i) { c.lane = i; c.pf = pFac(i); if (!S.oval) c.tz = laneZ(i); c.ty = 0; c.step = -1; c.tsc = S.oval ? Math.min(1.2, OV.LW / 1.1) : Math.min(1.55, S.laneW / 1.15); }   // 트랙이 길어 멀리서 보니 캐릭터를 조금 크게
/* 옆에서 본 경기장 한 화면: 왼쪽 출발 ~ 오른쪽 도착. 왼쪽에 레인 전광판 자리(화면을 오른쪽으로 밀어 줌), 위에는 HUD 자리 */
function raceCam() {
  if (S.oval) { const w = ovWide(S.n, 1.18); setCam(w.p, w.l, [0.11, 0.05]); return; }   // 🏟️ 타원 전체(왼쪽 전광판 자리만큼 오른쪽으로)
  const W = S.n * S.laneW, a = Math.max(1, 1.78 / camera.aspect), d = (30 + W * 0.15) * a;   // 긴 트랙(30)이 레인 수와 상관없이 한 화면에
  setCam([1.3, 3 + d * 0.78, W / 2 + d * 0.6], [1.3, 0, -W * 0.05], [0.11, 0.045]);   // 높이 내려다봐서 레인 사이가 넓게(전광판 칸도 커짐)
}
/** 개표 중: values[i] / max 만큼 결승선 쪽으로. lead = 지금 1위 번호(-1 이면 없음). live=false 면 도착 뒤 멈춰 섬 */
Stage3D.race = function (values, max, tags, lead, live, plates, ranks) {   // ranks: 전광판 순위판을 쌓을 등수(없으면 values 순)
  if (!S.n) return;
  if (S.mode !== 'race' && S.mode !== 'rank') { raceCam(); S.wide = { p: S.cam.tp.slice(), l: S.cam.tl.slice(), s: S.tshift.slice() }; S.raceT0 = S.t; S.chars.forEach((c) => { c.pr = 0; }); }
  S.vals = values.map((x) => x || 0); S.ranks = ranks || null;
  if (live) direct(lead); else if (S.racing) { S.racing = false; if (S.wide) setCam(S.wide.p, S.wide.l, S.wide.s); }   // 개표가 끝나면 다시 한 화면
  if (S.trackG) S.trackG.visible = true;
  S.mode = live ? 'race' : 'rank'; hideSteps();
  const m = Math.max(1e-9, max);
  S.chars.forEach((c, i) => {
    lane(c, i);
    const v = values[i] || 0, isLead = i === lead && v > 0;
    const x0 = S.theme === 'swim' ? START_X + 1.0 : S.theme === 'car' ? START_X + 0.3 : START_X;   // 수영은 물에 뛰어든 자리부터
    c.tx = lerp(x0, FINISH_X, Math.min(1, v / m)); c.tpr = Math.min(1, v / m);   // 타원이면 tpr = 한 바퀴 중 몇
    if (S.theme === 'swim') c.anim = live ? 'swim' : (isLead ? 'treadCheer' : 'tread');
    else if (S.theme === 'car') c.anim = live ? 'drive' : (isLead ? 'driveCheer' : 'drive');
    else c.anim = live ? 'run' : (isLead ? 'cheer' : 'jog');   // 개표가 끝나도 가만히 있지 않고 제자리 뛰기
    gear(c, true); c.tdim = 0; if (!S.oval) c.tyaw = Math.PI / 2; c.tagOn = true;   // 오른쪽(도착)을 보고 달림
    if (live && v > (c.lastV || 0)) c.mom = Math.min(1.5, (c.mom || 0) + 0.5); c.lastV = v;   // 표가 들어오면 기세(빨라짐)
    c.crown.visible = isLead; setFace(c, isLead ? 'happy' : 'normal');
    setTag(c, tags[i] || '', (isLead ? 'lead ' : '') + 'rc');
    const ph = plates ? (plates[i] || '') : '';
    if (ph !== c.plateHtml) { c.plateHtml = ph; c.plate.innerHTML = ph; }
    c.plate.classList.toggle('lead', isLead);
  });
};
/* ---------- 🎥 중계 감독 (2026-12-19, 문제 이어달리기에서 가져옴): 개표 중 구도를 돌려 가며 박진감 있게 ----------
   wide(경기장 전체 = 예전 raceCam) → chase(옆에서 무리를 따라감) → hero(1위 가까이) → low(도착 쪽 땅에서 달려오는 무리) …
   1위가 바뀌면 그 후보에 붙는다. wide 가 아닐 때 왼쪽 레인 전광판은 '순위판'으로 바뀌어 등수대로 쌓인다(placePlates). */
const ROT = [['wide', 4.5], ['chase', 6], ['hero', 3.8], ['wide', 3.5], ['low', 4.5], ['chase', 5.5]];
function direct(lead) {
  const D = S.dir || (S.dir = { k: 0, shot: 'wide', until: S.t + 4.5, focus: 0, lead: -1, cool: 0 });
  if (S.racing !== true) { S.racing = true; D.k = 0; D.shot = 'wide'; D.until = S.t + 4.5; D.lead = -1; }
  if (lead >= 0 && D.lead >= 0 && lead !== D.lead && S.t > D.cool) { D.shot = 'hero'; D.focus = lead; D.until = S.t + 3.2; D.cool = S.t + 5.7; }
  if (lead >= 0) D.lead = lead;
}
const fitW = (w) => w / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.aspect;
function aim() {
  const D = S.dir, W0 = S.wide; if (!D || !W0 || !S.chars.length) return null;
  if (S.t > D.until) { D.k = (D.k + 1) % ROT.length; D.shot = ROT[D.k][0]; D.until = S.t + ROT[D.k][1]; if (D.shot === 'hero') D.focus = Math.max(0, D.lead); }
  if (D.shot === 'wide') return W0;
  if (S.oval) { const f = S.chars[Math.max(0, Math.min(D.shot === 'hero' ? D.focus : D.lead, S.chars.length - 1))] || S.chars[0]; const A = ovShot(D.shot, f, S.n); A.s = [0.1, A.s[1]]; return A; }
  const dz = S.n * S.laneW, xs = S.chars.map((c) => c.x), mx = xs.reduce((a, b) => a + b, 0) / xs.length, lo = Math.min(...xs), hi = Math.max(...xs);
  if (D.shot === 'chase') { const span = Math.max(11, hi - lo + 8), d = Math.max(fitW(span), dz * 1.6); return { p: [mx - 1, d * 0.45, d * 0.9], l: [mx + 2.5, 0.6, -dz * 0.05], s: [0.1, 0.03] }; }
  if (D.shot === 'hero') { const c = S.chars[Math.min(D.focus, S.chars.length - 1)]; return { p: [c.x + 4.4, 3.2, c.z + 4.8], l: [c.x - 0.4, 0.9, c.z], s: [0.08, 0] }; }
  return { p: [Math.min(FINISH_X + 2, hi + 9), 1.3, dz / 2 + 8.5], l: [mx - 2, 0.9, 0], s: [0.1, 0] };   // low
}
/** 시상대: top = [{i, r, html}] (1~3등), rest = [{i, html}]. 3등 → 2등 → 1등 차례로 단이 솟는다 */
Stage3D.podium = function (top, rest, sx) { S.racing = false;   // sx: 무대를 옆으로 미는 화면 비율(오른쪽 순위표 자리만큼 왼쪽으로 = 음수)
  if (!S.n) return;
  S.mode = 'podium';
  if (S.trackG) S.trackG.visible = false;   // 시상대는 잔디 위에 — 경기장(물·아치)이 단을 가리지 않게
  S.steps.forEach((s) => { s.th = 0; s.delay = 0; s.m.position.z = 0; });
  const used = {};
  top.forEach((x) => {
    const si = x.r === 1 && !used[0] ? 0 : !used[1] ? 1 : !used[2] ? 2 : -1; if (si < 0) return; used[si] = 1;
    const st = S.steps[si], c = S.chars[x.i];
    st.th = st.full; st.delay = S.t + (si === 2 ? 0.35 : si === 1 ? 1.05 : 1.85); st.h = 0;
    gear(c, false); c.tx = st.x; c.tz = 0; c.step = si; c.tyaw = 0; c.tsc = 1.15; c.tdim = 0; c.anim = 'cheer'; c.crown.visible = x.r === 1; setFace(c, 'happy'); c.tagOn = true;
    setTag(c, x.html, x.r === 1 ? 'lead big' : 'mid');
  });
  rest.forEach((x, k) => {
    const c = S.chars[x.i], side = k % 2 ? 1 : -1, j = Math.floor(k / 2); gear(c, false);
    c.tx = side * (4.4 + (j % 3) * 1.45); c.tz = -0.6 - Math.floor(j / 3) * 1.35 - (j % 3) * 0.25; c.ty = 0; c.step = -1; c.tyaw = -side * 0.4; c.tsc = 0.9; c.tdim = 0.15; c.anim = 'clap'; c.crown.visible = false; setFace(c, 'normal'); c.tagOn = true;
    setTag(c, x.html, 'sm');
  });
  const wide = (rest.length > 6 ? 1.38 : rest.length > 2 ? 1.08 : 1) * Math.max(1, 1.78 / camera.aspect);
  setCam([0, 3.2, 13.4 * wide * (rest.length > 6 ? 1.1 : 1.04) * (sx ? 1.12 : 1)], [0, 1.9, 0], [sx || 0, 0.19]);   // 위쪽 1위 띠(약 27%) 자리만큼 무대를 아래로
};

/* ---------- 매 프레임 ---------- */
function pose(c, t, dt) {
  const moving = Math.hypot(c.tx - c.x, c.tz - c.z) > 0.25;
  let a = c.anim; if (moving && S.mode !== 'race' && S.mode !== 'ready' && S.mode !== 'rank') a = 'run';
  let bob = 0, lean = 0, aL = 0, aR = 0, zL = -0.14, zR = 0.14, lL = 0, lR = 0, hx = 0, hz = 0, sq = 1;
  const ph = c.ph, s = Math.sin, ab = Math.abs;
  if (a === 'run') { const w = S.mode === 'race' ? c.lp * 13 + ph : t * 12 + ph; lL = s(w) * 0.95; lR = -lL; aL = -lL * 0.9; aR = lL * 0.9; bob = ab(Math.cos(w)) * 0.08; lean = 0.2; }
  else if (a === 'cheer') { const w = t * 6.5 + ph, j = Math.max(0, s(w)); bob = j * 0.42; aL = aR = -2.75 + s(w * 2) * 0.18; zL = -0.3; zR = 0.3; lL = j > 0.15 ? 0.3 : 0; lR = -lL; hx = -0.12; sq = 1 + (j < 0.08 ? -0.06 : 0.03); }
  else if (a === 'wave') { bob = ab(s(t * 2.6 + ph)) * 0.04; zR = 2.45 + s(t * 9 + ph) * 0.32; aL = s(t * 1.6 + ph) * 0.08; hz = s(t * 2 + ph) * 0.07; }
  else if (a === 'clap') { const w = t * 9 + ph, k = s(w) * 0.5 + 0.5; aL = aR = -1.3; zL = 0.05 + k * 0.42; zR = -zL; bob = ab(s(w / 2)) * 0.03; }
  else if (a === 'sleep') { hx = 0.3 + s(t * 1.1 + ph) * 0.03; hz = 0.1; sq = 0.96; }
  else if (a === 'swim') {   // 자유형: 몸을 앞으로 눕히고 팔을 크게 돌리고 발장구, 고개는 앞(카메라 쪽)
    const w = c.lp * 7 + ph; lean = 1.22; bob = 0.06 + s(w * 2) * 0.03; aL = -(w % 6.283); aR = -((w + Math.PI) % 6.283); zL = -0.25; zR = 0.25; lL = s(w * 3) * 0.35; lR = -lL; hx = -1.05; hz = s(w) * 0.12;
  }
  else if (a === 'tread' || a === 'treadCheer') {   // 물에 서서 둥둥(1위는 두 팔 번쩍)
    const w = t * 3 + ph; bob = -0.62 + s(w) * 0.05; if (a === 'treadCheer') { aL = aR = -2.8 + s(w * 3) * 0.15; zL = -0.3; zR = 0.3; } else { aL = s(w) * 0.4; aR = -aL; zL = -0.9; zR = 0.9; }
  }
  else if (a === 'drive' || a === 'driveCheer') {   // 운전석: 몸은 차 안, 팔은 핸들(1위는 한 손 번쩍), 엔진 떨림
    const w = t * 40 + ph; bob = 0.3 + s(w) * 0.008; lean = -0.05;
    aL = -1.15; aR = a === 'driveCheer' ? -2.9 + s(t * 8) * 0.2 : -1.15; zL = 0.25; zR = a === 'driveCheer' ? 0.2 : -0.25;
    c.wheels.forEach((wh) => { wh.rotation.x -= dt * (S.mode === 'race' ? 9 * c.speed : 1.5); });
  }
  else if (a === 'jog') { const w = t * 9 + ph; lL = s(w) * 0.55; lR = -lL; aL = -lL * 0.8 - 0.3; aR = lL * 0.8 - 0.3; zL = -0.2; zR = 0.2; bob = ab(Math.cos(w)) * 0.11; lean = 0.08; hz = s(w * 0.5) * 0.06; }
  else if (a === 'ready') { const w = t * 5.5 + ph; bob = ab(s(w)) * 0.07; aL = s(w) * 0.55; aR = -aL; lL = s(w) * 0.25; lR = -lL; }
  else { bob = s(t * 2 + ph) * 0.012; aL = s(t * 1.5 + ph) * 0.06; aR = -aL; hz = s(t * 0.9 + ph) * 0.05; }
  if (c.hop > 0) { c.hop = Math.max(0, c.hop - dt * 1.9); bob += s((1 - c.hop) * Math.PI) * 0.55; }
  if (c.boost > 0) { c.boost = Math.max(0, c.boost - dt * 2.5); }
  c.rig.position.y = bob; c.rig.rotation.x = lean; c.rig.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  c.armL.rotation.set(aL, 0, zL); c.armR.rotation.set(aR, 0, zR); c.legL.rotation.x = lL; c.legR.rotation.x = lR; c.head.rotation.set(hx, 0, hz);
  if (c.face === 'normal') c.eyes.scale.y = ((t * 0.27 + ph) % 1) < 0.035 ? 0.12 : 1;
  c.shadow.scale.setScalar(Math.max(0.55, 1 - bob * 0.9));
}
/* 🏃 멈추지 않는 달리기(2026-12-20, 이어달리기·와글와글·개표 공용 — 세 곳 같은 코드):
   점수 자리(T)보다 뒤면 전력 질주, 앞이면 cap 안에서 조금씩 앞으로(앞설수록 느려져 cap 을 넘지 않음 → 다음 점수 자리를 넘보지 않음).
   점수가 오를 때마다 c.mom(기세)이 붙어 한동안 더 빨리 달린다. 점수 자리가 뒤로 가면(피버·상대 점수로 눈금이 줄어듦) 되돌아감.
   반환 = 새 자리, c.spd = 지금 속도(다리 빠르기·먼지에 씀) */
function pace(c, cur, T, dt, o) {
  c.mom = Math.max(0, (c.mom || 0) - dt * 0.15);
  const ahead = cur - T; let nx, v;
  if (ahead > o.cap) {   // 너무 앞 → 되돌아감
    nx = o.back ? Math.max(T, cur - o.back * dt) : lerp(cur, T + o.cap * 0.5, 1 - Math.pow(0.15, dt)); v = 0;
  } else if (ahead < -0.02) { v = Math.max(o.sprint * (1 + 0.5 * c.mom), -ahead * 3); nx = Math.min(cur + v * dt, T + o.cap * 0.25); }   // 화면이 느려 한 번에 크게 가도 점수 자리를 훌쩍 넘지 않게
  else { v = o.cruise * (1 + c.mom) * Math.max(0, 1 - Math.max(0, ahead) / o.cap); nx = cur + v * dt; }
  c.spd = lerp(c.spd || 0, v, 0.15);
  return Math.min(nx, o.hi);
}
const V = { a: null, b: null };
function frame() {
  requestAnimationFrame(frame);
  if (document.hidden || !S.visible) return;
  const dt = Math.min(0.1, clock.getDelta()), t = (S.t += dt), k = 1 - Math.pow(0.001, dt);   // k: 부드럽게 따라가는 비율
  // 시상대 단
  S.steps.forEach((st) => { if (t >= (st.delay || 0)) st.h = lerp(st.h, st.th, 1 - Math.pow(0.0006, dt)); if (st.th === 0) st.h = lerp(st.h, 0, k); st.m.visible = st.h > 0.02; st.m.scale.y = Math.max(0.001, st.h); });
  const night = new THREE.Color(0x0e1a55);
  S.chars.forEach((c) => {
    const kk = S.mode === 'race' ? 1 - Math.pow(0.02, dt) : k;
    const ox = c.x, oz = c.z;
    c.bank = 0;
    if (S.oval && (S.mode === 'race' || S.mode === 'rank')) {   // 🏟️ 타원 길을 따라
      const P = ovLen(ovLaneR(c.lane || 0)), pf = c.pf || 1;
      if (S.mode === 'race') {
        const drift = 0.15 * (1 - Math.exp(-(S.t - (S.raceT0 || 0)) / 25));   // 모두 똑같이 천천히 나아가는 몫(순서는 그대로, 멈춰 서지 않게)
        c.pr = pace(c, (c.pr || 0) * P, (drift + (c.tpr || 0) * 0.85) * P, dt, { sprint: 14 * pf, cruise: 0.9 * pf, cap: 1.0, hi: P }) / P;
        c.speed = 0.55 + Math.min(c.spd, 16) / 10; c.lp = (c.lp || 0) + dt * c.speed;
      } else { c.pr = lerp(c.pr || 0, c.tpr || 0, kk); c.speed = 1; c.lp = (c.lp || 0) + dt; }
      const cv = ovPlace(c); if (S.mode === 'race') c.bank = cv * (0.05 + Math.min(1, c.spd / 14) * 0.12); else if (/[Cc]heer/.test(c.anim)) c.tyaw = 0;
    } else {
    if (S.mode === 'race') { c.x = pace(c, c.x, c.tx, dt, { sprint: 10 * (c.pf || 1), cruise: 0.6 * (c.pf || 1), cap: 1.0, hi: FINISH_X }); c.speed = 0.55 + Math.min(c.spd, 14) / 9; c.lp = (c.lp || 0) + dt * c.speed; }   // 🏃 멈추지 않고
    else { c.x = lerp(c.x, c.tx, kk); c.speed = 1; c.lp = (c.lp || 0) + dt; }
    c.z = lerp(c.z, c.tz, kk);
    }
    if (c.step >= 0) c.ty = S.steps[c.step].h; c.y = lerp(c.y, c.ty, 1 - Math.pow(0.00001, dt));
    const mv = Math.hypot(c.x - ox, c.z - oz) / dt;
    const yawT = mv > 0.9 && S.mode !== 'race' && S.mode !== 'ready' && S.mode !== 'rank' ? Math.atan2(c.x - ox, c.z - oz) : c.tyaw;
    c.yaw = lerp(c.yaw, yawT, k); c.sc = lerp(c.sc, c.tsc, k);
    c.root.position.set(c.x, c.y, c.z); c.root.rotation.y = c.yaw; c.rig.parent.scale.setScalar(c.sc); c.shadow.position.y = 0.012 / c.sc;
    pose(c, t, dt); c.rig.rotation.z = lerp(c.rig.rotation.z, -(c.bank || 0), 0.15);
    if (Math.abs(c.dim - c.tdim) > 0.004) { c.dim = lerp(c.dim, c.tdim, k); c.mats.forEach((m) => m.color.copy(m.userData.base).lerp(night, c.dim)); }
  });
  if (S.waterTex) S.waterTex.offset.y -= dt * 0.08;   // 물결
  // 카메라
  let fastCam = false;
  if (S.mode === 'race' && S.racing) { const A = aim(); if (A) { S.cam.tp = A.p; S.cam.tl = A.l; S.tshift = A.s; fastCam = !!A.fast; } }
  const C = S.cam, kc = fastCam ? Math.min(1, k * 1.6) : S.mode === 'race' ? k * 0.38 : k * 0.55;   // 달리는 후보를 따라붙는 구도는 바짝   // 개표 중에는 중계 카메라처럼 천천히 미끄러짐
  for (let i = 0; i < 3; i++) { C.p[i] = lerp(C.p[i], C.tp[i], kc); C.l[i] = lerp(C.l[i], C.tl[i], kc); }
  S.shift[0] = lerp(S.shift[0], S.tshift[0], k * 0.55); S.shift[1] = lerp(S.shift[1], S.tshift[1], k * 0.55);
  const sway = S.mode === 'idle' ? Math.sin(t * 0.25) * 2.5 : Math.sin(t * 0.4) * 0.12;
  camera.position.set(C.p[0] + sway, C.p[1], C.p[2]); camera.lookAt(C.l[0], C.l[1], C.l[2]);
  const W = innerWidth, Hh = innerHeight; camera.setViewOffset(W, Hh, -S.shift[0] * W, -S.shift[1] * Hh, W, Hh);   // shift: [오른쪽으로, 아래로] 화면 비율 (음수 = 왼쪽·위)
  renderer.render(scene, camera);
  placeTags(W, Hh);
}
/**
 * 이름표 놓기: 머리 위(기본) 또는 발밑 번호판(foot). 서 있는 화면(대기실·준비·시상대·최종)에서는 겹치는 이름표를
 * 한 단씩 엇갈려 올리고(발밑은 내리고) 가는 선으로 캐릭터와 이어 준다. 달리는 중에는 엇갈리지 않는다(계속 움직여서 깜빡이니까).
 *  - 겹침 판단은 화면에 놓인 네모끼리. 시상대의 큰 이름표 → 왼쪽부터 차례로, 가장 낮은 빈 단에 놓는다.
 */
/** 레인 전광판: 화면 왼쪽 세로 한 줄 — 칸마다 자기 레인 높이에 맞춰 놓는다(출발선 왼쪽 빈 자리) */
function placePlates(W, Hh) {
  const on = (S.mode === 'race' || S.mode === 'rank') && S.chars.some((c) => c.plateHtml);
  if (!on) { S.chars.forEach((c) => { if (c.plate.style.display !== 'none') c.plate.style.display = 'none'; }); return; }
  // 🏆 가까이 잡은 구도(wide 가 아닐 때): 레인 자리 대신 왼쪽에 등수대로 쌓는 순위판 — 줄이 미끄러지며 자리를 바꾼다
  if ((S.mode === 'race' && S.racing && S.dir && S.dir.shot !== 'wide') || (S.oval && (S.mode === 'race' || S.mode === 'rank'))) {
    const v = S.vals || [], R = S.ranks, ord = S.chars.map((c, i) => i).sort((a, b) => (R ? (R[a] - R[b]) : (v[b] || 0) - (v[a] || 0)) || a - b);
    const hh = Math.max(40, Math.min(58, (Hh - (S.top || 80) - 30) / Math.max(1, S.n) - 6)), pw = Math.max(210, Math.min(360, W * 0.22)), y0 = (S.top || 80) + 12;
    ord.forEach((i, r) => {
      const c = S.chars[i]; if (!c.plateHtml) { c.plate.style.display = 'none'; return; }
      if (c.plate.style.display === 'none') c.plate.style.display = '';
      c.plate.style.width = pw + 'px'; c.plate.style.height = hh + 'px'; c.plate.style.setProperty('--ph', hh + 'px');
      c.plate.style.transform = 'translate(' + Math.max(10, W * 0.015).toFixed(0) + 'px,' + (y0 + r * (hh + 6)).toFixed(0) + 'px)';
    });
    return;
  }
  const pts = S.chars.map((c, i) => { V.a.set(START_X - 0.8, 0.45, laneZ(i)).project(camera); return { x: (V.a.x * 0.5 + 0.5) * W, y: (-V.a.y * 0.5 + 0.5) * Hh }; });
  const left = Math.max(10, W * 0.02), right = Math.min.apply(null, pts.map((p) => p.x)) - 10, pw = Math.max(170, Math.min(W * 0.26, right - left));
  S.chars.forEach((c, i) => {
    if (!c.plateHtml) { c.plate.style.display = 'none'; return; }
    const gap = S.n > 1 ? Math.abs((pts[Math.min(S.n - 1, i + 1)].y - pts[Math.max(0, i - 1)].y) / (i === 0 || i === S.n - 1 ? 1 : 2)) : 90;
    if (c.plate.style.display === 'none') c.plate.style.display = '';
    const h = Math.max(34, Math.min(96, gap - 6));
    c.plate.style.width = pw.toFixed(0) + 'px'; c.plate.style.height = h.toFixed(0) + 'px';
    c.plate.style.setProperty('--ph', h.toFixed(0) + 'px');
    c.plate.style.transform = 'translate(' + left.toFixed(1) + 'px,' + (pts[i].y - h / 2).toFixed(1) + 'px)';
  });
}
function placeTags(W, Hh) {
  placePlates(W, Hh);
  const still = S.mode === 'ready' || S.mode === 'podium';
  /* 화면이 좁으면(가로가 세로의 1.6배 미만) 카메라가 멀어져 캐릭터가 작아진다 → 시상대 이름표도 한 단계 작게(css .s3d-tight), 안 그러면 서로 부딪혀 위로 밀린다 */
  const tight = W / Hh < 1.6;
  if (tight !== S.tight) { S.tight = tight; document.body.classList.toggle('s3d-tight', tight); S.chars.forEach((c) => { c.tagW = 0; }); }
  const vis = [];
  S.chars.forEach((c) => {
    if (!c.tagOn) { if (c.tag.style.display !== 'none') c.tag.style.display = 'none'; return; }
    if (c.foot) V.a.set(c.x, c.y - 0.03, c.z + 0.42 * c.sc).project(camera);
    else V.a.set(c.x, c.y + (1.78 + c.rig.position.y * 0.5 + (c.crown.visible ? 0.22 : 0)) * c.sc, c.z).project(camera);
    if (V.a.z > 1 || (S.mode === 'race' && S.racing && (Math.abs(V.a.x) > 1.04 || Math.abs(V.a.y) > 1.04))) { c.tag.style.display = 'none'; return; }   // 가까이 잡은 구도에서 화면 밖 이름표는 숨김
    if (c.tag.style.display === 'none') c.tag.style.display = '';
    if (!c.tagW) { c.tag.style.setProperty('--lift', '0px'); c.tagW = c.tag.offsetWidth || 1; c.tagH = c.tag.offsetHeight || 1; c.lift = -1; }   // 글이 바뀐 뒤 한 번만 잰다
    c.sx = (V.a.x * 0.5 + 0.5) * W; c.sy = (-V.a.y * 0.5 + 0.5) * Hh + (c.foot ? 5 : 0);
    vis.push(c);
  });
  const racing = S.mode === 'race' || S.mode === 'rank';
  if (still || racing) {
    const big = (c) => (/\bbig\b/.test(c.tag.className) ? 0 : /\bmid\b/.test(c.tag.className) ? 1 : 2);
    // 서 있을 때: 시상대의 큰 이름표가 먼저 제자리(0단), 나머지는 왼쪽부터.
    // 달리는 중: 화면 앞(결승선 쪽) 사람이 먼저 제자리 — 뒤쪽 이름표가 한 단씩 위로 피한다.
    if (racing) vis.sort((p, q) => q.sy - p.sy || p.i - q.i); else vis.sort((p, q) => big(p) - big(q) || p.sx - q.sx);
    const placed = [], top = S.top || 2;
    vis.forEach((c) => {
      const step = c.tagH + 4, l = c.sx - c.tagW / 2 - 3, r = c.sx + c.tagW / 2 + 3;
      const rect = (L) => { const y0 = c.foot ? c.sy + L * step : Math.max(c.sy, top + c.tagH) - L * step - c.tagH; return [l, y0, r, y0 + c.tagH]; };
      const free = (L) => { const R = rect(L); return R[1] >= (racing ? top : 2) && R[3] <= Hh - 2 && !placed.some((p) => R[0] < p[2] && R[2] > p[0] && R[1] < p[3] && R[3] > p[1]); };   // 화면(HUD) 밖으로 나가는 단은 고르지 않는다
      // 달리는 중에는 지난번 단이 아직 비어 있으면 그대로(깜박임 방지), 아니면 가장 낮은 빈 단
      let L = racing && c.lv != null && free(c.lv) && (c.lv === 0 || !free(c.lv - 1)) ? c.lv : [0, 1, 2, 3].find(free);
      if (L === undefined) L = racing ? (c.lv || 0) : 0;
      c.lv = L; placed.push(rect(L));
    });
  }
  vis.forEach((c) => {
    const lift = still ? (c.lv || 0) * (c.tagH + 5) : racing ? (c.lv || 0) * (c.tagH + 4) : 0;
    if (lift !== c.lift) { c.lift = lift; c.tag.style.setProperty('--lift', lift + 'px'); }
    /* 이름표가 화면 밖으로 잘리지 않게: 위·아래·옆으로 넘치면 화면 안으로 당긴다(겹치더라도 잘리는 것보다 낫다) */
    const hw = c.tagW / 2 + 4;
    if (W > hw * 2) c.sx = Math.max(hw, Math.min(W - hw, c.sx));
    if (c.foot) c.sy = Math.min(c.sy, Hh - 4 - lift - c.tagH); else c.sy = Math.max(c.sy, (S.top || 4) + lift + c.tagH);   // S.top = 위 HUD 아래 끝(이름표가 HUD 밑으로 숨지 않게)
    c.tag.style.transform = 'translate(-50%,' + (c.foot ? '0' : '-100%') + ') translate(' + c.sx.toFixed(1) + 'px,' + c.sy.toFixed(1) + 'px)';
    c.tag.style.zIndex = String(1000 + Math.round(c.z * 10));
  });
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (S.mode === 'race' || S.mode === 'rank') raceCam(); }

async function boot() {
  if (/[?&]3d=0/.test(location.search)) { try { localStorage.setItem('av_3d', '0'); } catch (e) {} }
  if (/[?&]3d=1/.test(location.search)) { try { localStorage.removeItem('av_3d'); } catch (e) {} }
  try { if (localStorage.getItem('av_3d') === '0') return; } catch (e) {}
  if (Math.min(innerWidth, innerHeight) < 420) return;   // 휴대폰 같은 작은 화면은 2D 달리기로
  for (const u of (window.THREE_URLS || CDN)) { try { THREE = await import(u); break; } catch (e) { console.warn('[3D] three.js 를 못 받았어', u); } }
  if (!THREE) return;
  const cv = document.createElement('canvas'); cv.id = 'stage3d';
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch (e) { console.warn('[3D] WebGL 을 켜지 못했어 → 2D 화면으로', e); return; }
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  GRAD = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
  camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200); clock = new THREE.Clock(); V.a = new THREE.Vector3();
  tagLayer = document.createElement('div'); tagLayer.id = 's3d-tags';
  geos(); buildWorld(); buildTrack(6, 'run');
  cv.style.visibility = 'hidden';   // 개표방송 3D 연출을 고를 때만 보임(Stage3D.show)
  document.body.prepend(cv); document.body.appendChild(tagLayer);
  resize(); addEventListener('resize', resize);
  Stage3D.idle(); Stage3D.on = true; frame();
  Stage3D.setTop = (px) => { S.top = px; };   // result.js: 위 HUD 아래 끝(px) — 이름표가 그 밑으로 숨지 않게
  Stage3D.show = (on) => { cv.style.visibility = on ? 'visible' : 'hidden'; tagLayer.style.visibility = on ? 'visible' : 'hidden'; document.body.classList.toggle('s3d', on); S.visible = on; };
  Stage3D.show(false);
  window.dispatchEvent(new Event('stage3d'));   // result.js 가 3D 연출을 고를 수 있게 알림
}
boot();
