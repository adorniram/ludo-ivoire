import blueTeamPhoto from '../assets/photos/zone-bleue-equipe.png';
import yellowMonumentPhoto from '../assets/photos/zone-jaune-monument.png';
import greenBasilicaPhoto from '../assets/photos/zone-verte-basilique.png';
import redCocoaPhoto from '../assets/photos/zone-rouge-cacao.png';
import { cellOf, CENTER, LANES } from '../engine/board';
import { TURN_ORDER, type Color, type GameState, type Move, type Pawn } from '../engine';

const COLORS: Record<Color, string> = {
  blue: '#0070F4',
  yellow: '#FDDA01',
  green: '#00A024',
  red: '#FB2122',
};
const NAMES: Record<Color, string> = {
  blue: 'Bleu',
  yellow: 'Jaune',
  green: 'Vert',
  red: 'Rouge',
};
const HOME_AREAS: Record<Color, string> = {
  blue: '1 / 1 / span 6 / span 6',
  yellow: '1 / 10 / span 6 / span 6',
  green: '10 / 10 / span 6 / span 6',
  red: '10 / 1 / span 6 / span 6',
};
const PHOTO_SLOTS: Record<Color, { src: string; alt: string }> = {
  blue: { src: blueTeamPhoto, alt: 'Équipe ivoirienne en maillots orange' },
  yellow: { src: yellowMonumentPhoto, alt: 'Monument en forme de tour' },
  green: { src: greenBasilicaPhoto, alt: 'Basilique au bout d’une allée' },
  red: { src: redCocoaPhoto, alt: 'Cabosses de cacao ouvertes' },
};
const ARROWS: Record<string, number> = {
  '1,7': 90,
  '7,1': 0,
  '7,13': 180,
  '13,7': 270,
};
function arrowMarkup(rotation: number): string {
  return `<svg class="direction-arrow" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${rotation}deg)">
    <path d="M3 12H19M3 12L7 8M3 12L7 16" stroke="#111" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M22 12L15 7.5V16.5Z" fill="#111"/>
  </svg>`;
}

function pawnButton(pawn: Pawn, canMove: boolean, extraClass = ''): string {
  const index = Number(pawn.id.split('-')[1]) + 1;
  const holder = pawn.heldBy ? `, dans la zone ${NAMES[pawn.heldBy]}` : '';
  const state = pawn.state === 'prison' ? ' prisonnier' : '';
  return `<button class="home-pawn${canMove ? ' is-legal' : ''}${extraClass ? ` ${extraClass}` : ''}"
    data-pawn-id="${pawn.id}" style="--pawn-color:${COLORS[pawn.color]}" aria-label="Pion ${NAMES[pawn.color]} ${index}${state}${holder}"
    title="Pion ${NAMES[pawn.color]} ${index}" ${canMove ? '' : 'disabled'}></button>`;
}

function homePieces(state: GameState, color: Color, legal: Set<string>): string {
  const pieces = state.pawns.filter((pawn) =>
    (pawn.state === 'yard' && pawn.color === color) ||
    (pawn.state === 'prison' && pawn.heldBy === color),
  );
  const tray = pieces.map((pawn) => pawnButton(pawn, legal.has(pawn.id))).join('');
  const trayColumns = Math.max(1, Math.min(pieces.length, 4));
  const photo = PHOTO_SLOTS[color];
  return `<div class="home-zone home-${color}${state.current === color ? ' is-current' : ''}" style="grid-area:${HOME_AREAS[color]};--zone:${COLORS[color]}">
      <div class="photo-slot"><img src="${photo.src}" alt="${photo.alt}"></div>
    </div>
    <div class="home-overlay" style="grid-area:${HOME_AREAS[color]}" aria-label="Pions dans la zone ${NAMES[color]}">
      <span class="ivory-flag" aria-label="Drapeau ivoirien"></span>
      <div class="home-pawn-tray" style="--tray-columns:${trayColumns}">${tray}</div>
    </div>`;
}

function trackCells(): string {
  const laneColors = new Map<string, Color>();
  for (const color of TURN_ORDER) {
    for (const cell of LANES[color]) laneColors.set(`${cell.row},${cell.col}`, color);
  }
  for (const color of TURN_ORDER) {
    const start = cellOf(color, 0);
    if (start) laneColors.set(`${start.row},${start.col}`, color);
  }

  const cells: string[] = [];
  for (let row = 0; row < 15; row += 1) {
    for (let col = 0; col < 15; col += 1) {
      const corner = (row < 6 || row > 8) && (col < 6 || col > 8);
      const center = row >= 6 && row <= 8 && col >= 6 && col <= 8;
      if (corner || center) continue;

      const color = laneColors.get(`${row},${col}`);
      const arrow = ARROWS[`${row},${col}`];
      cells.push(`<div class="board-cell${color ? ` lane-${color}` : ''}" style="grid-area:${row + 1}/${col + 1};${color ? `--cell-color:${COLORS[color]}` : ''}">
        ${arrow === undefined ? '' : arrowMarkup(arrow)}
      </div>`);
    }
  }
  return cells.join('');
}

function trackPawns(state: GameState, legal: Set<string>): string {
  const stacks = new Map<string, Pawn[]>();
  for (const pawn of state.pawns) {
    if (pawn.state !== 'track') continue;
    const cell = cellOf(pawn.color, pawn.progress);
    if (!cell) continue;
    const key = `${cell.row},${cell.col}`;
    stacks.set(key, [...(stacks.get(key) ?? []), pawn]);
  }
  return Array.from(stacks.entries()).map(([key, pawns]) => {
    const [row, col] = key.split(',').map(Number);
    const buttons = pawns.map((pawn) => pawnButton(pawn, legal.has(pawn.id), 'track-pawn')).join('');
    return `<div class="track-pawn-stack stack-count-${pawns.length}" style="grid-area:${row + 1}/${col + 1}"
      role="group" aria-label="${pawns.length} pion${pawns.length === 1 ? '' : 's'} sur la même case">${buttons}</div>`;
  }).join('');
}

function finishQuarter(state: GameState, color: Color, legal: Set<string>): string {
  const pieces = state.pawns.filter((pawn) => pawn.color === color && pawn.state === 'finished');
  return `<div class="center-quarter quarter-${color}">
    ${pieces.map((pawn) => pawnButton(pawn, legal.has(pawn.id), 'finished-pawn')).join('')}
  </div>`;
}

export function renderBoard(state: GameState, moves: Move[]): string {
  const legal = new Set(moves.map((move) => move.pawnId));
  const homes = TURN_ORDER.map((color) => homePieces(state, color, legal)).join('');
  const finishers = TURN_ORDER.map((color) => finishQuarter(state, color, legal)).join('');
  const centerX = CENTER.col;
  const centerY = CENTER.row;

  return `<section class="board-frame" aria-label="Plateau LUDO IVOIRE">
    <div class="board-grid">
      ${homes}
      ${trackCells()}
      <div class="center-square" style="grid-area:${centerY}/${centerX}/span 3/span 3">
        <div class="center-disc">
          ${finishers}
          <span class="center-cross center-cross-v" aria-hidden="true"></span>
          <span class="center-cross center-cross-h" aria-hidden="true"></span>
        </div>
      </div>
      <div class="diagonal-arrows" aria-hidden="true">
        ${[['40%', '40%', 135], ['60%', '40%', 225], ['60%', '60%', 315], ['40%', '60%', 45]]
          .map(([x, y, angle]) => `<span style="left:${x};top:${y};transform:translate(-50%,-50%)">${arrowMarkup(Number(angle))}</span>`)
          .join('')}
      </div>
      ${trackPawns(state, legal)}
    </div>
    <span class="metal-ring" aria-hidden="true"></span>
  </section>`;
}
