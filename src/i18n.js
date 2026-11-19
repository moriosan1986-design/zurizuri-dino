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
    result: 'Solved in {n} moves (best is {m})',
    perfect: 'Fewest moves!',
    next: 'Next',
    again: 'Again',
    allClear: 'You cleared all 20 levels!',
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
    endingText: 'The real continents are still moving too, a few centimetres a year, and they have been for hundreds of millions of years.',
    endingPerfect: 'And you solved every level in the fewest moves.',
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
    clear: 'つながった！',
    result: '{n}回でクリア（最少は{m}回）',
    perfect: '最少の回数でクリア！',
    next: 'つぎの面',
    again: 'もういちど',
    allClear: '20面ぜんぶクリア！',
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
    endingText: 'ほんものの大陸も、いまも少しずつ動いています。1年に数センチずつ、何億年も前から。',
    endingPerfect: 'しかも、ぜんぶの面を最少の回数でクリアしました。',
    toTitle: 'タイトルへ',
  },
};

export const LANGS = ['en', 'ja'];

export function detectLang(navLang) {
  return typeof navLang === 'string' && navLang.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function t(lang, key, vars = {}) {
  const table = STRINGS[lang] || STRINGS.en;
  let s = table[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
