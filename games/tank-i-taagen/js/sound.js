// Lydeffekter lavet direkte i browseren (ingen lydfiler).
const Sound = {
  ctx: null,
  muted: false,
  eng: null,

  unlock() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },

  tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  },

  noise(dur, vol = 0.3, delay = 0, lowpass = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    g.gain.setValueAtTime(vol, t);
    let node = src;
    if (lowpass) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      node = node.connect(f);
    }
    node.connect(g).connect(this.ctx.destination);
    src.start(t);
  },

  melody(notes, step = 0.1, type = 'square', vol = 0.1) {
    notes.forEach((f, i) => { if (f) this.tone(f, step * 1.4, type, vol, null, i * step); });
  },

  // Motorlyd: én vedvarende brummen, hvor styrken følger tankens fart.
  engine(level) {
    if (!this.ctx) return;
    if (!this.eng) {
      const o = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const f = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 42;
      o2.type = 'square'; o2.frequency.value = 21;
      f.type = 'lowpass'; f.frequency.value = 260;
      g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(this.ctx.destination);
      o.start(); o2.start();
      this.eng = { o, o2, g };
    }
    const v = this.muted ? 0 : level;
    const t = this.ctx.currentTime;
    this.eng.g.gain.setTargetAtTime(0.015 + v * 0.05, t, 0.08);
    if (this.muted || level < 0) this.eng.g.gain.setTargetAtTime(0, t, 0.05);
    this.eng.o.frequency.setTargetAtTime(40 + Math.max(0, v) * 30, t, 0.1);
    this.eng.o2.frequency.setTargetAtTime(20 + Math.max(0, v) * 15, t, 0.1);
  },
  engineOff() { if (this.eng && this.ctx) this.eng.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); },

  fire() { this.noise(0.5, 0.45, 0, 900); this.tone(110, 0.35, 'sawtooth', 0.12, 40); },
  enemyFire(far) { this.noise(0.45, far ? 0.15 : 0.3, 0, 700); this.tone(90, 0.3, 'sawtooth', far ? 0.04 : 0.08, 35); },
  boom() { this.noise(0.9, 0.5, 0, 500); this.tone(70, 0.6, 'sine', 0.2, 30); },
  thud() { this.noise(0.2, 0.15, 0, 1200); },
  plop() { this.noise(0.15, 0.08, 0, 600); },
  hit() { this.tone(300, 0.15, 'square', 0.1, 120); this.noise(0.3, 0.3, 0, 1500); },
  ouch() { this.tone(220, 0.25, 'sawtooth', 0.12, 90); this.noise(0.4, 0.35, 0, 1000); },
  // »Klik-klak« når kanonen er ladt.
  loaded() { this.tone(900, 0.04, 'square', 0.06); this.tone(1300, 0.06, 'square', 0.06, null, 0.08); },
  empty() { this.tone(180, 0.06, 'square', 0.05); },
  beep() { this.tone(1500, 0.08, 'sine', 0.08); this.tone(1500, 0.08, 'sine', 0.08, null, 0.14); },
  layMine() { this.tone(400, 0.08, 'triangle', 0.1, 200); this.tone(250, 0.1, 'triangle', 0.08, null, 0.1); },
  repair() { this.melody([523, 659, 784], 0.08, 'triangle', 0.12); },
  spotted() { this.tone(880, 0.1, 'square', 0.06); this.tone(660, 0.12, 'square', 0.06, null, 0.11); },
  tick() { this.tone(1200, 0.04, 'square', 0.04); },
  start() { this.melody([392, 523, 659, 784], 0.1, 'triangle', 0.12); },
  win() { this.melody([523, 659, 784, 1047, 0, 784, 1047, 1319], 0.11, 'triangle', 0.14); },
  lose() { this.melody([392, 349, 311, 262], 0.18, 'triangle', 0.12); },
  star(i) { this.tone(660 + i * 220, 0.18, 'triangle', 0.13, 1320 + i * 220); },
  finale() { this.melody([523, 659, 784, 1047, 784, 1047, 1319, 0, 1319, 1568], 0.12, 'square', 0.08); },
};
