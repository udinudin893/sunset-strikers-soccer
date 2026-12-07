// Sunset Strikers — audio.js
// One job: every sound in the game, synthesised live with WebAudio. No audio files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  // Must be called from a user gesture at least once; browsers block audio before that.
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.15, vol = 0.4, at = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.2, vol = 0.4, freq = 1200, q = 0.8, at = 0, swell = false }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + at;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq;
    filt.Q.value = q;
    const g = this.ctx.createGain();
    if (swell) {
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    } else {
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    }
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  click() {
    this._tone({ freq: 660, dur: 0.06, vol: 0.25, type: 'triangle' });
  }

  kick(power = 0.5) {
    // A boot thump: low sine drop plus a short noise snap. Louder with more power.
    this._tone({ freq: 150, freqEnd: 55, dur: 0.12, vol: 0.35 + power * 0.45 });
    this._noise({ dur: 0.06, vol: 0.2 + power * 0.25, freq: 900, q: 0.6 });
  }

  pass() {
    this._tone({ freq: 220, freqEnd: 110, dur: 0.08, vol: 0.22 });
  }

  bounce() {
    this._noise({ dur: 0.05, vol: 0.12, freq: 500, q: 1 });
  }

  post() {
    // The metallic ping of a shot off the woodwork.
    this._tone({ freq: 1240, dur: 0.28, vol: 0.3, type: 'triangle' });
    this._tone({ freq: 1860, dur: 0.2, vol: 0.14, type: 'triangle' });
  }

  whistle(kind = 'short') {
    // A referee's whistle: a shrill tone with a fast tremolo.
    const blasts = kind === 'fulltime' ? [0, 0.45, 0.9] : kind === 'goal' ? [0, 0.3] : [0];
    const dur = kind === 'fulltime' ? 0.38 : 0.32;
    for (const at of blasts) {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime + at;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const trem = this.ctx.createOscillator();
      trem.frequency.value = 32;
      const tremGain = this.ctx.createGain();
      tremGain.gain.value = 0.35;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      g.gain.setValueAtTime(0.16, t0 + dur - 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      trem.connect(tremGain).connect(g.gain);
      osc.connect(g).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
      trem.start(t0);
      trem.stop(t0 + dur + 0.02);
    }
  }

  cheer(big = false) {
    // The crowd: a swell of filtered noise, bigger and longer for a goal.
    this._noise({ dur: big ? 2.4 : 1.1, vol: big ? 0.5 : 0.22, freq: 950, q: 0.4, swell: true });
    if (big) this._noise({ dur: 1.6, vol: 0.25, freq: 1600, q: 0.5, at: 0.15, swell: true });
  }

  goalHorn() {
    // A stadium horn chord under the cheer.
    for (const f of [220, 277, 330]) {
      this._tone({ freq: f, type: 'sawtooth', dur: 0.9, vol: 0.1, at: 0.05 });
    }
  }

  goal() {
    this.goalHorn();
    this.cheer(true);
    this.whistle('goal');
  }
}
