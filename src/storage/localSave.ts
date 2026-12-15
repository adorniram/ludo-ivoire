import type { Color, GameState, Pawn, RulesOptions } from '../engine/types';
import { legalMoves } from '../engine/rules';

export type GameMode = 'local' | 'computer';

export interface GameSave {
  version: 1;
  game: GameState;
  mode: GameMode;
  humanColors: Color[];
  lastDie: number | null;
  message: string;
  awaitingContinuation: boolean;
}

interface StoredGameSave {
  version: 1;
  game: GameState;
  mode: GameMode;
  humanColors?: Color[];
  humanColor?: Color;
  lastDie: number | null;
  message: string;
  awaitingContinuation: boolean;
}

export interface AppSettings {
  soundEnabled: boolean;
  animationsEnabled: boolean;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult<T> =
  | { status: 'empty' }
  | { status: 'loaded'; value: T }
  | { status: 'invalid'; message: string }
  | { status: 'unavailable'; message: string };

export type SaveResult = { ok: true } | { ok: false; message: string };

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  animationsEnabled: true,
};

const GAME_SAVE_KEY = 'ludo-ivoire:active-game:v1';
const SETTINGS_KEY = 'ludo-ivoire:settings:v1';
const COLORS: readonly Color[] = ['blue', 'yellow', 'green', 'red'];
const PAWN_STATES: readonly Pawn['state'][] = ['yard', 'track', 'prison', 'finished'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isColor(value: unknown): value is Color {
  return typeof value === 'string' && COLORS.includes(value as Color);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Erreur inconnue du stockage local.';
}

function readJson(key: string, storage?: KeyValueStorage): LoadResult<unknown> {
  let raw: string | null;
  try {
    raw = (storage ?? window.localStorage).getItem(key);
  } catch (error) {
    return { status: 'unavailable', message: errorText(error) };
  }

  if (raw === null) return { status: 'empty' };
  try {
    return { status: 'loaded', value: JSON.parse(raw) as unknown };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { status: 'invalid', message: 'Les données enregistrées sont illisibles.' };
    }
    throw error;
  }
}

function validOptions(value: unknown): value is RulesOptions {
  if (!isRecord(value)) return false;
  return typeof value.continueAfterWin === 'boolean' &&
    Number.isInteger(value.releaseSixes) &&
    (value.releaseSixes as number) > 0 &&
    (value.releaseMode === 'cumulative' || value.releaseMode === 'consecutive') &&
    (value.maxConsecutiveSixes === null ||
      (Number.isInteger(value.maxConsecutiveSixes) && (value.maxConsecutiveSixes as number) >= 0));
}

function validPawn(value: unknown, players: Color[]): value is Pawn {
  if (!isRecord(value)) return false;
  const progress = value.progress;
  const releaseSixes = value.releaseSixes;
  if (
    typeof value.id !== 'string' ||
    !isColor(value.color) ||
    !players.includes(value.color) ||
    !PAWN_STATES.includes(value.state as Pawn['state']) ||
    typeof progress !== 'number' ||
    !Number.isInteger(progress) ||
    progress < -1 ||
    progress > 56 ||
    typeof releaseSixes !== 'number' ||
    !Number.isInteger(releaseSixes) ||
    releaseSixes < 0 ||
    !(value.heldBy === null || isColor(value.heldBy))
  ) return false;

  if (value.state === 'yard') return progress === -1 && value.heldBy === null;
  if (value.state === 'track') return progress >= 0 && progress <= 55 && value.heldBy === null;
  if (value.state === 'prison') {
    return progress === -1 && isColor(value.heldBy) && players.includes(value.heldBy);
  }
  return progress === 56 && value.heldBy === null;
}

function validGameState(value: unknown): value is GameState {
  if (!isRecord(value) || !validOptions(value.options)) return false;
  if (!Array.isArray(value.players) || value.players.length < 2 || value.players.length > 4) return false;
  if (!value.players.every(isColor) || new Set(value.players).size !== value.players.length) return false;
  const players = value.players as Color[];
  if (!Array.isArray(value.pawns) || value.pawns.length !== players.length * 4) return false;
  const pawns: unknown[] = value.pawns;
  if (!pawns.every((pawn) => validPawn(pawn, players))) return false;
  const typedPawns = pawns as Pawn[];
  if (new Set(typedPawns.map((pawn) => pawn.id)).size !== pawns.length) return false;
  if (!players.every((color) =>
    [0, 1, 2, 3].every((index) =>
      typedPawns.some((pawn) => pawn.id === `${color}-${index}` && pawn.color === color),
    ),
  )) return false;
  if (
    !Array.isArray(value.winners) ||
    !value.winners.every((winner) => isColor(winner) && players.includes(winner)) ||
    new Set(value.winners).size !== value.winners.length
  ) return false;
  const winners = value.winners as Color[];
  if (players.some((color) => {
    const finishedCount = typedPawns.filter((pawn) => pawn.color === color && pawn.state === 'finished').length;
    return (finishedCount === 4) !== winners.includes(color);
  })) return false;
  const die = value.die;
  const dieIsValid = die === null ||
    (typeof die === 'number' && Number.isInteger(die) && die >= 1 && die <= 6);
  const phaseAndDieAreValid =
    (value.phase === 'roll' && die === null) ||
    (value.phase === 'move' && die !== null) ||
    (value.phase === 'finished' && die === null);
  const sixStreak = value.sixStreak;
  return players.includes(value.current as Color) &&
    (value.phase === 'roll' || value.phase === 'move' || value.phase === 'finished') &&
    dieIsValid &&
    phaseAndDieAreValid &&
    typeof sixStreak === 'number' &&
    Number.isInteger(sixStreak) &&
    sixStreak >= 0 &&
    (value.winner === null || (isColor(value.winner) && players.includes(value.winner))) &&
    (winners.length === 0 ? value.winner === null : value.winner === winners[0]) &&
    (value.phase !== 'move' || legalMoves(value as unknown as GameState).length > 0) &&
    (value.phase !== 'finished' || winners.length > 0);
}

function validGameSave(value: unknown): value is StoredGameSave {
  if (!isRecord(value) || value.version !== 1 || !validGameState(value.game)) return false;
  if (value.mode !== 'local' && value.mode !== 'computer') return false;
  const game = value.game as GameState;
  const humanColors = value.humanColors === undefined
    ? value.mode === 'local'
      ? game.players
      : isColor(value.humanColor) ? [value.humanColor] : null
    : Array.isArray(value.humanColors) &&
      value.humanColors.every(isColor)
      ? value.humanColors as Color[]
      : null;
  if (
    humanColors === null ||
    humanColors.length < 1 ||
    humanColors.length > game.players.length ||
    new Set(humanColors).size !== humanColors.length ||
    !humanColors.every((color) => game.players.includes(color)) ||
    value.mode === 'local' && humanColors.length !== game.players.length
  ) return false;
  const lastDie = value.lastDie;
  return (lastDie === null ||
      (typeof lastDie === 'number' && Number.isInteger(lastDie) && lastDie >= 1 && lastDie <= 6)) &&
    typeof value.message === 'string' &&
    typeof value.awaitingContinuation === 'boolean';
}

export function loadGameSave(storage?: KeyValueStorage): LoadResult<GameSave> {
  const result = readJson(GAME_SAVE_KEY, storage);
  if (result.status !== 'loaded') return result;
  if (!validGameSave(result.value)) {
    return { status: 'invalid', message: 'La sauvegarde ne correspond pas à une partie LUDO IVOIRE valide.' };
  }
  const humanColors = result.value.humanColors ?? (
    result.value.mode === 'local'
      ? result.value.game.players
      : result.value.humanColor ? [result.value.humanColor] : []
  );
  return {
    status: 'loaded',
    value: {
      version: 1,
      game: result.value.game,
      mode: result.value.mode,
      humanColors,
      lastDie: result.value.lastDie,
      message: result.value.message,
      awaitingContinuation: result.value.awaitingContinuation,
    },
  };
}

export function saveGame(save: GameSave, storage?: KeyValueStorage): SaveResult {
  try {
    (storage ?? window.localStorage).setItem(GAME_SAVE_KEY, JSON.stringify(save));
    return { ok: true };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export function clearGameSave(storage?: KeyValueStorage): SaveResult {
  try {
    (storage ?? window.localStorage).removeItem(GAME_SAVE_KEY);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export function loadSettings(storage?: KeyValueStorage): LoadResult<AppSettings> {
  const result = readJson(SETTINGS_KEY, storage);
  if (result.status === 'empty') return result;
  if (result.status !== 'loaded') return result;
  if (
    !isRecord(result.value) ||
    typeof result.value.soundEnabled !== 'boolean' ||
    typeof result.value.animationsEnabled !== 'boolean'
  ) {
    return { status: 'invalid', message: 'Les réglages enregistrés sont invalides.' };
  }
  return {
    status: 'loaded',
    value: {
      soundEnabled: result.value.soundEnabled,
      animationsEnabled: result.value.animationsEnabled,
    },
  };
}

export function saveSettings(settings: AppSettings, storage?: KeyValueStorage): SaveResult {
  try {
    (storage ?? window.localStorage).setItem(SETTINGS_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
