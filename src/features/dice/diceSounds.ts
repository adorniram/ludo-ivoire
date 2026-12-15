export class DiceSounds {
  private context: AudioContext | null = null;
  private enabled = true;

  get supported(): boolean {
    return typeof window !== 'undefined' && typeof window.AudioContext === 'function';
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  playShake(): void {
    this.playTone(210, 0.055, 0.035, 'triangle');
    this.playTone(275, 0.06, 0.035, 'triangle', 0.07);
  }

  playRoll(): void {
    this.playSweep(170, 72, 0.8, 0.018);
  }

  playLanding(isSix: boolean): void {
    this.playTone(105, 0.09, 0.055, 'sine');
    if (isSix) {
      this.playTone(523, 0.16, 0.04, 'sine', 0.05);
      this.playTone(659, 0.16, 0.04, 'sine', 0.14);
      this.playTone(784, 0.22, 0.04, 'sine', 0.23);
    }
  }

  dispose(): void {
    if (this.context && this.context.state !== 'closed') {
      void this.context.close();
    }
    this.context = null;
  }

  private playTone(
    frequency: number,
    duration: number,
    volume: number,
    waveform: OscillatorType,
    delay = 0,
  ): void {
    const context = this.getContext();
    if (!context) return;

    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  private playSweep(
    startFrequency: number,
    endFrequency: number,
    duration: number,
    volume: number,
  ): void {
    const context = this.getContext();
    if (!context) return;

    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || !this.supported) return null;
    if (!this.context) this.context = new window.AudioContext();
    if (this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }
}
