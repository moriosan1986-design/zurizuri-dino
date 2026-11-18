// URL parameters for checking: ?level=N, ?lang=en|ja, ?reset, ?demo=1
export function parseParams(search, levelCount) {
  const p = new URLSearchParams(search || '');
  const out = { level: null, lang: null, reset: p.has('reset'), demo: p.get('demo') === '1' };
  const lv = Number(p.get('level'));
  if (p.has('level') && Number.isInteger(lv) && lv >= 1 && lv <= levelCount) out.level = lv;
  const lang = p.get('lang');
  if (lang === 'en' || lang === 'ja') out.lang = lang;
  return out;
}
