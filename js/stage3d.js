/**
 * 만능 투표 — 개표방송 3D 운동장 (window.Stage3D, 모듈)
 *
 * 와글와글 팀게임(teamgamewagle)의 3D 무대(js/stage3d.js)를 가져와 개표방송에 맞게 줄인 것.
 *  - 밤 운동장(관중석·조명탑·만국기·별) + 후보(작품)마다 꼬마 캐릭터 한 명
 *  - 개표 중: 결승선 쪽(카메라 쪽)으로 달려온다. 최종 1위 점수 = 결승선이라 마지막 표에서 1위가 결승선을 밟는다
 *  - 끝나면 시상대: 3등 → 2등 → 1등 차례로 단이 솟고, 1위는 왕관
 *  - 캐릭터는 번호로 모양이 정해짐(머리 10종 × 머리색 × 피부 × 소품), 윗옷 = 색 + 등번호(작품·기호 번호)
 * 종목(theme): run 달리기 · swim 수영(물에 잠기고 자유형, 레인 로프·출발대·도착 벽) · car 자동차(차에 타고 운전, 아스팔트·연석)
 * 쓰는 법(result.js): Stage3D.on 이 true 일 때만
 *   Stage3D.ready(labels, nums, theme) → Stage3D.race(values, max, tags, live) → Stage3D.podium(top, rest) / Stage3D.idle()
 *   tags = 캐릭터 머리 위 이름표 HTML 배열(result.js 가 만든다). 점수·순위 계산은 하지 않는다(받은 값만 그림).
 * 못 켜는 때(three.js 못 받음·WebGL 없음·작은 화면·주소 ?3d=0): Stage3D.on = false → result.js 가 2D 달리기로 그린다.
 */
const CDN = ['https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', 'https://unpkg.com/three@0.170.0/build/three.module.js'];
const Stage3D = (window.Stage3D = { on: false });
let THREE, renderer, scene, camera, clock, tagLayer, GRAD, G = {};
const S = { key: '', visible: false, n: 0, names: [], chars: [], mode: '', steps: [], trackG: null, laneW: 1.6,
  cam: { p: [0, 4, 16], l: [0, 2, 0], tp: [0, 4, 16], tl: [0, 2, 0] }, shift: [0, 0], tshift: [0, 0], t: 0, final: null };
const START_Z = -18, FINISH_Z = 4.2;   // 달리는 거리(2026-12-11: -8 → -18, 뛰는 길이 너무 짧았다). 관중석 앞 담이 -21.4 라 여기까지
const BACK_Z = START_Z - 1.2;          // 쉬는 화면에서 캐릭터가 물러나 서는 곳(트랙 뒤 끝)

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
/** 경기장: 레인 수·종목(run 달리기 · swim 수영 · car 자동차)이 바뀌면 다시 만든다. 셋 다 출발·도착 아치를 세운다 */
function buildTrack(n, theme) {
  if (S.trackG) { scene.remove(S.trackG); S.trackG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  S.waterTex = null;
  const g = (S.trackG = new THREE.Group()), lw = (S.laneW = Math.max(1.15, Math.min(2.1, 21 / n))), W = n * lw, len = FINISH_Z - START_Z + 3.4, mid = (START_Z + FINISH_Z) / 2 + 0.3;
  const flat = (w, d, m, x, z, y) => { const o = mesh(new THREE.PlaneGeometry(w, d), m, x, y || 0.001, z); o.rotation.x = -Math.PI / 2; g.add(o); return o; };
  const white = basic(0xf5f7ff);
  const chk = canvasTex(64, 16, (c) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#0b1440' : '#f5f7ff'; c.fillRect(x * 8, y * 8, 8, 8); } });
  chk.wrapS = THREE.RepeatWrapping; chk.repeat.x = Math.max(2, Math.round(W / 2)); chk.magFilter = THREE.NearestFilter;
  /** 땅에 칠한 큰 글자 (출발선 뒤 '출발') */
  const paint = (txt, z, color) => {
    const t = canvasTex(512, 128, (c) => { c.fillStyle = color; c.font = '900 104px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 256, 70); });
    flat(Math.min(W, 6.4), 1.6, basic(0xffffff, { map: t, transparent: true, depthWrite: false }), 0, z, 0.008);
  };
  if (theme === 'swim') {
    // 수영장: 흰 타일 바닥(물가) + 파란 물 + 레인 로프(빨강·하양·파랑 구슬) + 출발대 + 도착 벽
    const tile = canvasTex(64, 64, (c) => { c.fillStyle = '#e8f1fb'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#b9cbe2'; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); });
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set((W + 6) / 1.2, (len + 6) / 1.2);
    flat(W + 6, len + 6, toon(0xffffff, { map: tile }), 0, mid);
    flat(W, len - 2.4, toon(0x0f5fae), 0, mid + 0.6, 0.004);   // 물 바닥(깊은 파랑)
    const wt = canvasTex(256, 256, (c) => {
      const gg = c.createLinearGradient(0, 0, 0, 256); gg.addColorStop(0, '#39a7f0'); gg.addColorStop(1, '#1d86d8'); c.fillStyle = gg; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; for (let k = 0; k < 9; k++) { c.beginPath(); for (let x = 0; x <= 256; x += 16) c.lineTo(x, k * 30 + 10 + Math.sin(x / 20 + k) * 6); c.stroke(); }
    });
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(W / 4, (len - 2.4) / 4); S.waterTex = wt;
    const water = flat(W, len - 2.4, basic(0xffffff, { map: wt, transparent: true, opacity: 0.78, depthWrite: false }), 0, mid + 0.6, 0.34);
    water.renderOrder = 2;   // 사람보다 나중에 그려서 몸이 물에 잠겨 보이게
    const ropeG = new THREE.SphereGeometry(0.07, 8, 6), rc = [basic(0xe23d3d), basic(0xf5f7ff), basic(0x2f6fe0)];
    for (let i = 1; i < n; i++) for (let z = START_Z + 0.9, k = 0; z < FINISH_Z + 0.6; z += 0.32, k++) { const b = mesh(ropeG, rc[Math.floor(k / 3) % 3], -W / 2 + i * lw, 0.36, z); g.add(b); }
    const blk = new THREE.BoxGeometry(lw * 0.55, 0.3, 0.6);
    for (let i = 0; i < n; i++) { const b = mesh(blk, toon(0xf5f7ff), -W / 2 + (i + 0.5) * lw, 0.15, START_Z - 0.1); g.add(b); }
    g.add(mesh(new THREE.BoxGeometry(W, 0.5, 0.25), basic(0xffffff, { map: chk }), 0, 0.25, FINISH_Z + 0.9));   // 도착 벽(체크무늬 터치판)
    paint('출발', START_Z - 1.6, '#1d4f9c');
  } else if (theme === 'car') {
    // 자동차 경주: 아스팔트 + 흰 점선 차선 + 빨강·하양 연석
    flat(W + 0.5, len, toon(0x3b3f47), 0, mid);
    for (let i = 1; i < n; i++) for (let z = START_Z + 0.9; z < FINISH_Z; z += 1.4) flat(0.08, 0.7, white, -W / 2 + i * lw, z, 0.004);
    const kerb = canvasTex(16, 64, (c) => { for (let y = 0; y < 4; y++) { c.fillStyle = y % 2 ? '#f5f7ff' : '#e23d3d'; c.fillRect(0, y * 16, 16, 16); } });
    kerb.wrapT = THREE.RepeatWrapping; kerb.repeat.y = len / 1.6;
    [-1, 1].forEach((sd) => flat(0.45, len, basic(0xffffff, { map: kerb }), sd * (W / 2 + 0.45), mid, 0.003));
    flat(W, 0.14, white, 0, START_Z + 0.9, 0.005);
    flat(W, 0.6, basic(0xffffff, { map: chk }), 0, FINISH_Z + 0.55, 0.006);
    paint('출발', START_Z - 1.4, '#ffd23f');
  } else {
    // 달리기: 흙빛 트랙 + 흰 레인 선 + 출발선 + 도착 체크무늬
    flat(W + 0.5, len, toon(0xc9623c), 0, mid);
    for (let i = 0; i <= n; i++) flat(0.07, len, white, -W / 2 + i * lw, mid, 0.004);
    flat(W, 0.14, white, 0, START_Z + 0.7, 0.005);
    flat(W, 0.5, basic(0xffffff, { map: chk }), 0, FINISH_Z + 0.55, 0.006);
    paint('출발', START_Z - 1.4, '#f5f7ff');
  }
  // 아치: 기둥 둘 + 글자 띠 (출발 = 하늘색, 도착 = 노랑 + 체크무늬 테두리)
  const arch = (z, txt, bg, fg) => {
    const span = W + 1.6, hgt = 3.5;
    [-1, 1].forEach((sd) => g.add(mesh(new THREE.CylinderGeometry(0.12, 0.14, hgt, 10), toon(0xf5f7ff), sd * span / 2, hgt / 2, z)));
    const t = canvasTex(1024, 160, (c) => {
      c.fillStyle = bg; c.fillRect(0, 0, 1024, 160);
      for (let x = 0; x < 64; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#0b1440' : '#f5f7ff'; c.fillRect(x * 16, y * 10, 16, 10); c.fillRect(x * 16, 140 + y * 10, 16, 10); }
      c.fillStyle = fg; c.font = '900 92px Jua, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 512, 84);
    });
    const ban = mesh(new THREE.BoxGeometry(span, 0.85, 0.1), [toon(0xf5f7ff), toon(0xf5f7ff), toon(0xf5f7ff), toon(0xf5f7ff), basic(0xffffff, { map: t }), basic(0xffffff, { map: t })], 0, hgt - 0.3, z);
    g.add(ban);
  };
  arch(START_Z - 0.6, '출발  START', '#36a3ff', '#ffffff');
  arch(FINISH_Z + 1.1, '🏁 도착  FINISH 🏁', '#ffd23f', '#0b1440');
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
    for (let i = 0; i < S.n; i++) { const c = makeChar(i, S.n, nums && nums[i]); c.x = c.tx = (i - (S.n - 1) / 2) * 1.2; c.z = c.tz = BACK_Z; S.chars.push(c); }
  }
  S.chars.forEach((c) => { c.root.visible = true; });
  S.names = labels.slice();
}
const hideSteps = () => S.steps.forEach((s) => { s.th = 0; });
function setCam(p, l, shift) { S.cam.tp = p; S.cam.tl = l; S.tshift = shift || [0, 0]; }
Stage3D.idle = function () {
  S.mode = 'idle'; hideSteps();
  S.chars.forEach((c) => { gear(c, false); c.tagOn = false; c.tz = BACK_Z; c.tdim = 0.6; c.anim = 'idle'; c.step = -1; c.ty = 0; c.crown.visible = false; });
  setCam([0, 3.4, 17], [0, 3.2, 0]);
};
/** 출발선에서 몸 풀기 (3·2·1 동안) */
Stage3D.ready = function (labels, nums, theme) {
  ensureN(labels, nums, theme); S.mode = 'ready'; hideSteps(); if (S.trackG) S.trackG.visible = true;
  const f = Math.max(1, (S.n * S.laneW + 1) / 12.4) * Math.max(1, 1.78 / camera.aspect);
  setCam([0, 3.4 * f, START_Z + 11 * f], [0, 3.4 * f, START_Z], [0, -0.02]);
  S.chars.forEach((c, i) => {
    lane(c, i); c.tz = START_Z; c.anim = 'ready'; c.tdim = 0; c.tyaw = 0; c.tagOn = true; c.crown.visible = false; setFace(c, 'normal'); setTag(c, '<b>' + esc(labels[i]) + '</b>');
    gear(c, true);
    if (S.theme === 'swim') { c.tz = START_Z - 0.1; c.ty = 0.3; }   // 출발대 위
    if (S.theme === 'car') { c.anim = 'drive'; c.tz = START_Z + 0.2; }
  });
};
/** 종목 장비: 자동차면 차에 태우고(다리 숨김), 아니면 내림 */
function gear(c, on) {
  const inCar = on && S.theme === 'car';
  c.car.visible = inCar; c.legL.visible = c.legR.visible = !inCar; c.shadow.visible = !(on && S.theme === 'swim');
}
function lane(c, i) { c.tx = (i - (S.n - 1) / 2) * S.laneW; c.ty = 0; c.step = -1; c.tsc = Math.min(1.25, S.laneW / 1.25); }
/* 긴 트랙을 한 화면에 — 위쪽 HUD(제목·개표율) 자리만큼 화면을 아래로 내림 */
function raceCam() { const f = Math.max(1, (S.n * S.laneW) / 15.5) * Math.max(1, 1.78 / camera.aspect); setCam([0, 18 * f, 15.5 * f + 2.5], [0, 0, -6.6], [0, -0.01]); }   // 아래쪽에 레인 전광판 자리를 남김   // 출발 아치부터 도착 아치까지 한 화면에(위 HUD 자리만큼 아래로)
/** 개표 중: values[i] / max 만큼 결승선 쪽으로. lead = 지금 1위 번호(-1 이면 없음). live=false 면 도착 뒤 멈춰 섬 */
Stage3D.race = function (values, max, tags, lead, live, plates) {
  if (!S.n) return;
  if (S.mode !== 'race' && S.mode !== 'rank') raceCam();
  if (S.trackG) S.trackG.visible = true;
  S.mode = live ? 'race' : 'rank'; hideSteps();
  const m = Math.max(1e-9, max);
  S.chars.forEach((c, i) => {
    lane(c, i);
    const v = values[i] || 0, isLead = i === lead && v > 0;
    const z0 = S.theme === 'swim' ? START_Z + 1.2 : S.theme === 'car' ? START_Z + 0.2 : START_Z;   // 수영은 물에 뛰어든 자리부터
    c.tz = lerp(z0, FINISH_Z, Math.min(1, v / m));
    if (S.theme === 'swim') c.anim = live ? 'swim' : (isLead ? 'treadCheer' : 'tread');
    else if (S.theme === 'car') c.anim = live ? 'drive' : (isLead ? 'driveCheer' : 'drive');
    else c.anim = live ? 'run' : (isLead ? 'cheer' : 'idle');
    gear(c, true); c.tdim = 0; c.tyaw = 0; c.tagOn = true;
    c.speed = live ? 0.85 + (v > (c.lastV || 0) ? 0.5 : 0) : 1; c.lastV = v;
    c.crown.visible = isLead; setFace(c, isLead ? 'happy' : 'normal');
    setTag(c, tags[i] || '', (isLead ? 'lead ' : '') + 'rc');
    const ph = plates ? (plates[i] || '') : '';
    if (ph !== c.plateHtml) { c.plateHtml = ph; c.plate.innerHTML = ph; }
    c.plate.classList.toggle('lead', isLead);
  });
};
/** 시상대: top = [{i, r, html}] (1~3등), rest = [{i, html}]. 3등 → 2등 → 1등 차례로 단이 솟는다 */
Stage3D.podium = function (top, rest) {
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
  setCam([0, 3.2, 13.4 * wide * (rest.length > 6 ? 1.1 : 1.04)], [0, 1.9, 0], [0, 0.19]);   // 위쪽 1위 띠(약 27%) 자리만큼 무대를 아래로
};

/* ---------- 매 프레임 ---------- */
function pose(c, t, dt) {
  const moving = Math.hypot(c.tx - c.x, c.tz - c.z) > 0.25;
  let a = c.anim; if (moving && S.mode !== 'race' && S.mode !== 'ready' && S.mode !== 'rank') a = 'run';
  let bob = 0, lean = 0, aL = 0, aR = 0, zL = -0.14, zR = 0.14, lL = 0, lR = 0, hx = 0, hz = 0, sq = 1;
  const ph = c.ph, s = Math.sin, ab = Math.abs;
  if (a === 'run') { const w = t * (S.mode === 'race' ? 13 * c.speed : 12) + ph; lL = s(w) * 0.95; lR = -lL; aL = -lL * 0.9; aR = lL * 0.9; bob = ab(Math.cos(w)) * 0.08; lean = 0.2; }
  else if (a === 'cheer') { const w = t * 6.5 + ph, j = Math.max(0, s(w)); bob = j * 0.42; aL = aR = -2.75 + s(w * 2) * 0.18; zL = -0.3; zR = 0.3; lL = j > 0.15 ? 0.3 : 0; lR = -lL; hx = -0.12; sq = 1 + (j < 0.08 ? -0.06 : 0.03); }
  else if (a === 'wave') { bob = ab(s(t * 2.6 + ph)) * 0.04; zR = 2.45 + s(t * 9 + ph) * 0.32; aL = s(t * 1.6 + ph) * 0.08; hz = s(t * 2 + ph) * 0.07; }
  else if (a === 'clap') { const w = t * 9 + ph, k = s(w) * 0.5 + 0.5; aL = aR = -1.3; zL = 0.05 + k * 0.42; zR = -zL; bob = ab(s(w / 2)) * 0.03; }
  else if (a === 'sleep') { hx = 0.3 + s(t * 1.1 + ph) * 0.03; hz = 0.1; sq = 0.96; }
  else if (a === 'swim') {   // 자유형: 몸을 앞으로 눕히고 팔을 크게 돌리고 발장구, 고개는 앞(카메라 쪽)
    const w = t * 7 * c.speed + ph; lean = 1.22; bob = 0.06 + s(w * 2) * 0.03; aL = -(w % 6.283); aR = -((w + Math.PI) % 6.283); zL = -0.25; zR = 0.25; lL = s(w * 3) * 0.35; lR = -lL; hx = -1.05; hz = s(w) * 0.12;
  }
  else if (a === 'tread' || a === 'treadCheer') {   // 물에 서서 둥둥(1위는 두 팔 번쩍)
    const w = t * 3 + ph; bob = -0.62 + s(w) * 0.05; if (a === 'treadCheer') { aL = aR = -2.8 + s(w * 3) * 0.15; zL = -0.3; zR = 0.3; } else { aL = s(w) * 0.4; aR = -aL; zL = -0.9; zR = 0.9; }
  }
  else if (a === 'drive' || a === 'driveCheer') {   // 운전석: 몸은 차 안, 팔은 핸들(1위는 한 손 번쩍), 엔진 떨림
    const w = t * 40 + ph; bob = 0.3 + s(w) * 0.008; lean = -0.05;
    aL = -1.15; aR = a === 'driveCheer' ? -2.9 + s(t * 8) * 0.2 : -1.15; zL = 0.25; zR = a === 'driveCheer' ? 0.2 : -0.25;
    c.wheels.forEach((wh) => { wh.rotation.x -= dt * (S.mode === 'race' ? 9 * c.speed : 1.5); });
  }
  else if (a === 'ready') { const w = t * 5.5 + ph; bob = ab(s(w)) * 0.07; aL = s(w) * 0.55; aR = -aL; lL = s(w) * 0.25; lR = -lL; }
  else { bob = s(t * 2 + ph) * 0.012; aL = s(t * 1.5 + ph) * 0.06; aR = -aL; hz = s(t * 0.9 + ph) * 0.05; }
  if (c.hop > 0) { c.hop = Math.max(0, c.hop - dt * 1.9); bob += s((1 - c.hop) * Math.PI) * 0.55; }
  if (c.boost > 0) { c.boost = Math.max(0, c.boost - dt * 2.5); }
  c.rig.position.y = bob; c.rig.rotation.x = lean; c.rig.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  c.armL.rotation.set(aL, 0, zL); c.armR.rotation.set(aR, 0, zR); c.legL.rotation.x = lL; c.legR.rotation.x = lR; c.head.rotation.set(hx, 0, hz);
  if (c.face === 'normal') c.eyes.scale.y = ((t * 0.27 + ph) % 1) < 0.035 ? 0.12 : 1;
  c.shadow.scale.setScalar(Math.max(0.55, 1 - bob * 0.9));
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
    const ox = c.x, oz = c.z; c.x = lerp(c.x, c.tx, kk); c.z = lerp(c.z, c.tz, kk);
    if (c.step >= 0) c.ty = S.steps[c.step].h; c.y = lerp(c.y, c.ty, 1 - Math.pow(0.00001, dt));
    const mv = Math.hypot(c.x - ox, c.z - oz) / dt;
    const yawT = mv > 0.9 && S.mode !== 'race' && S.mode !== 'ready' && S.mode !== 'rank' ? Math.atan2(c.x - ox, c.z - oz) : c.tyaw;
    c.yaw = lerp(c.yaw, yawT, k); c.sc = lerp(c.sc, c.tsc, k);
    c.root.position.set(c.x, c.y, c.z); c.root.rotation.y = c.yaw; c.rig.parent.scale.setScalar(c.sc); c.shadow.position.y = 0.012 / c.sc;
    pose(c, t, dt);
    if (Math.abs(c.dim - c.tdim) > 0.004) { c.dim = lerp(c.dim, c.tdim, k); c.mats.forEach((m) => m.color.copy(m.userData.base).lerp(night, c.dim)); }
  });
  if (S.waterTex) S.waterTex.offset.y -= dt * 0.08;   // 물결
  // 카메라
  const C = S.cam; for (let i = 0; i < 3; i++) { C.p[i] = lerp(C.p[i], C.tp[i], k * 0.55); C.l[i] = lerp(C.l[i], C.tl[i], k * 0.55); }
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
/** 레인 전광판: 화면 맨 아래 한 줄, 칸 너비 = 도착 아치 높이에서 본 그 레인 너비 */
function placePlates(W, Hh) {
  const on = (S.mode === 'race' || S.mode === 'rank') && S.chars.some((c) => c.plateHtml);
  S.chars.forEach((c, i) => {
    if (!on || !c.plateHtml) { if (c.plate.style.display !== 'none') c.plate.style.display = 'none'; return; }
    const x0 = -S.n * S.laneW / 2 + i * S.laneW, z = FINISH_Z + 1.1;
    V.a.set(x0 + 0.06, 0, z).project(camera); const l = (V.a.x * 0.5 + 0.5) * W;
    V.a.set(x0 + S.laneW - 0.06, 0, z).project(camera); const r = (V.a.x * 0.5 + 0.5) * W;
    if (c.plate.style.display === 'none') c.plate.style.display = '';
    c.plate.style.width = Math.max(60, r - l - 6).toFixed(0) + 'px';
    c.plate.style.transform = 'translate(' + (l + 3).toFixed(1) + 'px,' + (Hh - (c.plate.offsetHeight || 60) - 10) + 'px)';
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
    if (V.a.z > 1) { c.tag.style.display = 'none'; return; }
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
