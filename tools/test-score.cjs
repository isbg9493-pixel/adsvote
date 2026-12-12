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
console.log('✅ 모두 통과');
