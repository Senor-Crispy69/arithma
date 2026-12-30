import type { SoundMode } from '../state/storage';
import { DEFAULT_STUDIO, type StudioSettings } from '../engine/settings';

// Key pitch, solve pitch, key oscillator and melodic oscillator.
const PACKS = {
  classic: [620, 587, 'triangle', 'sine'],
  felt: [350, 392, 'sine', 'sine'],
  glass: [1420, 880, 'sine', 'triangle'],
  arcade: [465, 494, 'square', 'square'],
  wood: [215, 330, 'triangle', 'triangle'],
} as const;

type CueVolume = 'keyVolume' | 'solveVolume' | 'hintVolume' | 'errorVolume' | 'finishVolume' | 'pbVolume';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private unavailable = false;
  private settings = DEFAULT_STUDIO;

  public configure(settings: StudioSettings): void {
    this.settings = settings;
  }

  private get pack() {
    return PACKS[this.settings.soundPack];
  }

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

  private gainScale(mode: SoundMode, cue: CueVolume): number {
    if (mode === 'off') return 0;
    if (this.settings.blind && (cue === 'errorVolume' || cue === 'solveVolume')) return 0;
    const level = (mode === 'subtle' ? 0.045 : 0.1) * (this.settings.volume / 100);
    return level * (this.settings[cue] / 100) * (this.settings.soundPack === 'arcade' ? 0.45 : 1);
  }

  public playKey(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode, 'keyVolume');
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const hz = this.pack[0] * 2 ** (this.settings.pitch / 12);
    const length = 0.015 * this.settings.decay / 100;
    osc.type = this.pack[2];
    osc.frequency.setValueAtTime(hz, now);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.39, now + length);
    gain.gain.setValueAtTime(gainLevel * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + length + 0.001);
  }

  public playSolve(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode, 'solveVolume');
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, this.pack[1], now, 0.045, gainLevel);
    this.tone(ctx, this.pack[1] * 1.5, now + 0.032, 0.065, gainLevel * 0.9);
  }

  public playError(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode, 'errorVolume');
    if (!gainLevel) return;
    const ctx = this.ensureContext();
    if (ctx) this.tone(ctx, this.pack[1] / 3, ctx.currentTime, 0.085, gainLevel, 'triangle');
  }

  public playHint(mode: SoundMode): void {
    const gainLevel = this.gainScale(mode, 'hintVolume');
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, this.pack[1] * 2 / 3, now, 0.05, gainLevel * 0.75, this.pack[2]);
  }

  public playFinish(mode: SoundMode, isPB: boolean): void {
    const gainLevel = this.gainScale(mode, isPB ? 'pbVolume' : 'finishVolume');
    if (gainLevel === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = isPB ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      this.tone(ctx, freq, now + i * 0.075, 0.14, gainLevel);
    });
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = this.pack[3],
  ): void {
    duration *= this.settings.decay / 100;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * 2 ** (this.settings.pitch / 12), startTime);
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
