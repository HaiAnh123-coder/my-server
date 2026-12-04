// ============================================================================
// NEONPUTT '84 — 100% Procedural Web Audio SFX & 1984 Synthwave Music Engine
// Zero external audio files. Pure Web Audio API synthesis: oscillators, FM,
// filtered noise, waveshaping, feedback-delay reverb, and master compression.
// ============================================================================

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

/** MIDI note number -> frequency in Hz */
function mtof(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** Clamp a numeric value safely (handles NaN/undefined) */
function clamp(v, lo = 0, hi = 1) {
  const n = Number.isFinite(v) ? v : lo;
  return n < lo ? lo : n > hi ? hi : n;
}

/** Normalize an impact/speed input (accepts 0..1 normalized or raw m/s > 1.5) */
function normalizeIntensity(val, fallback = 0.5) {
  if (!Number.isFinite(val)) return fallback;
  if (val <= 0) return 0;
  if (val <= 1.5) return clamp(val, 0.05, 1);
  return clamp(val / 9.0, 0.1, 1);
}

/** Safe Nyquist-clamped filter frequency */
function safeFreq(ctx, hz) {
  const maxHz = Math.min(20000, ((ctx && ctx.sampleRate) || 44100) * 0.46);
  return clamp(hz, 20, maxHz);
}

/** Safe positive value for exponentialRampToValueAtTime */
function safeExp(v) {
  return Math.max(0.0001, Number.isFinite(v) ? v : 0.0001);
}

/** Shorthand: create a GainNode initialized to `value` */
function createGainNode(ctx, value = 1) {
  const g = ctx.createGain();
  if (g.gain) {
    g.gain.value = value;
    if (typeof g.gain.setValueAtTime === 'function') {
      g.gain.setValueAtTime(value, ctx.currentTime || 0);
    }
  }
  return g;
}

/** Safe AudioParam helpers (graceful with minimal mock AudioContexts) */
function paramSet(param, value, time) {
  if (!param) return;
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function paramLinear(param, value, time) {
  if (!param) return;
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function paramExp(param, value, time) {
  if (!param) return;
  const safe = safeExp(value);
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(safe, time);
  } else {
    param.value = safe;
  }
}

function paramTarget(param, value, time, timeConstant = 0.02) {
  if (!param) return;
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(value, time, Math.max(0.001, timeConstant));
  } else {
    param.value = value;
  }
}

function paramCancel(param, time) {
  if (!param) return;
  if (typeof param.cancelScheduledValues === 'function') {
    param.cancelScheduledValues(time);
  }
}

/** Deterministic PRNG noise buffer (2 seconds mono white noise) */
function createWhiteNoiseBuffer(ctx) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * 2);
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let seed = 0x1984beef;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0x80000000) - 1.0;
  }
  return buf;
}

/** Soft-clip analog saturation curve for warm 80s drive */
function createSaturationCurve(amount = 2.5) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/** Auto-disconnecting one-shot source cleanup to prevent node leaks */
function autoCleanup(source, nodesToDisconnect = []) {
  if (!source) return;
  source.onended = () => {
    try { source.disconnect(); } catch (_) { /* ignore */ }
    for (let i = 0; i < nodesToDisconnect.length; i++) {
      try { nodesToDisconnect[i].disconnect(); } catch (_) { /* ignore */ }
    }
  };
}

// ---------------------------------------------------------------------------
// Lush 1984 Stereo/Multi-Tap Feedback Delay Reverb (Zero external impulses)
// ---------------------------------------------------------------------------

class SynthReverb {
  constructor(ctx, dest, wetLevel = 0.24) {
    this.ctx = ctx;
    this.input = createGainNode(ctx, 1.0);
    this.sendInput = createGainNode(ctx, 1.0);

    // Dry path for main SFX bus
    this.dry = createGainNode(ctx, 1.0 - wetLevel * 0.45);
    this.input.connect(this.dry);
    this.dry.connect(dest);

    // Wet tank (receives both input & dedicated reverb sendInput)
    this.wet = createGainNode(ctx, wetLevel);
    this._internalNodes = [this.input, this.sendInput, this.dry, this.wet];

    if (typeof ctx.createDelay === 'function' && typeof ctx.createBiquadFilter === 'function') {
      const preHipass = ctx.createBiquadFilter();
      preHipass.type = 'highpass';
      preHipass.frequency.value = safeFreq(ctx, 180);
      this.input.connect(preHipass);
      this.sendInput.connect(preHipass);
      this._internalNodes.push(preHipass);

      const taps = [
        { time: 0.031, fb: 0.38, damp: 3400 },
        { time: 0.047, fb: 0.35, damp: 3000 },
        { time: 0.067, fb: 0.32, damp: 2600 },
        { time: 0.089, fb: 0.28, damp: 2200 },
      ];

      for (const tap of taps) {
        const d = ctx.createDelay(0.2);
        d.delayTime.value = tap.time;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = safeFreq(ctx, tap.damp);
        const fb = createGainNode(ctx, tap.fb);

        preHipass.connect(d);
        d.connect(lp);
        lp.connect(fb);
        fb.connect(d);
        lp.connect(this.wet);
        this._internalNodes.push(d, lp, fb);
      }
      this.wet.connect(dest);
    } else {
      // Minimal mock fallback
      this.sendInput.connect(this.wet);
      this.wet.connect(dest);
    }
  }

  dispose() {
    for (const n of this._internalNodes) {
      try { n.disconnect(); } catch (_) { /* ignore */ }
    }
    this._internalNodes = [];
  }
}

// ---------------------------------------------------------------------------
// 1984 Synthwave Soundtrack Engine (Lookahead Scheduler + Leak-Free Voices)
// ---------------------------------------------------------------------------

// 8-bar progression (1 bar = 16 sixteenth-note steps, total = 128 steps):
// Bars 0..3: Am7 -> Fmaj7 -> Cmaj7 -> G6
// Bars 4..7: Am7 -> Fmaj7 -> Dm7   -> E7sus4 -> E7
const BAR_BASS_ROOTS = [33, 29, 36, 31, 33, 29, 38, 28]; // A1, F1, C2, G1, A1, F1, D2, E1

const BAR_CHORDS = [
  [57, 60, 64, 67], // Am7   (A3 C4 E4 G4)
  [53, 57, 60, 64], // Fmaj7 (F3 A3 C4 E4)
  [48, 55, 59, 64], // Cmaj7 (C3 G3 B3 E4)
  [55, 59, 62, 64], // G6    (G3 B3 D4 E4)
  [57, 60, 64, 69], // Am    (A3 C4 E4 A4)
  [53, 57, 60, 67], // Fadd9 (F3 A3 C4 G4)
  [50, 57, 60, 65], // Dm7   (D3 A3 C4 F4)
  [52, 56, 59, 64], // E7    (E3 G#3 B3 E4)
];

// 16th-note arpeggio offsets per chord (index into chord or MIDI transpositions)
const BAR_ARPS = [
  [69, 72, 76, 79, 76, 72, 69, 72, 69, 72, 76, 81, 79, 76, 72, 67], // Am
  [65, 69, 72, 76, 72, 69, 65, 69, 65, 69, 72, 79, 76, 72, 69, 64], // F
  [67, 72, 76, 79, 76, 72, 67, 72, 67, 72, 76, 83, 79, 76, 72, 67], // C
  [67, 71, 74, 79, 74, 71, 67, 71, 67, 71, 74, 81, 79, 74, 71, 67], // G
  [69, 72, 76, 81, 76, 72, 69, 76, 69, 72, 76, 84, 81, 76, 72, 69], // Am
  [65, 69, 72, 77, 72, 69, 65, 72, 65, 69, 72, 81, 79, 76, 72, 69], // F
  [62, 65, 69, 74, 72, 69, 65, 69, 62, 65, 69, 77, 76, 74, 72, 69], // Dm
  [64, 68, 71, 76, 74, 71, 68, 71, 64, 68, 71, 79, 76, 74, 71, 68], // E
];

// Nostalgic 1984 lead melody events on bars 4..7: [stepInPhrase(0..127), midiNote, durSteps]
const LEAD_MELODY = [
  [64, 81, 6], [70, 79, 2], [72, 76, 6], [78, 72, 2],
  [80, 77, 6], [86, 76, 2], [88, 72, 4], [92, 74, 4],
  [96, 76, 6], [102, 74, 2], [104, 72, 4], [108, 69, 4],
  [112, 71, 8], [120, 76, 4], [124, 79, 4],
];
const LEAD_MAP = new Map(LEAD_MELODY.map(([s, n, d]) => [s, { note: n, durSteps: d }]));

class SynthwaveMusic {
  constructor(ctx, musicDest, reverbSend = null) {
    this.ctx = ctx;
    this.dest = musicDest;
    this.reverbSend = reverbSend;
    this._noiseBuffer = null;

    this.playing = false;
    this.paused = false;

    this.bpm = 116;
    this.stepTime = 60 / this.bpm / 4; // 16th-note step (~0.1293s)
    this._lookaheadMs = 25;
    this._scheduleAheadSec = 0.14;

    this._step = 0;
    this._nextStepTime = 0;
    this._intervalId = null;

    // Track active scheduled sources so stop/pause cleans up with zero leaks
    this._activeEntries = new Set();

    // Dedicated sub-bus inside music so pause/stop can fade cleanly
    this._loopBus = createGainNode(ctx, 1.0);
    this._loopBus.connect(this.dest);
  }

  setNoiseBuffer(buf) {
    this._noiseBuffer = buf;
  }

  start() {
    if (this.playing && !this.paused) return;
    if (this.playing && this.paused) {
      this.resume();
      return;
    }

    this.playing = true;
    this.paused = false;
    this._step = 0;

    const now = this.ctx.currentTime || 0;
    paramCancel(this._loopBus.gain, now);
    paramSet(this._loopBus.gain, 0.001, now);
    paramLinear(this._loopBus.gain, 1.0, now + 0.08);

    this._nextStepTime = now + 0.04;
    this._startScheduler();
  }

  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this._clearScheduler();

    const now = this.ctx.currentTime || 0;
    paramCancel(this._loopBus.gain, now);
    paramTarget(this._loopBus.gain, 0.0, now, 0.03);
    this._stopActiveSources(now + 0.09);
  }

  resume() {
    if (!this.playing) {
      this.start();
      return;
    }
    if (!this.paused) return;

    this.paused = false;
    const now = this.ctx.currentTime || 0;
    paramCancel(this._loopBus.gain, now);
    paramSet(this._loopBus.gain, 0.001, now);
    paramLinear(this._loopBus.gain, 1.0, now + 0.06);

    // Align to next 8th/bar boundary smoothly
    this._nextStepTime = now + 0.04;
    this._startScheduler();
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this._clearScheduler();

    const now = this.ctx.currentTime || 0;
    paramCancel(this._loopBus.gain, now);
    paramSet(this._loopBus.gain, 0.0, now);
    this._stopActiveSources(now + 0.01);
    this._step = 0;
  }

  _startScheduler() {
    this._clearScheduler();
    // Schedule initial lookahead window immediately
    this._tick();
    this._intervalId = setInterval(() => this._tick(), this._lookaheadMs);
  }

  _clearScheduler() {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  _registerSource(source, stopTime, extraNodes = []) {
    const entry = { source, stopTime, extraNodes };
    this._activeEntries.add(entry);
    source.onended = () => {
      this._activeEntries.delete(entry);
      try { source.disconnect(); } catch (_) { /* ignore */ }
      for (let i = 0; i < extraNodes.length; i++) {
        try { extraNodes[i].disconnect(); } catch (_) { /* ignore */ }
      }
    };
  }

  _pruneExpired(now) {
    for (const entry of this._activeEntries) {
      if (entry.stopTime + 0.1 < now) {
        this._activeEntries.delete(entry);
        try { entry.source.disconnect(); } catch (_) { /* ignore */ }
        for (let i = 0; i < entry.extraNodes.length; i++) {
          try { entry.extraNodes[i].disconnect(); } catch (_) { /* ignore */ }
        }
      }
    }
  }

  _stopActiveSources(when) {
    for (const entry of this._activeEntries) {
      try { entry.source.stop(when); } catch (_) {
        try { entry.source.stop(); } catch (__) { /* ignore */ }
      }
    }
    if (when <= (this.ctx.currentTime || 0) + 0.02) {
      for (const entry of this._activeEntries) {
        try { entry.source.disconnect(); } catch (_) { /* ignore */ }
        for (let i = 0; i < entry.extraNodes.length; i++) {
          try { entry.extraNodes[i].disconnect(); } catch (_) { /* ignore */ }
        }
      }
      this._activeEntries.clear();
    }
  }

  _tick() {
    if (!this.playing || this.paused) return;
    const now = this.ctx.currentTime || 0;
    this._pruneExpired(now);

    // Prevent burst catch-up if browser tab was backgrounded
    if (this._nextStepTime < now - 0.06) {
      this._nextStepTime = now + 0.02;
    }

    let guard = 0;
    while (this._nextStepTime < now + this._scheduleAheadSec && guard < 16) {
      this._scheduleStep(this._step, this._nextStepTime);
      this._nextStepTime += this.stepTime;
      this._step = (this._step + 1) % 128;
      guard++;
    }
  }

  _scheduleStep(step128, time) {
    const bar = Math.floor(step128 / 16) % 8;
    const stepInBar = step128 % 16;

    // 1. Warm detuned poly-synth chord pad on bar downbeat
    if (stepInBar === 0) {
      this._playPadBar(BAR_CHORDS[bar], time, this.stepTime * 16);
    }

    // 2. Driving 1984 octave-jumping analog sawtooth bassline (every 16th note)
    const root = BAR_BASS_ROOTS[bar];
    let bassNote = stepInBar % 2 === 1 ? root + 12 : root;
    // Classic passing fifth/octave turnaround on last two 16ths of bar
    if (stepInBar === 14) bassNote = root + 7;
    if (stepInBar === 15) bassNote = root + 12;
    const bassAccent = (stepInBar % 4 === 0) ? 1.0 : (stepInBar % 2 === 1 ? 0.86 : 0.72);
    this._playBassStep(bassNote, time, bassAccent);

    // 3. Punchy pitch-enveloped 80s kick (beats 1, 2, 3, 4 + turnaround pickup)
    if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
      this._playKick(time, 1.0);
    } else if (bar % 4 === 3 && stepInBar === 14) {
      this._playKick(time, 0.72);
    }

    // 4. Classic 1984 gated-noise snare on beats 2 & 4 (+ occasional fill on bar 7)
    if (stepInBar === 4 || stepInBar === 12) {
      this._playGatedSnare(time, 1.0);
    } else if (bar === 7 && (stepInBar === 13 || stepInBar === 15)) {
      this._playGatedSnare(time, 0.58);
    }

    // 5. Crisp 16th hi-hats with offbeat open-hat shimmer
    const isOpenHat = (stepInBar === 10 && bar % 2 === 1) || (bar === 7 && stepInBar === 14);
    const hatVel = stepInBar % 4 === 2 ? 0.055 : (stepInBar % 2 === 0 ? 0.038 : 0.022);
    this._playHiHat(time, hatVel, isOpenHat);

    // 6. Shimmering 16th arpeggio
    const arpNote = BAR_ARPS[bar][stepInBar];
    const arpGain = step128 >= 64 ? 0.034 : 0.048; // tuck slightly under lead in second half
    this._playArpNote(arpNote, time, arpGain);

    // 7. Soaring 1984 melodic synth lead on bars 4..7
    const leadEvt = LEAD_MAP.get(step128);
    if (leadEvt) {
      this._playLeadNote(leadEvt.note, time, leadEvt.durSteps * this.stepTime);
    }
  }

  _playPadBar(chordNotes, time, barDur) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    paramSet(filter.frequency, safeFreq(this.ctx, 650), time);
    paramLinear(filter.frequency, safeFreq(this.ctx, 1450), time + barDur * 0.45);
    paramLinear(filter.frequency, safeFreq(this.ctx, 780), time + barDur);
    filter.Q.value = 1.2;

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, 0.052, time + 0.14);
    paramSet(env.gain, 0.048, time + barDur - 0.18);
    paramExp(env.gain, 0.0001, time + barDur + 0.08);

    filter.connect(env);
    env.connect(this._loopBus);
    if (this.reverbSend) {
      const send = createGainNode(this.ctx, 0.35);
      env.connect(send);
      send.connect(this.reverbSend);
    }

    const stopAt = time + barDur + 0.1;
    for (let i = 0; i < chordNotes.length; i++) {
      const baseHz = mtof(chordNotes[i]);
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.value = baseHz * 0.9965; // -6 cents chorus detune
      oscB.frequency.value = baseHz * 1.0035; // +6 cents chorus detune

      oscA.connect(filter);
      oscB.connect(filter);
      oscA.start(time);
      oscB.start(time);
      oscA.stop(stopAt);
      oscB.stop(stopAt);

      this._registerSource(oscA, stopAt, i === 0 ? [filter, env] : []);
      this._registerSource(oscB, stopAt, []);
    }
  }

  _playBassStep(note, time, accent = 1.0) {
    const dur = this.stepTime * 0.88;
    const hz = mtof(note);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    paramSet(osc.frequency, hz, time);

    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    paramSet(sub.frequency, hz, time);
    const subGain = createGainNode(this.ctx, 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 4.2;
    paramSet(filter.frequency, safeFreq(this.ctx, 1300 * accent), time);
    paramExp(filter.frequency, safeFreq(this.ctx, 210), time + dur);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, 0.145 * accent, time + 0.006);
    paramExp(env.gain, 0.0001, time + dur);

    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(this._loopBus);

    const stopAt = time + dur + 0.015;
    osc.start(time);
    sub.start(time);
    osc.stop(stopAt);
    sub.stop(stopAt);

    this._registerSource(osc, stopAt, [subGain, filter, env]);
    this._registerSource(sub, stopAt, []);
  }

  _playKick(time, velocity = 1.0) {
    // Sub punch body
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    paramSet(osc.frequency, 165, time);
    paramExp(osc.frequency, 44, time + 0.095);
    paramExp(osc.frequency, 34, time + 0.24);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, 0.26 * velocity, time + 0.003);
    paramExp(env.gain, 0.0001, time + 0.26);

    // Beater click transient
    const click = this.ctx.createOscillator();
    click.type = 'triangle';
    paramSet(click.frequency, 950, time);
    paramExp(click.frequency, 120, time + 0.018);
    const clickEnv = createGainNode(this.ctx, 0);
    paramSet(clickEnv.gain, 0.08 * velocity, time);
    paramExp(clickEnv.gain, 0.0001, time + 0.02);

    osc.connect(env);
    env.connect(this._loopBus);
    click.connect(clickEnv);
    clickEnv.connect(this._loopBus);

    osc.start(time);
    osc.stop(time + 0.28);
    click.start(time);
    click.stop(time + 0.025);

    this._registerSource(osc, time + 0.28, [env]);
    this._registerSource(click, time + 0.025, [clickEnv]);
  }

  _playGatedSnare(time, velocity = 1.0) {
    // Classic 80s drum-machine tonal body (LinnDrum / Simmons style)
    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    paramSet(body.frequency, 225, time);
    paramExp(body.frequency, 118, time + 0.075);

    const bodyEnv = createGainNode(this.ctx, 0);
    paramSet(bodyEnv.gain, 0.0001, time);
    paramLinear(bodyEnv.gain, 0.13 * velocity, time + 0.002);
    paramExp(bodyEnv.gain, 0.0001, time + 0.11);

    body.connect(bodyEnv);
    bodyEnv.connect(this._loopBus);
    body.start(time);
    body.stop(time + 0.13);
    this._registerSource(body, time + 0.13, [bodyEnv]);

    // Gated-reverb white noise burst (holds lush plateau, then gates shut!)
    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = safeFreq(this.ctx, 2600);
      bp.Q.value = 0.65;

      const gateEnv = createGainNode(this.ctx, 0);
      paramSet(gateEnv.gain, 0.0001, time);
      paramLinear(gateEnv.gain, 0.125 * velocity, time + 0.003);
      paramSet(gateEnv.gain, 0.095 * velocity, time + 0.105); // 80s gated sustain plateau
      paramExp(gateEnv.gain, 0.0001, time + 0.185);           // sharp gate cutoff

      noise.connect(bp);
      bp.connect(gateEnv);
      gateEnv.connect(this._loopBus);
      if (this.reverbSend) {
        const send = createGainNode(this.ctx, 0.45);
        gateEnv.connect(send);
        send.connect(this.reverbSend);
      }

      noise.start(time);
      noise.stop(time + 0.2);
      this._registerSource(noise, time + 0.2, [bp, gateEnv]);
    }
  }

  _playHiHat(time, vol, isOpen = false) {
    if (!this._noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = safeFreq(this.ctx, isOpen ? 6800 : 8200);

    const dur = isOpen ? 0.14 : 0.042;
    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, vol * (isOpen ? 1.25 : 1.0), time + 0.0015);
    paramExp(env.gain, 0.0001, time + dur);

    noise.connect(hp);
    hp.connect(env);
    env.connect(this._loopBus);

    noise.start(time);
    noise.stop(time + dur + 0.015);
    this._registerSource(noise, time + dur + 0.015, [hp, env]);
  }

  _playArpNote(note, time, peakGain = 0.045) {
    const dur = this.stepTime * 0.72;
    const hz = mtof(note);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    paramSet(osc.frequency, hz, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.8;
    paramSet(lp.frequency, safeFreq(this.ctx, 3600), time);
    paramExp(lp.frequency, safeFreq(this.ctx, 900), time + dur);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, peakGain, time + 0.005);
    paramExp(env.gain, 0.0001, time + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this._loopBus);
    if (this.reverbSend) {
      const send = createGainNode(this.ctx, 0.3);
      env.connect(send);
      send.connect(this.reverbSend);
    }

    const stopAt = time + dur + 0.015;
    osc.start(time);
    osc.stop(stopAt);
    this._registerSource(osc, stopAt, [lp, env]);
  }

  _playLeadNote(note, time, dur) {
    const hz = mtof(note);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    paramSet(osc1.frequency, hz * 0.998, time);
    paramSet(osc2.frequency, hz * 1.002, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.2;
    paramSet(lp.frequency, safeFreq(this.ctx, 2200), time);
    paramLinear(lp.frequency, safeFreq(this.ctx, 4200), time + Math.min(0.08, dur * 0.3));
    paramExp(lp.frequency, safeFreq(this.ctx, 1400), time + dur);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, time);
    paramLinear(env.gain, 0.058, time + 0.015);
    paramSet(env.gain, 0.048, time + Math.max(0.02, dur - 0.06));
    paramExp(env.gain, 0.0001, time + dur + 0.04);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(this._loopBus);
    if (this.reverbSend) {
      const send = createGainNode(this.ctx, 0.55);
      env.connect(send);
      send.connect(this.reverbSend);
    }

    const stopAt = time + dur + 0.06;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    this._registerSource(osc1, stopAt, [lp, env]);
    this._registerSource(osc2, stopAt, []);
  }
}

// ---------------------------------------------------------------------------
// AudioManager — Main Public API
// ---------------------------------------------------------------------------

export class AudioManager {
  constructor() {
    this.ctx = null;
    this._compressor = null;
    this._masterGain = null;
    this._sfxGain = null;
    this._musicGain = null;
    this._reverb = null;
    this._noiseBuffer = null;
    this._satCurve = null;
    this._music = null;

    this._masterVolume = 0.82;
    this._sfxVolume = 0.82;
    this._musicVolume = 0.48;
    this._muted = false;
    this._initialized = false;
    this._musicRequested = false;

    // Active continuous roll state
    this._rollState = null;

    // Cooldown map to prevent overlapping physics micro-bounces / per-frame spam
    this._lastSfxTimes = new Map();

    // Auto-unlock listeners for browser autoplay policy
    this._unlockHandler = null;
    this._bindAutoUnlock();
  }

  // ---- Getters & Properties ----

  get isInitialized() { return this._initialized; }
  get isMuted() { return this._muted; }
  set isMuted(val) { this.setMuted(Boolean(val)); }
  get muted() { return this._muted; }
  set muted(val) { this.setMuted(Boolean(val)); }

  get masterVolume() { return this._masterVolume; }
  get sfxVolume() { return this._sfxVolume; }
  get musicVolume() { return this._musicVolume; }

  get masterGain() { return this._masterGain; }
  get sfxGain() { return this._sfxGain; }
  get musicGain() { return this._musicGain; }

  get isMusicPlaying() {
    return Boolean(this._music && this._music.playing && !this._music.paused);
  }

  // ---- Lifecycle & Browser Autoplay Unlock ----

  _bindAutoUnlock() {
    const win = typeof globalThis !== 'undefined' ? globalThis.window : undefined;
    if (!win || typeof win.addEventListener !== 'function') return;

    const events = ['pointerdown', 'keydown', 'touchstart', 'mousedown'];
    this._unlockHandler = () => {
      this.resume();
      if (this.ctx && this.ctx.state === 'running') {
        this._unbindAutoUnlock();
      }
    };
    for (const ev of events) {
      try {
        win.addEventListener(ev, this._unlockHandler, { passive: true });
      } catch (_) { /* ignore */ }
    }
  }

  _unbindAutoUnlock() {
    const win = typeof globalThis !== 'undefined' ? globalThis.window : undefined;
    if (!win || !this._unlockHandler || typeof win.removeEventListener !== 'function') return;
    const events = ['pointerdown', 'keydown', 'touchstart', 'mousedown'];
    for (const ev of events) {
      try {
        win.removeEventListener(ev, this._unlockHandler);
      } catch (_) { /* ignore */ }
    }
    this._unlockHandler = null;
  }

  /**
   * Safe, idempotent Web Audio initialization.
   * Never throws if AudioContext is unavailable or blocked by autoplay policy.
   */
  init() {
    if (this._initialized && this.ctx) {
      this._tryResumeContext();
      return true;
    }

    const AudioCtx = (typeof globalThis !== 'undefined') &&
      (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AudioCtx) return false;

    try {
      this.ctx = new AudioCtx();
    } catch (_) {
      this.ctx = null;
      return false;
    }

    // Master output gain -> destination
    const initialMaster = this._muted ? 0 : this._masterVolume;
    this._masterGain = createGainNode(this.ctx, initialMaster);
    this._masterGain.connect(this.ctx.destination);

    // Master DynamicsCompressorNode preventing clipping when music + multiple bounces fire
    if (typeof this.ctx.createDynamicsCompressor === 'function') {
      const comp = this.ctx.createDynamicsCompressor();
      if (comp.threshold) comp.threshold.value = -14;
      if (comp.knee) comp.knee.value = 16;
      if (comp.ratio) comp.ratio.value = 6;
      if (comp.attack) comp.attack.value = 0.003;
      if (comp.release) comp.release.value = 0.18;
      comp.connect(this._masterGain);
      this._compressor = comp;
    } else {
      this._compressor = this._masterGain;
    }

    // Separate SFX and Music gain buses feeding into Master Compressor
    this._sfxGain = createGainNode(this.ctx, this._sfxVolume);
    this._musicGain = createGainNode(this.ctx, this._musicVolume);
    this._musicGain.connect(this._compressor);

    // Multi-tap synth reverb on SFX + subtle send from music
    this._reverb = new SynthReverb(this.ctx, this._compressor, 0.22);
    this._sfxGain.connect(this._reverb.input);

    // Shared procedural buffers & waveshaper curve
    this._noiseBuffer = createWhiteNoiseBuffer(this.ctx);
    this._satCurve = createSaturationCurve(2.8);

    // 1984 Synthwave music engine
    this._music = new SynthwaveMusic(this.ctx, this._musicGain, this._reverb.sendInput);
    this._music.setNoiseBuffer(this._noiseBuffer);

    this._initialized = true;
    this._tryResumeContext();

    if (this._musicRequested && !this._music.playing) {
      this._music.start();
    }

    return true;
  }

  _tryResumeContext() {
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  /**
   * Safe to call repeatedly on `pointerdown` / `keydown` to unlock & resume audio.
   */
  resume() {
    if (!this._initialized) {
      const ok = this.init();
      if (!ok) return false;
    } else {
      this._tryResumeContext();
    }

    if (this._musicRequested && this._music && !this._music.playing) {
      this._music.start();
    }
    return Boolean(this.ctx);
  }

  unlock() {
    return this.resume();
  }

  _ensureReady() {
    if (!this._initialized) {
      if (!this.init()) return false;
    } else {
      this._tryResumeContext();
    }
    return Boolean(this.ctx && this._sfxGain);
  }

  /**
   * Prevents ear-splitting oscillator pile-ups when physics fires rapid micro-contacts
   * or a game state accidentally calls a one-shot on consecutive frames.
   * Note: Only throttles when `ctx.currentTime` has advanced (`now > prev`), so
   * synchronous unit tests at `t === 0` still exercise every call cleanly.
   */
  _canTrigger(key, minIntervalSec) {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime || 0;
    const prev = this._lastSfxTimes.get(key);
    if (prev !== undefined && now > prev && (now - prev) < minIntervalSec) {
      return false;
    }
    this._lastSfxTimes.set(key, now);
    return true;
  }

  destroy() {
    this._unbindAutoUnlock();
    this.stopRoll();
    if (this._music) {
      this._music.stop();
    }
    if (this._reverb) {
      this._reverb.dispose();
    }
    if (this.ctx && typeof this.ctx.close === 'function') {
      try {
        const p = this.ctx.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) { /* ignore */ }
    }
    this.ctx = null;
    this._initialized = false;
  }

  dispose() {
    this.destroy();
  }

  // ---- Mute & Volume Controls ----

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (this._masterGain && this.ctx) {
      const now = this.ctx.currentTime || 0;
      paramCancel(this._masterGain.gain, now);
      paramTarget(this._masterGain.gain, this._muted ? 0 : this._masterVolume, now, 0.015);
    }
    return this._muted;
  }

  toggleMute() {
    return this.setMuted(!this._muted);
  }

  mute() {
    return this.setMuted(true);
  }

  unmute() {
    return this.setMuted(false);
  }

  getMuted() {
    return this._muted;
  }

  setMasterVolume(v) {
    this._masterVolume = clamp(v, 0, 1);
    if (this._masterGain && this.ctx && !this._muted) {
      const now = this.ctx.currentTime || 0;
      paramCancel(this._masterGain.gain, now);
      paramTarget(this._masterGain.gain, this._masterVolume, now, 0.02);
    }
  }

  getMasterVolume() {
    return this._masterVolume;
  }

  setSFXVolume(v) {
    this._sfxVolume = clamp(v, 0, 1);
    if (this._sfxGain && this.ctx) {
      const now = this.ctx.currentTime || 0;
      paramCancel(this._sfxGain.gain, now);
      paramTarget(this._sfxGain.gain, this._sfxVolume, now, 0.02);
    }
  }

  /** Alias with camelCase `Sfx` matching HUD slider bindings */
  setSfxVolume(v) {
    this.setSFXVolume(v);
  }

  getSFXVolume() {
    return this._sfxVolume;
  }

  getSfxVolume() {
    return this._sfxVolume;
  }

  setMusicVolume(v) {
    this._musicVolume = clamp(v, 0, 1);
    if (this._musicGain && this.ctx) {
      const now = this.ctx.currentTime || 0;
      paramCancel(this._musicGain.gain, now);
      paramTarget(this._musicGain.gain, this._musicVolume, now, 0.02);
    }
  }

  getMusicVolume() {
    return this._musicVolume;
  }

  // ---- Procedural Mini-Golf SFX ----

  /**
   * `playPutt(power)` — Crisp putter transient click + pitched sub-thump +
   * airy club-swing whoosh scaled by `power` (0..1).
   */
  playPutt(power = 0.5) {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('putt', 0.04)) return;

    const t = this.ctx.currentTime;
    const p = clamp(power, 0.05, 1.0);

    // 1. Crisp metallic putter-face transient click (FM strike)
    const clickCarrier = this.ctx.createOscillator();
    const clickMod = this.ctx.createOscillator();
    const clickModGain = createGainNode(this.ctx, 900 + p * 1400);
    clickCarrier.type = 'triangle';
    clickMod.type = 'sine';
    paramSet(clickCarrier.frequency, 1650 + p * 950, t);
    paramExp(clickCarrier.frequency, 420, t + 0.024);
    paramSet(clickMod.frequency, 2850, t);

    const clickEnv = createGainNode(this.ctx, 0);
    paramSet(clickEnv.gain, 0.0001, t);
    paramLinear(clickEnv.gain, 0.22 + p * 0.26, t + 0.0015);
    paramExp(clickEnv.gain, 0.0001, t + 0.032);

    clickMod.connect(clickModGain);
    clickModGain.connect(clickCarrier.frequency);
    clickCarrier.connect(clickEnv);
    clickEnv.connect(this._sfxGain);

    clickMod.start(t);
    clickCarrier.start(t);
    clickMod.stop(t + 0.04);
    clickCarrier.stop(t + 0.04);
    autoCleanup(clickCarrier, [clickModGain, clickEnv]);

    // 2. Pitched golf-ball core sub-thump
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    paramSet(thump.frequency, 210 + p * 90, t);
    paramExp(thump.frequency, 54, t + 0.085);

    const thumpEnv = createGainNode(this.ctx, 0);
    paramSet(thumpEnv.gain, 0.0001, t);
    paramLinear(thumpEnv.gain, 0.24 + p * 0.28, t + 0.002);
    paramExp(thumpEnv.gain, 0.0001, t + 0.095 + p * 0.03);

    thump.connect(thumpEnv);
    thumpEnv.connect(this._sfxGain);
    thump.start(t);
    thump.stop(t + 0.14);
    autoCleanup(thump, [thumpEnv]);

    // 3. Airy synth whoosh scaled by power
    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      paramSet(bp.frequency, safeFreq(this.ctx, 420 + p * 400), t);
      paramExp(bp.frequency, safeFreq(this.ctx, 1300 + p * 2600), t + 0.05 + p * 0.08);

      const whooshDur = 0.07 + p * 0.11;
      const whooshEnv = createGainNode(this.ctx, 0);
      paramSet(whooshEnv.gain, 0.0001, t);
      paramLinear(whooshEnv.gain, 0.06 + p * 0.2, t + 0.012);
      paramExp(whooshEnv.gain, 0.0001, t + whooshDur);

      noise.connect(bp);
      bp.connect(whooshEnv);
      whooshEnv.connect(this._sfxGain);
      noise.start(t);
      noise.stop(t + whooshDur + 0.02);
      autoCleanup(noise, [bp, whooshEnv]);
    }
  }

  /**
   * `playBounce(intensity, surfaceType)` — Velocity-scaled synth impact:
   * - `'bumper'` / `'pinball'` / `'sphere'`: punchy arcade pinball synth boing
   * - `'sand'` / `'grass'` / `'turf'`: soft damped low-pass thud
   * - `'ice'`: crystalline high-frequency glass ping
   * - `'metal'` / `'wall'` (default): metallic neon rail FM ping
   */
  playBounce(intensity = 0.5, surfaceType = 'metal') {
    if (!this._ensureReady()) return;
    const surf = String(surfaceType || 'metal').toLowerCase();
    if (!this._canTrigger(`bounce:${surf}`, 0.024)) return;

    const s = normalizeIntensity(intensity, 0.5);
    if (s < 0.03) return;
    const t = this.ctx.currentTime;

    if (surf.includes('bumper') || surf.includes('pinball') || surf === 'sphere') {
      // Punchy 80s arcade pinball synth boing!
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const baseHz = 210 + s * 110;
      paramSet(osc.frequency, baseHz, t);
      paramExp(osc.frequency, baseHz * 2.85, t + 0.045);
      paramExp(osc.frequency, baseHz * 1.45, t + 0.18);

      const fm = this.ctx.createOscillator();
      fm.type = 'sine';
      fm.frequency.value = baseHz * 3.0;
      const fmGain = createGainNode(this.ctx, 260 * s);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 5.5;
      paramSet(lp.frequency, safeFreq(this.ctx, 3800), t);
      paramExp(lp.frequency, safeFreq(this.ctx, 650), t + 0.2);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, 0.2 + s * 0.24, t + 0.003);
      paramExp(env.gain, 0.0001, t + 0.22);

      // Sub punch underneath bumper hit
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      paramSet(sub.frequency, 150, t);
      paramExp(sub.frequency, 48, t + 0.09);
      const subEnv = createGainNode(this.ctx, 0.18 * s);
      paramExp(subEnv.gain, 0.0001, t + 0.1);

      fm.connect(fmGain);
      fmGain.connect(osc.frequency);
      osc.connect(lp);
      lp.connect(env);
      env.connect(this._sfxGain);
      sub.connect(subEnv);
      subEnv.connect(this._sfxGain);

      fm.start(t);
      osc.start(t);
      sub.start(t);
      fm.stop(t + 0.24);
      osc.stop(t + 0.24);
      sub.stop(t + 0.12);
      autoCleanup(osc, [fmGain, lp, env]);
      autoCleanup(sub, [subEnv]);
      return;
    }

    if (surf.includes('sand') || surf.includes('grass') || surf.includes('turf')) {
      // Soft damped thud + muted brush
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      paramSet(osc.frequency, 135 + s * 55, t);
      paramExp(osc.frequency, 48, t + 0.075);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, 0.12 + s * 0.16, t + 0.003);
      paramExp(env.gain, 0.0001, t + 0.09);

      osc.connect(env);
      env.connect(this._sfxGain);
      osc.start(t);
      osc.stop(t + 0.11);
      autoCleanup(osc, [env]);

      if (surf.includes('sand') && this._noiseBuffer) {
        const n = this.ctx.createBufferSource();
        n.buffer = this._noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = safeFreq(this.ctx, 900);
        const nEnv = createGainNode(this.ctx, 0.09 * s);
        paramExp(nEnv.gain, 0.0001, t + 0.08);
        n.connect(lp);
        lp.connect(nEnv);
        nEnv.connect(this._sfxGain);
        n.start(t);
        n.stop(t + 0.09);
        autoCleanup(n, [lp, nEnv]);
      }
      return;
    }

    if (surf.includes('ice')) {
      // Crystalline glassy neon ping
      const f1 = 1560 + s * 520;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      paramSet(o1.frequency, f1, t);
      paramSet(o2.frequency, f1 * 1.618, t);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, 0.1 + s * 0.16, t + 0.0015);
      paramExp(env.gain, 0.0001, t + 0.16);

      o1.connect(env);
      o2.connect(env);
      env.connect(this._sfxGain);
      o1.start(t);
      o2.start(t);
      o1.stop(t + 0.18);
      o2.stop(t + 0.18);
      autoCleanup(o1, [env]);
      return;
    }

    // Default ('metal' / 'wall' / neon rail): Metallic neon FM ping + impact click
    const carrierHz = 540 + s * 620;
    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = createGainNode(this.ctx, carrierHz * (1.2 + s * 1.4));

    carrier.type = 'sine';
    mod.type = 'triangle';
    paramSet(carrier.frequency, carrierHz * 1.18, t);
    paramExp(carrier.frequency, carrierHz * 0.72, t + 0.11);
    paramSet(mod.frequency, carrierHz * 2.41, t);
    paramExp(modGain.gain, 12, t + 0.09);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, t);
    paramLinear(env.gain, 0.11 + s * 0.22, t + 0.0015);
    paramExp(env.gain, 0.0001, t + 0.12 + s * 0.05);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this._sfxGain);

    mod.start(t);
    carrier.start(t);
    mod.stop(t + 0.19);
    carrier.stop(t + 0.19);
    autoCleanup(carrier, [modGain, env]);
  }

  /** Alias for `playBounce(intensity, surfaceType)` */
  playWallHit(intensity = 0.5, surfaceType = 'metal') {
    this.playBounce(intensity, surfaceType);
  }

  /** Convenience helper for pinball bumper impacts */
  playBumper(intensity = 0.85) {
    this.playBounce(intensity, 'bumper');
  }

  /**
   * `playBoost()` — Rising resonant filter sweep + shimmering 1984 FM chord burst
   * when crossing a neon boost pad.
   */
  playBoost() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('boost', 0.12)) return;

    const t = this.ctx.currentTime;

    // 1. Rising saturated sawtooth + resonant filter sweep
    const sweep = this.ctx.createOscillator();
    sweep.type = 'sawtooth';
    paramSet(sweep.frequency, 140, t);
    paramExp(sweep.frequency, 1320, t + 0.28);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 7.5;
    paramSet(lp.frequency, safeFreq(this.ctx, 320), t);
    paramExp(lp.frequency, safeFreq(this.ctx, 6400), t + 0.26);

    const sweepEnv = createGainNode(this.ctx, 0);
    paramSet(sweepEnv.gain, 0.0001, t);
    paramLinear(sweepEnv.gain, 0.18, t + 0.015);
    paramSet(sweepEnv.gain, 0.15, t + 0.18);
    paramExp(sweepEnv.gain, 0.0001, t + 0.36);

    if (typeof this.ctx.createWaveShaper === 'function' && this._satCurve) {
      const ws = this.ctx.createWaveShaper();
      ws.curve = this._satCurve;
      sweep.connect(ws);
      ws.connect(lp);
      autoCleanup(sweep, [ws, lp, sweepEnv]);
    } else {
      sweep.connect(lp);
      autoCleanup(sweep, [lp, sweepEnv]);
    }
    lp.connect(sweepEnv);
    sweepEnv.connect(this._sfxGain);
    sweep.start(t);
    sweep.stop(t + 0.38);

    // 2. Shimmering FM synth chord burst (Asus2 / E5 / A5 / B5 neon sparkle)
    const chordMidi = [69, 76, 81, 83];
    chordMidi.forEach((midi, idx) => {
      const start = t + 0.03 + idx * 0.022;
      const hz = mtof(midi);

      const car = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modG = createGainNode(this.ctx, hz * 1.5);
      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.value = hz;
      mod.frequency.value = hz * 2.0;
      paramExp(modG.gain, 8, start + 0.28);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, 0.085, start + 0.008);
      paramExp(env.gain, 0.0001, start + 0.32);

      mod.connect(modG);
      modG.connect(car.frequency);
      car.connect(env);
      env.connect(this._sfxGain);

      mod.start(start);
      car.start(start);
      mod.stop(start + 0.35);
      car.stop(start + 0.35);
      autoCleanup(car, [modG, env]);
    });
  }

  /**
   * `playSand(intensity)` — Subtle filtered noise scrub when entering/skidding in a sand trap.
   */
  playSand(intensity = 0.6) {
    if (!this._ensureReady() || !this._noiseBuffer) return;
    if (!this._canTrigger('sand', 0.12)) return;

    const s = normalizeIntensity(intensity, 0.6);
    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    paramSet(bp.frequency, safeFreq(this.ctx, 1250 + s * 500), t);
    paramExp(bp.frequency, safeFreq(this.ctx, 340), t + 0.22);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, t);
    paramLinear(env.gain, 0.14 + s * 0.12, t + 0.012);
    paramLinear(env.gain, 0.08 * s, t + 0.08);
    paramExp(env.gain, 0.0001, t + 0.24);

    noise.connect(bp);
    bp.connect(env);
    env.connect(this._sfxGain);
    noise.start(t);
    noise.stop(t + 0.26);
    autoCleanup(noise, [bp, env]);
  }

  /**
   * `playIce(intensity)` — Crystalline high-pass shimmer + frosty bell harmonics on ice.
   */
  playIce(intensity = 0.6) {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('ice', 0.12)) return;

    const s = normalizeIntensity(intensity, 0.6);
    const t = this.ctx.currentTime;

    // Breath of high-passed frost slide
    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.Q.value = 3.5;
      paramSet(hp.frequency, safeFreq(this.ctx, 4200), t);
      paramExp(hp.frequency, safeFreq(this.ctx, 8800), t + 0.22);

      const nEnv = createGainNode(this.ctx, 0);
      paramSet(nEnv.gain, 0.0001, t);
      paramLinear(nEnv.gain, 0.075 * s, t + 0.015);
      paramExp(nEnv.gain, 0.0001, t + 0.25);

      noise.connect(hp);
      hp.connect(nEnv);
      nEnv.connect(this._sfxGain);
      noise.start(t);
      noise.stop(t + 0.27);
      autoCleanup(noise, [hp, nEnv]);
    }

    // Crystalline upper-octave shimmer partials
    const crystalNotes = [93, 96, 100]; // A6, C7, E7
    crystalNotes.forEach((midi, i) => {
      const start = t + i * 0.028;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = mtof(midi);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, (0.055 - i * 0.01) * (0.5 + 0.5 * s), start + 0.004);
      paramExp(env.gain, 0.0001, start + 0.22);

      osc.connect(env);
      env.connect(this._sfxGain);
      osc.start(start);
      osc.stop(start + 0.24);
      autoCleanup(osc, [env]);
    });
  }

  /**
   * `playOutOfBounds()` — Retro descending laser-zap + VHS power-down sweep
   * when the ball falls off course into the neon grid void.
   */
  playOutOfBounds() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('oob', 0.2)) return;

    const t = this.ctx.currentTime;

    // Dual detuned saw/square VHS power-down + laser pitch wobble
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    paramSet(osc1.frequency, 780, t);
    paramExp(osc1.frequency, 52, t + 0.52);
    paramSet(osc2.frequency, 792, t);
    paramExp(osc2.frequency, 46, t + 0.52);

    // Vibrato LFO for arcade laser-zap modulation
    const lfo = this.ctx.createOscillator();
    const lfoGain = createGainNode(this.ctx, 45);
    lfo.type = 'sine';
    paramSet(lfo.frequency, 26, t);
    paramExp(lfo.frequency, 5, t + 0.5);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 4.0;
    paramSet(lp.frequency, safeFreq(this.ctx, 4200), t);
    paramExp(lp.frequency, safeFreq(this.ctx, 180), t + 0.52);

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, t);
    paramLinear(env.gain, 0.22, t + 0.008);
    paramSet(env.gain, 0.18, t + 0.28);
    paramExp(env.gain, 0.0001, t + 0.55);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(this._sfxGain);

    lfo.start(t);
    osc1.start(t);
    osc2.start(t);
    lfo.stop(t + 0.56);
    osc1.stop(t + 0.56);
    osc2.stop(t + 0.56);
    autoCleanup(osc1, [lfoGain, lp, env]);

    // Subtle VHS static fizz tail
    if (this._noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this._noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      paramSet(bp.frequency, safeFreq(this.ctx, 1800), t);
      paramExp(bp.frequency, safeFreq(this.ctx, 260), t + 0.45);
      const nEnv = createGainNode(this.ctx, 0.08);
      paramExp(nEnv.gain, 0.0001, t + 0.45);
      n.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(this._sfxGain);
      n.start(t);
      n.stop(t + 0.48);
      autoCleanup(n, [bp, nEnv]);
    }
  }

  /** Hazard alias -> retro descending laser-zap / power-down */
  playHazard() {
    this.playOutOfBounds();
  }

  /** Water hazard / splash: resonant synth splash + descending hazard sweep */
  playWater() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('water', 0.2)) return;

    const t = this.ctx.currentTime;

    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.8;
      paramSet(bp.frequency, safeFreq(this.ctx, 2400), t);
      paramExp(bp.frequency, safeFreq(this.ctx, 320), t + 0.36);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, 0.28, t + 0.006);
      paramExp(env.gain, 0.0001, t + 0.42);

      noise.connect(bp);
      bp.connect(env);
      env.connect(this._sfxGain);
      noise.start(t);
      noise.stop(t + 0.45);
      autoCleanup(noise, [bp, env]);
    }

    // Retro bubble/zap downward pitch drop
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    paramSet(osc.frequency, 520, t);
    paramExp(osc.frequency, 68, t + 0.38);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = safeFreq(this.ctx, 1100);
    const oEnv = createGainNode(this.ctx, 0.15);
    paramExp(oEnv.gain, 0.0001, t + 0.38);
    osc.connect(lp);
    lp.connect(oEnv);
    oEnv.connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);
    autoCleanup(osc, [lp, oEnv]);
  }

  /** Backward-compatible alias for `playWater()` */
  playSplash() {
    this.playWater();
  }

  /**
   * `playLipOut()` — Tense metallic cup-rim rattle when the ball skims the cup too fast.
   */
  playLipOut() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('lipOut', 0.16)) return;

    const t = this.ctx.currentTime;
    const rattleOffsets = [0, 0.046, 0.084, 0.114];

    rattleOffsets.forEach((offset, i) => {
      const start = t + offset;
      const decay = 0.055 - i * 0.007;
      const gainPeak = 0.17 * Math.pow(0.76, i);

      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.value = 920 + i * 65;
      o2.frequency.value = 1480 + i * 95;

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, gainPeak, start + 0.0015);
      paramExp(env.gain, 0.0001, start + decay);

      o1.connect(env);
      o2.connect(env);
      env.connect(this._sfxGain);
      o1.start(start);
      o2.start(start);
      o1.stop(start + decay + 0.01);
      o2.stop(start + decay + 0.01);
      autoCleanup(o1, [env]);
    });

    // Subtle "almost!" downward synth sigh
    const sigh = this.ctx.createOscillator();
    sigh.type = 'triangle';
    paramSet(sigh.frequency, 440, t + 0.08);
    paramExp(sigh.frequency, 293.66, t + 0.34);
    const sighEnv = createGainNode(this.ctx, 0);
    paramSet(sighEnv.gain, 0.0001, t + 0.08);
    paramLinear(sighEnv.gain, 0.09, t + 0.1);
    paramExp(sighEnv.gain, 0.0001, t + 0.36);
    sigh.connect(sighEnv);
    sighEnv.connect(this._sfxGain);
    sigh.start(t + 0.08);
    sigh.stop(t + 0.38);
    autoCleanup(sigh, [sighEnv]);
  }

  /**
   * `playHoleSink(strokes, par)` — Satisfying hollow cup drop pop + ball rattle
   * followed by bright 80s synth chime, with celebratory arpeggio flourish on
   * Birdie (`strokes < par`), Eagle (`strokes <= par - 2`), or Hole-in-One (`strokes === 1`)!
   */
  playHoleSink(strokes = 2, par = 3) {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('holeSink', 0.35)) return;

    const t = this.ctx.currentTime;
    const s = Number.isFinite(strokes) && strokes > 0 ? strokes : par;
    const p = Number.isFinite(par) && par > 0 ? par : 3;
    const diff = s - p;
    const isAce = s === 1;
    const isEagle = !isAce && diff <= -2;
    const isBirdie = !isAce && diff === -1;

    // 1. Hollow cup drop pop (resonant upward pop + cup rattle)
    const pop = this.ctx.createOscillator();
    pop.type = 'sine';
    paramSet(pop.frequency, 155, t);
    paramExp(pop.frequency, 430, t + 0.055);
    paramExp(pop.frequency, 245, t + 0.11);

    const popEnv = createGainNode(this.ctx, 0);
    paramSet(popEnv.gain, 0.0001, t);
    paramLinear(popEnv.gain, 0.28, t + 0.004);
    paramExp(popEnv.gain, 0.0001, t + 0.13);

    pop.connect(popEnv);
    popEnv.connect(this._sfxGain);
    pop.start(t);
    pop.stop(t + 0.15);
    autoCleanup(pop, [popEnv]);

    // Secondary plastic-cup clunk at +48ms
    const clunk = this.ctx.createOscillator();
    clunk.type = 'triangle';
    paramSet(clunk.frequency, 690, t + 0.048);
    paramExp(clunk.frequency, 330, t + 0.095);
    const clunkEnv = createGainNode(this.ctx, 0);
    paramSet(clunkEnv.gain, 0.0001, t + 0.048);
    paramLinear(clunkEnv.gain, 0.16, t + 0.051);
    paramExp(clunkEnv.gain, 0.0001, t + 0.11);
    clunk.connect(clunkEnv);
    clunkEnv.connect(this._sfxGain);
    clunk.start(t + 0.048);
    clunk.stop(t + 0.12);
    autoCleanup(clunk, [clunkEnv]);

    // 2. Select celebratory 80s synth chime / arpeggio flourish by score
    let arpNotes;
    let stepSpacing = 0.065;
    if (isAce) {
      // Hole-in-One: dazzling 9-note dual-octave synthwave jackpot flourish!
      arpNotes = [72, 76, 79, 83, 84, 88, 91, 95, 96]; // Cmaj7 -> C7
      stepSpacing = 0.055;
    } else if (isEagle) {
      // Eagle: radiant 7-note soaring neon arpeggio!
      arpNotes = [69, 73, 76, 81, 85, 88, 93]; // A major bright lift
      stepSpacing = 0.058;
    } else if (isBirdie) {
      // Birdie: uplifting 5-note bright 80s chime + sparkle!
      arpNotes = [72, 76, 79, 84, 88]; // C5 E5 G5 C6 E6
      stepSpacing = 0.065;
    } else if (diff === 0) {
      // Par: crisp 3-note neon bell triad
      arpNotes = [72, 76, 79, 84];
      stepSpacing = 0.075;
    } else {
      // Over par: clean, warm 2-note resolution chime
      arpNotes = [67, 72];
      stepSpacing = 0.09;
    }

    arpNotes.forEach((midi, idx) => {
      const start = t + 0.11 + idx * stepSpacing;
      const isLast = idx === arpNotes.length - 1;
      const noteDur = isLast ? (isAce ? 0.65 : 0.42) : 0.22;
      const hz = mtof(midi);

      // FM 80s DX7 electric chime voice
      const car = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modG = createGainNode(this.ctx, hz * 1.35);
      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.value = hz;
      mod.frequency.value = hz * 2.0;
      paramExp(modG.gain, 4, start + noteDur * 0.7);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, isLast ? 0.16 : 0.125, start + 0.005);
      paramExp(env.gain, 0.0001, start + noteDur);

      mod.connect(modG);
      modG.connect(car.frequency);
      car.connect(env);
      env.connect(this._sfxGain);

      mod.start(start);
      car.start(start);
      mod.stop(start + noteDur + 0.02);
      car.stop(start + noteDur + 0.02);
      autoCleanup(car, [modG, env]);
    });

    // Extra warm poly-chord pad bloom on Ace / Eagle / Birdie
    if (isAce || isEagle || isBirdie) {
      const chord = isEagle ? [69, 73, 76, 81] : [60, 64, 67, 72];
      const padStart = t + 0.14;
      const padDur = isAce ? 0.85 : 0.55;
      chord.forEach((midi) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = mtof(midi);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = safeFreq(this.ctx, 2100);
        const env = createGainNode(this.ctx, 0);
        paramSet(env.gain, 0.0001, padStart);
        paramLinear(env.gain, 0.045, padStart + 0.04);
        paramExp(env.gain, 0.0001, padStart + padDur);
        osc.connect(lp);
        lp.connect(env);
        env.connect(this._sfxGain);
        osc.start(padStart);
        osc.stop(padStart + padDur + 0.02);
        autoCleanup(osc, [lp, env]);
      });
    }
  }

  /** Aliases for `playHoleSink` */
  playHoleIn(strokes = 2, par = 3) {
    this.playHoleSink(strokes, par);
  }

  playHoleComplete(strokes = 2, par = 3) {
    this.playHoleSink(strokes, par);
  }

  /**
   * `playTurnSwitch(playerIndex)` — Distinct 2-note neon motif:
   * - Player 1 (`0`, Neon Pink): warm chorus analog synth brass fifth (`A4 -> E5`)
   * - Player 2 (`1`, Cyan Wave): bright crystalline DX7 FM bell fifth (`C5 -> G5`)
   */
  playTurnSwitch(playerIndex = 0) {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('turnSwitch', 0.08)) return;

    const t = this.ctx.currentTime;
    const isP2 = Number(playerIndex) === 1;

    if (!isP2) {
      // Player 1 (Neon Pink): Warm detuned analog saw 2-note motif (A4 -> E5)
      const notes = [69, 76];
      notes.forEach((midi, i) => {
        const start = t + i * 0.095;
        const dur = i === 1 ? 0.24 : 0.11;
        const hz = mtof(midi);

        const o1 = this.ctx.createOscillator();
        const o2 = this.ctx.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'sawtooth';
        o1.frequency.value = hz * 0.996;
        o2.frequency.value = hz * 1.004;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 2.5;
        paramSet(lp.frequency, safeFreq(this.ctx, 700), start);
        paramExp(lp.frequency, safeFreq(this.ctx, 2800), start + 0.04);
        paramExp(lp.frequency, safeFreq(this.ctx, 900), start + dur);

        const env = createGainNode(this.ctx, 0);
        paramSet(env.gain, 0.0001, start);
        paramLinear(env.gain, 0.09, start + 0.008);
        paramExp(env.gain, 0.0001, start + dur);

        o1.connect(lp);
        o2.connect(lp);
        lp.connect(env);
        env.connect(this._sfxGain);

        o1.start(start);
        o2.start(start);
        o1.stop(start + dur + 0.02);
        o2.stop(start + dur + 0.02);
        autoCleanup(o1, [lp, env]);
      });
    } else {
      // Player 2 (Cyan Wave): Bright crystalline FM bell 2-note motif (C5 -> G5)
      const notes = [72, 79];
      notes.forEach((midi, i) => {
        const start = t + i * 0.095;
        const dur = i === 1 ? 0.26 : 0.11;
        const hz = mtof(midi);

        const car = this.ctx.createOscillator();
        const mod = this.ctx.createOscillator();
        const modG = createGainNode(this.ctx, hz * 2.1);
        car.type = 'sine';
        mod.type = 'sine';
        car.frequency.value = hz;
        mod.frequency.value = hz * 3.0;
        paramExp(modG.gain, 10, start + dur * 0.8);

        const env = createGainNode(this.ctx, 0);
        paramSet(env.gain, 0.0001, start);
        paramLinear(env.gain, 0.12, start + 0.004);
        paramExp(env.gain, 0.0001, start + dur);

        mod.connect(modG);
        modG.connect(car.frequency);
        car.connect(env);
        env.connect(this._sfxGain);

        mod.start(start);
        car.start(start);
        mod.stop(start + dur + 0.02);
        car.stop(start + dur + 0.02);
        autoCleanup(car, [modG, env]);
      });
    }
  }

  /**
   * Continuous rolling ball sound (`playRoll(speed, surfaceType)` -> `{ update, stop }`).
   */
  playRoll(speed = 0.5, surfaceType = 'grass') {
    if (!this._ensureReady() || !this._noiseBuffer) {
      return { update() {}, stop() {} };
    }
    this.stopRoll();

    const s = clamp(speed, 0, 1);
    const t = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this._noiseBuffer;
    noise.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = safeFreq(this.ctx, 320 + s * 1100);
    bp.Q.value = 1.6;

    const env = createGainNode(this.ctx, 0);
    paramTarget(env.gain, 0.02 + s * 0.06, t, 0.04);

    noise.connect(bp);
    bp.connect(env);
    env.connect(this._sfxGain);
    noise.start(t);

    const state = {
      noise,
      bp,
      env,
      stopped: false,
      update: (newSpeed = 0.5, newSurf = surfaceType) => {
        if (state.stopped || !this.ctx) return;
        const ns = clamp(newSpeed, 0, 1);
        const now = this.ctx.currentTime;
        const surfStr = String(newSurf || 'grass').toLowerCase();
        const baseFreq = surfStr.includes('ice') ? 1600 : (surfStr.includes('sand') ? 450 : 320);
        paramTarget(bp.frequency, safeFreq(this.ctx, baseFreq + ns * 1200), now, 0.03);
        paramTarget(env.gain, ns < 0.02 ? 0 : (0.018 + ns * 0.065), now, 0.03);
      },
      stop: () => {
        if (state.stopped) return;
        state.stopped = true;
        if (this.ctx) {
          const now = this.ctx.currentTime;
          paramTarget(env.gain, 0, now, 0.025);
          try { noise.stop(now + 0.12); } catch (_) {
            try { noise.stop(); } catch (__) { /* ignore */ }
          }
        }
        autoCleanup(noise, [bp, env]);
        if (this._rollState === state) this._rollState = null;
      },
    };

    this._rollState = state;
    return { update: state.update, stop: state.stop };
  }

  stopRoll() {
    if (this._rollState) {
      this._rollState.stop();
      this._rollState = null;
    }
  }

  // ---- UI & Game State Fanfare SFX ----

  /**
   * `playUIClick()` — Crisp 1984 arcade neon button confirm blip.
   */
  playUIClick() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('uiClick', 0.025)) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    paramSet(osc.frequency, 587.33, t);        // D5
    paramSet(osc.frequency, 880.0, t + 0.028); // A5

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, t);
    paramLinear(env.gain, 0.14, t + 0.002);
    paramExp(env.gain, 0.0001, t + 0.075);

    osc.connect(env);
    env.connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + 0.085);
    autoCleanup(osc, [env]);
  }

  playMenuSelect() {
    this.playUIClick();
  }

  /**
   * `playUIHover()` — Sleek, subtle high-tech neon hover tick.
   */
  playUIHover() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('uiHover', 0.02)) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    paramSet(osc.frequency, 1318.5, t); // E6

    const env = createGainNode(this.ctx, 0);
    paramSet(env.gain, 0.0001, t);
    paramLinear(env.gain, 0.065, t + 0.0015);
    paramExp(env.gain, 0.0001, t + 0.032);

    osc.connect(env);
    env.connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + 0.04);
    autoCleanup(osc, [env]);
  }

  /**
   * `playTransition()` — Lush synthwave filter-swept whoosh + octave swell between holes.
   */
  playTransition() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('transition', 0.15)) return;

    const t = this.ctx.currentTime;

    if (this._noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this._noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.4;
      paramSet(bp.frequency, safeFreq(this.ctx, 220), t);
      paramExp(bp.frequency, safeFreq(this.ctx, 3800), t + 0.28);
      paramExp(bp.frequency, safeFreq(this.ctx, 260), t + 0.62);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, 0.17, t + 0.12);
      paramSet(env.gain, 0.15, t + 0.34);
      paramExp(env.gain, 0.0001, t + 0.65);

      noise.connect(bp);
      bp.connect(env);
      env.connect(this._sfxGain);
      noise.start(t);
      noise.stop(t + 0.68);
      autoCleanup(noise, [bp, env]);
    }

    // Subtle synthwave fifth swell (A3 + E4 -> A4)
    const tones = [57, 64, 69];
    tones.forEach((midi, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = mtof(midi);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      paramSet(lp.frequency, safeFreq(this.ctx, 400), t);
      paramExp(lp.frequency, safeFreq(this.ctx, 2200), t + 0.3);
      paramExp(lp.frequency, safeFreq(this.ctx, 500), t + 0.62);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t + i * 0.03);
      paramLinear(env.gain, 0.045, t + 0.18);
      paramExp(env.gain, 0.0001, t + 0.64);

      osc.connect(lp);
      lp.connect(env);
      env.connect(this._sfxGain);
      osc.start(t + i * 0.03);
      osc.stop(t + 0.66);
      autoCleanup(osc, [lp, env]);
    });
  }

  playCourseStart() {
    this.playTransition();
  }

  /**
   * `playCountdown(n)` — Arcade countdown beep (`n === 0` triggers GO! chord).
   */
  playCountdown(n = 3) {
    if (!this._ensureReady()) return;
    const t = this.ctx.currentTime;
    const isGo = n === 0;

    const notes = isGo ? [69, 76, 81] : [69];
    const dur = isGo ? 0.26 : 0.11;

    notes.forEach((midi) => {
      const osc = this.ctx.createOscillator();
      osc.type = isGo ? 'sawtooth' : 'square';
      osc.frequency.value = mtof(midi);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = safeFreq(this.ctx, isGo ? 3600 : 1800);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, t);
      paramLinear(env.gain, isGo ? 0.09 : 0.11, t + 0.004);
      paramExp(env.gain, 0.0001, t + dur);

      osc.connect(lp);
      lp.connect(env);
      env.connect(this._sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      autoCleanup(osc, [lp, env]);
    });
  }

  /**
   * `playVictory()` — Triumphant 1984 Arcade Championship Fanfare!
   * Brassy detuned poly-synth anthem + sparkling FM bell arpeggios + synth tom fill.
   */
  playVictory() {
    if (!this._ensureReady()) return;
    if (!this._canTrigger('victory', 1.2)) return;

    const t = this.ctx.currentTime;

    // 1. Classic 80s synth-tom intro roll (3 descending arcade electronic toms)
    const tomPitches = [260, 205, 160];
    tomPitches.forEach((hz, i) => {
      const start = t + i * 0.075;
      const tom = this.ctx.createOscillator();
      tom.type = 'sine';
      paramSet(tom.frequency, hz, start);
      paramExp(tom.frequency, hz * 0.42, start + 0.09);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, 0.2, start + 0.003);
      paramExp(env.gain, 0.0001, start + 0.11);

      tom.connect(env);
      env.connect(this._sfxGain);
      tom.start(start);
      tom.stop(start + 0.12);
      autoCleanup(tom, [env]);
    });

    // 2. Heroic 1984 Synth-Brass Fanfare Chords: Fmaj -> Gmaj -> Am -> Cmaj9 (Champion!)
    const fanfare = [
      { offset: 0.24, dur: 0.30, notes: [53, 60, 65, 69, 72] }, // F major
      { offset: 0.56, dur: 0.30, notes: [55, 62, 67, 71, 74] }, // G major
      { offset: 0.88, dur: 0.32, notes: [57, 64, 69, 72, 76] }, // A minor
      { offset: 1.22, dur: 1.15, notes: [60, 67, 72, 76, 79, 84] }, // Grand C major climax!
    ];

    fanfare.forEach(({ offset, dur, notes }, ci) => {
      const start = t + offset;
      const isFinal = ci === fanfare.length - 1;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 2.0;
      paramSet(lp.frequency, safeFreq(this.ctx, 700), start);
      paramExp(lp.frequency, safeFreq(this.ctx, isFinal ? 4500 : 3200), start + 0.07);
      paramExp(lp.frequency, safeFreq(this.ctx, 1300), start + dur);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, isFinal ? 0.068 : 0.058, start + 0.018);
      paramSet(env.gain, isFinal ? 0.055 : 0.045, start + dur * 0.65);
      paramExp(env.gain, 0.0001, start + dur);

      lp.connect(env);
      env.connect(this._sfxGain);

      notes.forEach((midi, ni) => {
        const hz = mtof(midi);
        const o1 = this.ctx.createOscillator();
        const o2 = this.ctx.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'sawtooth';
        o1.frequency.value = hz * 0.996;
        o2.frequency.value = hz * 1.004;

        o1.connect(lp);
        o2.connect(lp);
        o1.start(start);
        o2.start(start);
        o1.stop(start + dur + 0.04);
        o2.stop(start + dur + 0.04);
        if (ni === 0) autoCleanup(o1, [lp, env]);
      });
    });

    // 3. Sparkling high arcade trophy arpeggio over the final chord
    const sparkle = [84, 88, 91, 96, 91, 96, 100];
    sparkle.forEach((midi, i) => {
      const start = t + 1.26 + i * 0.085;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = mtof(midi);

      const env = createGainNode(this.ctx, 0);
      paramSet(env.gain, 0.0001, start);
      paramLinear(env.gain, 0.095, start + 0.005);
      paramExp(env.gain, 0.0001, start + (i === sparkle.length - 1 ? 0.48 : 0.18));

      osc.connect(env);
      env.connect(this._sfxGain);
      osc.start(start);
      osc.stop(start + 0.52);
      autoCleanup(osc, [env]);
    });
  }

  /**
   * Universal named SFX dispatcher (preserves `audio.playSfx('putt', ...)` calls).
   */
  playSfx(name, ...args) {
    const key = String(name || '').trim();
    switch (key) {
      case 'putt':
        return this.playPutt(...args);
      case 'bounce':
      case 'wall':
      case 'wallHit':
        return this.playBounce(...args);
      case 'bumper':
        return this.playBumper(...args);
      case 'boost':
        return this.playBoost(...args);
      case 'sand':
        return this.playSand(...args);
      case 'ice':
        return this.playIce(...args);
      case 'outOfBounds':
      case 'oob':
        return this.playOutOfBounds(...args);
      case 'hazard':
        return this.playHazard(...args);
      case 'water':
      case 'splash':
        return this.playWater(...args);
      case 'lipOut':
        return this.playLipOut(...args);
      case 'holeSink':
      case 'holeIn':
      case 'holeComplete':
        return this.playHoleSink(...args);
      case 'turnSwitch':
      case 'turn':
        return this.playTurnSwitch(...args);
      case 'uiClick':
      case 'click':
      case 'menuSelect':
        return this.playUIClick(...args);
      case 'uiHover':
      case 'hover':
        return this.playUIHover(...args);
      case 'transition':
      case 'courseStart':
        return this.playTransition(...args);
      case 'countdown':
        return this.playCountdown(...args);
      case 'victory':
      case 'win':
        return this.playVictory(...args);
      default:
        return undefined;
    }
  }

  // ---- 1984 Synthwave Music Controls ----

  startMusic() {
    this._musicRequested = true;
    if (!this._ensureReady() || !this._music) return;
    this._music.start();
  }

  /** Alias matching `audio.playMusic('synthwave')` in early game drafts */
  playMusic(_trackName = 'synthwave') {
    this.startMusic();
  }

  stopMusic() {
    this._musicRequested = false;
    if (!this._music) return;
    this._music.stop();
  }

  pauseMusic() {
    if (!this._music) return;
    this._music.pause();
  }

  resumeMusic() {
    this._musicRequested = true;
    if (!this._ensureReady() || !this._music) return;
    this._music.resume();
  }

  toggleMusic() {
    if (!this._music || !this._music.playing) {
      this.startMusic();
      return true;
    }
    if (this._music.paused) {
      this.resumeMusic();
      return true;
    }
    this.pauseMusic();
    return false;
  }
}

export default AudioManager;
