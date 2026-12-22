/* Dummy items for demo mode. The real pools are never loaded in demo mode. */
(function (L) {
  'use strict';
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
  L.pools.words = many(200, n => 'demo-word-' + n);
  L.pools.names = many(40, n => 'demo-name-' + n);
  L.pools.faces = many(40, n => ({
    id: 'demo-face-' + n, shape: n % 3, skin: n % 5, hair: n % 8, hairColor: (n + (n >> 3)) % 6,
    glasses: (n >> 1) % 3, facial: (n >> 2) % 3, extra: n % 8 ? (n * 5 + (n >> 3)) % 6 : n % 5,
    shirt: (n * 7 + (n >> 2)) % 6, mouth: (n >> 1) % 3
  }));
})(MemoryLab);
