import { FINISH, TRACK_LAST, loopIndex } from './board';
import {
  DEFAULT_OPTIONS,
  TURN_ORDER,
  type Color,
  type GameEvent,
  type GameState,
  type Move,
  type Pawn,
  type Result,
  type Rng,
  type RulesOptions,
} from './types';

export const rollDie = (rng: Rng = Math.random): number => 1 + Math.floor(rng() * 6);

/** Création d'une partie : 2 à 4 couleurs distinctes, 4 pions par couleur dans leur zone. */
export function createGame(
  players: Color[],
  options: Partial<RulesOptions> = {},
  first?: Color,
): GameState {
  const ordered = TURN_ORDER.filter((c) => players.includes(c));
  if (players.length < 2 || new Set(players).size !== players.length || ordered.length !== players.length) {
    throw new Error('Une partie se joue de 2 à 4 joueurs, avec des couleurs différentes.');
  }
  if (first && !ordered.includes(first)) throw new Error('Le premier joueur doit faire partie de la partie.');
  const pawns: Pawn[] = ordered.flatMap((color) =>
    [0, 1, 2, 3].map((i) => ({
      id: `${color}-${i}`,
      color,
      state: 'yard' as const,
      progress: -1,
      heldBy: null,
      releaseSixes: 0,
    })),
  );
  return {
    options: { ...DEFAULT_OPTIONS, ...options },
    players: ordered,
    winners: [],
    pawns,
    current: first ?? ordered[0],
    phase: 'roll',
    die: null,
    sixStreak: 0,
    winner: null,
  };
}

/** Qui commence : chacun lance le dé, le plus haut gagne ; égalité = les ex æquo relancent. */
export function pickStarter(players: Color[], rng: Rng = Math.random) {
  let candidates = [...players];
  const rounds: Partial<Record<Color, number>>[] = [];
  for (;;) {
    const rolls: Partial<Record<Color, number>> = {};
    for (const c of candidates) rolls[c] = rollDie(rng);
    rounds.push(rolls);
    const best = Math.max(...candidates.map((c) => rolls[c] as number));
    candidates = candidates.filter((c) => rolls[c] === best);
    if (candidates.length === 1) return { starter: candidates[0], rounds };
  }
}

const copyPawns = (pawns: Pawn[]): Pawn[] => pawns.map((p) => ({ ...p }));

function nextActivePlayer(state: GameState): Color | null {
  const index = state.players.indexOf(state.current);
  for (let offset = 1; offset <= state.players.length; offset += 1) {
    const candidate = state.players[(index + offset) % state.players.length];
    if (!state.winners.includes(candidate)) return candidate;
  }
  return null;
}

function resetRelease(pawns: Pawn[], color: Color) {
  for (const p of pawns) if (p.color === color && p.state === 'prison') p.releaseSixes = 0;
}

/** Arrête manuellement une partie après qu'au moins un joueur a gagné. */
export function stopGame(state: GameState): Result {
  if (!state.options.continueAfterWin || state.winners.length === 0 || state.phase === 'finished') {
    throw new Error("La partie ne peut être arrêtée manuellement qu'après une victoire en mode continuation.");
  }
  const winners = [...state.winners];
  return {
    state: { ...state, die: null, phase: 'finished' },
    events: [{ type: 'game-stopped', winners }],
  };
}

/** Fin de tour : relance si le dé était un 6, sinon joueur suivant. */
function endTurn(state: GameState, extraRoll: boolean, events: GameEvent[]): GameState {
  if (extraRoll) {
    events.push({ type: 'extra-roll', color: state.current });
    return { ...state, die: null, phase: 'roll' };
  }
  const next = nextActivePlayer(state);
  if (next === null) return { ...state, die: null, phase: 'finished' };
  events.push({ type: 'next-turn', color: next });
  return { ...state, current: next, die: null, phase: 'roll', sixStreak: 0 };
}

/** Coups possibles du joueur courant avec le dé obtenu. */
export function legalMoves(state: GameState): Move[] {
  if (state.phase !== 'move' || state.die === null) return [];
  const die = state.die;
  const moves: Move[] = [];
  for (const p of state.pawns) {
    if (p.color !== state.current) continue;
    if (p.state === 'yard' && die === 6) moves.push({ kind: 'exit', pawnId: p.id });
    else if (p.state === 'track' && p.progress + die <= FINISH) moves.push({ kind: 'advance', pawnId: p.id });
    else if (p.state === 'prison' && die === 6) moves.push({ kind: 'release', pawnId: p.id });
  }
  return moves;
}

/** Lancer du dé. `value` permet de rejouer un résultat connu (animation, tests). */
export function roll(state: GameState, value: number = rollDie()): Result {
  if (state.phase !== 'roll') throw new Error("Ce n'est pas le moment de lancer le dé.");
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Le dé donne un entier de 1 à 6.');
  const events: GameEvent[] = [{ type: 'roll', color: state.current, value }];
  const sixStreak = value === 6 ? state.sixStreak + 1 : 0;
  let pawns = state.pawns;

  // Mode « consécutifs » : un lancer autre que 6 remet les compteurs de libération à zéro.
  if (state.options.releaseMode === 'consecutive' && value !== 6) {
    pawns = copyPawns(pawns);
    resetRelease(pawns, state.current);
  }

  const limit = state.options.maxConsecutiveSixes;
  if (limit !== null && sixStreak > limit) {
    events.push({ type: 'forfeit', color: state.current });
    return { state: endTurn({ ...state, pawns, sixStreak }, false, events), events };
  }

  const next: GameState = { ...state, pawns, die: value, sixStreak, phase: 'move' };
  if (legalMoves(next).length === 0) {
    events.push({ type: 'no-move', color: state.current });
    return { state: endTurn({ ...next, die: null }, value === 6, events), events };
  }
  return { state: next, events };
}

/** Joue un coup. Capture, libération, arrivée, victoire et passage de tour sont gérés ici. */
export function applyMove(state: GameState, move: Move): Result {
  if (!legalMoves(state).some((m) => m.kind === move.kind && m.pawnId === move.pawnId)) {
    throw new Error('Coup illégal.');
  }
  const die = state.die as number;
  const color = state.current;
  const pawns = copyPawns(state.pawns);
  const pawn = pawns.find((p) => p.id === move.pawnId) as Pawn;
  const events: GameEvent[] = [];

  if (state.options.releaseMode === 'consecutive' && move.kind !== 'release') resetRelease(pawns, color);

  /** Arriver pile sur une case occupée par un adversaire = capture. Aucune case n'est protégée. */
  const captureAt = () => {
    const target = loopIndex(pawn.color, pawn.progress);
    if (target === null) return;
    for (const other of pawns) {
      if (other.color === pawn.color || other.state !== 'track' || other.progress > TRACK_LAST) continue;
      if (loopIndex(other.color, other.progress) !== target) continue;
      // Le pion capturé rejoint la zone de départ du capteur, il ne rentre pas chez lui.
      other.state = 'prison';
      other.progress = -1;
      other.heldBy = pawn.color;
      other.releaseSixes = 0;
      events.push({ type: 'capture', by: pawn.id, victim: other.id, heldBy: pawn.color });
    }
  };

  if (move.kind === 'exit') {
    pawn.state = 'track';
    pawn.progress = 0;
    events.push({ type: 'exit', pawnId: pawn.id });
    captureAt();
  } else if (move.kind === 'advance') {
    const from = pawn.progress;
    pawn.progress += die;
    events.push({ type: 'move', pawnId: pawn.id, from, to: pawn.progress });
    if (pawn.progress === FINISH) {
      pawn.state = 'finished';
      events.push({ type: 'finish', pawnId: pawn.id });
    } else captureAt();
  } else {
    pawn.releaseSixes += 1;
    const needed = state.options.releaseSixes;
    events.push({ type: 'release-progress', pawnId: pawn.id, sixes: pawn.releaseSixes, needed });
    if (pawn.releaseSixes >= needed) {
      // Libéré : retour dans sa zone de départ, il devra ressortir avec un 6 comme un pion neuf.
      pawn.state = 'yard';
      pawn.progress = -1;
      pawn.heldBy = null;
      pawn.releaseSixes = 0;
      events.push({ type: 'released', pawnId: pawn.id });
    }
  }

  const won = pawns.filter((p) => p.color === color && p.state === 'finished').length === 4;
  if (won) {
    const winners = [...state.winners, color];
    events.push({ type: 'win', color });
    const nextState: GameState = {
      ...state,
      pawns,
      winners,
      die: null,
      phase: 'finished',
      winner: state.winner ?? color,
    };
    if (!state.options.continueAfterWin || winners.length === state.players.length) {
      return { state: nextState, events };
    }
    return { state: endTurn({ ...nextState, phase: 'roll' }, false, events), events };
  }
  return { state: endTurn({ ...state, pawns }, die === 6, events), events };
}
