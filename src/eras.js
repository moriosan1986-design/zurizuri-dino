// The three eras the 20 levels are grouped into, with their colors and dinos.
// Level data is not touched; the era only changes the look.
// dinoA / dinoB: sticker names in assets/dinos/<name>.webp (A = board `A`, B = board `B`).
// colors.dinoA / dinoB: the main color of each sticker (confetti, round fallback dino).
export const ERAS = [
  {
    id: 'triassic',
    nameKey: 'eraTriassic',
    first: 1,
    last: 6,
    dinoA: 'coelophysis',
    dinoB: 'plateosaurus',
    bloom: ['fern'], // what sprouts on the path after a clear (src/view.js sproutSvg)
    colors: {
      land: '#b5643c', // red-brown
      landEdge: '#86452a',
      sea: '#1f6b6b', // deep blue-green
      seaLine: 'rgba(255, 255, 255, 0.12)',
      dinoA: '#f08a3c', // orange
      dinoB: '#a98ad6', // purple
      flower: null,
    },
  },
  {
    id: 'jurassic',
    nameKey: 'eraJurassic',
    first: 7,
    last: 13,
    dinoA: 'stegosaurus',
    dinoB: 'brachiosaurus',
    bloom: ['grass', 'fern'],
    colors: {
      land: '#2f7d3a', // dark green
      landEdge: '#1f5a28',
      sea: '#2f74c4', // blue
      seaLine: 'rgba(255, 255, 255, 0.14)',
      dinoA: '#7fb35a', // green
      dinoB: '#86bfe6', // light blue
      flower: null,
    },
  },
  {
    id: 'cretaceous',
    nameKey: 'eraCretaceous',
    first: 14,
    last: 20,
    dinoA: 'triceratops',
    dinoB: 'trex',
    bloom: ['flower'],
    colors: {
      land: '#7ccf5a', // light green with flower dots
      landEdge: '#55a33b',
      sea: '#4fb3ea', // light blue
      seaLine: 'rgba(255, 255, 255, 0.18)',
      dinoA: '#f08f98', // pink
      dinoB: '#f3c14e', // yellow
      flower: '#fff2a8',
    },
  },
];

// Path of a dino sticker, relative to index.html.
export function dinoArtUrl(name) {
  return `assets/dinos/${name}.webp`;
}

export function eraOf(level) {
  return ERAS.find((e) => level >= e.first && level <= e.last) || null;
}

// True on the first level of an era (1, 7, 14): the era name is shown.
export function isEraStart(level) {
  return ERAS.some((e) => e.first === level);
}

// Kinds of sprouts on the path after a clear ('fern' / 'grass' / 'flower'),
// for an era object or id; grass when there is no era.
export function bloomKinds(era) {
  const e = typeof era === 'string' ? ERAS.find((x) => x.id === era) : era;
  return e && e.bloom && e.bloom.length ? e.bloom.slice() : ['grass'];
}

// CSS custom properties for an era (applied on the play screen).
export function eraCssVars(era) {
  const c = era.colors;
  const vars = {
    '--land': c.land,
    '--land-edge': c.landEdge,
    '--sea': c.sea,
    '--sea-line': c.seaLine,
    '--dino-a': c.dinoA,
    '--dino-b': c.dinoB,
  };
  if (c.flower) vars['--flower'] = c.flower;
  return vars;
}
