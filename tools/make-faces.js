/* Makes data/faces.js: 40 random face recipes, each clearly different from all the others.
   Run once:  node tools/make-faces.js      It prints a count only.
   Don't rerun it between someone's baseline and retest: the ids would mean different faces. */
'use strict';
const fs = require('fs'), path = require('path');
require('../baseline/core.js'); require('../baseline/faces.js');
const L = globalThis.MemoryLab, WANT = 40, GAP = 4.5;
let faces = [];
for (let tries = 0; faces.length < WANT; tries++) {
  if (tries > 20000) { faces = []; tries = 0; }
  const f = {};
  for (const k in L.FACE_PARTS) f[k] = L.randomInt(L.FACE_PARTS[k].length);
  if (f.extra === 5 && f.hair === 0) continue; // a flower needs hair
  if (faces.every(g => L.faceDifference(f, g) >= GAP)) faces.push(f);
}
faces = faces.map((f, i) => Object.assign({ id: 'face-' + (i + 1) }, f));
fs.writeFileSync(path.join(__dirname, '..', 'data', 'faces.js'),
  '/* Test content, encoded on purpose. If you will take the test, do not decode it. */\n' +
  `MemoryLab.pools.faces = JSON.parse(atob('${Buffer.from(JSON.stringify(faces)).toString('base64')}'));\n`);
console.log('PASS: ' + faces.length + ' faces written');
