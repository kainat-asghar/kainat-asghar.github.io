/* Soft, synthesized sound for the site: no audio files, everything is made
   with the Web Audio API. Off until the visitor turns it on; the choice is
   remembered. Exposes window.kdSound for ui.js and main.js. */
(() => {
  const KEY = 'kd-sound';
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, out = null, noise = null;
  let enabled = false;
  let amb = null;
  let desert = 0;
  let lastTock = 0, lastTick = 0;
  const subs = new Set();

  function init() {
    if (ctx || !AC) return !!ctx;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 4;
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  const ready = () => enabled && ctx && ctx.state === 'running';

  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noiseSrc() { const s = ctx.createBufferSource(); s.buffer = noise; return s; }

  /* --- ambience: a low drone, plus wind that grows in the desert --- */
  function startAmbience() {
    if (amb || !ctx) return;
    const t = ctx.currentTime;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 200; lp.Q.value = 0.5; lp.connect(g);
    const oscs = [[55, 'sawtooth', 0.1], [55.35, 'sawtooth', 0.1], [82.4, 'sine', 0.22]].map(([f, type, v]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = v;
      o.connect(og).connect(lp); o.start(t);
      return o;
    });
    const src = noiseSrc(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 450; bp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06;
    const lg = ctx.createGain(); lg.gain.value = 260;
    lfo.connect(lg).connect(bp.frequency); lfo.start(t);
    src.connect(bp).connect(wg).connect(out); src.start(t);
    amb = { g, wg, nodes: [...oscs, src, lfo] };
    setDesert(desert, true);
  }
  function stopAmbience() {
    if (!amb) return;
    const a = amb; amb = null;
    const t = ctx.currentTime;
    a.g.gain.setTargetAtTime(0, t, 0.3);
    a.wg.gain.setTargetAtTime(0, t, 0.3);
    setTimeout(() => a.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }), 1500);
  }
  function setDesert(w, force) {
    if (!force && Math.abs(w - desert) < 0.01) return;
    desert = w;
    if (!amb) return;
    const t = ctx.currentTime;
    amb.g.gain.setTargetAtTime(0.035 + w * 0.07, t, 0.8);
    amb.wg.gain.setTargetAtTime(0.01 + w * 0.11, t, 0.8);
  }

  /* --- one-shots --- */
  // a soft wooden tock; intensity 0..1, pan -1..1
  function tock(intensity = 0.5, pan = 0, pitch = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastTock < 0.014) return;
    lastTock = t;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(820 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(330 * pitch, t + 0.07);
    const og = ctx.createGain(); env(og, t, 0.22 * intensity, 0.002, 0.09);
    o.connect(og).connect(p); o.start(t); o.stop(t + 0.12);
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400 * pitch; bp.Q.value = 1.4;
    const ng = ctx.createGain(); env(ng, t, 0.16 * intensity, 0.001, 0.035);
    n.connect(bp).connect(ng).connect(p); n.start(t, Math.random()); n.stop(t + 0.06);
  }
  function whoosh(vol = 1) {
    if (!ready() || vol < 0.02) return;
    const t = ctx.currentTime;
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(2200, t + 0.32);
    const g = ctx.createGain(); env(g, t, 0.12 * vol, 0.08, 0.3);
    n.connect(bp).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + 0.45);
  }
  function shimmer(vol = 1) {
    if (!ready() || vol < 0.02) return;
    const t = ctx.currentTime;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); env(g, t + i * 0.07, 0.05 * vol, 0.01, 0.6);
      o.connect(g).connect(out); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.7);
    });
  }
  // a tiny metallic jingle: keyring and chain links touching
  function jingle(intensity = 0.6, pan = 0) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
    for (let k = 0; k < 3; k++) {
      const t0 = t + k * (0.025 + Math.random() * 0.04);
      const base = 2300 + Math.random() * 1400;
      [1, 2.76, 5.4].forEach((m, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = base * m;
        const g = ctx.createGain(); env(g, t0, (0.035 * intensity) / (i + 1), 0.002, 0.18 + Math.random() * 0.25);
        o.connect(g).connect(p); o.start(t0); o.stop(t0 + 0.5);
      });
    }
  }
  function tick() {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - lastTick < 0.05) return;
    lastTick = t;
    const n = noiseSrc();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500;
    const g = ctx.createGain(); env(g, t, 0.05, 0.001, 0.02);
    n.connect(hp).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + 0.04);
  }
  function pop() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.08);
    const g = ctx.createGain(); env(g, t, 0.12, 0.003, 0.1);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.14);
  }

  /* --- named effects for the scenes and the page's motion graphics --- */
  function tone(t, { freq, to, type = 'sine', vol, attack = 0.003, decay = 0.12, pan = 0 }) {
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = ctx.createGain(); env(g, t, vol, attack, decay);
    o.connect(g).connect(p); o.start(t); o.stop(t + attack + decay + 0.05);
  }
  function hiss(t, { f, f2, q = 1, vol, attack = 0.002, decay = 0.05, pan = 0 }) {
    const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f, t);
    if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t + attack + decay);
    const g = ctx.createGain(); env(g, t, vol, attack, decay);
    n.connect(bp).connect(g).connect(p); n.start(t, Math.random()); n.stop(t + attack + decay + 0.05);
  }
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  const GAP = { shot: 0.08, pop: 0.05, tap: 0.05, slide: 0.05, land: 0.035, note: 0.05, deny: 0.09, snap: 0.03, flip: 0.05,
    count: 0.045, type: 0.035, reveal: 0.2, ding: 0.3, beep: 0.3, scan: 0.5, round: 0.5, levelup: 0.5, clear: 0.5 };
  const lastPlay = {};
  function play(name, vol = 1, pan = 0, opt = {}) {
    if (!ready() || vol < 0.02) return;
    const now = ctx.currentTime;
    if (GAP[name] && now - (lastPlay[name] || 0) < GAP[name]) return;
    lastPlay[name] = now;
    const t = now + (opt.delay || 0);
    switch (name) {
      case 'shot': tone(t, { freq: 1400, to: 500, type: 'triangle', vol: 0.05 * vol, decay: 0.08, pan }); break;
      case 'pop': tone(t, { freq: 320, to: 950, vol: 0.09 * vol, decay: 0.06, pan }); hiss(t, { f: 3000, vol: 0.035 * vol, decay: 0.03, pan }); break;
      case 'levelup': [660, 880, 1320].forEach((f, i) => tone(t + i * 0.08, { freq: f, type: 'triangle', vol: 0.05 * vol, decay: 0.3, pan })); break;
      case 'tap': tone(t, { freq: 1800, to: 1200, vol: 0.05 * vol, decay: 0.03, pan }); break;
      case 'slide': hiss(t + 0.12, { f: 600, f2: 2400, q: 1.5, vol: 0.06 * vol, attack: 0.05, decay: 0.35, pan }); break;
      case 'land': tone(t, { freq: 180, to: 90, vol: 0.08 * vol, decay: 0.08, pan }); hiss(t, { f: 900, vol: 0.025 * vol, decay: 0.02, pan }); break;
      case 'clear': [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.06, { freq: f, vol: 0.045 * vol, decay: 0.4, pan })); break;
      case 'note': {
        const f = SCALE[(opt.i || 0) % SCALE.length];
        tone(t, { freq: f, type: 'triangle', vol: 0.05 * vol, attack: 0.005, decay: 0.5, pan });
        tone(t, { freq: f * 2, vol: 0.014 * vol, decay: 0.3, pan });
        break;
      }
      case 'round': tone(t, { freq: 220, to: 440, vol: 0.07 * vol, attack: 0.02, decay: 0.35, pan }); hiss(t, { f: 1200, f2: 300, vol: 0.025 * vol, attack: 0.02, decay: 0.3, pan }); break;
      case 'scan': hiss(t, { f: 400, f2: 1800, q: 3, vol: 0.04 * vol, attack: 0.3, decay: 1.4, pan }); break;
      case 'beep': tone(t, { freq: 1320, vol: 0.045 * vol, decay: 0.1, pan }); tone(t + 0.14, { freq: 1320, vol: 0.045 * vol, decay: 0.1, pan }); break;
      case 'deny': tone(t, { freq: 240, to: 120, type: 'square', vol: 0.018 * vol, decay: 0.06, pan }); hiss(t, { f: 1500, vol: 0.03 * vol, decay: 0.04, pan }); break;
      case 'snap': tone(t, { freq: 2200, to: 1600, vol: 0.04 * vol, decay: 0.025, pan }); hiss(t, { f: 4000, vol: 0.025 * vol, decay: 0.015, pan }); break;
      case 'flip': hiss(t, { f: 2500, f2: 5000, q: 0.8, vol: 0.04 * vol, attack: 0.01, decay: 0.12, pan }); break;
      case 'ding': tone(t, { freq: 1568, vol: 0.04 * vol, decay: 0.5, pan }); tone(t, { freq: 2349, vol: 0.018 * vol, decay: 0.35, pan }); break;
      case 'count': tone(t, { freq: 2600 + Math.random() * 400, vol: 0.016 * vol, decay: 0.015, pan }); break;
      case 'type': hiss(t, { f: 2800 + Math.random() * 1500, q: 2, vol: 0.032 * vol, decay: 0.018, pan }); break;
      case 'reveal': hiss(t, { f: 300, f2: 1400, q: 0.7, vol: 0.03 * vol, attack: 0.08, decay: 0.3, pan }); break;
      default: break;
    }
  }

  /* --- on / off --- */
  function set(on) {
    enabled = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
    if (on) {
      if (!init()) { enabled = false; }
      else ctx.resume().then(startAmbience);
    } else stopAmbience();
    subs.forEach((f) => f(enabled));
  }

  // a returning visitor who left sound on gets it back on their first click or key
  let stored = 'off';
  try { stored = localStorage.getItem(KEY) || 'off'; } catch { /* private mode */ }
  if (stored === 'on' && AC) {
    enabled = true;
    const wake = () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); set(true); };
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);
  }

  window.kdSound = {
    isOn: () => enabled,
    toggle: () => set(!enabled),
    set,
    onChange: (f) => { subs.add(f); },
    tock, whoosh, shimmer, jingle, tick, pop, play, setDesert,
  };
})();
