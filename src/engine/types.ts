// Types du moteur LUDO IVOIRE (aucune dépendance à l'interface).

export type Color = 'blue' | 'yellow' | 'green' | 'red';

/** Ordre des tours : sens horaire sur le plateau (bleu → jaune → vert → rouge). */
export const TURN_ORDER: readonly Color[] = ['blue', 'yellow', 'green', 'red'];

/**
 * yard     : dans sa propre zone de départ (attend un 6)
 * track    : sur le parcours (progress 0 à 55) ; 56 = arrivé
 * prison   : capturé, retenu dans la zone de départ de `heldBy`
 * finished : arrivé, ne peut plus être déplacé ni capturé
 */
export type PawnState = 'yard' | 'track' | 'prison' | 'finished';

export interface Pawn {
  id: string; // ex. "blue-0"
  color: Color;
  state: PawnState;
  /** -1 hors parcours ; 0 = case de départ ; 50 = dernière case de la boucle ; 51-55 = couloir ; 56 = arrivée */
  progress: number;
  /** Couleur du joueur qui retient ce pion (état prison). */
  heldBy: Color | null;
  /** Nombre de 6 déjà obtenus pour libérer ce pion. */
  releaseSixes: number;
}

export interface RulesOptions {
  /** Autorise les autres joueurs à continuer après le premier gagnant. */
  continueAfterWin: boolean;
  /** Nombre de 6 nécessaires pour libérer un pion prisonnier. Règle officielle : 2. */
  releaseSixes: number;
  /**
   * cumulative  : les 6 s'additionnent, même à des tours différents (défaut).
   * consecutive : les 6 doivent être obtenus à la suite ; un autre lancer remet à zéro.
   */
  releaseMode: 'cumulative' | 'consecutive';
  /** Nombre maximal de 6 d'affilée (le suivant fait perdre le tour). null = pas de limite. */
  maxConsecutiveSixes: number | null;
}

export const DEFAULT_OPTIONS: RulesOptions = {
  continueAfterWin: false,
  releaseSixes: 2,
  releaseMode: 'cumulative',
  maxConsecutiveSixes: null,
};

export type MoveKind = 'exit' | 'advance' | 'release';

export interface Move {
  kind: MoveKind;
  pawnId: string;
}

export interface GameState {
  options: RulesOptions;
  /** Joueurs présents, dans l'ordre des tours. */
  players: Color[];
  /** Gagnants enregistrés dans l'ordre où ils ont terminé leurs quatre pions. */
  winners: Color[];
  pawns: Pawn[];
  current: Color;
  /** roll : le joueur doit lancer · move : il doit choisir un coup · finished : partie terminée */
  phase: 'roll' | 'move' | 'finished';
  die: number | null;
  /** Nombre de 6 consécutifs du joueur courant. */
  sixStreak: number;
  /** Premier gagnant de la partie, même si les joueurs continuent ensuite. */
  winner: Color | null;
}

/** Événements renvoyés à chaque action, pour animer l'interface et jouer les sons. */
export type GameEvent =
  | { type: 'roll'; color: Color; value: number }
  | { type: 'exit'; pawnId: string }
  | { type: 'move'; pawnId: string; from: number; to: number }
  | { type: 'capture'; by: string; victim: string; heldBy: Color }
  | { type: 'release-progress'; pawnId: string; sixes: number; needed: number }
  | { type: 'released'; pawnId: string }
  | { type: 'finish'; pawnId: string }
  | { type: 'no-move'; color: Color }
  | { type: 'forfeit'; color: Color }
  | { type: 'extra-roll'; color: Color }
  | { type: 'next-turn'; color: Color }
  | { type: 'win'; color: Color }
  | { type: 'game-stopped'; winners: Color[] };

export interface Result {
  state: GameState;
  events: GameEvent[];
}

export type Rng = () => number;
