/* Memory Lab core: timing, random draws and scoring. No page code here, so it can be tested with Node.
   Changing a time or a scoring rule breaks the comparison between baseline and retest:
   if you must, raise PROTOCOL_VERSION too. */
(function (root) {
  'use strict';
  const PROTOCOL_VERSION = '1.1';
  const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN;

  const COUNTS = { faces: 10, words: 40, ordered: 20 };
  const TIMES = {
    practiceItem: 5 * SEC,
    face: 12 * SEC, word: 5 * SEC, arithmetic: 60 * SEC, wordRecall: 5 * MIN,
    orderedWord: 10 * SEC, orderedRecall: 5 * MIN,
    nameGap: 15 * MIN,      // from the end of step 1 to the start of step 7, at least
    nameRecall: 3 * MIN,
    nextDayOpens: 20 * HOUR, nextDayLate: 28 * HOUR, nextDayRecall: 5 * MIN
  };
  const DEMO_TIMES = {
    practiceItem: SEC,
    face: SEC, word: SEC, arithmetic: 5 * SEC, wordRecall: 90 * SEC,
    orderedWord: SEC, orderedRecall: 90 * SEC,
    nameGap: 80 * SEC, nameRecall: 90 * SEC,
    nextDayOpens: 5 * SEC, nextDayLate: 120 * SEC, nextDayRecall: 90 * SEC
  };

  // Study time per item. The person picks a pace before the baseline; the retest uses the same one.
  const PACES = {
    standard: { face: 12 * SEC, word: 5 * SEC, orderedWord: 10 * SEC },
    faster: { face: 8 * SEC, word: 3 * SEC, orderedWord: 6 * SEC },
    fastest: { face: 5 * SEC, word: 2 * SEC, orderedWord: 4 * SEC }
  };
  const DEMO_PACES = {
    standard: { face: SEC, word: SEC, orderedWord: SEC },
    faster: { face: 800, word: 800, orderedWord: 800 },
    fastest: { face: 600, word: 600, orderedWord: 600 }
  };
  function timesFor(pace, demo) {
    const paces = demo ? DEMO_PACES : PACES;
    return Object.assign({}, demo ? DEMO_TIMES : TIMES, paces[pace] || paces.standard);
  }

  /* ---------- timing ---------- */

  // When each item of a study step ends: after its full time, or when Next was pressed.
  function itemEnds(attempt, step, start, count, each) {
    const early = (attempt.marks.next || {})[step] || {}, ends = [];
    for (let i = 0, t = start; i < count; i++) ends.push(t = Math.min(t + each, Math.max(t, early[i] || Infinity)));
    return ends;
  }

  // Everything follows from the start time plus the moments the person pressed "finished"
  // (marks). Nothing is counted down in memory, so a refresh cannot replay or add time.
  function timeline(attempt, T) {
    const m = attempt.marks;
    const s1 = attempt.startedAt;
    const ends = { 1: itemEnds(attempt, 1, s1, COUNTS.faces, T.face) };
    const s2 = ends[1][COUNTS.faces - 1];
    ends[2] = itemEnds(attempt, 2, s2, COUNTS.words, T.word);
    const s3 = ends[2][COUNTS.words - 1];
    const s4 = s3 + T.arithmetic;
    const s5 = Math.min(m.step4End || Infinity, s4 + T.wordRecall);
    ends[5] = itemEnds(attempt, 5, s5, COUNTS.ordered, T.orderedWord);
    const s6 = ends[5][COUNTS.ordered - 1];
    const e6 = Math.min(m.step6End || Infinity, s6 + T.orderedRecall);
    const s7 = Math.max(e6, s2 + T.nameGap);
    const e7 = Math.min(m.step7End || Infinity, s7 + T.nameRecall);
    return { s1, s2, s3, s4, s5, s6, e6, s7, e7, ends };
  }

  function locate(attempt, now, T) {
    const t = timeline(attempt, T);
    const study = (step, start, end) => {
      const index = t.ends[step].findIndex(e => now < e);
      return { step, kind: 'study', index, start, end, itemStart: index ? t.ends[step][index - 1] : start, itemEnd: t.ends[step][index] };
    };
    if (now < t.s2) return study(1, t.s1, t.s2);
    if (now < t.s3) return study(2, t.s2, t.s3);
    if (now < t.s4) return { step: 3, kind: 'arithmetic', start: t.s3, end: t.s4 };
    if (now < t.s5) return { step: 4, kind: 'recall', start: t.s4, end: t.s5 };
    if (now < t.s6) return study(5, t.s5, t.s6);
    if (now < t.e6) return { step: 6, kind: 'recall', start: t.s6, end: t.e6 };
    if (now < t.s7) return { step: 6.5, kind: 'arithmetic', start: t.e6, end: t.s7 };
    if (now < t.e7) return { step: 7, kind: 'recall', start: t.s7, end: t.e7 };
    return { step: 8, kind: 'over', start: t.e7, end: t.e7 };
  }

  // How long the person actually studied, and how many items they moved on from early.
  function studied(attempt, T) {
    const t = timeline(attempt, T), next = attempt.marks.next || {};
    return {
      seconds: Math.round((t.s2 - t.s1 + t.s3 - t.s2 + t.s6 - t.s5) / 1000),
      early: Object.values(next).reduce((n, step) => n + Object.keys(step).length, 0)
    };
  }

  function nextDay(attempt, T) {
    const e6 = timeline(attempt, T).e6;
    return { opens: e6 + T.nextDayOpens, late: e6 + T.nextDayLate, from: e6 };
  }

  /* ---------- random draws ---------- */

  function randomInt(n) { // unbiased whole number from 0 to n - 1
    const buf = new Uint32Array(1), limit = Math.floor(0x100000000 / n) * n;
    do { root.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // never: must not be drawn. avoid: drawn only if there is nothing else left.
  function draw(pool, count, never, avoid) {
    const no = new Set(never || []), later = new Set(avoid || []);
    const allowed = shuffle([...new Set(pool)].filter(x => !no.has(x)));
    const ranked = allowed.filter(x => !later.has(x)).concat(allowed.filter(x => later.has(x)));
    if (ranked.length < count) throw new Error('Pool too small');
    return shuffle(ranked.slice(0, count));
  }

  function emptyUsed() { return { words: [], names: [], faces: [] }; }
  function usedBy(attempts) {
    const used = emptyUsed();
    attempts.forEach(a => {
      used.words.push(...a.items.words, ...a.items.ordered);
      a.items.pairs.forEach(p => { used.names.push(p.name); used.faces.push(p.face); });
    });
    return used;
  }
  function drawItems(pools, never, avoid) {
    never = never || emptyUsed(); avoid = avoid || emptyUsed();
    const words = draw(pools.words, COUNTS.words + COUNTS.ordered, never.words, avoid.words);
    // Half women and half men, so that every name can go with a matching face.
    const pairs = shuffle(['f', 'm'].flatMap(gender => {
      const of = list => list.filter(x => x.gender === gender), half = COUNTS.faces / 2;
      const names = draw(of(pools.names).map(n => n.name), half, never.names, avoid.names);
      return draw(of(pools.faces).map(f => f.id), half, never.faces, avoid.faces).map((face, i) => ({ face, name: names[i] }));
    }));
    let testOrder = shuffle(pairs.map((_, i) => i));
    while (testOrder.every((v, i) => v === i)) testOrder = shuffle(testOrder);
    return {
      words: words.slice(0, COUNTS.words), ordered: words.slice(COUNTS.words),
      pairs, testOrder
    };
  }

  /* ---------- scoring ---------- */

  // Capitals, extra spaces and punctuation around an answer don't matter.
  function normalize(s) {
    return String(s == null ? '' : s).normalize('NFC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\s+/g, ' ').toLowerCase();
  }
  // List numbers ("1.", "2)") aren't answers.
  function splitWords(text) {
    return String(text == null ? '' : text).split(/[\s,;]+/).map(w => normalize(w.replace(/^\d+[.):]/, ''))).filter(w => w && !/^\d+$/.test(w));
  }

  // True if one letter was changed, added or left out.
  function oneLetterOff(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function matches(typed, answer, poolSet) {
    const t = normalize(typed), a = normalize(answer);
    if (!t) return false;
    if (t === a) return true;
    return a.length >= 5 && !poolSet.has(t) && oneLetterOff(t, a);
  }
  function toSet(pool) { return new Set(pool.map(normalize)); }

  function scoreFree(entries, answers, pool) {
    const set = toSet(pool), found = new Set(), extras = [];
    let duplicates = 0;
    const typed = entries.map(normalize).filter(Boolean);
    const rest = [];
    typed.forEach(e => { // exact answers first, so a typo can't take their place
      const i = answers.findIndex(a => normalize(a) === e);
      if (i < 0) rest.push(e); else if (found.has(i)) duplicates++; else found.add(i);
    });
    rest.forEach(e => {
      const hits = answers.map((a, i) => i).filter(i => matches(e, answers[i], set));
      const fresh = hits.find(i => !found.has(i));
      if (fresh !== undefined) found.add(fresh); else if (hits.length) duplicates++; else extras.push(e);
    });
    return {
      correct: found.size, total: answers.length, duplicates, extras,
      missed: answers.filter((_, i) => !found.has(i))
    };
  }
  function scoreOrdered(boxes, answers, pool) {
    const set = toSet(pool);
    const right = answers.map((a, i) => matches(boxes[i], a, set));
    const any = scoreFree(boxes, answers, pool);
    return { correct: right.filter(Boolean).length, total: answers.length, anyPosition: any.correct, extras: any.extras, right };
  }
  function scoreNames(typed, answers, pool) {
    const set = toSet(pool);
    const right = answers.map((a, i) => matches(typed[i], a, set));
    return { correct: right.filter(Boolean).length, total: answers.length, right };
  }
  function percentChange(before, after) {
    if (typeof before !== 'number' || typeof after !== 'number' || before === 0) return null;
    return Math.round((after - before) / before * 1000) / 10;
  }

  root.MemoryLab = Object.assign(root.MemoryLab || {}, {
    PROTOCOL_VERSION, COUNTS, TIMES, DEMO_TIMES, PACES, timesFor, studied, timeline, locate, nextDay, randomInt, shuffle, draw,
    emptyUsed, usedBy, drawItems, normalize, splitWords, oneLetterOff, matches,
    scoreFree, scoreOrdered, scoreNames, percentChange
  });
})(globalThis);
