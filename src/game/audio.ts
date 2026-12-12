// Procedural Web Audio API sound engine (zero external audio files)

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private muted = false;
  private active = false;
  private birdTimer = 3.5;

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared white-noise buffer for wind & gravel rolling sound
      const bufferLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Soft countryside wind loop
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.8;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.035;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windGain = windGain;

      // Subtle bicycle tyre / chain rolling sound
      const rollSrc = ctx.createBufferSource();
      rollSrc.buffer = noiseBuf;
      rollSrc.loop = true;
      const rollFilter = ctx.createBiquadFilter();
      rollFilter.type = 'lowpass';
      rollFilter.frequency.value = 260;
      const rollGain = ctx.createGain();
      rollGain.gain.value = 0;
      rollSrc.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(master);
      rollSrc.start();
      this.rollFilter = rollFilter;
      this.rollGain = rollGain;
    } catch {
      // AudioContext unavailable
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setActive(playing: boolean): void {
    this.active = playing;
    if (!playing && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  update(dt: number, speedMs: number): void {
    if (!this.ctx || !this.active || this.muted) return;
    const now = this.ctx.currentTime;
    const speedRatio = Math.min(1, Math.abs(speedMs) / 10);

    if (this.rollGain && this.rollFilter) {
      this.rollGain.gain.setTargetAtTime(speedRatio * 0.055, now, 0.08);
      this.rollFilter.frequency.setTargetAtTime(220 + speedRatio * 480, now, 0.08);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.03 + speedRatio * 0.04, now, 0.15);
    }

    // Periodic gentle bird chirps
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 4.5 + Math.random() * 6.5;
      this.playBirdChirp();
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = 2400 + Math.random() * 900;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.1);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.035, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  playBell(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let strike = 0; strike < 2; strike++) {
      const t = now + strike * 0.11;
      for (const [freq, amp] of [
        [1680, 0.16],
        [3340, 0.07],
      ]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(amp, t);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.5);
      }
    }
  }

  playDiscovery(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playInteract(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.12);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
