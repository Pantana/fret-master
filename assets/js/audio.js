/**
 * Fret Master — mesin synthesizer gitar.
 * Web Audio API murni, tanpa library. Tiap senar disintesis dengan
 * additive harmonic + noise "pick" + filter tubuh gitar + reverb pendek.
 */

import { midiToFreq } from './music.js';

const PARTIALS = 9;

export class GuitarAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      this.unavailable = true;
      return;
    }
    this.ctx = new Ctx();

    const master = this.ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.85;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 22;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.003;
    comp.release.value = 0.22;

    master.connect(comp);
    comp.connect(this.ctx.destination);

    const dry = this.ctx.createGain();
    dry.gain.value = 0.92;
    dry.connect(master);

    const reverb = this.ctx.createConvolver();
    reverb.buffer = this.makeImpulse(1.5, 2.6);
    const wet = this.ctx.createGain();
    wet.gain.value = 0.2;
    dry.connect(reverb);
    reverb.connect(wet);
    wet.connect(master);

    this.master = master;
    this.dry = dry;
    this.wet = wet;
    this.noiseBuffer = this.makeNoise(0.06);
  }

  makeImpulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  makeNoise(seconds) {
    const rate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = this.ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
    }
    return buffer;
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * Petik satu senar.
   * @param {number} midi nada MIDI
   * @param {number} delay detik dari sekarang
   * @param {number} velocity 0–1
   */
  pluck(midi, delay = 0, velocity = 0.9) {
    if (this.unavailable) return;
    this.resume();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay + 0.002;
    const freq = midiToFreq(midi);

    const voice = ctx.createGain();
    voice.gain.value = 1;

    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.5;
    const bright = Math.min(7000, freq * 14 + 1400);
    tone.frequency.setValueAtTime(bright, t0);
    tone.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 4.2), t0 + 0.55);

    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 190;
    body.Q.value = 1.1;
    body.gain.value = 4.5;

    voice.connect(tone);
    tone.connect(body);
    body.connect(this.dry);

    const level = ctx.createGain();
    level.gain.value = 0.2 * velocity;
    level.connect(voice);

    const isBass = midi < 52;
    for (let i = 1; i <= PARTIALS; i += 1) {
      const inharmonicity = 1 + 0.00035 * i * i;
      const partialFreq = freq * i * inharmonicity;
      if (partialFreq > 12000) break;

      const osc = ctx.createOscillator();
      osc.type = i === 1 ? 'triangle' : 'sine';
      osc.frequency.value = partialFreq;

      const amp = 1 / Math.pow(i, 1.55);
      const decay = Math.max(0.22, (isBass ? 3.6 : 2.5) / (1 + i * 0.5));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.005 + i * 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

      osc.connect(g);
      g.connect(level);
      osc.start(t0);
      osc.stop(t0 + decay + 0.06);
    }

    // Transien pick: noise pendek yang difilter mengikuti nada.
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(6000, freq * 4.5);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.09 * velocity, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.dry);
      noise.start(t0);
      noise.stop(t0 + 0.07);
    }
  }

  /**
   * Strum beberapa nada.
   * @param {number[]} midis urut sesuai arah strum
   * @param {'down'|'up'} direction
   */
  strum(midis, direction = 'down', spread = 0.032, when = 0) {
    if (!midis || !midis.length) return;
    this.resume();
    midis.forEach((midi, i) => {
      const velocity = 0.92 - i * 0.03;
      this.pluck(midi, when + i * spread, direction === 'up' ? velocity * 0.92 : velocity);
    });
  }

  /** Petik berurutan (arpeggio) dari senar terendah ke tertinggi. */
  arpeggio(midis, gap = 0.13, when = 0) {
    if (!midis || !midis.length) return;
    this.resume();
    midis.forEach((midi, i) => this.pluck(midi, when + i * gap, 0.75));
  }
}
