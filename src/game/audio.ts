class ArenaAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted: boolean = false;
  private volume: number = 0.75;
  private userGestureUnlocked: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const wakeAudio = () => {
        this.userGestureUnlocked = true;
        this.initGraph();
        if (this.ctx && this.ctx.state !== 'running') {
          void this.ctx.resume();
        }
      };
      window.addEventListener('pointerdown', wakeAudio, { passive: true });
      window.addEventListener('mousedown', wakeAudio, { passive: true });
      window.addEventListener('touchstart', wakeAudio, { passive: true });
      window.addEventListener('keydown', wakeAudio, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.userGestureUnlocked && this.ctx && this.ctx.state !== 'running') {
          void this.ctx.resume();
        }
      });
    }
  }

  private initGraph(): void {
    if (typeof window === 'undefined' || !this.userGestureUnlocked) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this.applyMasterGain();
    }
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : Math.max(0, Math.min(1, this.volume));
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  private ensureOutput(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted || this.volume <= 0.005 || !this.userGestureUnlocked) return null;
    this.initGraph();
    if (!this.ctx || !this.masterGain) return null;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume();
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  private pitchJitter(base: number, pct = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  public playWhoosh(heavy = false): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const dur = heavy ? 0.16 : 0.09;

    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 320 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 140 : 280, now + dur);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    noise.start(now);
    noise.stop(now + dur);
  }

  public playHit(heavy = false): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    const startFreq = this.pitchJitter(heavy ? 155 : 220, 0.1);
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 58, now + (heavy ? 0.18 : 0.1));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.28 : 0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.19 : 0.11));

    osc.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + (heavy ? 0.2 : 0.12));

    this.playWhoosh(heavy);
  }

  public playParry(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const freqs = [this.pitchJitter(980, 0.04), this.pitchJitter(1480, 0.04)];

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + 0.24);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.27);
    }
  }

  public playArmorBreak(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const freqs = [420, 310, 185];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const t = now + idx * 0.035;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.22);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.25);
    });
    this.playWhoosh(true);
  }

  public playJump(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.pitchJitter(170), now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.1);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDash(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    this.playWhoosh(true);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playPortal(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.16);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(640, now + 0.03);
    osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      osc2.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc2.start(now + 0.03);
    osc.stop(now + 0.22);
    osc2.stop(now + 0.22);
  }

  public playHeal(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playCountdownBeep(step: 3 | 2 | 1): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const freq = step === 1 ? 660 : step === 2 ? 520 : 440;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playBell(): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const partials = [440, 885, 1320];
    partials.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playKO(won: boolean): void {
    const audio = this.ensureOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.3, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(subGain);
    subGain.connect(out);
    sub.onended = () => {
      sub.disconnect();
      subGain.disconnect();
    };
    sub.start(now);
    sub.stop(now + 0.5);

    const notes = won ? [392, 493.88, 587.33, 783.99] : [293.66, 261.63, 196];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = won ? 'triangle' : 'sawtooth';
      const t = now + 0.14 + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }
}

export const arenaAudio = new ArenaAudioSynth();
