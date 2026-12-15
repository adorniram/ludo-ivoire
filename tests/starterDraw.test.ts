import { describe, expect, it } from 'vitest';
import {
  createStarterDraw,
  getActiveStarterColor,
  getClockwisePlayerOrder,
  recordStarterRoll,
} from '../src/ui/starterDraw';

describe('tirage manuel du premier joueur', () => {
  it('fait lancer chaque couleur dans le sens horaire et choisit le meilleur résultat', () => {
    let draw = createStarterDraw(['red', 'blue', 'yellow']);

    expect(draw.rounds[0].colors).toEqual(['blue', 'yellow', 'red']);
    expect(getActiveStarterColor(draw)).toBe('blue');
    draw = recordStarterRoll(draw, 'blue', 3);
    expect(getActiveStarterColor(draw)).toBe('yellow');
    draw = recordStarterRoll(draw, 'yellow', 6);
    draw = recordStarterRoll(draw, 'red', 4);

    expect(draw.winner).toBe('yellow');
    expect(getClockwisePlayerOrder(['blue', 'yellow', 'red'], 'yellow')).toEqual([
      'yellow',
      'red',
      'blue',
    ]);
  });

  it('fait relancer uniquement les couleurs à égalité, dans le sens horaire', () => {
    let draw = createStarterDraw(['blue', 'yellow', 'green', 'red']);
    draw = recordStarterRoll(draw, 'blue', 6);
    draw = recordStarterRoll(draw, 'yellow', 2);
    draw = recordStarterRoll(draw, 'green', 6);
    draw = recordStarterRoll(draw, 'red', 4);

    expect(draw.rounds[1].colors).toEqual(['blue', 'green']);
    expect(getActiveStarterColor(draw)).toBe('blue');
    draw = recordStarterRoll(draw, 'blue', 3);
    draw = recordStarterRoll(draw, 'green', 5);

    expect(draw.winner).toBe('green');
  });

  it('continue le départage si les joueurs restent à égalité', () => {
    let draw = createStarterDraw(['blue', 'yellow', 'green']);
    draw = recordStarterRoll(draw, 'blue', 2);
    draw = recordStarterRoll(draw, 'yellow', 6);
    draw = recordStarterRoll(draw, 'green', 6);
    draw = recordStarterRoll(draw, 'yellow', 4);
    draw = recordStarterRoll(draw, 'green', 4);

    expect(draw.winner).toBeNull();
    expect(getActiveStarterColor(draw)).toBe('yellow');
    draw = recordStarterRoll(draw, 'yellow', 5);
    draw = recordStarterRoll(draw, 'green', 3);

    expect(draw.winner).toBe('yellow');
  });

  it('rejette un lancer hors tour ou une face invalide', () => {
    const draw = createStarterDraw(['blue', 'yellow']);

    expect(() => recordStarterRoll(draw, 'yellow', 4)).toThrow('C’est au tour de blue');
    expect(() => recordStarterRoll(draw, 'blue', 7)).toThrow(RangeError);
  });
});
