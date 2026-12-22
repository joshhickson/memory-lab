/* Turns a plain list (one item per line) into an encoded pool file, so nobody reads the test by accident.
   Usage:  node tools/pool.js words my-words.txt      -> data/words.js
           node tools/pool.js names my-names.txt      -> data/names.js   (each line: f or m, a space, the name)
   It prints pass or fail and counts, never the items. Delete your plain list afterwards. */
'use strict';
const fs = require('fs'), path = require('path');
require('../baseline/core.js');
const L = globalThis.MemoryLab;
const [kind, file] = process.argv.slice(2);
const min = { words: 300, names: 40 }[kind];
if (!min || !file) { console.log('Usage: node tools/pool.js words|names list.txt'); process.exit(1); }
const items = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const plain = kind === 'names' ? items.map(s => s.slice(2)) : items;
const low = plain.map(L.normalize);
let close = 0;
low.forEach((a, i) => low.slice(i + 1).forEach(b => { if (L.oneLetterOff(a, b)) close++; }));
const shape = kind === 'words' ? /^[a-z]{4,9}$/ : /^[fm] [A-Z][a-z]{2,7}$/;
const problems = {
  'too few': Math.max(0, min - items.length),
  'repeats': items.length - new Set(low).size,
  'wrong shape': items.filter(s => !shape.test(s)).length,
  'pairs one letter apart': close,
  "women's names missing": kind === 'names' ? Math.max(0, min / 2 - items.filter(s => s[0] === 'f').length) : 0,
  "men's names missing": kind === 'names' ? Math.max(0, min / 2 - items.filter(s => s[0] === 'm').length) : 0
};
const bad = Object.entries(problems).filter(([, n]) => n);
if (bad.length) { console.log('FAIL: ' + bad.map(([k, n]) => k + ' ' + n).join(', ')); process.exit(1); }
const out = path.join(__dirname, '..', 'data', kind + '.js');
fs.writeFileSync(out, '/* Test content, encoded on purpose. If you will take the test, do not decode it. */\n' +
  `MemoryLab.pools.${kind} = atob('${Buffer.from(items.join('\n')).toString('base64')}').split('\\n')${kind === 'names' ? '.map(x => ({ gender: x[0], name: x.slice(2) }))' : ''};\n`);
console.log(`PASS: ${items.length} ${kind} written`);
