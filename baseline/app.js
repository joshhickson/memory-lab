/* Memory Lab: the test page. Timing and scoring live in core.js. */
(function (L) {
  'use strict';
  const demo = L.demo, C = L.COUNTS;
  const T = L.timesFor('standard', demo); // for everything that doesn't depend on the pace
  const timesOf = a => L.timesFor(a.pace, demo);
  const mode = new URLSearchParams(location.search).get('mode') === 'retest' ? 'retest' : 'baseline';
  const KEY = demo ? 'memory-lab.demo' : 'memory-lab.real';
  const TAB_KEY = KEY + '.tab', TAB = String(L.randomInt(1e9));
  const app = document.getElementById('app'), sayBox = document.getElementById('say');
  const warningBox = document.getElementById('warning');
  let screen = null;   // what is on the page now
  let halted = false;  // the test was opened in another tab
  let lastSave = 0;

  /* ---------- small helpers ---------- */

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === undefined || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }
  function show(...kids) { app.replaceChildren(...kids.flat(Infinity).filter(Boolean)); }
  function title(text) { return h('h1', { tabindex: '-1' }, text); }
  function focusTitle() { const t = app.querySelector('h1'); if (t) t.focus(); window.scrollTo(0, 0); }
  function say(text) { sayBox.textContent = text; }
  function warn(text) { warningBox.textContent = text; warningBox.hidden = false; }
  // The pictures are inside the pool file, so none can arrive late during a timed step.
  function face(id) {
    const f = L.pools.faces.find(x => x.id === id);
    return f ? h('img', { src: f.image, alt: f.alt, width: 448, height: 448, decoding: 'sync', draggable: 'false' }) : h('p', {}, faceText(id));
  }
  function faceText(id) { return (L.pools.faces.find(f => f.id === id) || { alt: 'A face from an older version of the test' }).alt; }
  function clock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s >= 3600) return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function when(ms) { return new Date(ms).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function link(newMode) {
    const q = [demo && 'demo=1', newMode === 'retest' && 'mode=retest'].filter(Boolean).join('&');
    return './' + (q ? '?' + q : '');
  }
  function twoStep(label, again, action, cls) { // one stray click can't end a step
    let armed = 0;
    const b = h('button', { type: 'button', class: cls, onclick() {
      if (armed) { clearTimeout(armed); action(); return; }
      b.textContent = again; say(again);
      armed = setTimeout(() => { armed = 0; b.textContent = label; }, 6000);
    } }, label);
    return b;
  }

  /* ---------- clock: only ever moves forward ---------- */

  let base = Date.now(), perf = performance.now();
  function now() { return Math.max(Date.now(), Math.round(base + performance.now() - perf)); }

  /* ---------- saved progress ---------- */

  let store = { attempts: [], imported: null };
  let storageOk = true;
  try {
    localStorage.setItem(KEY + '.check', '1'); localStorage.removeItem(KEY + '.check');
    const text = localStorage.getItem(KEY);
    if (text) {
      try { store = JSON.parse(text); } catch (e) {
        localStorage.setItem(KEY + '.broken', text);
        warn('Saved progress could not be read. A copy was kept in this browser.');
      }
    }
    localStorage.setItem(TAB_KEY, TAB);
  } catch (e) {
    storageOk = false;
    warn('This browser is not saving progress (private window or blocked storage). A refresh would lose the attempt, and the next-day step would only work if this tab stays open. Use a normal window before you start.');
  }
  function save() {
    lastSave = Date.now();
    if (!storageOk || halted) return;
    try {
      const owner = localStorage.getItem(TAB_KEY);
      if (owner && owner !== TAB) { halt(); return; }
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch (e) { storageOk = false; warn('Progress can no longer be saved in this browser. Keep this tab open until you have downloaded your results.'); }
  }
  function halt() {
    halted = true; screen = 'halted';
    document.body.classList.remove('locked');
    show(title('Open in another tab'), h('p', {}, 'The test is now open in another tab, so this one has stopped. Carry on there, or continue here.'),
      h('button', { type: 'button', onclick: () => location.reload() }, 'Continue here'));
  }
  window.addEventListener('storage', e => { if (e.key === TAB_KEY && e.newValue && e.newValue !== TAB && !halted) halt(); });

  /* ---------- attempts ---------- */

  // Every attempt counts and keeps its number, whatever its protocol version. Only findBaseline() looks at the version.
  const ofKind = kind => store.attempts.filter(a => a.kind === kind);
  const older = a => a.protocolVersion !== L.PROTOCOL_VERSION;
  const timed = () => store.attempts.find(a => a.status === 'running' || a.status === 'nextday');
  { const a = timed(); if (a && a.lastSeen > base) base = a.lastSeen; } // clock was set back while away

  function findBaseline() {
    const done = ofKind('baseline').filter(a => a.scores && !older(a));
    const local = done.find(a => a.number === 1) || done[0];
    if (local) return { attempt: local, used: L.usedBy(store.attempts), started: ofKind('baseline').length };
    const file = store.imported;
    return file && file.attempt.protocolVersion === L.PROTOCOL_VERSION ? file : null;
  }
  function startAttempt(kind) {
    const all = L.usedBy(store.attempts), from = kind === 'retest' ? findBaseline() : null;
    const pace = from ? from.attempt.pace : chosenPace;
    if (from) for (const k in all) all[k].push(...from.used[k]);
    store.attempts.forEach(a => { if (a.status === 'waiting') a.status = 'closed'; });
    const t = now();
    store.attempts.push({
      kind, number: ofKind(kind).length + 1, demo, protocolVersion: L.PROTOCOL_VERSION,
      status: 'running', pace, startedAt: t, lastSeen: t,
      items: L.drawItems(L.pools, from ? L.usedBy([from.attempt]) : null, all),
      marks: { next: {} }, answers: { words: '', ordered: [], names: [], nextDay: [] },
      arithmetic: { answered: 0, correct: 0 }, focusLog: [], away: null, scores: null, nextDay: null,
      compare: from ? { number: from.attempt.number, startedAt: from.attempt.startedAt, scores: from.attempt.scores, started: from.started, studied: L.studied(from.attempt, timesOf(from.attempt)) } : null
    });
    save(); screen = null; tick();
  }

  function where(a, t) {
    if (a.status === 'nextday') {
      const start = a.nextDay.startedAt, end = Math.min(a.nextDay.endedAt || Infinity, start + T.nextDayRecall);
      return t < end ? { step: 8, kind: 'recall', start, end } : { step: 9, kind: 'over', start: end, end };
    }
    return L.locate(a, t, timesOf(a));
  }

  function finishMain(a) {
    closeAway(a, L.timeline(a, timesOf(a)).e7);
    const w = L.pools.words, it = a.items;
    a.scores = {
      words: L.scoreFree(L.splitWords(a.answers.words), it.words, w),
      ordered: L.scoreOrdered(a.answers.ordered, it.ordered, w),
      names: L.scoreNames(a.answers.names, it.testOrder.map(i => it.pairs[i].name), L.pools.names.map(n => n.name)),
      nextDay: null
    };
    a.status = 'waiting';
  }
  function finishNextDay(a, end) {
    closeAway(a, end);
    a.nextDay.endedAt = end;
    a.scores.nextDay = L.scoreOrdered(a.answers.nextDay, a.items.ordered, L.pools.words);
    a.status = 'finished';
  }

  /* ---------- focus log ---------- */

  function openAway(kind) {
    const a = timed();
    if (!a || halted) return;
    if (a.away) { if (kind !== 'lost focus') a.away.kind = kind; }
    else a.away = { kind, at: now(), step: where(a, now()).step };
    save();
  }
  function closeAway(a, end) {
    if (!a.away) return;
    const { kind, at, step } = a.away;
    a.focusLog.push({ step, kind, at: new Date(at).toISOString(), seconds: Math.max(0, Math.round((end - at) / 100) / 10) });
    a.away = null;
  }
  function back() {
    const a = timed();
    if (!a || !a.away || document.visibilityState === 'hidden' || !document.hasFocus()) return;
    tick(); // a step may have ended meanwhile
    if (a.away) { closeAway(a, now()); save(); }
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' ? openAway('page hidden') : back());
  window.addEventListener('blur', () => openAway('lost focus'));
  window.addEventListener('focus', back);
  window.addEventListener('pagehide', () => openAway('page closed or reloaded'));
  window.addEventListener('pageshow', back);

  /* ---------- no copying during study, no pasting during recall ---------- */

  ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'].forEach(type => document.addEventListener(type, e => {
    if (document.body.classList.contains('locked') && !(type === 'selectstart' && e.target.matches && e.target.matches('input'))) e.preventDefault();
  }));
  function block(e) { e.preventDefault(); say('Pasting is turned off here.'); }
  function answerBox(tag, props) {
    return h(tag, Object.assign({
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', 'data-lpignore': 'true', 'data-1p-ignore': true,
      onpaste: block, ondrop: block,
      onbeforeinput(e) { if (/^insertFrom(Paste|Drop|Yank)/.test(e.inputType) || e.inputType === 'insertReplacementText') e.preventDefault(); }
    }, props));
  }

  /* ---------- the timed screens ---------- */

  const STEPS = {
    1: ['Learn 10 faces and names', 'Next: 40 words'],
    2: ['Learn 40 words, in any order', 'Next: arithmetic'],
    3: ['Arithmetic', 'Next: type the 40 words'],
    4: ['Type the 40 words, in any order', 'Next: 20 new words, in order'],
    5: ['Learn 20 words, in order', 'Next: type them in order'],
    6: ['Type the 20 words, in order', 'Next: arithmetic, or the faces'],
    6.5: ['Arithmetic until the faces come back', 'Next: name the 10 faces'],
    7: ['Name the 10 faces', 'Last step today'],
    8: ['Type the 20 ordered words again', 'Last step']
  };
  let ui = {}; // parts of the current screen that change

  function tick() {
    if (halted) return;
    const a = timed();
    if (!a) return;
    const t = now();
    if (!a.away && t - a.lastSeen > 5000) { // asleep, crashed or frozen: nothing told us
      a.away = { kind: 'page not running', at: a.lastSeen, step: where(a, a.lastSeen).step };
      if (document.hasFocus()) closeAway(a, Math.min(t, a.status === 'running' ? L.timeline(a, timesOf(a)).e7 : t));
    }
    const at = where(a, t);
    if (at.kind === 'over') {
      if (a.status === 'nextday') finishNextDay(a, at.end);
      else if (a.lastSeen < L.timeline(a, timesOf(a)).s7) { closeAway(a, at.end); a.status = 'abandoned'; }
      else finishMain(a);
      save(); home(); say('This step is over.');
      return;
    }
    a.lastSeen = t;
    if (Date.now() - lastSave > 1000) save();
    if (halted) return;
    const key = 'step ' + at.step;
    if (screen !== key) { screen = key; drawStep(a, at); }
    if (at.kind === 'study' && ui.index !== at.index) { ui.index = at.index; drawItem(a, at); }
    const left = at.end - t;
    if (at.kind === 'study') { ui.clock.textContent = (at.index + 1) + ' of ' + ui.count; ui.study.time(at.itemEnd - t, at.itemEnd - at.itemStart, at.index); }
    else {
      ui.clock.textContent = clock(left) + ' left';
      [60, 10].forEach(s => {
        if (left <= s * 1000 && !ui.told[s]) { ui.told[s] = true; if (at.end - at.start > s * 1000) say(s === 60 ? 'One minute left' : 'Ten seconds left'); }
      });
    }
  }

  // The card, the time left on it and the Next button. Used by the test and the practice round.
  function studyParts(onnext) {
    const stage = h('div', { class: 'stage' }), left = h('span', { class: 'clock' }), bar = h('progress', { max: 1, 'aria-hidden': 'true' });
    let shownAt = 0, shown = -1;
    const button = h('button', { type: 'button',
      onkeydown(e) { if (e.repeat) e.preventDefault(); }, // holding Enter must not race through the list
      onclick() { if (performance.now() - shownAt > 250) onnext(); } // nor a press meant for the screen before
    }, 'Next');
    return {
      stage, button,
      row: h('div', { class: 'study-row' }, h('div', { class: 'time' }, left, bar), button),
      time(ms, of, index) {
        if (index !== shown) { shown = index; shownAt = performance.now(); }
        left.textContent = Math.max(1, Math.ceil(ms / 1000)) + ' s left'; bar.value = Math.max(0, ms / of);
      }
    };
  }
  function goNext(a) {
    const t = now(), at = where(a, t);
    if (halted || a.status !== 'running' || at.kind !== 'study' || at.index !== ui.index) return;
    a.marks.next = a.marks.next || {};
    (a.marks.next[at.step] = a.marks.next[at.step] || {})[at.index] = t;
    save(); tick();
  }

  function drawStep(a, at) {
    const [name, next] = STEPS[at.step];
    const left = at.end - now();
    ui = { index: -1, told: { 60: left < 59000, 10: left < 9000 }, clock: h('span', { class: 'clock' }) };
    document.body.classList.toggle('locked', at.kind === 'study');
    const bar = h('div', { class: 'bar' }, h('span', {}, at.step === 8 ? 'Next-day step' : 'Step ' + Math.floor(at.step) + ' of 7'), h('span', {}, next), ui.clock);
    let body, first;
    if (at.kind === 'study') {
      // If time ran out while the person was typing, their next Enter or Space must not skip a word.
      // Next then gets the focus only from the second item on (see drawItem).
      ui.typing = at.step === 5 && !(a.marks.step4End <= at.start);
      ui.count = { 1: C.faces, 2: C.words, 5: C.ordered }[at.step];
      ui.study = studyParts(() => goNext(a));
      ui.stage = ui.study.stage;
      body = [ui.stage, ui.study.row];
      first = ui.typing ? null : ui.study.button;
    } else if (at.kind === 'arithmetic') {
      [body, first] = drawArithmetic(a);
    } else {
      [body, first] = at.step === 4 ? drawWords(a) : at.step === 7 ? drawNames(a) : drawOrdered(a, at.step);
      body.push(h('div', { class: 'actions' }, twoStep('I’m finished', 'Press again to finish this step', () => {
        if (a.status === 'nextday') a.nextDay.endedAt = now(); else a.marks['step' + at.step + 'End'] = now();
        save(); tick();
      })));
    }
    const quit = h('div', { class: 'quit' }, twoStep(at.step === 8 ? 'Stop here' : 'Quit this attempt', at.step === 8 ? 'Press again to stop and score what you typed' : 'Press again to quit. It still counts as started', () => {
      if (a.status === 'nextday') finishNextDay(a, now()); else { a.away = null; a.status = 'abandoned'; }
      save(); home();
    }, 'plain'));
    show(bar, title(name), body, quit);
    focusTitle();
    if (at.kind !== 'study') say(name + '. ' + clock(left) + ' on the clock.');
    if (first) first.focus({ preventScroll: true });
  }

  function drawItem(a, at) {
    const n = at.index, lead = n ? '' : STEPS[at.step][0] + '. '; // focus is on Next, so the step's name is spoken here
    if (n && ui.typing) { ui.typing = false; if (document.activeElement === app.querySelector('h1')) ui.study.button.focus({ preventScroll: true }); }
    if (at.step === 1) {
      const p = a.items.pairs[n];
      ui.stage.replaceChildren(h('div', {}, face(p.face), h('p', { class: 'item' }, p.name)));
      say(lead + p.name + '. ' + faceText(p.face));
    } else {
      const word = (at.step === 2 ? a.items.words : a.items.ordered)[n];
      ui.stage.replaceChildren(h('p', { class: 'item' }, word));
      say(lead + (at.step === 5 ? (n + 1) + '. ' + word : word));
    }
  }

  function drawArithmetic(a) {
    let answer;
    const sum = h('p', { class: 'sum', id: 'sum' });
    const input = answerBox('input', { type: 'text', inputmode: 'numeric', 'aria-labelledby': 'sum', maxlength: 5 });
    function next() {
      const kind = L.randomInt(3);
      let x = 12 + L.randomInt(78), y = 11 + L.randomInt(38);
      if (kind === 1 && y > x) [x, y] = [y, x];
      if (kind === 2) { x = 3 + L.randomInt(7); y = 3 + L.randomInt(10); }
      answer = [x + y, x - y, x * y][kind];
      sum.textContent = x + ' ' + '+−×'[kind] + ' ' + y + ' =';
      input.value = ''; say(x + [' plus ', ' minus ', ' times '][kind] + y);
    }
    function submit() {
      if (!input.value.trim()) { input.focus(); return; }
      a.arithmetic.answered++;
      if (Number(input.value) === answer) a.arithmetic.correct++;
      save(); next(); input.focus();
    }
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    next();
    return [[h('p', {}, 'Solve as many as you can. The next step starts by itself.'),
      h('div', { class: 'stage' }, h('div', {}, sum, input, h('div', { class: 'actions' }, h('button', { type: 'button', onclick: submit }, 'Next sum'))))], input];
  }

  function drawWords(a) {
    const input = answerBox('textarea', { id: 'words', 'aria-describedby': 'words-help', value: a.answers.words, oninput() { a.answers.words = input.value; save(); } });
    return [[h('p', { id: 'words-help' }, 'One word per line, or with spaces between. Order doesn’t matter.'), h('label', { for: 'words' }, 'Words you remember'), input], input];
  }

  function boxKeys(list) { // Enter moves to the next box
    return function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      const all = [...list.querySelectorAll('input')], next = all[all.indexOf(e.target) + 1];
      if (next) next.focus();
    };
  }
  function drawOrdered(a, step) {
    const saved = step === 8 ? a.answers.nextDay : a.answers.ordered;
    const list = h('ol', { class: 'boxes' }, a.items.ordered.map((_, i) => {
      const input = answerBox('input', { type: 'text', id: 'box' + i, 'aria-label': 'Word ' + (i + 1), value: saved[i] || '', oninput() { saved[i] = input.value; save(); } });
      return h('li', {}, h('label', { for: 'box' + i }, String(i + 1)), input);
    }));
    list.addEventListener('keydown', boxKeys(list));
    return [[h('p', {}, 'Put each word in the box for its position. Leave a box empty if you don’t know. Enter moves to the next box.'), list], list.querySelector('input')];
  }

  function drawNames(a) {
    const list = h('ol', { class: 'people' }, a.items.testOrder.map((p, i) => {
      const input = answerBox('input', { type: 'text', id: 'name' + i, value: a.answers.names[i] || '', oninput() { a.answers.names[i] = input.value; save(); } });
      return h('li', {}, face(a.items.pairs[p].face), h('label', { for: 'name' + i }, 'Name ' + (i + 1)), input);
    }));
    list.addEventListener('keydown', boxKeys(list));
    return [[h('p', {}, 'The same faces, in a new order. Enter moves to the next box.'), list], list.querySelector('input')];
  }

  /* ---------- before the test ---------- */

  function intro() {
    screen = 'intro';
    const n = ofKind(mode).length + 1, waiting = store.attempts.find(a => a.status === 'waiting');
    const base = mode === 'retest' ? findBaseline() : null;
    if (mode === 'retest' && !base) return importScreen();
    const old = ofKind(mode).some(older);
    const end = now() + 25 * 60000;
    if (base) chosenPace = base.attempt.pace;
    const secs = (key, pace) => L.timesFor(pace || chosenPace, demo)[key] / 1000 + ' s';
    const steps = h('ol', {}), upTo = key => T[key] >= 60000 && !demo ? T[key] / 60000 + ' minutes' : T[key] / 1000 + ' seconds';
    const drawSteps = () => steps.replaceChildren(...[
      'You see 10 faces with names, up to ' + secs('face') + ' each.',
      'You see 40 words, up to ' + secs('word') + ' each.',
      'You do arithmetic for ' + T.arithmetic / 1000 + ' seconds.',
      'You type the 40 words in any order, in up to ' + upTo('wordRecall') + '.',
      'You see 20 new words, up to ' + secs('orderedWord') + ' each. Learn their order too.',
      'You type those 20 in order, in up to ' + upTo('orderedRecall') + '. More arithmetic may follow.',
      'The faces come back in a new order. You type their names, in up to ' + upTo('nameRecall') + '.'
    ].map(x => h('li', {}, x)));
    drawSteps();
    const paceBox = base
      ? h('p', {}, 'Pace: ' + chosenPace + ', the same as your baseline, so the scores can be compared.')
      : h('fieldset', {}, h('legend', {}, 'Choose your pace'), Object.keys(L.PACES).map(p => h('div', { class: 'check' },
        h('input', { type: 'radio', name: 'pace', id: 'pace-' + p, checked: p === chosenPace, onchange() { chosenPace = p; drawSteps(); } }),
        h('label', { for: 'pace-' + p }, p[0].toUpperCase() + p.slice(1) + ': ' + secs('face', p) + ' per face, ' + secs('word', p) + ' per word, ' + secs('orderedWord', p) + ' per ordered word'))),
        h('p', { class: 'quiet' }, 'The retest will use the same pace.'));
    show(
      title(mode === 'retest' ? 'Memory retest' : 'Memory baseline test'),
      h('p', { class: 'lead' }, demo ? 'About 2 to 5 minutes in the demo.' : 'About 20 to 25 minutes now, and up to 5 minutes tomorrow.'),
      n > 1 && h('p', { class: 'note' }, 'This will be ' + mode + ' attempt ' + n + '. Attempt 1 stays the official one, and results show how many you started.' +
        (old ? ' That includes attempts under an older version of the test, but their scores can’t be compared with this one.' : '')),
      waiting && h('p', { class: 'note' }, 'The next-day step of ' + waiting.kind + ' attempt ' + waiting.number + ' isn’t done. Starting a new attempt closes it for good. ', h('a', { href: link(waiting.kind) }, 'Go back to it')),
      base && h('p', {}, 'Compared with baseline attempt ' + base.attempt.number + (base.attempt.number === 1 ? '' : ' (not the official first attempt)') + ', started ' + when(base.attempt.startedAt) + '. Every item will be new.'),
      base && base === store.imported && h('div', { class: 'actions' }, h('button', { type: 'button', class: 'plain', onclick() { importScreen(); focusTitle(); } }, 'Choose a different baseline file')),
      h('h2', {}, 'What happens'),
      steps,
      h('p', {}, 'Each item shows the time left. Press Next (or Enter) to move on sooner. You can’t go back to it.'),
      !demo && h('p', {}, 'The faces come back at least 15 minutes after you first learned them, at any pace. If you’re early, arithmetic fills the wait.'),
      paceBox,
      h('h2', {}, 'Before you start'),
      h('ul', {},
        h('li', {}, 'Steps follow each other by themselves. You can’t pause, and the clock keeps running if you close or refresh the page.'),
        h('li', {}, 'Leaving the page is logged and shown in your results.'),
        h('li', {}, 'Spelling is forgiving: a one-letter slip in a longer word still counts.'),
        h('li', {}, 'Use a laptop if you can, turn off notifications, and find a quiet place.')),
      h('h2', {}, 'Tomorrow'),
      h('p', {}, demo ? 'In the demo, the next-day step opens after 5 seconds.' :
        'You type the 20 ordered words once more. If you start now, that opens around ' + when(end + T.nextDayOpens) + ' and counts as late after about ' + when(end + T.nextDayLate) + '. ' +
        (mode === 'baseline' ? 'Do it before your first training session.' : '')),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: practice }, 'Start the practice round')),
      base && h('p', { class: 'quiet' }, 'Practice first, then the retest.'),
      h('p', {}, h('a', { href: '../' }, 'Memory Lab home'))
    );
  }

  function practice() {
    const words = ['example', 'sample', 'practice'];
    screen = 'practice';
    let i = -1, start = 0;
    const run = {}; // a second practice round stops this one
    practice.run = run;
    const parts = studyParts(() => { start = -Infinity; step(); });
    show(title('Practice: learn 3 words'), h('p', {}, 'They move on by themselves, or press Next to move on sooner.'), parts.stage, parts.row);
    focusTitle(); parts.button.focus({ preventScroll: true });
    (function loop() { if (screen === 'practice' && practice.run === run && step()) setTimeout(loop, 100); })();
    function step() {
      const t = performance.now();
      if (i < 0 || t - start >= T.practiceItem) {
        i++; start = t;
        if (i < words.length) { parts.stage.replaceChildren(h('p', { class: 'item' }, words[i])); say(words[i]); }
      }
      if (i < words.length) { parts.time(T.practiceItem - (t - start), T.practiceItem, i); return true; }
      screen = 'practice answers';
      const input = answerBox('textarea', { id: 'try' });
      show(title('Practice: type the 3 words'), h('p', {}, 'Any order, one per line. Take your time here.'), h('label', { for: 'try' }, 'Words you remember'), input,
        h('div', { class: 'actions' }, h('button', { type: 'button', onclick() { ready(L.scoreFree(L.splitWords(input.value), words, words).correct); } }, 'Check')));
      say('Type the 3 words'); input.focus();
      return false;
    }
  }

  function ready(correct) {
    screen = 'ready';
    const promises = ['I won’t take notes.', 'I won’t record or photograph the screen.', 'I won’t get help from anyone or anything.'];
    const go = h('button', { type: 'button', disabled: true, onclick() { go.disabled = true; startAttempt(mode); } }, 'Start the test');
    const boxes = promises.map((_, i) => h('input', { type: 'checkbox', id: 'ok' + i, onchange() { go.disabled = !boxes.every(b => b.checked); } }));
    show(title('Ready?'), h('p', {}, 'Practice: ' + correct + ' of 3.'),
      h('p', {}, 'The first face appears as soon as you press Start.'),
      h('fieldset', {}, h('legend', {}, 'Confirm all three'), promises.map((p, i) => h('div', { class: 'check' }, boxes[i], h('label', { for: 'ok' + i }, p)))),
      h('div', { class: 'actions' }, go, h('button', { type: 'button', class: 'plain', onclick: practice }, 'Practice again')));
    focusTitle();
  }

  /* ---------- retest import ---------- */

  function checkImport(data) {
    const strings = x => Array.isArray(x) && x.every(s => typeof s === 'string');
    const a = data && data.attempt;
    if (!data || data.app !== 'memory-lab' || !a) throw new Error('This isn’t a Memory Lab results file.');
    if (Boolean(data.demo) !== demo) throw new Error(demo ? 'This file is from the real test, not the demo.' : 'This file is from the demo, not the real test.');
    if (a.kind !== 'baseline') throw new Error('This is a retest file. Choose the baseline file.');
    if (a.protocolVersion !== L.PROTOCOL_VERSION) throw new Error('This file uses a different protocol version, so the scores can’t be compared.');
    const okScore = s => s && Number.isFinite(s.correct) && Number.isFinite(s.total);
    const s = a.scores, it = a.items;
    if (!s || !okScore(s.words) || !okScore(s.ordered) || !Number.isFinite(s.ordered.anyPosition) || !okScore(s.names) ||
      (s.nextDay && (!okScore(s.nextDay) || !Number.isFinite(s.nextDay.anyPosition))) ||
      !it || !strings(it.words) || !strings(it.ordered) || !Array.isArray(it.pairs) || !it.pairs.every(p => p && strings([p.name, p.face])) ||
      !Number.isFinite(a.startedAt) || !Number.isFinite(a.number) || !Object.keys(L.PACES).includes(a.pace) || !a.marks || !Number.isFinite(L.studied(a, timesOf(a)).seconds) ||
      !data.used || !strings(data.used.words) || !strings(data.used.names) || !strings(data.used.faces)) throw new Error('This file is incomplete or damaged.');
    return { attempt: a, used: data.used, started: Number(data.attemptsStarted && data.attemptsStarted.baseline) || a.number };
  }
  function importScreen() {
    screen = 'import';
    const error = h('p', { role: 'alert', class: 'note', hidden: true });
    const input = h('input', { type: 'file', id: 'file', accept: '.json,application/json', async onchange() {
      try {
        const file = input.files[0];
        if (!file) return;
        let data;
        try { data = JSON.parse(await file.text()); } catch (e) { throw new Error('This file can’t be read as JSON.'); }
        store.imported = checkImport(data); save(); intro(); focusTitle();
      } catch (e) { error.textContent = e.message; error.hidden = false; }
    } });
    const had = findBaseline(), old = ofKind('baseline').some(a => a.scores && older(a));
    show(title('Memory retest'), h('p', {}, (had ? '' : old ? 'The baseline in this browser was taken under an older version of the test, so a retest can’t be compared with it. ' : 'No finished baseline was found in this browser. ') +
      'Choose the JSON file you downloaded after the baseline.'),
      h('label', { for: 'file' }, 'Baseline results file'), input, error, h('p', {}, had ? h('a', { href: link('retest') }, 'Keep the current file') : h('a', { href: link('baseline') }, 'Take the baseline test instead')));
  }

  /* ---------- results ---------- */

  function rows(a) {
    const pick = s => s ? [
      ['Words, any order', s.words.correct, s.words.total],
      ['Ordered list, exact position', s.ordered.correct, s.ordered.total],
      ['Ordered list, any position', s.ordered.anyPosition, s.ordered.total],
      ['Names for faces', s.names.correct, s.names.total],
      ['Next day, exact position', s.nextDay ? s.nextDay.correct : null, s.ordered.total],
      ['Next day, any position', s.nextDay ? s.nextDay.anyPosition : null, s.ordered.total]
    ] : [];
    const old = a.compare ? pick(a.compare.scores) : null;
    return pick(a.scores).map(([name, got, total], i) => {
      const before = old ? old[i][1] : null, change = old ? L.percentChange(before, got) : null;
      const text = v => v === null ? 'Not done' : v + ' of ' + total;
      return {
        name, score: got === null && a.status === 'waiting' ? 'Not yet' : text(got), before: old && text(before),
        change: change === null ? 'n/a' : (change > 0 ? '+' : change < 0 ? '−' : '') + Math.abs(change) + '%'
      };
    });
  }
  function facts(a) {
    const total = Math.round(a.focusLog.reduce((s, f) => s + f.seconds, 0));
    const list = [
      ['Protocol version', a.protocolVersion],
      ['Started', new Date(a.startedAt).toLocaleString()],
      ['Attempt', a.kind + ' attempt ' + a.number + (a.number === 1 ? ' (official)' : '')],
      ['Attempts started, including abandoned', a.compare ? a.compare.started + ' baseline, ' + ofKind('retest').length + ' retest' : String(ofKind(a.kind).length)],
      ['Wrong extra words', String(a.scores.words.extras.length)],
      ['Times you left the page', a.focusLog.length + ' (' + total + ' seconds in total)'],
      ['Arithmetic', a.arithmetic.correct + ' right of ' + a.arithmetic.answered]
    ];
    const study = s => Math.floor(s.seconds / 60) + ' min ' + s.seconds % 60 + ' s, moved on early from ' + s.early + ' of ' + (C.faces + C.words + C.ordered);
    list.push(['Pace', a.pace || 'standard'], ['Study time', study(L.studied(a, timesOf(a)))]);
    if (a.compare && a.compare.studied) list.push(['Baseline study time', study(a.compare.studied)]);
    if (a.compare) list.push(['Compared with', 'baseline attempt ' + a.compare.number + (a.compare.number === 1 ? '' : ' (not the official one)') + ', ' + Math.round((a.startedAt - a.compare.startedAt) / 86400000) + ' days earlier']);
    if (a.nextDay) list.push(['Next-day step', (demo ? Math.round(a.nextDay.after / 1000) + ' seconds' : (a.nextDay.after / 3600000).toFixed(1) + ' hours') + ' after the ordered list, ' + (a.nextDay.late ? 'LATE' : 'on time')]);
    else list.push(['Next-day step', a.status === 'waiting' ? 'not done yet' : 'not done']);
    return list;
  }
  function summary(a) {
    const r = rows(a), old = Boolean(a.compare);
    return ['# Memory ' + a.kind + (demo ? ' (DEMO)' : ''), '']
      .concat(facts(a).map(([k, v]) => '- ' + k + ': ' + v), '',
        old ? '| Score | Baseline | Retest | Change |' : '| Score | Result |', old ? '|---|---|---|---|' : '|---|---|',
        r.map(x => old ? `| ${x.name} | ${x.before} | ${x.score} | ${x.change} |` : `| ${x.name} | ${x.score} |`), '').join('\n');
  }
  function exportData(a) {
    const used = L.usedBy(store.attempts);
    return JSON.stringify({
      app: 'memory-lab', warning: 'Contains the test words. Do not open before the next-day step is done.', demo,
      protocolVersion: a.protocolVersion, exportedAt: new Date().toISOString(),
      attemptsStarted: { baseline: a.compare ? a.compare.started : ofKind('baseline').length, retest: ofKind('retest').length }, used, attempt: a
    }, null, 2);
  }
  function download(a) {
    const url = URL.createObjectURL(new Blob([exportData(a)], { type: 'application/json' }));
    const el = h('a', { href: url, download: ['memory', demo && 'demo', a.kind, a.number, a.status === 'finished' ? 'complete' : 'day1'].filter(Boolean).join('-') + '.json' });
    document.body.append(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function results(a) {
    const old = Boolean(a.compare), copied = h('div', {});
    const saveBox = [
      h('h2', {}, 'Save your results'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', onclick: () => download(a) }, 'Download JSON'),
        h('button', { type: 'button', class: 'plain', async onclick() {
          const text = summary(a);
          try { await navigator.clipboard.writeText(text); copied.replaceChildren(h('p', {}, 'Summary copied.')); say('Summary copied'); }
          catch (e) {
            const box = h('textarea', { readonly: true, id: 'summary', value: text });
            copied.replaceChildren(h('label', { for: 'summary' }, 'Copy this text'), box); box.focus(); box.select();
          }
        } }, 'Copy summary')),
      copied,
      h('p', { class: a.status === 'waiting' ? 'note' : 'quiet' }, a.status === 'waiting'
        ? 'The JSON file contains the test words. Don’t open it before the next-day step. The summary is safe: it has no test words.'
        : 'Keep the JSON file: the retest can use it if this browser’s data is cleared.')
    ];
    return [
      h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, (old ? ['Score', 'Baseline', 'Retest', 'Change'] : ['Score', 'Result']).map(x => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, rows(a).map(r => h('tr', {}, h('th', { scope: 'row' }, r.name), old && h('td', {}, r.before), h('td', {}, r.score), old && h('td', {}, r.change)))))),
      h('div', { class: 'scroll' }, h('table', {}, h('tbody', {}, facts(a).map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v)))))),
      saveBox
    ];
  }

  function answers(a) { // only called once the next-day step is finished
    const it = a.items, s = a.scores, mark = ok => ok ? 'Right' : 'Missed';
    const table = (heads, body) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, body.map(r => h('tr', {}, r.map(c => h('td', {}, c)))))));
    return h('details', {}, h('summary', {}, 'Show the answers'),
      h('h2', {}, 'Words you missed'), h('p', {}, s.words.missed.join(', ') || 'None'),
      h('h2', {}, 'Words that weren’t on the list'), h('p', {}, s.words.extras.join(', ') || 'None'),
      h('h2', {}, 'Ordered list'),
      table(['Position', 'Word', 'You typed', 'Next day'], it.ordered.map((w, i) => [String(i + 1), w,
        (a.answers.ordered[i] || '–') + ' (' + mark(s.ordered.right[i]) + ')', (a.answers.nextDay[i] || '–') + ' (' + mark(s.nextDay.right[i]) + ')'])),
      h('h2', {}, 'Names'),
      table(['Person', 'Name', 'You typed'], it.testOrder.map((p, i) => [faceText(it.pairs[p].face), it.pairs[p].name, (a.answers.names[i] || '–') + ' (' + mark(s.names.right[i]) + ')'])));
  }

  function again() {
    return h('details', {}, h('summary', {}, 'Start another attempt'), h('p', {}, 'It gets the next number and never replaces attempt 1.'),
      h('button', { type: 'button', class: 'plain', onclick() { intro(); focusTitle(); } }, 'See the instructions'));
  }

  function waitingScreen(a) {
    const d = L.nextDay(a, timesOf(a));
    const go = h('button', { type: 'button', onclick() {
      if (now() < d.opens) return;
      const t = now();
      a.nextDay = { startedAt: t, endedAt: null, after: t - d.from, late: t > d.late };
      a.status = 'nextday'; a.lastSeen = t; save(); screen = null; tick();
    } }, 'Start the next-day step');
    const status = h('p', {});
    show(title(demo ? 'Main test done' : 'Done for today'),
      h('p', { class: 'lead' }, 'One step is left: type the 20 ordered words again.'),
      h('p', { class: 'note' }, 'Opens ' + when(d.opens) + '. Counts as late after ' + when(d.late) + '. ' + (a.kind === 'baseline' ? 'Do it before your first training session. ' : '') + 'Use this same browser, and don’t rehearse the list.'),
      status, h('div', { class: 'actions' }, go), h('h2', {}, 'Your scores so far'), results(a), again());
    const key = screen = 'waiting ' + a.kind + a.number;
    (function refresh() {
      if (screen !== key) return;
      const t = now(), open = t >= d.opens;
      if (open && go.disabled) say('The next-day step is open');
      go.disabled = !open;
      status.textContent = open ? (t > d.late ? 'Open now, and late. You can still do it, and it will be marked late.' : 'Open now.') : 'Opens in ' + clock(d.opens - t) + '.';
      setTimeout(refresh, 1000);
    })();
  }

  function home() {
    document.body.classList.remove('locked');
    const last = ofKind(timedKind || mode).slice(-1)[0];
    timedKind = null;
    if (last && last.status === 'waiting') waitingScreen(last);
    else if (last && (last.status === 'finished' || last.status === 'closed')) {
      screen = 'finished';
      show(title(last.kind === 'retest' ? 'Retest results' : 'Baseline results'),
        last.status === 'closed' && h('p', { class: 'note' }, 'The next-day step of this attempt was closed when a new attempt started.'),
        results(last), last.status === 'finished' && answers(last),
        last.kind === 'baseline' && h('p', {}, h('a', { href: link('retest') }, 'Go to the retest'), ' (about 40 days after the baseline)'), again());
    } else {
      intro();
      if (last && last.status === 'abandoned' && screen === 'intro') app.querySelector('h1').after(h('p', { class: 'note' }, last.kind[0].toUpperCase() + last.kind.slice(1) + ' attempt ' + last.number + ' was abandoned, so it has no scores.'));
    }
    focusTitle();
  }

  /* ---------- go ---------- */

  let timedKind = null, chosenPace = 'standard';
  document.getElementById('demo-banner').hidden = !demo;
  setInterval(tick, 200);
  let current = timed();
  if (current && current.status === 'running' && older(current) && where(current, now()).kind !== 'over') { // its faces are gone, so it can't go on
    current.status = 'abandoned'; current.away = null; save(); current = null;
  }
  if (current) {
    timedKind = current.kind;
    tick();
    if (document.hasFocus()) back(); else openAway('lost focus');
  } else home();
})(MemoryLab);
