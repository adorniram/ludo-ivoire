import { FINISH, TRACK_LAST, loopIndex } from './board';
import { legalMoves } from './rules';
import type { GameState, Move, Pawn } from './types';

function destinationProgress(move: Move, pawn: Pawn, die: number): number | null {
  if (move.kind === 'exit') return 0;
  if (move.kind === 'advance') return pawn.progress + die;
  return null;
}

function capturesAt(state: GameState, pawn: Pawn, progress: number): number {
  const target = loopIndex(pawn.color, progress);
  if (target === null) return 0;
  return state.pawns.filter((other) =>
    other.color !== pawn.color &&
    other.state === 'track' &&
    other.progress <= TRACK_LAST &&
    loopIndex(other.color, other.progress) === target,
  ).length;
}

function isThreatened(state: GameState, pawn: Pawn, progress: number): boolean {
  const target = loopIndex(pawn.color, progress);
  if (target === null) return false;
  return state.pawns.some((other) =>
    other.color !== pawn.color &&
    other.state === 'track' &&
    other.progress <= TRACK_LAST &&
    Array.from({ length: 6 }, (_, index) => other.progress + index + 1)
      .some((nextProgress) =>
        nextProgress <= TRACK_LAST && loopIndex(other.color, nextProgress) === target,
      ),
  );
}

function scoreMove(state: GameState, move: Move): number {
  const pawn = state.pawns.find((piece) => piece.id === move.pawnId);
  if (!pawn || state.die === null) throw new Error('Le moteur IA a reçu un coup incohérent.');

  if (move.kind === 'release') {
    const completesRelease = pawn.releaseSixes + 1 >= state.options.releaseSixes;
    return completesRelease ? 125 : 45;
  }

  const progress = destinationProgress(move, pawn, state.die);
  if (progress === null) throw new Error('Le moteur IA ne peut pas évaluer ce coup.');

  let score = move.kind === 'exit' ? 30 : 10 + Math.min(progress, TRACK_LAST) * 0.4;
  if (progress > TRACK_LAST && progress < FINISH) score += 35;
  if (progress === FINISH) score += 1_000;
  score += capturesAt(state, pawn, progress) * 180;
  if (isThreatened(state, pawn, progress)) score -= 25;
  return score;
}

export function chooseComputerMove(state: GameState): Move | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;

  return moves.reduce((best, candidate) =>
    scoreMove(state, candidate) > scoreMove(state, best) ? candidate : best,
  );
}
