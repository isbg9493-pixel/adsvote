/* 점수 계산 시험: node tools/test-score.cjs */
const { calcScores, parseYT, staffCls } = require('../js/common.js');
const assert = require('assert');
// 6개 반 × 5편 = 30편
const works = {}; const classes = ['4-1','4-2','5-1','5-2','5-3','6-1']; let no = 0;
classes.forEach(c => { for (let i = 0; i < 5; i++) { no++; works['w' + no] = { no, title: 't' + no, cls: c }; } });
const ballots = [];
// 4-1(A반): 20명. 15명은 자기 반 w1 + 자기 반 w2, 5명은 다른 반 → 자기 반 30표/40표(75%)
for (let i = 0; i < 15; i++) ballots.push({ cls: '4-1', picks: ['w1', 'w2'] });
for (let i = 0; i < 5; i++) ballots.push({ cls: '4-1', picks: ['w11', 'w12'] });
// 4-2(B반): 20명. 3명만 자기 반(6표, 15%)
for (let i = 0; i < 3; i++) ballots.push({ cls: '4-2', picks: ['w6', 'w7'] });
for (let i = 0; i < 17; i++) ballots.push({ cls: '4-2', picks: ['w11', 'w20'] });
const r = calcScores(works, ballots, [{ cls: '2-1', counts: { w11: 10, w1: 5, x: 3 } }], 2);
const A = r.cls['4-1'], B = r.cls['4-2'];
console.log('A', A, 'B', B);
assert(Math.abs(A.allow - 1/3) < 1e-9 && Math.abs(A.r - 0.75) < 1e-9 && Math.abs(A.w - 4/9) < 1e-9);
assert(B.w === 1);
// 자기 반 30표 × 4/9 = 13.33 (상한 40×1/3)
const own = r.rows.find(x => x.id === 'w1').adj + r.rows.find(x => x.id === 'w2').adj - 5;  // w1의 저학년 5표 빼기
assert(Math.abs(own - 13.33) < 0.02, own);
assert.equal(r.rows.find(x => x.id === 'w1').raw, 20);
assert.equal(r.raw[0].id, 'w11'); // 5*1 + 17 + 10 = 32
console.log('raw top', r.raw.slice(0, 3), 'adj top', r.adj.slice(0, 3), r.adjWin);
// 동점
const t = calcScores({ a: { no: 1, cls: '5-1' }, b: { no: 2, cls: '5-2' }, c: { no: 3, cls: '5-3' } }, [{ cls: '', picks: ['a', 'b'] }, { cls: '', picks: ['a', 'a'] }], [], 2);
assert.deepEqual(t.rawWin.classes, ['5-1', '5-2']); assert.equal(t.raw[2].rank, 3);
// 표 없음
assert.equal(calcScores(works, [], [], 2).adjWin.works.length, 0);
['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtube.com/shorts/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ', 'https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ']
  .forEach(u => assert.equal(parseYT(u), 'dQw4w9WgXcQ', u));
assert.equal(parseYT('hello'), '');
assert.equal(staffCls('5-1 담임'), '5-1'); assert.equal(staffCls('6학년 2반 담임'), '6-2'); assert.equal(staffCls('교장'), '');
// 순위 매기기: 3,2,1점 / 가중치
const W = { a: { no: 1 }, b: { no: 2 }, c: { no: 3 } };
const rk = calcScores(W, [
  { cls: '', w: 2, picks: ['a', 'b', 'c'], at: 10 },
  { cls: '', w: 1, picks: ['b', 'a', 'c'], at: 5 }
], [{ cls: '1-1', w: 1, counts: { c: 4 }, at: 20 }], { pick: 3, pts: [3, 2, 1], self: false, useW: true });
const sc = Object.fromEntries(rk.rows.map(r => [r.id, r.score]));
assert.equal(sc.a, 3 * 2 + 2); assert.equal(sc.b, 2 * 2 + 3); assert.equal(sc.c, 1 * 2 + 1 + 4 * 3);
assert.equal(rk.raw.find(r => r.id === 'c').score, 6);
assert.equal(rk.events[0][0], 5); assert.equal(rk.events[rk.events.length - 1][5], 1);   // 시간순, 마지막은 일괄 입력
// 가중치 끄면 1
const rk2 = calcScores(W, [{ cls: '', w: 5, picks: ['a', 'b', 'c'] }], [], { pick: 3, pts: [3, 2, 1], useW: false });
assert.equal(rk2.rows.find(r => r.id === 'a').score, 3);
// 개수가 다른 투표는 뺌
assert.equal(calcScores(W, [{ cls: '', picks: ['a'] }], [], { pick: 2 }).totalVotes, 0);
// 선거(1개), 반 없는 작품은 보정 안 함
const el = calcScores({ a: { no: 1 }, b: { no: 2 } }, [{ cls: '5-1', picks: ['a'] }, { cls: '5-1', picks: ['a'] }, { cls: '5-2', picks: ['b'] }], [], { pick: 1, self: true });
assert.equal(el.score[0].id, 'a'); assert.equal(el.score[0].score, 2);
// 예전 기록(a, b) 읽기
const { picksOf, cfgOf } = require('../js/common.js');
assert.deepEqual(picksOf({ a: 'x', b: 'y' }), ['x', 'y']); assert.deepEqual(picksOf({ p1: 'x', p2: 'y', p3: 'z' }), ['x', 'y', 'z']);
assert.equal(cfgOf({}).pick, 2); assert.equal(cfgOf({ type: 'elect', pick: 3 }).pick, 1); assert.deepEqual(cfgOf({ type: 'rank', pick: 3 }).pts, [3, 2, 1]);
assert.equal(cfgOf({ type: 'elect' }).secret, true); assert.equal(cfgOf({}).self, true);
// 부문 선거: 6학년 부문(1) 1명 + 5학년 부문(2) 1명, 순위·1위는 부문마다
assert.deepEqual(cfgOf({ type: 'elect', secs: '차기 6학년, 차기 5학년' }).secs, ['차기 6학년', '차기 5학년']);
assert.equal(cfgOf({ type: 'elect', secs: '차기 6학년, 차기 5학년' }).pick, 2);
assert.equal(cfgOf({ type: 'elect', secs: '하나뿐' }).pick, 1);
const SW = { x1: { no: 1, sec: 1 }, x2: { no: 2, sec: 1 }, y1: { no: 1, sec: 2 }, y2: { no: 2, sec: 2 } };
const se = calcScores(SW, [
  { cls: '', picks: ['x1', 'y2'], at: 1 }, { cls: '', picks: ['x1', 'y1'], at: 2 }, { cls: '', picks: ['x2', 'y2'], at: 3 },
  { cls: '', picks: ['y1', 'x1'], at: 4 }   // 부문 순서가 틀린 표는 뺌
], [{ cls: '1-1', counts: { x2: 5, y1: 2 }, at: 5 }], { pick: 2, secs: 2, self: false });
assert.equal(se.totalVotes, 6 + 7);
assert.deepEqual(se.raw.map(r => [r.id, r.rank]), [['x2', 1], ['x1', 2], ['y1', 1], ['y2', 2]]);
assert.deepEqual(se.rawWin.works.map(r => r.id), ['x2', 'y1']);
console.log('✅ 모두 통과');
