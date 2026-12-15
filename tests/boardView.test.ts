import { describe, expect, it } from 'vitest';
import { createGame, type GameState } from '../src/engine';
import { renderBoard } from '../src/ui/boardView';

describe('affichage du plateau', () => {
  it('affiche les photos fournies dans les cadres de leur couleur', () => {
    const board = renderBoard(createGame(['blue', 'yellow', 'green', 'red']), []);

    expect(board).toContain('alt="Équipe ivoirienne en maillots orange"');
    expect(board).toContain('alt="Monument en forme de tour"');
    expect(board).toContain('alt="Basilique au bout d’une allée"');
    expect(board).toContain('alt="Cabosses de cacao ouvertes"');
    expect(board.match(/<div class="photo-slot"><img src="[^"]+" alt="[^"]+"><\/div>/g)).toHaveLength(4);
  });

  it('donne à chaque pion la couleur de sa zone', () => {
    const board = renderBoard(createGame(['blue', 'yellow', 'green', 'red']), []);
    const colors = {
      blue: '#0070F4',
      yellow: '#FDDA01',
      green: '#00A024',
      red: '#FB2122',
    };

    for (const color of Object.values(colors)) {
      expect(board.match(new RegExp(`--pawn-color:${color}`, 'g'))).toHaveLength(4);
    }
  });

  it('ne garde que les flèches d’entrée des couloirs et celles du centre', () => {
    const board = renderBoard(createGame(['blue', 'yellow', 'green', 'red']), []);
    const armArrows = Array.from(board.matchAll(
      /<div class="board-cell[^"]*" style="grid-area:(\d+)\/(\d+);[^"]*">\s*<svg class="direction-arrow"[^>]+rotate\((\d+)deg\)/g,
    )).map(([, row, col, rotation]) => `${Number(row) - 1},${Number(col) - 1}:${rotation}`);

    expect(armArrows).toEqual([
      '1,7:90',
      '7,1:0',
      '7,13:180',
      '13,7:270',
    ]);

    const diagonal = board.match(/<div class="diagonal-arrows"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
    expect(diagonal.match(/rotate\((\d+)deg\)/g)).toEqual([
      'rotate(135deg)',
      'rotate(225deg)',
      'rotate(315deg)',
      'rotate(45deg)',
    ]);
  });

  it('centre le carré 3 × 3 sur la grille', () => {
    const board = renderBoard(createGame(['blue', 'yellow', 'green', 'red']), []);
    expect(board).toContain('class="center-square" style="grid-area:7/7/span 3/span 3"');
    expect(board).toContain('class="center-cross center-cross-v"');
    expect(board).toContain('class="center-cross center-cross-h"');
    expect(board).not.toContain('center-flag');
  });

  it('marque visuellement la zone du joueur dont c’est le tour', () => {
    const board = renderBoard(createGame(['blue', 'yellow'], {}, 'yellow'), []);
    expect(board).toContain('class="home-zone home-yellow is-current"');
    expect(board).toContain('class="home-zone home-blue"');
  });

  it('regroupe les pions qui partagent une case sans les fusionner', () => {
    const game = createGame(['blue', 'yellow']);
    const stacked: GameState = {
      ...game,
      pawns: game.pawns.map((pawn) =>
        pawn.color === 'blue' ? { ...pawn, state: 'track', progress: 0 } : pawn,
      ),
    };
    const board = renderBoard(stacked, []);

    expect(board).toContain('class="track-pawn-stack stack-count-4"');
    expect(board).toContain('aria-label="4 pions sur la même case"');
    expect(board.match(/class="home-pawn track-pawn"/g)).toHaveLength(4);
  });

  it('limite à quatre colonnes la réserve qui contient aussi des pions capturés', () => {
    const game = createGame(['blue', 'yellow', 'green', 'red']);
    const withCaptives: GameState = {
      ...game,
      pawns: game.pawns.map((pawn) =>
        pawn.color === 'blue'
          ? pawn
          : { ...pawn, state: 'prison', progress: -1, heldBy: 'blue' },
      ),
    };
    const board = renderBoard(withCaptives, []);
    const blueTray = board.match(/<div class="home-pawn-tray" style="--tray-columns:4">([\s\S]*?)<\/div>/);

    expect(blueTray?.[1].match(/data-pawn-id=/g)).toHaveLength(16);
  });
});
