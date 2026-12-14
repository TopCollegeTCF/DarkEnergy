type SoundName = 'flap' | 'death' | 'powerup' | 'portal';

interface SoundOptions {
  volume?: number;
  muted?: boolean;
}

export class SoundManager {
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  private volume = 0.55;
  private muted = false;
  private disposed = false;

  constructor(options: SoundOptions = {}) {
    this.volume = Math.max(0, Math.min(1, options.volume ?? 0.55));
    this.muted = options.muted ?? false;
  }

  /** Воспроизводит один из игровых SFX. Безопасно вызывается до разблокировки аудио. */
  play(name: string): void {
    if (this.disposed || this.muted || !this.ensureContext()) return;
    const context = this.context!;
    if (context.state === 'suspended') void context.resume().catch(() => undefined);

    switch (name as SoundName) {
      case 'flap': this.playFlap(context); break;
      case 'death': this.playDeath(context); break;
      case 'powerup': this.playPowerUp(context); break;
      case 'portal': this.playPortal(context); break;
    }
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.context.currentTime, 0.025);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.context.currentTime, 0.025);
    }
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  destroy(): void {
    this.disposed = true;
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = undefined;
    this.master = undefined;
  }

  private ensureContext(): boolean {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return false;
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
    }
    return true;
  }

  private tone(
    context: AudioContext,
    frequency: number,
    endFrequency: number,
    duration: number,
    waveform: OscillatorType,
    gain: number,
    delay = 0,
  ): void {
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(Math.max(1, frequency), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.018, duration * 0.25));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master!);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.015);
  }

  private playFlap(context: AudioContext): void {
    // Короткий воздушный «вжух» с мягким восходящим тоном.
    this.tone(context, 190, 520, 0.12, 'triangle', 0.16);
    this.tone(context, 620, 360, 0.075, 'sine', 0.045, 0.012);
  }

  private playDeath(context: AudioContext): void {
    // Нисходящий приглушённый удар.
    this.tone(context, 240, 48, 0.42, 'sawtooth', 0.19);
    this.tone(context, 105, 38, 0.34, 'triangle', 0.16, 0.025);
  }

  private playPowerUp(context: AudioContext): void {
    // Три ноты с быстрым подъёмом высоты.
    this.tone(context, 440, 660, 0.13, 'sine', 0.13);
    this.tone(context, 660, 880, 0.15, 'sine', 0.13, 0.085);
    this.tone(context, 880, 1320, 0.2, 'triangle', 0.12, 0.17);
  }

  private playPortal(context: AudioContext): void {
    // Светящийся двухслойный резонанс при завершении уровня.
    this.tone(context, 330, 660, 0.75, 'sine', 0.13);
    this.tone(context, 495, 990, 0.9, 'triangle', 0.085, 0.08);
    this.tone(context, 990, 1480, 0.55, 'sine', 0.045, 0.22);
  }
}

/* Общий экземпляр используется сценами и главным модулем. */
export const soundManager = new SoundManager();
