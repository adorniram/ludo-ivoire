import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiceEngine } from '../src/features/dice/diceEngine';
import { DiceSequence } from '../src/features/dice/diceSequence';
import { secureRandomInt } from '../src/features/dice/diceRandom';
import type { HiddenDiceState } from '../src/features/dice/diceSequence';

describe('tirage cryptographique', () => {
  it('rejette la tranche qui créerait un biais de modulo', () => {
    const samples = [0xffff_ffff, 7];
    const fillRandomValues = (buffer: Uint32Array) => {
      buffer[0] = samples.shift() ?? 0;
    };

    expect(secureRandomInt(1, 6, fillRandomValues)).toBe(2);
    expect(samples).toHaveLength(0);
  });

  it('valide les bornes du tirage', () => {
    expect(() => secureRandomInt(6, 1, () => undefined)).toThrow(RangeError);
    expect(() => secureRandomInt(1.5, 6, () => undefined)).toThrow(RangeError);
  });
});

describe('séquence cachée', () => {
  afterEach(() => vi.useRealTimers());

  it('tire chaque face indépendamment et peut répéter un résultat sans biais de cycle', async () => {
    vi.useFakeTimers();
    const samples = [2, 2, 6];
    const sequence = new DiceSequence((minimum, maximum) => {
      if (minimum === 1 && maximum === 6) return samples.shift() ?? 1;
      return minimum;
    }, {
      minimumSpeedMs: 10,
      maximumSpeedMs: 10,
    });

    const results = [sequence.captureCurrent()];
    for (let index = 0; index < 5; index += 1) {
      await vi.advanceTimersByTimeAsync(10);
      results.push(sequence.captureCurrent());
    }

    expect(results.slice(0, 3)).toEqual([2, 2, 6]);
    expect(results.every((value) => value >= 1 && value <= 6)).toBe(true);
    sequence.dispose();
  });

  it('signale un générateur de face invalide', () => {
    expect(() => new DiceSequence(() => 7)).toThrow(RangeError);
  });
});

describe('états du lancer', () => {
  afterEach(() => vi.useRealTimers());

  it('capture une fois, bloque les doubles lancers et transmet le résultat une seule fois', async () => {
    vi.useFakeTimers();
    const hiddenState: HiddenDiceState = {
      captureCurrent: vi.fn(() => 5),
      dispose: vi.fn(),
    };
    const engine = new DiceEngine(hiddenState, {
      shakingMs: 10,
      rollingMs: 20,
      settlingMs: 30,
    });
    const phases: string[] = [];
    engine.subscribe(({ phase, result }) => phases.push(`${phase}:${result ?? '-'}`));

    expect(engine.startRoll()).toBe(true);
    expect(engine.startRoll()).toBe(false);
    expect(hiddenState.captureCurrent).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot()).toEqual({ phase: 'shaking', result: null });

    await vi.advanceTimersByTimeAsync(10);
    expect(engine.getSnapshot()).toEqual({ phase: 'rolling', result: null });
    await vi.advanceTimersByTimeAsync(20);
    expect(engine.getSnapshot()).toEqual({ phase: 'settling', result: null });
    await vi.advanceTimersByTimeAsync(30);
    expect(engine.getSnapshot()).toEqual({ phase: 'result', result: 5 });

    expect(engine.consumeResult()).toBe(5);
    expect(engine.consumeResult()).toBeNull();
    expect(engine.getSnapshot()).toEqual({ phase: 'idle', result: null });
    expect(phases).toEqual([
      'idle:-',
      'shaking:-',
      'rolling:-',
      'settling:-',
      'result:5',
      'idle:-',
    ]);

    engine.dispose();
    expect(hiddenState.dispose).toHaveBeenCalledOnce();
  });

  it('annule les phases en cours au démontage sans produire un résultat', async () => {
    vi.useFakeTimers();
    const hiddenState: HiddenDiceState = {
      captureCurrent: () => 6,
      dispose: () => undefined,
    };
    const engine = new DiceEngine(hiddenState, {
      shakingMs: 100,
      rollingMs: 100,
      settlingMs: 100,
    });

    expect(engine.startRoll()).toBe(true);
    engine.dispose();
    await vi.advanceTimersByTimeAsync(300);
    expect(engine.getSnapshot()).toEqual({ phase: 'idle', result: null });
  });

  it('annule un lancer puis autorise le suivant', async () => {
    vi.useFakeTimers();
    const hiddenState: HiddenDiceState = {
      captureCurrent: vi.fn().mockReturnValueOnce(2).mockReturnValueOnce(4),
      dispose: () => undefined,
    };
    const engine = new DiceEngine(hiddenState, {
      shakingMs: 100,
      rollingMs: 100,
      settlingMs: 100,
    });

    expect(engine.startRoll()).toBe(true);
    engine.cancelRoll();
    expect(engine.getSnapshot()).toEqual({ phase: 'idle', result: null });
    expect(engine.startRoll()).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(engine.getSnapshot()).toEqual({ phase: 'result', result: 4 });
    engine.dispose();
  });

  it('réduit les phases visuelles à zéro quand les animations sont désactivées', async () => {
    vi.useFakeTimers();
    const hiddenState: HiddenDiceState = {
      captureCurrent: () => 4,
      dispose: () => undefined,
    };
    const engine = new DiceEngine(hiddenState);
    engine.setAnimationsEnabled(false);

    expect(engine.startRoll()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.getSnapshot()).toEqual({ phase: 'result', result: 4 });
    engine.dispose();
  });
});
