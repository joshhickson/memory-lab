/* Dummy items for demo mode. The real pools are never loaded in demo mode. */
(function (L) {
  'use strict';
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
  L.pools.words = many(200, n => 'demo-word-' + n);
  L.pools.names = many(40, n => ({ name: 'demo-name-' + n, gender: n % 2 ? 'f' : 'm' }));
  // The demo faces are in demo-faces.js.
})(MemoryLab);
