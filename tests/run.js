/* Run:  node tests/run.js
   Prints only pass or fail, never test content. Please keep it that way. */
'use strict';
require('../baseline/core.js');
const L = globalThis.MemoryLab;
function load(files) {
  L.pools = {};
  files.forEach(f => { delete require.cache[require.resolve(f)]; require(f); });
  return L.pools;
}
const demo = load(['../baseline/demo-pools.js', '../baseline/demo-faces.js']);
const real = load(['../data/words.js', '../data/names.js', '../data/faces.js']);
let failed = 0;
function test(name, fn) {
  let ok = false;
  try { ok = fn() === true; } catch (e) { ok = false; } // the error text could hold a word, so it isn't printed
  if (!ok) failed++;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const unique = a => new Set(a).size === a.length;
const pool = ['demoaa', 'demobb', 'democc', 'demoac', 'abcd', 'demo-word-1', 'demo-word-2'];
const all = u => [].concat(u.words, u.names, u.faces);

test('capitals and spaces are ignored', () => L.matches('  DemoAA ', 'demoaa', new Set(pool)));
test('one wrong, extra or missing letter is accepted', () => ['demoax', 'demoaaz', 'demaa'].every(t => L.matches(t, 'demoaa', new Set(pool))));
test('two wrong letters are refused', () => !L.matches('demoxx', 'demoaa', new Set(pool)));
test('a typo that spells another pool word is refused', () => !L.matches('demoac', 'demoaa', new Set(pool)));
test('short answers must be exact', () => !L.matches('abce', 'abcd', new Set(pool)) && L.matches('abcd', 'abcd', new Set(pool)));
test('empty answers never match', () => !L.matches(' ', 'abcd', new Set(pool)));
test('word score counts duplicates once and keeps extras', () => {
  const s = L.scoreFree(['demoaa', 'demoaa', 'demoax', 'zzz', 'democc'], ['demoaa', 'demobb', 'democc'], pool);
  return s.correct === 2 && s.duplicates === 2 && same(s.extras, ['zzz']) && same(s.missed, ['demobb']);
});
test('ordered score separates exact and any position', () => {
  const s = L.scoreOrdered(['demobb', 'demoaa', 'democc'], ['demoaa', 'demobb', 'democc'], pool);
  return s.correct === 1 && s.anyPosition === 3;
});
test('ordered score handles empty boxes', () => { const s = L.scoreOrdered([], ['demoaa', 'demobb'], pool); return s.correct === 0 && s.anyPosition === 0 && s.extras.length === 0; });
test('name score goes by position', () => L.scoreNames(['Demoaa', 'demoaa'], ['demoaa', 'demobb'], pool).correct === 1);
test('word splitting takes lines, commas and spaces', () => same(L.splitWords('a, b\nc  d;e'), ['a', 'b', 'c', 'd', 'e']));
test('punctuation around a word is ignored', () => L.matches('abcd.', 'abcd', new Set(pool)) && L.matches('"abcd"', 'abcd', new Set(pool)) && !L.matches('...', 'abcd', new Set(pool)));
test('numbered and bulleted lists add no extras', () => same(L.splitWords('1. abcd\n2) demoaa\n3.demobb\n- democc\n• demo-word-1.'), ['abcd', 'demoaa', 'demobb', 'democc', 'demo-word-1']));
test('percent change', () => L.percentChange(10, 15) === 50 && L.percentChange(20, 15) === -25 && L.percentChange(0, 5) === null && L.percentChange(5, null) === null);

[['demo', demo], ['real', real]].forEach(([label, pools]) => {
  test(label + ' draws have the right sizes, no repeats, and names that match the faces', () => {
    for (let n = 0; n < 200; n++) {
      const it = L.drawItems(pools), u = L.usedBy([{ items: it }]);
      if (it.words.length !== 40 || it.ordered.length !== 20 || it.pairs.length !== 10) return false;
      if (!unique(u.words) || !unique(u.names) || !unique(u.faces)) return false;
      const sex = (list, key, x) => list.find(y => y[key] === x).gender;
      if (!it.pairs.every(p => sex(pools.names, 'name', p.name) === sex(pools.faces, 'id', p.face))) return false;
      if (!same(it.testOrder.slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])) return false;
    }
    return true;
  });
  test(label + ' retest leaves out everything from the baseline', () => {
    for (let n = 0; n < 200; n++) {
      const used = L.usedBy([{ items: L.drawItems(pools) }]), before = new Set(all(used));
      if (all(L.usedBy([{ items: L.drawItems(pools, used, used) }])).some(x => before.has(x))) return false;
    }
    return true;
  });
});
test('retest works after several baseline attempts', () => {
  const attempts = [];
  for (let n = 0; n < 6; n++) attempts.push({ items: L.drawItems(real, null, L.usedBy(attempts)) });
  const first = L.usedBy([attempts[0]]), set = new Set(all(first));
  return !all(L.usedBy([{ items: L.drawItems(real, first, L.usedBy(attempts)) }])).some(x => set.has(x));
});
test('draw refuses a pool that is too small', () => { try { L.draw(['a', 'b'], 2, ['a']); return false; } catch (e) { return true; } });
test('random numbers cover the range evenly', () => {
  const c = Array(5).fill(0);
  for (let i = 0; i < 20000; i++) c[L.randomInt(5)]++;
  return c.every(n => n > 3600 && n < 4400);
});

test('word pool: 300 or more, 4 to 9 letters, no repeats', () => real.words.length >= 300 && unique(real.words) && real.words.every(w => /^[a-z]{4,9}$/.test(w)));
test('word pool: no simple plurals of other items, none one letter apart', () => {
  const s = new Set(real.words);
  return real.words.every((a, i) => !s.has(a + 's') && !s.has(a + 'es') && real.words.slice(i + 1).every(b => !L.oneLetterOff(a, b)));
});
test('word pool: no practice words', () => ['example', 'sample', 'practice'].every(w => !real.words.includes(w)));
test('name pool: 40 or more, no repeats', () => real.names.length >= 40 && unique(real.names.map(n => L.normalize(n.name))) && ['f', 'm'].every(g => real.names.filter(n => n.gender === g).length >= 20));
[['demo', demo], ['real', real]].forEach(([label, p]) => {
  test(label + ' faces: 24 or more, half women and half men, ids and pictures all different', () => p.faces.length >= 24 && unique(p.faces.map(f => f.id)) &&
    unique(p.faces.map(f => f.image)) && p.faces.filter(f => f.gender === 'f').length === p.faces.length / 2 && p.faces.every(f => /^data:image\/webp;base64,/.test(f.image)));
  test(label + ' faces: every description is different and gives no name', () => unique(p.faces.map(f => f.alt)) &&
    p.faces.every(f => /^(Woman|Man) in (her|his) \d0s: /.test(f.alt) && !real.names.some(n => new RegExp('\\b' + n.name + '\\b', 'i').test(f.alt))));
});

test('no demo face is in the real test', () => { const r = new Set(real.faces.flatMap(f => [f.id, f.image])); return !demo.faces.some(f => r.has(f.id) || r.has(f.image)); });

const T = L.timesFor('standard'), MIN = 60000, at = (a, t) => L.locate(a, t, T);
const blank = { startedAt: 0, marks: {} };
test('steps change at the right times', () =>
  at(blank, 0).step === 1 && at(blank, 119999).index === 9 && at(blank, 120000).step === 2 && at(blank, 319999).index === 39 &&
  at(blank, 320000).step === 3 && at(blank, 380000).step === 4 && at(blank, 680000).step === 5 && at(blank, 880000).step === 6 &&
  at(blank, 1180000).step === 7 && at(blank, 1360000).kind === 'over');
test('a fast finish waits 15 minutes for the faces', () => {
  const a = { startedAt: 0, marks: { step4End: 400000, step6End: 610000 } };
  return at(a, 610000).step === 6.5 && at(a, 120000 + 15 * MIN - 1).step === 6.5 && at(a, 120000 + 15 * MIN).step === 7;
});
test('finishing after the limit adds no time', () => L.timeline({ startedAt: 0, marks: { step4End: 9e9 } }, T).s5 === 680000);
test('Next ends only that item, and later items keep their full time', () => {
  const a = { startedAt: 0, marks: { next: { 1: { 0: 2000, 2: 15000 } } } };
  const second = at(a, 2000), fourth = at(a, 15000);
  return at(a, 1999).index === 0 && second.index === 1 && second.itemEnd === 14000 && at(a, 14000).index === 2 && fourth.index === 3 && fourth.itemEnd === 27000 &&
    L.timeline(a, T).s2 === 15000 + 7 * 12000;
});
test('the 15 minutes still count from the end of step 1', () => {
  const next = {}; for (let i = 0; i < 10; i++) next[i] = (i + 1) * 1000;
  const t = L.timeline({ startedAt: 0, marks: { next: { 1: next }, step4End: 300000, step6End: 520000 } }, T);
  return t.s2 === 10000 && t.s7 === 10000 + 15 * MIN;
});
test('study time and early moves are counted', () => {
  const s = L.studied({ startedAt: 0, marks: { next: { 1: { 0: 2000 }, 2: { 0: 113000 } } } }, T);
  return s.early === 2 && s.seconds === 520 - 10 - 2;
});
test('faster paces shorten study and nothing else', () => ['faster', 'fastest'].every(p => {
  const f = L.timesFor(p); return f.face < T.face && f.word < T.word && f.orderedWord < T.orderedWord &&
    ['arithmetic', 'wordRecall', 'orderedRecall', 'nameGap', 'nameRecall', 'nextDayOpens', 'nextDayLate'].every(k => f[k] === T[k]);
}));
test('next-day step opens at 20 hours and is late after 28', () => {
  const d = L.nextDay(blank, T);
  return d.opens - d.from === 20 * 60 * MIN && d.late - d.from === 28 * 60 * MIN && d.from === 1180000;
});

console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
process.exit(failed ? 1 : 0);
