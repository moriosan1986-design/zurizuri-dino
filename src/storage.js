// Progress saved in localStorage under one key. Broken data -> fresh start.
export const SAVE_KEY = 'zurizuri-dino:v1';

export function emptySave() {
  // mapSeen: the drift-map stage (1-4, src/drift-map.js) last shown on the level select.
  return { cleared: {}, perfect: {}, lang: null, last: 1, sound: true, mapSeen: 1 };
}

const MAP_STAGES = 4; // = STAGE_COUNT in src/drift-map.js (checked by scripts/check.js)

function cleanFlags(obj) {
  const out = {};
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      if (/^\d+$/.test(k) && v === true) out[k] = true;
    }
  }
  return out;
}

export function loadSave(storage) {
  const data = emptySave();
  try {
    const raw = storage ? storage.getItem(SAVE_KEY) : null;
    if (!raw) return data;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return data;
    data.cleared = cleanFlags(parsed.cleared);
    data.perfect = cleanFlags(parsed.perfect);
    if (parsed.lang === 'en' || parsed.lang === 'ja') data.lang = parsed.lang;
    if (Number.isInteger(parsed.last) && parsed.last >= 1) data.last = parsed.last;
    if (parsed.sound === false) data.sound = false; // sound is ON unless saved OFF
    if (Number.isInteger(parsed.mapSeen) && parsed.mapSeen >= 1 && parsed.mapSeen <= MAP_STAGES) {
      data.mapSeen = parsed.mapSeen;
    }
  } catch (e) {
    return emptySave();
  }
  return data;
}

export function writeSave(storage, data) {
  try {
    if (storage) storage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) {
    // Private mode / quota: keep playing without saving.
  }
}

export function clearSave(storage) {
  try {
    if (storage) storage.removeItem(SAVE_KEY);
  } catch (e) {
    // ignore
  }
}

// Mark a level cleared; "perfect" when cleared in exactly the minimum moves.
export function recordClear(data, level, moves, min) {
  data.cleared[level] = true;
  if (moves <= min) data.perfect[level] = true;
  return data;
}

// True when every level 1..count has been cleared (or cleared perfectly).
export function allCleared(data, count) {
  for (let i = 1; i <= count; i++) if (!data.cleared[i]) return false;
  return true;
}

export function allPerfect(data, count) {
  for (let i = 1; i <= count; i++) if (!data.perfect[i]) return false;
  return true;
}

// "Play" continues from the first level not cleared yet (after the last one
// played if possible); when everything is cleared, the last played level.
export function continueLevel(data, count) {
  const last = Math.min(Math.max(data.last || 1, 1), count);
  for (let i = 0; i < count; i++) {
    const lv = ((last - 1 + i) % count) + 1;
    if (!data.cleared[lv]) return lv;
  }
  return last;
}
