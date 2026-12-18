import type { SoundMode } from '../state/storage';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private unavailable = false;

  public isUnavailable(): boolean {
    return this.unavailable;
  }

  private ensureContext(): AudioContext | null {
    if (this.unavailable || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.unavailable = true;
      return null;
    }
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        this.unavailable = true;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private gainScale(mode: SoundMode): number {
    if (mode === 'off') return 0;
    return mode === 'subtle' ? 0.045 : 0.1;
  }

  public playKey(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode);
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.014);
    gain.gain.setValueAtTime(gainLevel * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.016);
  }

  public playSolve(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode);
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, 587.33, now, 0.045, gainLevel, 'sine');
    this.tone(ctx, 880, now + 0.032, 0.065, gainLevel * 0.9, 'sine');
  }

  public playHint(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode);
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, 392, now, 0.05, gainLevel * 0.75, 'triangle');
  }

  public playFinish(mode: SoundMode, isPB: boolean): void {
    const gainLevel = this.gainScale(mode);
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = isPB ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      this.tone(ctx, freq, now + i * 0.075, 0.14, gainLevel, 'sine');
    });
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const soundEngine = new SoundEngine();
