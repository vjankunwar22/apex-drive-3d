import type { VehicleEvents, VehicleTelemetry } from '../physics/VehiclePhysics';

/**
 * Procedural Web Audio Motorsport Sound Engine:
 * - Multi-harmonic GT V10 engine synth (saw + triangle + sub octave + waveshaper filter)
 * - Speed-linked wind & wet-tarmac spray hiss
 * - Slip-linked tire drift screech
 * - Gear-shift exhaust backfire pop, nitro jet roar & barrier impact thud
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;

  private muted = false;
  private initialized = false;

  unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.34;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack
      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 340;
      engFilter.Q.value = 2.4;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 58;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 116;

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 29;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      sub.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();
      sub.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineSub = sub;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Shared white noise buffer for tire screech, wind/rain, and nitro jet
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Tire screech bandpass
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1180;
      tireFilter.Q.value = 7.5;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();
      this.tireFilter = tireFilter;
      this.tireGain = tireGain;

      // Wind + wet spray hiss
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 0.8;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Nitro jet
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 340;
      nitroFilter.Q.value = 1.6;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();
      this.nitroGain = nitroGain;

      this.initialized = true;
    } catch {
      // Ignore audio init errors in headless browsers
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  update(tel: VehicleTelemetry, events: VehicleEvents, paused: boolean): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineSub || !this.engineFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.06);
      this.windGain?.gain.setTargetAtTime(0, now, 0.06);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    // Engine pitch & tone curve
    const rpmNorm = Math.max(0, Math.min(1, (tel.rpm - 1100) / 7500));
    const baseHz = 46 + rpmNorm * 195;
    this.engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(baseHz * 1.995, now, 0.03);
    this.engineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(280 + rpmNorm * 2200, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.11 + rpmNorm * 0.16, now, 0.05);

    // Tire drift screech
    if (this.tireGain && this.tireFilter) {
      const screech = tel.speedKmh > 25 ? tel.slipRatio * (1 - tel.wetnessFactor * 0.45) * 0.24 : 0;
      this.tireGain.gain.setTargetAtTime(screech, now, 0.05);
      this.tireFilter.frequency.setTargetAtTime(980 + tel.slipRatio * 560, now, 0.05);
    }

    // Wind & wet road spray roar
    if (this.windGain && this.windFilter) {
      const speedNorm = Math.min(1, tel.speedKmh / 260);
      this.windGain.gain.setTargetAtTime(speedNorm * (0.08 + tel.wetnessFactor * 0.14), now, 0.08);
      this.windFilter.frequency.setTargetAtTime(360 + speedNorm * 1100, now, 0.08);
    }

    // Nitro whoosh
    if (this.nitroGain) {
      this.nitroGain.gain.setTargetAtTime(tel.nitroActive ? 0.26 : 0, now, 0.05);
    }

    // One-shot backfire pop
    if (events.gearShifted && events.backfireIntensity > 0.3) {
      this.triggerPop(0.18 * events.backfireIntensity);
    }

    // Barrier impact thud
    if (events.impactIntensity > 0.15) {
      this.triggerImpact(events.impactIntensity);
    }
  }

  private triggerPop(gainVal: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private triggerImpact(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.22);
    g.gain.setValueAtTime(0.38 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
