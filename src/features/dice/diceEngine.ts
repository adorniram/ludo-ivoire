import { DiceSequence, type HiddenDiceState } from './diceSequence';

export type DicePhase = 'idle' | 'shaking' | 'rolling' | 'settling' | 'result';

export interface DiceSnapshot {
  phase: DicePhase;
  result: number | null;
}

export interface DiceTiming {
  shakingMs: number;
  rollingMs: number;
  settlingMs: number;
}

const DEFAULT_TIMING: DiceTiming = {
  shakingMs: 180,
  rollingMs: 1_200,
  settlingMs: 300,
};

export class DiceEngine {
  private phase: DicePhase = 'idle';
  private capturedResult: number | null = null;
  private readonly listeners = new Set<(snapshot: DiceSnapshot) => void>();
  private readonly pendingTimers = new Map<ReturnType<typeof setTimeout>, () => void>();
  private readonly fullTiming: DiceTiming;
  private timing: DiceTiming;
  private runId = 0;
  private disposed = false;

  constructor(
    private readonly hiddenState: HiddenDiceState = new DiceSequence(),
    timing: DiceTiming = DEFAULT_TIMING,
  ) {
    for (const duration of Object.values(timing)) {
      if (!Number.isSafeInteger(duration) || duration < 0) {
        throw new RangeError('Les phases du lancer doivent avoir une durée valide.');
      }
    }
    this.fullTiming = { ...timing };
    this.timing = this.fullTiming;
  }

  setAnimationsEnabled(enabled: boolean): void {
    this.timing = enabled
      ? this.fullTiming
      : { shakingMs: 0, rollingMs: 0, settlingMs: 0 };
  }

  getSnapshot(): DiceSnapshot {
    return {
      phase: this.phase,
      result: this.phase === 'result' ? this.capturedResult : null,
    };
  }

  subscribe(listener: (snapshot: DiceSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  startRoll(): boolean {
    if (this.disposed || this.phase !== 'idle') return false;

    const captured = this.hiddenState.captureCurrent();
    if (!Number.isInteger(captured) || captured < 1 || captured > 6) {
      throw new Error('La séquence cachée a fourni un résultat de dé invalide.');
    }

    this.capturedResult = captured;
    const currentRun = ++this.runId;
    this.setPhase('shaking');
    void this.run(currentRun);
    return true;
  }

  consumeResult(): number | null {
    if (this.phase !== 'result' || this.capturedResult === null) return null;
    const result = this.capturedResult;
    this.capturedResult = null;
    this.setPhase('idle');
    return result;
  }

  dispose(): void {
    if (this.disposed) return;
    this.cancelRoll();
    this.disposed = true;
    this.hiddenState.dispose();
    this.listeners.clear();
  }

  cancelRoll(): void {
    if (this.disposed || this.phase === 'idle') return;
    this.runId += 1;
    for (const [timer, finish] of this.pendingTimers) {
      clearTimeout(timer);
      finish();
    }
    this.pendingTimers.clear();
    this.capturedResult = null;
    this.setPhase('idle');
  }

  private async run(currentRun: number): Promise<void> {
    if (!(await this.wait(this.timing.shakingMs, currentRun))) return;
    this.setPhase('rolling');
    if (!(await this.wait(this.timing.rollingMs, currentRun))) return;
    this.setPhase('settling');
    if (!(await this.wait(this.timing.settlingMs, currentRun))) return;
    this.setPhase('result');
  }

  private wait(duration: number, currentRun: number): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingTimers.delete(timer);
        resolve(!this.disposed && currentRun === this.runId);
      }, duration);
      this.pendingTimers.set(timer, () => resolve(false));
    });
  }

  private setPhase(phase: DicePhase): void {
    this.phase = phase;
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}
