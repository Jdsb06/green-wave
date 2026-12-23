// Every sound is made here, from oscillators. Nothing plays before the first tap.
export class Sound {
  constructor(muted) {
    this.muted = muted;
  }

  wake() {
    if (this.audio) return void this.audio.resume();
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    this.audio = new Audio();
    this.out = this.audio.createGain();
    this.out.gain.value = this.muted ? 0 : 0.5;
    this.out.connect(this.audio.destination);
    this.siren = this.audio.createOscillator();
    this.siren.type = 'triangle';
    this.siren.frequency.value = 700;
    const wail = this.audio.createOscillator(), depth = this.audio.createGain();
    wail.frequency.value = 1.1;
    depth.gain.value = 190;
    wail.connect(depth).connect(this.siren.frequency);
    this.sirenGain = this.audio.createGain();
    this.sirenGain.gain.value = 0;
    this.siren.connect(this.sirenGain).connect(this.out);
    this.siren.start();
    wail.start();
  }

  mute(muted) {
    this.muted = muted;
    if (this.out) this.out.gain.setTargetAtTime(muted ? 0 : 0.5, this.audio.currentTime, 0.02);
  }

  /** Louder the closer the nearest police car is. */
  danger(distance) {
    if (!this.audio) return;
    const level = distance < 420 ? 0.13 * (1 - distance / 420) ** 1.5 : 0;
    this.sirenGain.gain.setTargetAtTime(level, this.audio.currentTime, 0.12);
  }

  #note(freq, at, length, { type = 'triangle', level = 0.25, to = freq } = {}) {
    if (!this.audio) return;
    const t = this.audio.currentTime + at;
    const osc = this.audio.createOscillator(), gain = this.audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(this.out);
    osc.start(t);
    osc.stop(t + length);
  }

  play({ type }) {
    if (type === 'flip') { this.#note(220, 0, 0.05, { type: 'square', level: 0.12, to: 90 }); this.#note(1500, 0.02, 0.03, { level: 0.08 }); }
    if (type === 'warning') { this.#note(880, 0, 0.14); this.#note(660, 0.18, 0.2); }
    if (type === 'drop') [523, 659, 784].forEach((f, i) => this.#note(f, i * 0.07, 0.22));
    if (type === 'won') [523, 659, 784, 1047, 1319].forEach((f, i) => this.#note(f, i * 0.1, 0.45));
    if (type === 'caught') { this.#note(300, 0, 0.7, { type: 'sawtooth', level: 0.18, to: 60 }); this.#note(90, 0, 0.35, { type: 'square', to: 40 }); }
    if (type === 'empty') [392, 330, 262].forEach((f, i) => this.#note(f, i * 0.2, 0.35));
  }
}
