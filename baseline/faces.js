/* Draws original cartoon faces as inline SVG from a short recipe, and describes them for screen readers.
   A recipe is an id plus one number for each part below. */
(function (root) {
  'use strict';
  const PARTS = {
    shape: ['round', 'long', 'square'],
    skin: [['pale', '#f7d9c4'], ['light brown', '#dba67c'], ['golden', '#eec07f'], ['brown', '#a96b43'], ['dark brown', '#6b412b']],
    hair: ['no hair', 'short', 'curly', 'long straight', 'top-bun', 'mohawk', 'bobbed', 'spiky'],
    hairColor: [['black', '#23202a'], ['red', '#b8401f'], ['yellow', '#e8b820'], ['white', '#f4f4f4'], ['blue', '#2f63c0'], ['green', '#2f8a55']],
    glasses: ['', 'round glasses', 'square sunglasses'],
    facial: ['', 'a moustache', 'a beard'],
    extra: ['', 'hoop earrings', 'a bow tie', 'a striped scarf', 'a headband', 'a flower in the hair'],
    shirt: [['red', '#c23b3b'], ['blue', '#3a6fb5'], ['green', '#3f8f5b'], ['orange', '#e08a2c'], ['purple', '#7a4fa3'], ['grey', '#7c8791']],
    mouth: ['a smile', 'an open mouth', 'a straight mouth']
  };
  const WEIGHT = { shape: .5, skin: 1, hair: 2, hairColor: 1, glasses: 1.5, facial: 2, extra: 1.5, shirt: 1, mouth: .5 };

  function difference(a, b) {
    return Object.keys(WEIGHT).reduce((sum, k) => {
      if (k === 'hairColor' && (!a.hair || !b.hair) && a.hair !== b.hair) return sum; // no hair, no colour to compare
      return sum + (a[k] === b[k] ? 0 : WEIGHT[k]);
    }, 0);
  }

  function describe(f) {
    const hair = f.hair === 0 ? 'no hair' : PARTS.hairColor[f.hairColor][0] + ' ' + PARTS.hair[f.hair] + ' hair';
    const list = [PARTS.shape[f.shape] + ' face', PARTS.skin[f.skin][0] + ' skin', hair];
    if (f.glasses) list.push(PARTS.glasses[f.glasses]);
    if (f.facial) list.push(PARTS.facial[f.facial]);
    if (f.extra) list.push(PARTS.extra[f.extra]);
    list.push(PARTS.mouth[f.mouth], PARTS.shirt[f.shirt][0] + ' shirt');
    return 'Cartoon person: ' + list.join(', ');
  }

  function svg(f) {
    const skin = PARTS.skin[f.skin][1], hc = PARTS.hairColor[f.hairColor][1], shirt = PARTS.shirt[f.shirt][1];
    const ink = '#23202a', line = `stroke="${ink}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
    const w = [47, 40, 44][f.shape], top = [58, 48, 58][f.shape], bottom = [152, 164, 154][f.shape], r = [47, 40, 16][f.shape];
    const L = 100 - w, R = 100 + w, p = [];
    const hairBack = {
      3: `<path d="M${L - 10} 185V88Q${L - 10} 34 100 34T${R + 10} 88V185Z" fill="${hc}" ${line}/>`,
      6: `<path d="M${L - 14} 142V88Q${L - 12} 32 100 32T${R + 14} 88V142Z" fill="${hc}" ${line}/>`,
      2: [[-1, 96], [-1, 72], [1, 72], [1, 96]].map(([s, y]) => `<circle cx="${100 + s * (w + 4)}" cy="${y}" r="17" fill="${hc}" ${line}/>`).join('')
    }[f.hair];
    if (hairBack) p.push(hairBack);
    p.push(`<path d="M30 222Q32 176 78 172H122Q168 176 170 222Z" fill="${shirt}" ${line}/>`);
    p.push(`<path d="M84 145V176Q100 190 116 176V145Z" fill="${skin}" ${line}/>`);
    p.push(`<circle cx="${L}" cy="108" r="9" fill="${skin}" ${line}/><circle cx="${R}" cy="108" r="9" fill="${skin}" ${line}/>`);
    p.push(`<rect x="${L}" y="${top}" width="${2 * w}" height="${bottom - top}" rx="${r}" fill="${skin}" ${line}/>`);
    if (f.facial === 2) p.push(`<path d="M${L} 116Q${L} ${bottom + 14} 100 ${bottom + 14}T${R} 116Q${R - 12} 128 100 126T${L} 116Z" fill="${f.hair ? hc : ink}" ${line}/>`);
    const y = top + 26; // hairline
    const hairFront = {
      1: `<path d="M${L - 3} ${y + 14}Q${L - 6} ${top - 14} 100 ${top - 14}T${R + 3} ${y + 14}Q${R - 8} ${y - 4} 100 ${y - 4}T${L - 3} ${y + 14}Z" fill="${hc}" ${line}/>`,
      2: [-36, -18, 0, 18, 36].map(dx => `<circle cx="${100 + dx}" cy="${top + 4 + Math.abs(dx) / 4}" r="17" fill="${hc}" ${line}/>`).join(''),
      3: `<path d="M${L - 4} 100Q${L} ${top - 14} 100 ${top - 14}T${R + 4} 100Q${R - 4} ${y} 100 ${top + 4}Q${L + 4} ${y} ${L - 4} 100Z" fill="${hc}" ${line}/>`,
      4: `<circle cx="100" cy="${top - 22}" r="19" fill="${hc}" ${line}/><path d="M${L - 3} ${y + 14}Q${L - 4} ${top - 10} 100 ${top - 10}T${R + 3} ${y + 14}Q${R - 10} ${top + 12} 100 ${top + 12}T${L - 3} ${y + 14}Z" fill="${hc}" ${line}/>`,
      5: `<path d="M84 ${top + 16}L80 ${top - 34}L93 ${top - 22}L100 ${top - 42}L107 ${top - 22}L120 ${top - 34}L116 ${top + 16}Z" fill="${hc}" ${line}/>`,
      6: `<path d="M${L - 4} 98V${top + 14}Q100 ${top - 34} ${R + 4} ${top + 14}V98L${R - 6} ${y + 2}H${L + 6}Z" fill="${hc}" ${line}/>`,
      7: `<path d="M${L - 4} ${y + 12}L${L - 14} ${top - 2}L${L + 10} ${top}L${L + 12} ${top - 26}L90 ${top - 8}L102 ${top - 34}L114 ${top - 8}L${R - 10} ${top - 26}L${R - 8} ${top}L${R + 14} ${top - 2}L${R + 4} ${y + 12}L${R - 14} ${y - 6}H${L + 14}Z" fill="${hc}" ${line}/>`
    }[f.hair];
    if (hairFront) p.push(hairFront);
    p.push(`<circle cx="82" cy="104" r="5" fill="${ink}"/><circle cx="118" cy="104" r="5" fill="${ink}"/><path d="M100 108L95 121H102" fill="none" ${line}/>`);
    if (f.glasses === 1) p.push(`<g fill="#fff" fill-opacity=".35" ${line}><circle cx="81" cy="104" r="15"/><circle cx="119" cy="104" r="15"/><path d="M96 102H104" fill="none"/></g>`);
    if (f.glasses === 2) p.push(`<g fill="${ink}" ${line}><rect x="65" y="93" width="30" height="21" rx="3"/><rect x="105" y="93" width="30" height="21" rx="3"/><path d="M95 99H105"/></g>`);
    p.push([
      `<path d="M85 135Q100 149 115 135" fill="#fff" ${line}/>`,
      `<ellipse cx="100" cy="139" rx="10" ry="8" fill="#8c2f39" ${line}/>`,
      `<path d="M87 138H113" fill="none" ${line}/>`
    ][f.mouth]);
    if (f.facial === 1) p.push(`<path d="M100 125Q84 118 74 132Q90 136 100 129Q110 136 126 132Q116 118 100 125Z" fill="${f.hair ? hc : ink}" ${line}/>`);
    p.push(['',
      `<g fill="none" stroke="#c98a00" stroke-width="4"><circle cx="${L - 3}" cy="126" r="9"/><circle cx="${R + 3}" cy="126" r="9"/></g>`,
      `<path d="M100 188L74 176V202ZM100 188L126 176V202Z" fill="#d92b6a" ${line}/><circle cx="100" cy="188" r="6" fill="#d92b6a" ${line}/>`,
      `<path d="M66 172Q100 198 134 172L138 190Q100 216 62 190Z" fill="#fff" ${line}/><path d="M82 183L79 202M100 188V207M118 183L121 202" stroke="#d92b6a" stroke-width="7"/>`,
      `<path d="M${L - 3} ${y + 8}Q100 ${y - 14} ${R + 3} ${y + 8}V${y - 5}Q100 ${y - 27} ${L - 3} ${y - 5}Z" fill="#d92b6a" ${line}/>`,
      `<g transform="translate(${R - 8} ${top + 8})" ${line}><g fill="#ff8fb8"><circle cx="0" cy="-10" r="8"/><circle cx="10" cy="-2" r="8"/><circle cx="6" cy="9" r="8"/><circle cx="-6" cy="9" r="8"/><circle cx="-10" cy="-2" r="8"/></g><circle r="6" fill="#ffd23f"/></g>`
    ][f.extra]);
    return `<svg viewBox="0 0 200 222" role="img" aria-label="${describe(f)}" xmlns="http://www.w3.org/2000/svg">${p.join('')}</svg>`;
  }

  root.MemoryLab = Object.assign(root.MemoryLab || {}, { FACE_PARTS: PARTS, faceDifference: difference, describeFace: describe, faceSvg: svg });
})(globalThis);
