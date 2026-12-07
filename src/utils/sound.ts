class ChronoAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(next: boolean): void {
    this.enabled = next;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, durationSec: number, gainValue: number, type: OscillatorType = 'sine', delaySec = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playStart(): void {
    this.playTone(523.25, 0.07, 0.08, 'triangle', 0);
    this.playTone(659.25, 0.09, 0.08, 'triangle', 0.06);
  }

  public playHideCue(): void {
    this.playTone(349.23, 0.05, 0.04, 'sine', 0);
  }

  public playStop(): void {
    this.playTone(880, 0.045, 0.09, 'triangle', 0);
  }

  public playWin(): void {
    this.playTone(523.25, 0.14, 0.09, 'triangle', 0);
    this.playTone(659.25, 0.14, 0.09, 'triangle', 0.08);
    this.playTone(783.99, 0.18, 0.09, 'triangle', 0.16);
    this.playTone(1046.5, 0.34, 0.1, 'triangle', 0.24);
  }

  public playClose(): void {
    this.playTone(587.33, 0.1, 0.07, 'sine', 0);
    this.playTone(783.99, 0.16, 0.07, 'sine', 0.08);
  }
}

export const chronoAudio = new ChronoAudio();
