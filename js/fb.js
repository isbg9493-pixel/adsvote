/**
 * 만능 투표 — Firebase 연결 (모듈)
 *
 * 하는 일
 *   1) 연결 정보(fb 코드)를 찾는다: 주소 ?fb= → 이 기기 저장값 → config.js 기본값
 *   2) 익명 로그인 → 기기마다 이름 없는 번호(uid)가 생긴다. 새로고침해도 같은 번호가 유지된다
 *   3) 화면 코드가 쓰기 쉬운 얇은 도구(window.FB)를 만들고 fbReady를 푼다
 *
 * 다른 파일은 Firebase SDK를 직접 부르지 않고 window.FB만 쓴다.
 * (나중에 SDK 버전을 올리거나 시험용 가짜 DB로 바꿀 때 이 파일 하나만 고치면 된다)
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getDatabase, ref, onValue, get, set, update, remove, runTransaction, onDisconnect, serverTimestamp, goOffline, goOnline
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

/* 투표마다 따로인 데이터 이름(맨 앞 칸). 이것들은 polls/{pid}/ 아래로 간다 */
export const POLL_KEYS = ['config', 'groups', 'cmode', 'works', 'votes', 'voted', 'svotes', 'svoted', 'tallies', 'tallied', 'anon', 'public', 'pins', 'sealed'];
export function pollPath(pid, p) {
  const s = String(p || ''), k = s.split('/')[0];
  return pid && POLL_KEYS.indexOf(k) >= 0 ? 'polls/' + pid + '/' + s : s;
}
window.pollPath = pollPath;   // 시험용 가짜 DB도 같은 규칙을 쓰게

/** fb 코드(apiKey.projectId.region) → firebaseConfig */
export function configFromCode(code) {
  const p = String(code || '').trim().split('.');
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return null;
  const [apiKey, projectId, region] = p;
  const databaseURL = region === 'us-central1'
    ? 'https://' + projectId + '-default-rtdb.firebaseio.com'
    : 'https://' + projectId + '-default-rtdb.' + region + '.firebasedatabase.app';
  return { apiKey, authDomain: projectId + '.firebaseapp.com', projectId, databaseURL };
}

function pickCode() {
  const q = new URLSearchParams(location.search).get('fb');
  const def = window.DEFAULT_FB || '';
  let saved = '';
  try { saved = localStorage.getItem('av_fb') || ''; } catch (e) {}
  if (q && configFromCode(q)) { try { localStorage.setItem('av_fb', q); } catch (e) {} return q; }
  if (saved && configFromCode(saved)) return saved;
  if (def && configFromCode(def)) return def;
  return '';
}

async function boot() {
  const code = pickCode();
  if (!code) throw Object.assign(new Error('NO_CONFIG'), { code: 'NO_CONFIG' });
  const app = initializeApp(configFromCode(code));
  const auth = getAuth(app);
  const db = getDatabase(app);

  const user = await new Promise((res, rej) => {
    const off = onAuthStateChanged(auth, (u) => { if (u) { off(); res(u); } });
    signInAnonymously(auth).catch((e) => { off(); rej(e); });
  });

  /* 빈 경로('')는 SDK가 거부한다 → 최상위(root)로 바꿔 준다. 여러 경로를 한 번에 쓸 때 ''를 쓴다 */
  const R0 = (p) => (p ? ref(db, p) : ref(db));
  /* 여러 투표: 투표마다 다른 데이터(config·works·votes…)는 polls/{지금 투표}/ 아래에 있다.
     화면 코드는 예전처럼 'config', 'votes/5-1/03' 이라고 쓰고, 여기서 앞에 polls/{pid}/ 를 붙인다.
     학교 공통(classes·staff·secret·hosts·plist)은 그대로 최상위. */
  const mapP = (p) => pollPath(FB.pid, p);
  const R = (p) => R0(mapP(p));
  const mapObj = (base, obj) => {           // update('', {...}) 처럼 키에 경로가 들어 있으면 키마다 바꾼다
    if (base) return obj;
    const o = {}; Object.keys(obj).forEach((k) => { o[mapP(k)] = obj[k]; }); return o;
  };

  /* ───────── 🔌 접속 아끼기 (2026-12-16) ─────────
     무료 Firebase 는 '동시에 붙어 있는 기기'가 100대까지다(탭 하나 = 1대, 늘릴 수 없음). 전교가 한꺼번에 투표하거나
     모든 교실이 결과 화면을 열어 두면 넘을 수 있어서, 학생·결과 화면은 필요할 때만 붙는다. (관리 화면은 늘 붙어 있음)
       · 아끼기(FB.saver, 투표 화면): 평소엔 끊어 두고(goOffline) 읽기·쓰기·FB.peek() 때만 잠깐 붙었다 끊는다.
         끊겨 있어도 받아 둔 데이터로 화면은 그대로 움직이고, 표를 보낼 때는 붙은 뒤 서버가 받았다고 해야 '완료'.
       · 가볍게(FB.lite, 결과 화면): 실시간 연결 대신 몇 초마다 한 번씩 물어본다(REST — 붙어 있는 기기로 세지 않음).
         REST 가 막힌 곳이면 저절로 예전 실시간 방식으로 돌아간다.
     주소에 ?live=1 을 붙이면 둘 다 끄고 예전처럼 늘 붙어 있는다. */
  let asleep = false, holds = 0, sleepT = 0, gotOffset = false;
  const wake = () => { clearTimeout(sleepT); if (asleep) { asleep = false; goOnline(db); } };
  const sleepNow = () => { if ((FB.saver || FB.lite) && !holds && !asleep) { asleep = true; goOffline(db); window.setConn(true); } };
  const sleepSoon = (ms) => { clearTimeout(sleepT); if (FB.saver && !FB.lite) sleepT = setTimeout(sleepNow, ms); };
  /* 읽기·쓰기 하나를 하는 동안은 붙어 있고, 끝나면 1.5초 뒤 끊는다 */
  const H = (fn) => (...a) => {
    if (!FB.saver || FB.lite) return fn(...a);
    holds++; wake();
    const p = fn(...a), done = () => { holds = Math.max(0, holds - 1); sleepSoon(1500); };
    p.then(done, done);
    return p;
  };
  const dbURL = configFromCode(code).databaseURL;
  /** REST 로 한 번 읽기 → 글자(JSON). 규칙이 막으면 PERMISSION_DENIED */
  const rtext = async (full) => {
    const tk = await user.getIdToken();
    const r = await fetch(dbURL + '/' + full.split('/').map(encodeURIComponent).join('/') + '.json?auth=' + encodeURIComponent(tk), { cache: 'no-store' });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' });
    if (!r.ok) throw new Error('REST ' + r.status);
    return r.text();
  };
  const subs = new Set(); let restOk = false, restFail = 0;
  const startSub = (s) => {
    if (!FB.lite) { s.off = onValue(R0(s.full), (v) => s.cb(v.val()), (e) => { if (s.onErr) s.onErr(e); }); return; }
    const tick = async () => {
      if (s.dead || !FB.lite) return;
      try {
        const t = await rtext(s.full);
        if (s.dead || !FB.lite) return;
        restOk = true;
        if (t !== s.last) { s.last = t; s.cb(JSON.parse(t)); }
      } catch (e) {
        if (s.dead || !FB.lite) return;
        if (e.code === 'PERMISSION_DENIED') { if (s.onErr) s.onErr(e); return; }   // 실시간 구독처럼: 규칙이 막으면 끝
        if (!restOk && ++restFail >= 2) return goLive();                            // REST 가 아예 안 되는 곳 → 실시간으로
      }
      s.t = setTimeout(tick, document.hidden ? s.ms * 4 : s.ms);
    };
    tick();
  };
  const goLive = () => {
    if (!FB.lite) return;
    console.warn('[FB] REST 읽기가 안 돼서 실시간 연결로 바꿉니다');
    FB.lite = false; wake();
    subs.forEach((s) => { clearTimeout(s.t); s.last = undefined; startSub(s); });
    (FB._liveWatchers || []).forEach((fn) => { try { fn(); } catch (e) {} });
  };

  const FB = {
    uid: user.uid,
    pid: '',                                     // 지금 고른 투표(polls/{pid}). setPoll 로 바꾼다
    projectId: configFromCode(code).projectId,   // 설정 화면의 Firebase 콘솔 링크용
    fbParam: code === (window.DEFAULT_FB || '') ? '' : code,   // 기본값이면 주소에 안 붙인다(QR이 짧아짐)
    offset: 0,
    connected: false,
    saver: false, lite: false,
    now: () => Date.now() + FB.offset,
    on: (p, cb, onErr) => { FB.peek(5000); return onValue(R(p), (s) => cb(s.val()), (e) => { console.warn('[FB.on]', p, e); if (onErr) onErr(e); }); },
    get: H((p) => (FB.lite ? rtext(mapP(p)).then((t) => JSON.parse(t)) : get(R(p)).then((s) => s.val()))),
    set: H((p, v) => set(R(p), v)),
    update: H((p, v) => update(R(p), mapObj(p, v))),
    remove: H((p) => remove(R(p))),
    tx: H((p, fn) => runTransaction(R(p), fn)),
    onDisc: (p) => onDisconnect(R(p)),
    ts: () => serverTimestamp(),
    /* 경로를 바꾸지 않는 원래 도구(예전 데이터 옮기기용) */
    get0: (p) => get(R0(p)).then((s) => s.val()),
    update0: (p, v) => update(R0(p), v),
    setPoll: (pid) => { FB.pid = pid || ''; },
    /* 🔌 접속 아끼기 도구 */
    /** 아끼기 켜기(투표 화면). 처음 데이터를 받을 시간을 주고 끊는다 */
    save: () => { if (noSave) return; FB.saver = true; sleepSoon(6000); },
    /** 잠깐 붙어서 새 소식 받기(ms 뒤 다시 끊음). 아끼기가 꺼져 있으면 아무 일도 안 함 */
    peek: (ms) => { if (!FB.saver || FB.lite) return; wake(); sleepSoon(ms || 4000); },
    /** 가볍게 켜기(결과 화면): 서버 시계만 받고 끊는다. 그 뒤 읽기는 FB.sub·FB.get 이 REST 로 */
    goLite: () => {
      if (noSave) return;
      FB.lite = true;
      const cut = () => { if (FB.lite) sleepNow(); };
      if (gotOffset) setTimeout(cut, 300); else { FB._cut = cut; setTimeout(cut, 5000); }
    },
    /** 구독: 가볍게 모드면 ms 마다 물어보고 바뀌었을 때만 cb, 아니면 실시간. 돌려주는 함수를 부르면 끊음 */
    sub: (p, cb, onErr, ms) => {
      const s = { full: mapP(p), cb, onErr, ms: ms || 5000, last: undefined, t: 0, dead: false, off: null };
      subs.add(s); startSub(s);
      return () => { s.dead = true; clearTimeout(s.t); if (s.off) { try { s.off(); } catch (e) {} } subs.delete(s); };
    },
    onLive: (fn) => { (FB._liveWatchers = FB._liveWatchers || []).push(fn); },
    asleep: () => asleep
  };
  const noSave = new URLSearchParams(location.search).get('live') === '1';

  onValue(ref(db, '.info/serverTimeOffset'), (s) => {
    FB.offset = Number(s.val()) || 0;
    if (!gotOffset) { gotOffset = true; if (FB._cut) setTimeout(FB._cut, 300); }
  });

  /* 연결 표시: 한 번이라도 연결된 뒤 1.5초 넘게 끊겨 있을 때만 빨간 띠를 띄운다 (일부러 끊어 둔 동안은 띄우지 않는다) */
  let ever = false, badT = 0;
  const neverT = setTimeout(() => { if (!ever && !asleep) window.setConn(false); }, 6000);
  onValue(ref(db, '.info/connected'), (s) => {
    FB.connected = !!s.val();
    clearTimeout(badT);
    if (FB.connected) { ever = true; clearTimeout(neverT); window.setConn(true); }
    else if (ever) badT = setTimeout(() => { if (!FB.connected && !asleep) window.setConn(false); }, 1500);
    (FB._connWatchers || []).forEach((fn) => { try { fn(FB.connected); } catch (e) {} });
  });
  FB.onConnected = (fn) => { (FB._connWatchers = FB._connWatchers || []).push(fn); };

  window.FB = FB;
  return FB;
}

/* setup.html은 연결 시험을 직접 하므로 자동 부팅하지 않는다 */
if (!window.NO_FB_BOOT) {
  boot().then((FB) => window.__fbResolve(FB), (e) => { console.error(e); window.__fbReject(e); });
}
