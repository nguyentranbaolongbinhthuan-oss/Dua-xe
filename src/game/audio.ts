export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;

  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  private introPlaying = false;
  private introTimer = 0;
  private muted = false;
  private unlocked = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.master = master;

      // Engine synth (dual detuned sawtooth + triangle sub through lowpass)
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      engFilter.Q.value = 3.2;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      osc1.connect(engFilter);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110;
      osc2.connect(engFilter);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Shared white noise buffer for tire screech & nitro roar
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        out[i] = Math.random() * 2 - 1;
      }

      // Tire screech loop
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1450;
      screechFilter.Q.value = 7.0;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();
      this.screechFilter = screechFilter;
      this.screechGain = screechGain;

      // Nitro jet loop
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 420;
      nitroFilter.Q.value = 1.4;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();
      this.nitroFilter = nitroFilter;
      this.nitroGain = nitroGain;

      // Police siren
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 700;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      const sirenFilter = ctx.createBiquadFilter();
      sirenFilter.type = 'lowpass';
      sirenFilter.frequency.value = 1900;
      sirenOsc.connect(sirenFilter);
      sirenFilter.connect(sirenGain);
      sirenGain.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  public startIntroMusic(): void {
    if (this.introPlaying || !this.ctx || !this.master || this.muted) return;
    this.introPlaying = true;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [110, 164.81, 220, 261.63]; // A minor cinematic chord
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(notes[i], now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 1.8);
      filter.frequency.exponentialRampToValueAtTime(320, now + 3.4);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08 / (i + 1), now + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 3.5);
    }
    this.introTimer = window.setTimeout(() => {
      this.introPlaying = false;
    }, 3500);
  }

  public updateContinuous(params: {
    active: boolean;
    speedRatio: number;
    throttle: boolean;
    driftAmount: number;
    nitroActive: boolean;
    policeProximity: number; // 0..1
    wantedStars: number;
    dt: number;
  }): void {
    if (!this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.engineFilter) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, t, 0.06);
      this.nitroGain?.gain.setTargetAtTime(0, t, 0.06);
      this.sirenGain?.gain.setTargetAtTime(0, t, 0.08);
      return;
    }

    const r = Math.max(0, Math.min(1.3, params.speedRatio));
    // Virtual 5-gear RPM sawtooth curve for realistic shifts
    const gearPos = (r * 4.2) % 1;
    const baseHz = 48 + r * 72 + gearPos * 52 + (params.nitroActive ? 28 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseHz, t, 0.035);
    this.engineOsc2.frequency.setTargetAtTime(baseHz * 2.01, t, 0.035);
    this.engineFilter.frequency.setTargetAtTime(
      260 + r * 700 + (params.throttle ? 240 : 0) + (params.nitroActive ? 600 : 0),
      t,
      0.05
    );
    this.engineGain.gain.setTargetAtTime(
      0.075 + (params.throttle ? 0.075 : 0.015) + r * 0.04,
      t,
      0.05
    );

    if (this.screechGain && this.screechFilter) {
      const s = Math.max(0, Math.min(1, params.driftAmount));
      this.screechGain.gain.setTargetAtTime(s * 0.14, t, 0.04);
      this.screechFilter.frequency.setTargetAtTime(1250 + s * 480 + r * 200, t, 0.06);
    }

    if (this.nitroGain && this.nitroFilter) {
      this.nitroGain.gain.setTargetAtTime(params.nitroActive ? 0.24 : 0, t, 0.04);
      this.nitroFilter.frequency.setTargetAtTime(params.nitroActive ? 620 + r * 350 : 280, t, 0.05);
    }

    if (this.sirenOsc && this.sirenGain) {
      if (params.wantedStars > 0 && params.policeProximity > 0.05) {
        this.sirenPhase += params.dt * (2.6 + params.wantedStars * 0.35);
        const wail = Math.sin(this.sirenPhase) * 0.5 + 0.5;
        const freq = params.wantedStars >= 4 ? (wail > 0.5 ? 920 : 620) : 640 + wail * 380;
        this.sirenOsc.frequency.setTargetAtTime(freq, t, 0.04);
        this.sirenGain.gain.setTargetAtTime(params.policeProximity * 0.11, t, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.1);
      }
    }
  }

  public playCoin(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, t);
    osc.frequency.setValueAtTime(1318.51, t + 0.055);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playNitroPop(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playImpact(strength = 0.6): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const s = Math.max(0.15, Math.min(1, strength));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 * (0.8 + s * 0.4), t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.2);
    g.gain.setValueAtTime(0.38 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.06);
      g.gain.setValueAtTime(0.14, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.22);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.24);
    });
  }

  public playCountdown(go = false): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(go ? 880 : 440, t);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (go ? 0.36 : 0.16));
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + (go ? 0.38 : 0.18));
  }

  public playResult(success: boolean): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = success ? [523.25, 659.25, 783.99, 1046.5] : [261.63, 220, 174.61];
    notes.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.095);
      g.gain.setValueAtTime(0.18, t + i * 0.095);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.095 + 0.38);
      osc.connect(g);
      g.connect(this.master!);
      osc.start(t + i * 0.095);
      osc.stop(t + i * 0.095 + 0.42);
    });
  }

  public playClick(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.045);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  public dispose(): void {
    window.clearTimeout(this.introTimer);
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
