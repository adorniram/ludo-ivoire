import { secureRandomInt, type RandomInt } from './diceRandom';

export interface DiceSequenceOptions {
  minimumSpeedMs?: number;
  maximumSpeedMs?: number;
}

export interface HiddenDiceState {
  captureCurrent(): number;
  dispose(): void;
}

export class DiceSequence implements HiddenDiceState {
  private readonly minimumSpeedMs: number;
  private readonly maximumSpeedMs: number;
  private currentValue: number;
  private speedMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(
    private readonly randomInt: RandomInt = secureRandomInt,
    options: DiceSequenceOptions = {},
  ) {
    this.minimumSpeedMs = options.minimumSpeedMs ?? 55;
    this.maximumSpeedMs = options.maximumSpeedMs ?? 145;
    if (
      !Number.isSafeInteger(this.minimumSpeedMs) ||
      !Number.isSafeInteger(this.maximumSpeedMs) ||
      this.minimumSpeedMs < 1 ||
      this.maximumSpeedMs < this.minimumSpeedMs
    ) {
      throw new RangeError('Les vitesses de séquence doivent être des durées positives valides.');
    }

    this.currentValue = this.randomFace();
    this.speedMs = this.randomInt(this.minimumSpeedMs, this.maximumSpeedMs);
    this.scheduleNext();
  }

  captureCurrent(): number {
    if (this.disposed) throw new Error('La séquence du dé est arrêtée.');
    return this.currentValue;
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private randomFace(): number {
    const value = this.randomInt(1, 6);
    if (!Number.isInteger(value) || value < 1 || value > 6) {
      throw new RangeError('Le générateur du dé doit produire une face entière de 1 à 6.');
    }
    return value;
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.advance();
    }, this.speedMs);
  }

  private advance(): void {
    this.currentValue = this.randomFace();
    this.speedMs = this.randomInt(this.minimumSpeedMs, this.maximumSpeedMs);
    this.scheduleNext();
  }
}
