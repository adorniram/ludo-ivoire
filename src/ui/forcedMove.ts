import { legalMoves, type GameState, type Move } from '../engine';

export function getOnlyLegalMove(state: GameState): Move | null {
  const moves = legalMoves(state);
  return moves.length === 1 ? moves[0] : null;
}
