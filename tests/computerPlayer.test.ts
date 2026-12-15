import { describe, expect, it } from 'vitest';
import { chooseComputerMove } from '../src/engine/computerPlayer';
import { createGame, type GameState, type Pawn } from '../src/engine';

function withPawn(state: GameState, id: string, patch: Partial<Pawn>): GameState {
  return {
    ...state,
    pawns: state.pawns.map((pawn) => pawn.id === id ? { ...pawn, ...patch } : pawn),
  };
}

describe('choix de coup de l’ordinateur', () => {
  it('renvoie null quand le joueur n’a aucun coup légal', () => {
    const state: GameState = {
      ...createGame(['blue', 'yellow']),
      phase: 'move',
      die: 3,
    };

    expect(chooseComputerMove(state)).toBeNull();
  });

  it('préfère capturer un pion adverse à une avancée simple', () => {
    let state: GameState = {
      ...createGame(['blue', 'yellow']),
      phase: 'move',
      die: 3,
    };
    state = withPawn(state, 'blue-0', { state: 'track', progress: 10 });
    state = withPawn(state, 'blue-1', { state: 'track', progress: 4 });
    state = withPawn(state, 'yellow-0', { state: 'track', progress: 0 });

    expect(chooseComputerMove(state)).toEqual({ kind: 'advance', pawnId: 'blue-0' });
  });

  it('choisit de terminer un pion quand un coup peut gagner la partie', () => {
    let state: GameState = {
      ...createGame(['blue', 'yellow']),
      phase: 'move',
      die: 4,
    };
    state = withPawn(state, 'blue-0', { state: 'track', progress: 52 });
    state = withPawn(state, 'blue-1', { state: 'track', progress: 10 });

    expect(chooseComputerMove(state)).toEqual({ kind: 'advance', pawnId: 'blue-0' });
  });
});
