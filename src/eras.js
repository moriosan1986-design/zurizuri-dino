// The three eras the 20 levels are grouped into, with their placeholder colors.
// Level data is not touched; the era only changes the look.
export const ERAS = [
  {
    id: 'triassic',
    nameKey: 'eraTriassic',
    first: 1,
    last: 6,
    colors: {
      land: '#b5643c', // red-brown
      landEdge: '#86452a',
      sea: '#1f6b6b', // deep blue-green
      seaLine: 'rgba(255, 255, 255, 0.12)',
      dinoA: '#e8b33a',
      dinoB: '#5fa8a0',
      flower: null,
    },
  },
  {
    id: 'jurassic',
    nameKey: 'eraJurassic',
    first: 7,
    last: 13,
    colors: {
      land: '#2f7d3a', // dark green
      landEdge: '#1f5a28',
      sea: '#2f74c4', // blue
      seaLine: 'rgba(255, 255, 255, 0.14)',
      dinoA: '#f08a3c',
      dinoB: '#a77ad9',
      flower: null,
    },
  },
  {
    id: 'cretaceous',
    nameKey: 'eraCretaceous',
    first: 14,
    last: 20,
    colors: {
      land: '#7ccf5a', // light green with flower dots
      landEdge: '#55a33b',
      sea: '#4fb3ea', // light blue
      seaLine: 'rgba(255, 255, 255, 0.18)',
      dinoA: '#f2668b',
      dinoB: '#4a7fd9',
      flower: '#fff2a8',
    },
  },
];

export function eraOf(level) {
  return ERAS.find((e) => level >= e.first && level <= e.last) || null;
}

// True on the first level of an era (1, 7, 14): the era name is shown.
export function isEraStart(level) {
  return ERAS.some((e) => e.first === level);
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
