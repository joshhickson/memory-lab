/* Loads the demo items or the real ones, never both, then starts the page. */
(function () {
  'use strict';
  globalThis.MemoryLab = globalThis.MemoryLab || {};
  MemoryLab.pools = {};
  MemoryLab.demo = new URLSearchParams(location.search).get('demo') === '1';
  const files = ['core.js']
    .concat(MemoryLab.demo ? ['demo-pools.js', 'demo-faces.js'] : ['../data/words.js', '../data/names.js', '../data/faces.js'])
    .concat('app.js');
  files.forEach(src => {
    const s = document.createElement('script');
    s.src = src; s.async = false; // keep the order
    document.head.append(s);
  });
})();
