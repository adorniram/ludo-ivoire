import type { Color } from './types';

/** Case de la grille 15×15 de la maquette (lignes et colonnes en base 0). */
export interface Cell {
  row: number;
  col: number;
}

/** Segment droit, extrémités incluses. */
function line(r0: number, c0: number, r1: number, c1: number): Cell[] {
  const dr = Math.sign(r1 - r0);
  const dc = Math.sign(c1 - c0);
  const n = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
  return Array.from({ length: n + 1 }, (_, i) => ({ row: r0 + dr * i, col: c0 + dc * i }));
}

/**
 * Boucle principale : 52 cases dans le sens horaire, à partir de la case de départ du bleu.
 * Aux 4 angles du carré central, on passe d'un bras à l'autre en diagonale
 * (c'est ce que montrent les flèches diagonales de la maquette).
 */
export const LOOP: readonly Cell[] = [
  ...line(6, 1, 6, 5), // bras gauche, ligne du haut (départ bleu en (6,1))
  ...line(5, 6, 0, 6), // bras haut, colonne de gauche
  ...line(0, 7, 0, 7),
  ...line(0, 8, 5, 8), // bras haut, colonne de droite (départ jaune en (1,8))
  ...line(6, 9, 6, 14), // bras droit, ligne du haut
  ...line(7, 14, 7, 14),
  ...line(8, 14, 8, 9), // bras droit, ligne du bas (départ vert en (8,13))
  ...line(9, 8, 14, 8), // bras bas, colonne de droite
  ...line(14, 7, 14, 7),
  ...line(14, 6, 9, 6), // bras bas, colonne de gauche (départ rouge en (13,6))
  ...line(8, 5, 8, 0), // bras gauche, ligne du bas
  ...line(7, 0, 7, 0),
  ...line(6, 0, 6, 0),
];

export const LOOP_SIZE = 52;

/** Index, dans LOOP, de la case de départ de chaque couleur. */
export const START_INDEX: Record<Color, number> = { blue: 0, yellow: 13, green: 26, red: 39 };

/** Couloirs d'arrivée (5 cases colorées), du plus éloigné du centre au plus proche. */
export const LANES: Record<Color, readonly Cell[]> = {
  blue: line(7, 1, 7, 5),
  yellow: line(1, 7, 5, 7),
  green: line(7, 13, 7, 9),
  red: line(13, 7, 9, 7),
};

export const CENTER: Cell = { row: 7, col: 7 };

/** Dernière case de la boucle pour un pion (la suivante est la 1re du couloir). */
export const TRACK_LAST = 50;
export const LANE_FIRST = 51;
/** Progression d'un pion arrivé. Il faut le nombre exact pour l'atteindre. */
export const FINISH = 56;

/** Index dans LOOP d'un pion sur la boucle ; null s'il est hors boucle (zone, couloir, arrivé). */
export function loopIndex(color: Color, progress: number): number | null {
  if (progress < 0 || progress > TRACK_LAST) return null;
  return (START_INDEX[color] + progress) % LOOP_SIZE;
}

/** Case de la grille d'un pion ; null s'il est dans une zone de départ. */
export function cellOf(color: Color, progress: number): Cell | null {
  if (progress < 0) return null;
  if (progress <= TRACK_LAST) return LOOP[loopIndex(color, progress) as number];
  if (progress < FINISH) return LANES[color][progress - LANE_FIRST];
  return CENTER;
}
