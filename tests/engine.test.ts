import { describe, it, expect } from 'vitest';
import {
  LOOP,
  LANES,
  CENTER,
  START_INDEX,
  cellOf,
  createGame,
  roll,
  legalMoves,
  applyMove,
  pickStarter,
  stopGame,
  type GameState,
  type Pawn,
  type Color,
} from '../src/engine';

// --- Aides de test -------------------------------------------------------
const patch = (s: GameState, id: string, p: Partial<Pawn>): GameState => ({
  ...s,
  pawns: s.pawns.map((x) => (x.id === id ? { ...x, ...p } : x)),
});
const pawn = (s: GameState, id: string) => s.pawns.find((p) => p.id === id) as Pawn;
/** Lance le dé avec une valeur imposée, puis joue le coup. */
const play = (s: GameState, value: number, kind: 'exit' | 'advance' | 'release', pawnId: string) =>
  applyMove(roll(s, value).state, { kind, pawnId }).state;
/** Coups possibles pour une valeur de dé donnée, sans passer le tour. */
const movesFor = (s: GameState, die: number) => legalMoves({ ...s, phase: 'move', die });
const onTrack = (progress: number): Partial<Pawn> => ({ state: 'track', progress });

// --- Plateau -------------------------------------------------------------
describe('plateau', () => {
  it('la boucle compte 52 cases distinctes, voisines deux à deux (diagonales aux angles)', () => {
    expect(LOOP).toHaveLength(52);
    expect(new Set(LOOP.map((c) => `${c.row},${c.col}`)).size).toBe(52);
    LOOP.forEach((c, i) => {
      const n = LOOP[(i + 1) % 52];
      expect(Math.max(Math.abs(c.row - n.row), Math.abs(c.col - n.col))).toBe(1);
    });
  });

  it('les cases de départ sont celles de la maquette', () => {
    expect(cellOf('blue', 0)).toEqual({ row: 6, col: 1 });
    expect(cellOf('yellow', 0)).toEqual({ row: 1, col: 8 });
    expect(cellOf('green', 0)).toEqual({ row: 8, col: 13 });
    expect(cellOf('red', 0)).toEqual({ row: 13, col: 6 });
    expect(Object.values(START_INDEX)).toEqual([0, 13, 26, 39]);
  });

  it('chaque couleur entre dans son couloir puis finit au centre (56 pas depuis le départ)', () => {
    for (const c of ['blue', 'yellow', 'green', 'red'] as Color[]) {
      const last = cellOf(c, 50)!;
      const lane = LANES[c];
      expect(Math.max(Math.abs(last.row - lane[0].row), Math.abs(last.col - lane[0].col))).toBe(1);
      expect(cellOf(c, 51)).toEqual(lane[0]);
      expect(cellOf(c, 55)).toEqual(lane[4]);
      expect(cellOf(c, 56)).toEqual(CENTER);
    }
  });
});

// --- Préparation ---------------------------------------------------------
describe('préparation', () => {
  it('2 à 4 joueurs, 4 pions par couleur dans leur zone', () => {
    const s = createGame(['red', 'blue', 'green']);
    expect(s.players).toEqual(['blue', 'green', 'red']);
    expect(s.pawns).toHaveLength(12);
    expect(s.pawns.every((p) => p.state === 'yard')).toBe(true);
    expect(() => createGame(['blue'])).toThrow();
    expect(() => createGame(['blue', 'blue'])).toThrow();
  });

  it('le plus haut lancer commence, les ex æquo relancent', () => {
    const vals = [3, 3, 2, 5]; // bleu 3, jaune 3 → égalité ; puis bleu 2, jaune 5
    let i = 0;
    const rng = () => (vals[i++] - 1) / 6 + 0.01;
    const { starter, rounds } = pickStarter(['blue', 'yellow'], rng);
    expect(starter).toBe('yellow');
    expect(rounds).toHaveLength(2);
  });
});

// --- Sortie et relance ---------------------------------------------------
describe('sortie des pions et relances', () => {
  it('il faut un 6 pour sortir un pion', () => {
    const s = createGame(['blue', 'yellow']);
    expect(movesFor(s, 5)).toEqual([]);
    expect(movesFor(s, 6).map((m) => m.kind)).toEqual(['exit', 'exit', 'exit', 'exit']);
  });

  it('sans pion sur le parcours et sans 6, on passe son tour', () => {
    const { state, events } = roll(createGame(['blue', 'yellow']), 4);
    expect(state.current).toBe('yellow');
    expect(events.map((e) => e.type)).toContain('no-move');
  });

  it('un 6 sort le pion sur sa case de départ et donne un lancer supplémentaire', () => {
    const s = play(createGame(['blue', 'yellow']), 6, 'exit', 'blue-0');
    expect(pawn(s, 'blue-0')).toMatchObject({ state: 'track', progress: 0 });
    expect(s.current).toBe('blue');
    expect(s.phase).toBe('roll');
  });

  it('un 6 permet aussi d\'avancer un pion déjà sorti de 6 cases', () => {
    let s = patch(createGame(['blue', 'yellow']), 'blue-0', onTrack(10));
    const kinds = movesFor(s, 6).map((m) => `${m.kind}:${m.pawnId}`);
    expect(kinds).toContain('advance:blue-0');
    expect(kinds).toContain('exit:blue-1');
    s = play(s, 6, 'advance', 'blue-0');
    expect(pawn(s, 'blue-0').progress).toBe(16);
  });

  it('un lancer autre que 6 fait avancer puis passe la main', () => {
    const s = play(patch(createGame(['blue', 'yellow']), 'blue-0', onTrack(10)), 3, 'advance', 'blue-0');
    expect(pawn(s, 'blue-0').progress).toBe(13);
    expect(s.current).toBe('yellow');
  });

  it('les couleurs absentes sont sautées', () => {
    const s = createGame(['blue', 'red']);
    expect(roll(s, 2).state.current).toBe('red');
  });

  it('option : trop de 6 d\'affilée font perdre le tour', () => {
    let s = createGame(['blue', 'yellow'], { maxConsecutiveSixes: 2 });
    s = play(s, 6, 'exit', 'blue-0');
    s = play(s, 6, 'exit', 'blue-1');
    const r = roll(s, 6);
    expect(r.state.current).toBe('yellow');
    expect(r.events.map((e) => e.type)).toContain('forfeit');
  });
});

// --- Capture -------------------------------------------------------------
describe('capture', () => {
  it('le pion capturé va dans la zone de départ du capteur, pas chez lui', () => {
    let s = createGame(['blue', 'yellow'], {}, 'yellow');
    s = patch(s, 'blue-0', onTrack(5)); // case 5 de la boucle
    s = patch(s, 'yellow-0', onTrack(41)); // case 54 % 52 = 2 → +3 = case 5
    s = play(s, 3, 'advance', 'yellow-0');
    expect(pawn(s, 'blue-0')).toMatchObject({ state: 'prison', progress: -1, heldBy: 'yellow' });
    expect(pawn(s, 'yellow-0').progress).toBe(44);
  });

  it('un pion prisonnier ne peut pas ressortir avec un 6 (il faut le libérer)', () => {
    const s = patch(createGame(['blue', 'yellow']), 'blue-0', { state: 'prison', heldBy: 'yellow' });
    const moves = movesFor(s, 6);
    expect(moves).toContainEqual({ kind: 'release', pawnId: 'blue-0' });
    expect(moves).not.toContainEqual({ kind: 'exit', pawnId: 'blue-0' });
  });

  it('aucune case protégée : on capture même sur la case de départ de l\'adversaire', () => {
    let s = createGame(['blue', 'yellow'], {}, 'yellow');
    s = patch(s, 'blue-0', onTrack(0)); // case de départ du bleu (index 0)
    s = patch(s, 'yellow-0', onTrack(38)); // index 13 + 38 = 51 → +1 = index 0
    s = play(s, 1, 'advance', 'yellow-0');
    expect(pawn(s, 'blue-0').state).toBe('prison');
  });

  it('sortir sur la case de départ occupée par un adversaire le capture', () => {
    let s = createGame(['blue', 'yellow']);
    s = patch(s, 'yellow-0', onTrack(39)); // index 13 + 39 = 52 % 52 = 0 = case de départ du bleu
    s = play(s, 6, 'exit', 'blue-0');
    expect(pawn(s, 'yellow-0')).toMatchObject({ state: 'prison', heldBy: 'blue' });
  });

  it('ses propres pions ne se capturent pas', () => {
    let s = patch(createGame(['blue', 'yellow']), 'blue-0', onTrack(10));
    s = patch(s, 'blue-1', onTrack(7));
    s = play(s, 3, 'advance', 'blue-1');
    expect(pawn(s, 'blue-0').state).toBe('track');
    expect(pawn(s, 'blue-1').state).toBe('track');
  });
});

// --- Libération ----------------------------------------------------------
describe('libération d\'un pion capturé', () => {
  const prisoner = (opts = {}) =>
    patch(createGame(['blue', 'yellow'], opts), 'blue-0', { state: 'prison', progress: -1, heldBy: 'yellow' });

  it('deux 6 libèrent le pion (mode cumulatif, même à des tours différents)', () => {
    let s = play(prisoner(), 6, 'release', 'blue-0');
    expect(pawn(s, 'blue-0')).toMatchObject({ state: 'prison', releaseSixes: 1 });
    expect(s.current).toBe('blue'); // le 6 donne une relance
    s = roll(s, 2).state; // aucun coup possible → tour du jaune
    s = roll(s, 1).state; // jaune passe aussi
    expect(s.current).toBe('blue');
    s = play(s, 6, 'release', 'blue-0');
    expect(pawn(s, 'blue-0')).toMatchObject({ state: 'yard', progress: -1, heldBy: null, releaseSixes: 0 });
  });

  it('mode consécutif : un lancer autre que 6 remet le compteur à zéro', () => {
    let s = play(prisoner({ releaseMode: 'consecutive' }), 6, 'release', 'blue-0');
    expect(pawn(s, 'blue-0').releaseSixes).toBe(1);
    s = roll(s, 2).state;
    expect(pawn(s, 'blue-0').releaseSixes).toBe(0);
  });

  it('le pion libéré recommence depuis le début, comme un pion neuf', () => {
    let s = play(prisoner(), 6, 'release', 'blue-0');
    s = play(s, 6, 'release', 'blue-0');
    s = roll(s, 3).state; // pas de 6 → blue-0 ne sort pas
    expect(pawn(s, 'blue-0').state).toBe('yard');
    s = { ...s, current: 'blue', phase: 'roll' };
    expect(movesFor(s, 6)).toContainEqual({ kind: 'exit', pawnId: 'blue-0' });
  });
});

// --- Arrivée et victoire -------------------------------------------------
describe('arrivée et victoire', () => {
  it('il faut le nombre exact pour atteindre l\'arrivée', () => {
    const s = patch(createGame(['blue', 'yellow']), 'blue-0', onTrack(52));
    expect(movesFor(s, 5).map((m) => m.pawnId)).not.toContain('blue-0');
    expect(movesFor(s, 4)).toContainEqual({ kind: 'advance', pawnId: 'blue-0' });
    expect(pawn(play(s, 4, 'advance', 'blue-0'), 'blue-0')).toMatchObject({ state: 'finished', progress: 56 });
  });

  it('un pion arrivé ne peut plus être déplacé ni capturé', () => {
    let s = patch(createGame(['blue', 'yellow']), 'blue-0', { state: 'finished', progress: 56 });
    expect(movesFor(s, 1).map((m) => m.pawnId)).not.toContain('blue-0');
    s = patch(s, 'yellow-0', onTrack(10));
    s = play({ ...s, current: 'yellow' }, 2, 'advance', 'yellow-0');
    expect(pawn(s, 'blue-0').state).toBe('finished');
  });

  it('le premier joueur à faire arriver ses 4 pions gagne', () => {
    let s = createGame(['blue', 'yellow']);
    for (const i of [1, 2, 3]) s = patch(s, `blue-${i}`, { state: 'finished', progress: 56 });
    s = patch(s, 'blue-0', onTrack(50));
    s = play(s, 6, 'advance', 'blue-0');
    expect(s.winner).toBe('blue');
    expect(s.winners).toEqual(['blue']);
    expect(s.phase).toBe('finished');
    expect(() => roll(s, 3)).toThrow();
  });

  it('la continuation est optionnelle, ordonne les gagnants et peut être arrêtée', () => {
    let s = createGame(['blue', 'yellow', 'green'], { continueAfterWin: true });
    for (const i of [1, 2, 3]) s = patch(s, `blue-${i}`, { state: 'finished', progress: 56 });
    s = patch(s, 'blue-0', onTrack(50));
    s = play(s, 6, 'advance', 'blue-0');
    expect(s).toMatchObject({ winner: 'blue', winners: ['blue'], phase: 'roll', current: 'yellow' });

    for (const i of [1, 2, 3]) s = patch(s, `yellow-${i}`, { state: 'finished', progress: 56 });
    s = patch(s, 'yellow-0', onTrack(50));
    s = play(s, 6, 'advance', 'yellow-0');
    expect(s).toMatchObject({ winner: 'blue', winners: ['blue', 'yellow'], phase: 'roll', current: 'green' });

    const stopped = stopGame(s);
    expect(stopped.state.phase).toBe('finished');
    expect(stopped.events).toContainEqual({ type: 'game-stopped', winners: ['blue', 'yellow'] });
    expect(() => roll(stopped.state, 1)).toThrow();
  });

  it('la partie ne peut pas être arrêtée manuellement avant un gagnant', () => {
    const s = createGame(['blue', 'yellow'], { continueAfterWin: true });
    expect(() => stopGame(s)).toThrow();
  });
});
