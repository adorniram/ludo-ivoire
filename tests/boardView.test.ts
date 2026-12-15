import { describe, expect, it } from 'vitest';
import { createGame } from '../src/engine';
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

  it('place les flèches sur les cases des bras et les diagonales vers le centre', () => {
    const board = renderBoard(createGame(['blue', 'yellow', 'green', 'red']), []);
    const armArrows = Array.from(board.matchAll(
      /<div class="board-cell[^"]*" style="grid-area:(\d+)\/(\d+);[^"]*">\s*<svg class="direction-arrow"[^>]+rotate\((\d+)deg\)/g,
    )).map(([, row, col, rotation]) => `${Number(row) - 1},${Number(col) - 1}:${rotation}`);

    expect(armArrows).toEqual([
      '6,2:0',
      '6,3:0',
      '7,0:0',
      '7,1:0',
      '7,13:180',
      '7,14:180',
      '8,11:180',
      '8,12:180',
      '10,6:270',
      '12,6:270',
      '13,7:270',
      '14,7:270',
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
  });

  it('marque visuellement la zone du joueur dont c’est le tour', () => {
    const board = renderBoard(createGame(['blue', 'yellow'], {}, 'yellow'), []);
    expect(board).toContain('class="home-zone home-yellow is-current"');
    expect(board).toContain('class="home-zone home-blue"');
  });
});
