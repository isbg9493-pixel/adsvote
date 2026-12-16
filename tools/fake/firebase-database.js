// 🧪 가짜 Realtime Database (시험용)
//  - 데이터: window.__DB (시험이 미리 넣어 둠), 관리자 기기면 window.__ADMIN = true
//  - 보안 규칙의 핵심만 흉내: 작품 읽기(열림·미리 보기) · 잠금(sealed) 시각 · 표는 열려 있고 마감 전에 한 번만 · 관리자만 쓰는 곳
//  - goOffline/goOnline: 끊겨 있는 동안은 듣기가 멈추고 쓰기가 줄을 선다. 붙어 있던 시간을 window.__net 에 적는다(접속 아끼기 시험)
const DB = window.__DB = window.__DB || {};
const NET = window.__net = { online: true, since: Date.now(), ms: 0, ups: 0, downs: 0, total() { return this.ms + (this.online ? Date.now() - this.since : 0); } };
const subs = [], queue = [];
const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const getAt = (p) => p.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), DB);
const setAt = (p, v) => {
  const ks = p.split('/').filter(Boolean); let o = DB;
  ks.slice(0, -1).forEach((k) => { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
  if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = clone(v);
};
const now = () => Date.now();
const admin = () => !!window.__ADMIN;
function canRead(p) {
  if (p.indexOf('.info') === 0) return true;
  if (admin()) return true;
  let m = p.match(/^polls\/([^/]+)\/(\w+)/);
  if (m) {
    const c = getAt('polls/' + m[1] + '/config') || {}, k = m[2];
    if (k === 'works') return c.open === true || c.preview === true;
    if (k === 'sealed') { const go = getAt('polls/' + m[1] + '/public/result/go'); return !go || now() >= go - 3000; }
    if (k === 'votes' || k === 'svotes' || k === 'tallies' || k === 'anon') return false;
    if (k === 'pins') return p.split('/').length >= 4;
    return true;
  }
  if (/^secret/.test(p)) return false;
  return true;
}
function canWrite(p, v) {
  if (admin()) return true;
  const m = p.match(/^polls\/([^/]+)\/(votes|voted|svotes|svoted|tallies|tallied)\/(.+)$/);
  if (!m) return false;
  const c = getAt('polls/' + m[1] + '/config') || {};
  if (m[2] === 'votes' || m[2] === 'svotes' || m[2] === 'tallies') {
    if (c.open !== true) return false;
    if (c.closeAt && now() >= c.closeAt) return false;       // ⏰ 자동 마감
    if (getAt(p) != null) return false;                        // 한 번만
    return v != null;
  }
  return getAt(p.replace(/\/(voted|svoted|tallied)\//, (x, k) => '/' + ({ voted: 'votes', svoted: 'svotes', tallied: 'tallies' })[k] + '/')) != null;
}
const deny = () => Object.assign(new Error('PERMISSION_DENIED: Permission denied'), { code: 'PERMISSION_DENIED' });
function fire() {
  if (!NET.online) return;
  subs.slice().forEach((s) => {
    if (s.off) return;
    if (!canRead(s.p)) { s.off = true; if (s.err) setTimeout(() => s.err(deny()), 0); return; }
    const v = s.p === '.info/connected' ? NET.online : s.p === '.info/serverTimeOffset' ? 0 : getAt(s.p), j = JSON.stringify(v == null ? null : v);
    if (j !== s.last) { s.last = j; s.cb({ val: () => JSON.parse(j) }); }
  });
}
window.__fire = fire;
window.__setAt = (p, v) => { setAt(p, v); fire(); };
/* REST 흉내용: 시험(e2e.py)이 주소를 가로채 이 함수를 부른다 → {status, body} */
window.__rest = (p) => (canRead(p) ? { status: 200, body: JSON.stringify(getAt(p) == null ? null : getAt(p)) } : { status: 401, body: '{"error":"Permission denied"}' });

export function getDatabase() { return {}; }
export function ref(db, p) { return { p: String(p || '').replace(/^\/+|\/+$/g, '') }; }
export function onValue(r, cb, err) {
  const s = { p: r.p, cb, err, last: undefined, off: false };
  subs.push(s);
  if (r.p === '.info/connected') s.connSub = true;
  setTimeout(fire, 0);
  return () => { s.off = true; };
}
function whenOnline(fn) { return new Promise((res, rej) => { const run = () => { try { res(fn()); } catch (e) { rej(e); } }; if (NET.online) setTimeout(run, 30); else queue.push(run); }); }
export function get(r) { return whenOnline(() => { if (!canRead(r.p)) throw deny(); return { val: () => clone(getAt(r.p)) }; }); }
export function set(r, v) { return whenOnline(() => { if (!canWrite(r.p, v)) throw deny(); setAt(r.p, v); setTimeout(fire, 0); }); }
export function update(r, obj) {
  return whenOnline(() => {
    const ps = Object.keys(obj).map((k) => [(r.p ? r.p + '/' : '') + k, obj[k]]);
    ps.forEach(([p, v]) => { if (!canWrite(p, v)) throw deny(); });
    ps.forEach(([p, v]) => setAt(p, v)); setTimeout(fire, 0);
  });
}
export function remove(r) { return set(r, null); }
export function runTransaction(r, fn) { return whenOnline(() => { const v = fn(clone(getAt(r.p))); if (v !== undefined) { if (!canWrite(r.p, v)) throw deny(); setAt(r.p, v); setTimeout(fire, 0); } return { committed: v !== undefined }; }); }
export function onDisconnect() { return { set: () => Promise.resolve(), remove: () => Promise.resolve() }; }
export function serverTimestamp() { return Date.now(); }
function conn() { subs.forEach((s) => { if (s.connSub && !s.off) { s.last = JSON.stringify(NET.online); s.cb({ val: () => NET.online }); } }); }
export function goOffline() { if (!NET.online) return; NET.ms += Date.now() - NET.since; NET.online = false; NET.downs++; conn(); }
export function goOnline() {
  if (NET.online) return; NET.online = true; NET.since = Date.now(); NET.ups++;
  setTimeout(() => { conn(); queue.splice(0).forEach((f) => f()); fire(); }, 120);   // 다시 붙는 데 걸리는 시간
}
