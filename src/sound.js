// Sound effects synthesized with the Web Audio API (no audio files).
// Browsers only allow audio after a user gesture, so the AudioContext is made
// on the first tap (unlock()). Without Web Audio (or in node) every call is a
// silent no-op.

// All volumes in one place. `master` scales everything.
export const SOUND = {
  master: 0.22,
  shift: 0.55,
  locked: 0.5,
  note: 0.35,
  snap: 0.7, // decisive move "gachi": a little louder than shift
  snapPitch: 92, // Hz, low body of the "gachi"
  rewind: 0.45, // restart rewind: undo sound scaled by this (quieter)
  rewindDur: 0.05, // s, shorter than undo
  meet: 0.4,
  fanfare: 0.32, // "perfect": three rising notes after the meeting notes
  fanfareGapS: 0.11, // s between fanfare notes
  click: 0.18,
  pop: 0.3, // land joined a dino's island: a small bright "po"
  popPitch: 880, // Hz (A5), for one joined cell
  popStep: 0.04, // each more cell: this much higher (ratio) ...
  popMaxSteps: 5, // ... up to this many steps
  drift: 0.3, // drift map "zuzutt": low and quiet
  driftPitch: 62, // Hz, low rumble of the drifting continents
  driftDur: 0.7, // s
  ambient: 0.05, // wave-like noise during play (very quiet)
  ambientSwell: 0.035, // how much the waves swell up and down
  ambientRateHz: 0.11, // one swell every ~9 s
  rowPitch: 150, // Hz, base of the shift "thud" for rows
  colPitch: 118, // Hz, columns a little lower
  scaleRoot: 523.25, // C5, first lit path cell
  moveNote: 0.2, // small scale note on each move (under the shift "thud")
  moveRoot: 261.63, // C4: one octave below the path notes
  moveNoteDur: 0.18, // s
};

// Note for the `moves`-th move (1 = do, 2 = re…), one octave below the path
// notes. After ti (7th) it goes back to do. No note for 0 moves.
export function moveNoteFreq(moves) {
  const m = Math.floor(moves);
  if (!(m >= 1)) return null;
  return scaleFreq((m - 1) % MAJOR_LEN, SOUND.moveRoot);
}

// Decisive move: high do (C5, the first path note) only when solved in exactly
// the minimum number of moves; otherwise nothing (only the "gachi").
export function snapNoteFreq(moves, min) {
  return moves === min ? SOUND.scaleRoot : null;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_LEN = MAJOR.length;

// Frequency of the i-th note of the C major scale from the root (do, re, mi…).
export function scaleFreq(i, root = SOUND.scaleRoot) {
  const oct = Math.floor(i / MAJOR.length);
  const semi = MAJOR[i % MAJOR.length] + 12 * oct;
  return root * Math.pow(2, semi / 12);
}

// Pitch of the "po" for `count` joined cells: SOUND.popPitch for one, a step
// higher for each more (capped at SOUND.popMaxSteps steps).
export function popFreq(count) {
  const steps = Math.max(0, Math.min(SOUND.popMaxSteps, Math.floor(count) - 1));
  return SOUND.popPitch * (1 + SOUND.popStep * steps);
}

function defaultCtor() {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

export class Sound {
  // opts: { enabled (default true), AudioCtor (default: the browser's) }
  constructor(opts = {}) {
    this.enabled = opts.enabled !== false;
    this.AudioCtor = opts.AudioCtor !== undefined ? opts.AudioCtor : defaultCtor();
    this.ctx = null;
    this.out = null;
    this.noiseBuf = null;
    this.wantAmbient = false;
    this.ambient = null;
  }

  get available() {
    return !!this.AudioCtor;
  }

  // Call from a user gesture (first tap / key). Safe to call many times.
  unlock() {
    if (!this.enabled || !this.AudioCtor) return;
    try {
      if (!this.ctx) {
        this.ctx = new this.AudioCtor();
        this.out = this.ctx.createGain();
        this.out.gain.value = SOUND.master;
        this.out.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
    } catch (e) {
      this.ctx = null;
      this.out = null;
      return;
    }
    this.updateAmbient();
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.enabled) this.unlock();
    this.updateAmbient();
  }

  // Wave noise while the play screen is up (and sound is ON).
  setAmbient(want) {
    this.wantAmbient = !!want;
    this.updateAmbient();
  }

  ready() {
    return this.enabled && !!this.ctx && !!this.out;
  }

  // ---------- building blocks ----------
  noise() {
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  // One enveloped oscillator note.
  tone(freq, at, dur, { type = 'sine', gain = 0.5, to = null, attack = 0.005 } = {}) {
    const { ctx } = this;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.out);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  // A short burst of filtered noise (filter sweeps from f0 to f1).
  burst(at, dur, { gain = 0.5, f0 = 800, f1 = 300, filter = 'lowpass', q = 1 } = {}) {
    const { ctx } = this;
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.02);
  }

  play(fn) {
    if (!this.ready()) return;
    try {
      fn();
    } catch (e) {
      // A failing sound must never break the game.
    }
  }

  // ---------- game sounds ----------
  // Low "zuri": short noise + low falling tone. Rows and columns differ a bit.
  shift(type) {
    this.play(() => {
      const p = type === 'c' ? SOUND.colPitch : SOUND.rowPitch;
      this.burst(0, 0.11, { gain: SOUND.shift * 0.7, f0: 1100, f1: 260 });
      this.tone(p, 0, 0.12, { type: 'triangle', gain: SOUND.shift, to: p * 0.7 });
    });
  }

  // Undo: the shift sound reversed (pitch goes up).
  undo(type) {
    this.play(() => {
      const p = type === 'c' ? SOUND.colPitch : SOUND.rowPitch;
      this.burst(0, 0.11, { gain: SOUND.shift * 0.7, f0: 260, f1: 1100 });
      this.tone(p * 0.7, 0, 0.12, { type: 'triangle', gain: SOUND.shift, to: p });
    });
  }

  // Restart rewind: the undo sound, quieter and shorter.
  rewind(type) {
    this.play(() => {
      const p = type === 'c' ? SOUND.colPitch : SOUND.rowPitch;
      const d = SOUND.rewindDur;
      this.burst(0, d, { gain: SOUND.shift * SOUND.rewind * 0.7, f0: 400, f1: 1400 });
      this.tone(p * 0.8, 0, d, { type: 'triangle', gain: SOUND.shift * SOUND.rewind, to: p * 1.1 });
    });
  }

  // Decisive move: low, short "gachi" (low thud + a short noise attack).
  snap(type) {
    this.play(() => {
      const p = type === 'c' ? SOUND.snapPitch * 0.9 : SOUND.snapPitch;
      this.burst(0, 0.035, { gain: SOUND.snap * 0.8, f0: 3200, f1: 900, filter: 'bandpass', q: 2.5 });
      this.tone(p, 0, 0.13, { type: 'square', gain: SOUND.snap * 0.35, to: p * 0.6, attack: 0.002 });
      this.tone(p * 0.5, 0, 0.16, { type: 'sine', gain: SOUND.snap, to: p * 0.35, attack: 0.002 });
    });
  }

  // A soft scale note on top of the shift / undo sound: the note for the
  // move count after the move (shift: one up, undo: one down).
  moveNote(moves) {
    const f = moveNoteFreq(moves);
    if (!f) return;
    this.play(() => {
      this.tone(f, 0, SOUND.moveNoteDur, { type: 'sine', gain: SOUND.moveNote, attack: 0.01 });
    });
  }

  // On the decisive "gachi": high do (C5) when it is the minimum move count.
  snapNote(moves, min) {
    const f = snapNoteFreq(moves, min);
    if (!f) return;
    this.play(() => {
      this.tone(f, 0, 0.22, { type: 'sine', gain: SOUND.note, attack: 0.005 });
      this.tone(f * 2, 0, 0.08, { type: 'triangle', gain: SOUND.note * 0.15 });
    });
  }

  // Hard "kotsu" when a locked line is pushed.
  locked() {
    this.play(() => {
      this.tone(880, 0, 0.05, { type: 'square', gain: SOUND.locked * 0.35, to: 620, attack: 0.002 });
      this.burst(0, 0.04, { gain: SOUND.locked, f0: 2400, f1: 1600, filter: 'bandpass', q: 6 });
    });
  }

  // Path lighting: do, re, mi… one note per cell.
  pathNote(i) {
    this.play(() => {
      this.tone(scaleFreq(i), 0, 0.2, { type: 'sine', gain: SOUND.note });
      this.tone(scaleFreq(i) * 2, 0, 0.08, { type: 'triangle', gain: SOUND.note * 0.15 });
    });
  }

  // The dinos meet: two bright notes.
  meet() {
    this.play(() => {
      this.tone(783.99, 0, 0.16, { type: 'triangle', gain: SOUND.meet }); // G5
      this.tone(1046.5, 0.12, 0.3, { type: 'triangle', gain: SOUND.meet }); // C6
    });
  }

  // Perfect: a short fanfare of three rising notes (after the meeting notes).
  fanfare() {
    this.play(() => {
      const g = SOUND.fanfareGapS;
      const notes = [1318.51, 1567.98, 2093.0]; // E6, G6, C7
      notes.forEach((f, i) => {
        const last = i === notes.length - 1;
        this.tone(f, i * g, last ? 0.5 : 0.14, { type: 'triangle', gain: SOUND.fanfare });
        this.tone(f * 2, i * g, last ? 0.25 : 0.08, { type: 'sine', gain: SOUND.fanfare * 0.2 });
      });
    });
  }

  // Drift map: the continents move, a low, soft "zuzutt" (two dragging pulses).
  drift() {
    this.play(() => {
      const d = SOUND.driftDur;
      const p = SOUND.driftPitch;
      this.burst(0, d * 0.45, { gain: SOUND.drift, f0: 380, f1: 120 });
      this.burst(d * 0.4, d * 0.6, { gain: SOUND.drift * 0.8, f0: 300, f1: 80 });
      this.tone(p, 0, d, { type: 'triangle', gain: SOUND.drift * 0.9, to: p * 0.65, attack: 0.06 });
    });
  }

  // Land joined a dino's island: one small bright "po" (however many cells),
  // a little higher when more cells joined.
  pop(count = 1) {
    this.play(() => {
      const f = popFreq(count);
      this.tone(f, 0, 0.09, { type: 'sine', gain: SOUND.pop, to: f * 1.5, attack: 0.003 });
      this.tone(f * 2, 0, 0.04, { type: 'triangle', gain: SOUND.pop * 0.2, attack: 0.002 });
    });
  }

  click() {
    this.play(() => {
      this.tone(1500, 0, 0.03, { type: 'triangle', gain: SOUND.click, attack: 0.002 });
    });
  }

  // ---------- ambient waves ----------
  updateAmbient() {
    const want = this.wantAmbient && this.ready();
    if (want && !this.ambient) this.startAmbient();
    else if (!want && this.ambient) this.stopAmbient();
  }

  startAmbient() {
    try {
      const { ctx } = this;
      const src = ctx.createBufferSource();
      src.buffer = this.noise();
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(SOUND.ambient, ctx.currentTime + 1.5);
      // Slow swell: an LFO added onto the gain.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = SOUND.ambientRateHz;
      const depth = ctx.createGain();
      depth.gain.value = SOUND.ambientSwell;
      lfo.connect(depth);
      depth.connect(g.gain);
      src.connect(f);
      f.connect(g);
      g.connect(this.out);
      src.start();
      lfo.start();
      this.ambient = { src, lfo, g };
    } catch (e) {
      this.ambient = null;
    }
  }

  stopAmbient() {
    const a = this.ambient;
    this.ambient = null;
    if (!a) return;
    try {
      const now = this.ctx.currentTime;
      a.g.gain.cancelScheduledValues(now);
      a.g.gain.setValueAtTime(a.g.gain.value, now);
      a.g.gain.linearRampToValueAtTime(0, now + 0.15);
      a.src.stop(now + 0.2);
      a.lfo.stop(now + 0.2);
    } catch (e) {
      // ignore
    }
  }
}
