// URL parameters for checking: ?level=N, ?lang=en|ja, ?reset, ?demo=1, ?map=1..4
export function parseParams(search, levelCount, mapStages = 4) {
  const p = new URLSearchParams(search || '');
  const out = { level: null, lang: null, reset: p.has('reset'), demo: p.get('demo') === '1', map: null };
  const lv = Number(p.get('level'));
  if (p.has('level') && Number.isInteger(lv) && lv >= 1 && lv <= levelCount) out.level = lv;
  const lang = p.get('lang');
  if (lang === 'en' || lang === 'ja') out.lang = lang;
  // ?map=N: the drift map shows stage N (no drift, nothing saved).
  const map = Number(p.get('map'));
  if (p.has('map') && Number.isInteger(map) && map >= 1 && map <= mapStages) out.map = map;
  return out;
}
