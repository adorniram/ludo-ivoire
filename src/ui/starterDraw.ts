import { TURN_ORDER, type Color } from '../engine/types';

export interface StarterRound {
  colors: Color[];
  results: Partial<Record<Color, number>>;
}

export interface StarterDraw {
  rounds: StarterRound[];
  winner: Color | null;
}

export function createStarterDraw(players: Color[]): StarterDraw {
  const colors = TURN_ORDER.filter((color) => players.includes(color));
  if (colors.length < 2 || colors.length !== players.length) {
    throw new Error('Le tirage de départ exige deux à quatre couleurs différentes.');
  }
  return { rounds: [{ colors, results: {} }], winner: null };
}

export function getActiveStarterColor(draw: StarterDraw): Color | null {
  if (draw.winner) return null;
  const round = draw.rounds[draw.rounds.length - 1];
  if (!round) throw new Error('Le tirage de départ ne contient aucun tour.');
  return round.colors.find((color) => round.results[color] === undefined) ?? null;
}

export function recordStarterRoll(draw: StarterDraw, color: Color, value: number): StarterDraw {
  if (!Number.isInteger(value) || value < 1 || value > 6) {
    throw new RangeError('Le dé donne un entier de 1 à 6.');
  }
  const activeColor = getActiveStarterColor(draw);
  if (activeColor === null) throw new Error('Le tirage de départ est déjà terminé.');
  if (color !== activeColor) throw new Error(`C’est au tour de ${activeColor} de lancer le dé.`);

  const roundIndex = draw.rounds.length - 1;
  const round = draw.rounds[roundIndex];
  const results = { ...round.results, [color]: value };
  const completedRound = { ...round, results };
  const rounds = [...draw.rounds.slice(0, roundIndex), completedRound];
  if (round.colors.some((player) => results[player] === undefined)) {
    return { rounds, winner: null };
  }

  const scores = round.colors.map((player) => {
    const score = results[player];
    if (score === undefined) throw new Error(`Résultat manquant pour ${player}.`);
    return score;
  });
  const highest = Math.max(...scores);
  const tiedPlayers = round.colors.filter((player) => results[player] === highest);
  if (tiedPlayers.length === 1) return { rounds, winner: tiedPlayers[0] };

  return {
    rounds: [...rounds, { colors: tiedPlayers, results: {} }],
    winner: null,
  };
}

export function getClockwisePlayerOrder(players: Color[], first: Color): Color[] {
  const colors = TURN_ORDER.filter((color) => players.includes(color));
  const firstIndex = colors.indexOf(first);
  if (firstIndex < 0 || colors.length !== players.length) {
    throw new Error('Le premier joueur doit faire partie des couleurs choisies.');
  }
  return [...colors.slice(firstIndex), ...colors.slice(0, firstIndex)];
}
