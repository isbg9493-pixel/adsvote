// 🧪 가짜 로그인: 늘 같은 익명 사용자
const U = { uid: window.__UID || 'u1', getIdToken: () => Promise.resolve('tok-' + (window.__UID || 'u1')) };
export function getAuth() { return {}; }
export function signInAnonymously() { return Promise.resolve({ user: U }); }
export function onAuthStateChanged(a, cb) { setTimeout(() => cb(U), 0); return () => {}; }
