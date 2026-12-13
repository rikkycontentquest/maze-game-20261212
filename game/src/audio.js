// WebAudio SFX, all synthesized: no asset files, no network, deterministic-ish
// blips. One AudioContext, resumed on first user gesture.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return null; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  blip(freq, dur, type = 'square', vol = 0.5, slide = 0) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') return; // pre-gesture: stay silent
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  step() { this.blip(180, 0.05, 'triangle', 0.25, -40); }
  pickup() { this.blip(520, 0.08, 'square', 0.4, 260); this.blip(780, 0.12, 'square', 0.3, 200); }
  win() {
    [392, 523, 659, 784].forEach((f, i) => setTimeout(() => this.blip(f, 0.18, 'square', 0.4), i * 110));
  }
  lose() {
    [330, 262, 196, 131].forEach((f, i) => setTimeout(() => this.blip(f, 0.22, 'sawtooth', 0.35), i * 130));
  }
  levelUp() { this.blip(660, 0.1, 'square', 0.35, 220); }
}
