import { describe, expect, it } from 'vitest';
import { createGame } from '../src/engine';
import {
  clearGameSave,
  loadGameSave,
  loadSettings,
  saveGame,
  saveSettings,
  type KeyValueStorage,
} from '../src/storage/localSave';

class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('sauvegarde locale', () => {
  it('enregistre et recharge une partie complète', () => {
    const storage = new MemoryStorage();
    const save = {
      version: 1 as const,
      game: createGame(['blue', 'yellow', 'green']),
      mode: 'computer' as const,
      humanColors: ['blue' as const, 'green' as const],
      lastDie: null,
      message: 'La partie commence.',
      awaitingContinuation: false,
    };

    expect(saveGame(save, storage)).toEqual({ ok: true });
    expect(loadGameSave(storage)).toEqual({ status: 'loaded', value: save });
  });

  it('refuse une configuration de bots sans joueur humain', () => {
    const storage = new MemoryStorage();
    const game = createGame(['blue', 'yellow']);
    storage.setItem('ludo-ivoire:active-game:v1', JSON.stringify({
      version: 1,
      game,
      mode: 'computer',
      humanColors: [],
      lastDie: null,
      message: '',
      awaitingContinuation: false,
    }));

    expect(loadGameSave(storage).status).toBe('invalid');
  });

  it('reconnaît les anciennes parties et rétablit les couleurs humaines et les bots', () => {
    const storage = new MemoryStorage();
    const game = createGame(['blue', 'yellow', 'green']);
    storage.setItem('ludo-ivoire:active-game:v1', JSON.stringify({
      version: 1,
      game,
      mode: 'computer',
      humanColor: 'yellow',
      lastDie: null,
      message: 'La partie commence.',
      awaitingContinuation: false,
    }));

    expect(loadGameSave(storage)).toEqual({
      status: 'loaded',
      value: {
        version: 1,
        game,
        mode: 'computer',
        humanColors: ['yellow'],
        lastDie: null,
        message: 'La partie commence.',
        awaitingContinuation: false,
      },
    });
  });

  it('traite toutes les couleurs des anciennes parties locales comme des humains', () => {
    const storage = new MemoryStorage();
    const game = createGame(['blue', 'yellow']);
    storage.setItem('ludo-ivoire:active-game:v1', JSON.stringify({
      version: 1,
      game,
      mode: 'local',
      humanColor: 'blue',
      lastDie: null,
      message: 'La partie commence.',
      awaitingContinuation: false,
    }));

    expect(loadGameSave(storage)).toMatchObject({
      status: 'loaded',
      value: {
        mode: 'local',
        humanColors: ['blue', 'yellow'],
      },
    });
  });

  it('signale une partie corrompue au lieu de la charger', () => {
    const storage = new MemoryStorage();
    storage.setItem('ludo-ivoire:active-game:v1', '{"version":1,"game":{}}');

    expect(loadGameSave(storage).status).toBe('invalid');
  });

  it('enregistre les préférences et permet de supprimer la partie', () => {
    const storage = new MemoryStorage();
    const settings = { soundEnabled: false, animationsEnabled: false };

    expect(saveSettings(settings, storage)).toEqual({ ok: true });
    expect(loadSettings(storage)).toEqual({ status: 'loaded', value: settings });
    expect(clearGameSave(storage)).toEqual({ ok: true });
    expect(loadGameSave(storage)).toEqual({ status: 'empty' });
  });

  it('remonte une erreur de stockage sans annoncer une sauvegarde réussie', () => {
    const storage: KeyValueStorage = {
      getItem: () => { throw new Error('accès refusé'); },
      setItem: () => { throw new Error('quota dépassé'); },
      removeItem: () => { throw new Error('accès refusé'); },
    };

    expect(saveGame({
      version: 1,
      game: createGame(['blue', 'yellow']),
      mode: 'local',
      humanColors: ['blue', 'yellow'],
      lastDie: null,
      message: '',
      awaitingContinuation: false,
    }, storage)).toEqual({ ok: false, message: 'quota dépassé' });
    expect(loadGameSave(storage)).toEqual({ status: 'unavailable', message: 'accès refusé' });
  });
});
