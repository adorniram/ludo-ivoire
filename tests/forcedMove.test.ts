import { describe, expect, it } from 'vitest';
import { createGame, type GameState } from '../src/engine';
import { getOnlyLegalMove } from '../src/ui/forcedMove';

describe('coup automatique unique', () => {
  it('sélectionne le seul coup légal du joueur courant', () => {
    const initial = createGame(['blue', 'yellow']);
    const state: GameState = {
      ...initial,
      phase: 'move',
      die: 3,
      pawns: initial.pawns.map((pawn) =>
        pawn.id === 'blue-0' ? { ...pawn, state: 'track', progress: 10 } : pawn,
      ),
    };

    expect(getOnlyLegalMove(state)).toEqual({ kind: 'advance', pawnId: 'blue-0' });
  });

  it('laisse le choix au joueur s’il y a zéro ou plusieurs coups légaux', () => {
    const initial = createGame(['blue', 'yellow']);
    const noMove: GameState = { ...initial, phase: 'move', die: 4 };
    const multipleMoves: GameState = { ...initial, phase: 'move', die: 6 };

    expect(getOnlyLegalMove(noMove)).toBeNull();
    expect(getOnlyLegalMove(multipleMoves)).toBeNull();
  });
});
