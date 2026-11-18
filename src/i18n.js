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
    clear: 'Clear!',
    result: '{n} moves (min {m})',
    perfect: 'Perfect!',
    next: 'Next',
    again: 'Again',
    allClear: 'All levels cleared!',
    back: 'Back',
    locked: 'Locked',
    shiftLeft: 'Shift row {i} left',
    shiftRight: 'Shift row {i} right',
    shiftUp: 'Shift column {i} up',
    shiftDown: 'Shift column {i} down',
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
    clear: 'クリア',
    result: '{n} 回（最少 {m}）',
    perfect: 'ぴったり！',
    next: 'つぎの面',
    again: 'もういちど',
    allClear: 'ぜんぶクリア！',
    back: 'もどる',
    locked: 'うごかせない',
    shiftLeft: '{i} 行目を左へ',
    shiftRight: '{i} 行目を右へ',
    shiftUp: '{i} 列目を上へ',
    shiftDown: '{i} 列目を下へ',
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
