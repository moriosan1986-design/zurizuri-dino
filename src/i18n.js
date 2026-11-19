// UI text in English and Japanese. Keys must match (checked by scripts/check.js).
export const STRINGS = {
  en: {
    gameTitle: 'Dino Drift',
    byline: 'by Rakko & Manabu',
    play: 'Play',
    selectLevel: 'Levels',
    language: '日本語',
    levelLabel: 'Level {n}',
    moves: 'Moves {n}',
    min: 'Min {m}',
    undo: 'Undo',
    restart: 'Restart',
    toLevels: 'Levels',
    hint: 'Shift to connect',
    clear: 'They met!',
    result: '{n} moves',
    perfect: 'Best possible!',
    tryBest: 'Can you do it in {m}?',
    next: 'Next',
    again: 'Again',
    allClear: 'All clear!',
    back: 'Back',
    locked: 'Locked',
    lockNote: 'locked',
    shiftLeft: 'Shift row {i} left',
    shiftRight: 'Shift row {i} right',
    shiftUp: 'Shift column {i} up',
    shiftDown: 'Shift column {i} down',
    soundOn: 'Sound: ON',
    soundOff: 'Sound: OFF',
    eraTriassic: 'Triassic',
    eraJurassic: 'Jurassic',
    eraCretaceous: 'Cretaceous',
    eraLevels: 'Levels {a}–{b}',
    endingText: 'Thanks for playing! Fun fact: the real continents are still moving, a few centimetres every year.',
    endingPerfect: 'Every level in the fewest moves, too. Nice!',
    toTitle: 'Title',
  },
  ja: {
    gameTitle: 'ずりずりダイノ',
    byline: 'ラッコとまなぶ',
    play: 'あそぶ',
    selectLevel: '面をえらぶ',
    language: 'English',
    levelLabel: '{n} 面',
    moves: 'ずらした回数 {n}',
    min: '最少 {m}',
    undo: '1 手もどす',
    restart: 'さいしょから',
    toLevels: '面えらび',
    hint: 'ずらして つなごう',
    clear: 'あえた！',
    result: '{n}回',
    perfect: '最少回数！',
    tryBest: '{m}回でもできるよ',
    next: 'つぎの面',
    again: 'もういちど',
    allClear: 'ぜんぶクリア！',
    back: 'もどる',
    locked: 'うごかせない',
    lockNote: 'うごかない',
    shiftLeft: '{i} 行目を左へ',
    shiftRight: '{i} 行目を右へ',
    shiftUp: '{i} 列目を上へ',
    shiftDown: '{i} 列目を下へ',
    soundOn: '音：ON',
    soundOff: '音：OFF',
    eraTriassic: '三畳紀',
    eraJurassic: 'ジュラ紀',
    eraCretaceous: '白亜紀',
    eraLevels: '{a}〜{b} 面',
    endingText: 'おつかれさま！ ちなみに本物の大陸も、いまも1年に数センチずつ動いてるんだって。',
    endingPerfect: 'しかも全部最少回数。すごい！',
    toTitle: 'タイトルへ',
  },
};

export const LANGS = ['en', 'ja'];

export function detectLang(navLang) {
  return typeof navLang === 'string' && navLang.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

// The text lines of the clear card under the title, in order:
// the move count, then "perfect" (fewest moves) or "tryBest" (more than that).
export function clearLines(moves, min) {
  return [
    { key: 'result', vars: { n: moves }, cls: 'clear-result' },
    moves <= min
      ? { key: 'perfect', vars: {}, cls: 'clear-perfect' }
      : { key: 'tryBest', vars: { m: min }, cls: 'clear-try' },
  ];
}

export function t(lang, key, vars = {}) {
  const table = STRINGS[lang] || STRINGS.en;
  let s = table[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
