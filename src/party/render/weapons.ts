import { GraphicsContext } from 'pixi.js';
import { effectOf } from '../sim/mods';
import type { ModId, Player, Round, WeaponId } from '../sim/types';
import { BODY } from './frame';
import { COLD } from './ice';
import { INK, mix, WHITE } from './style';

const edge = { color: INK, width: 2.4, join: 'round' } as const;

export const MOD_COLORS: Readonly<Record<ModId, number>> = {
  freeze: COLD, strong: 0xff5d9d, big: 0xb18aff, quick: 0xffe45c, triple: 0x67ffc2, bomb: 0xff8750,
};

/** An orb and everything it does. Nothing else in the game is this colour. */
export const YANKY = 0xd43bff;

/** A wooden spear with a steel tip, pointing right. The tip is `x` from its middle. */
export const spearArt = (x: number): GraphicsContext => new GraphicsContext()
  .roundRect(x - 40, -3, 26, 6, 3).fill(0xc47b3b).stroke(edge)
  .poly([x - 18, -9, x, 0, x - 18, 9, x - 13, 0]).fill(0xe9f0ff).stroke(edge)
  .roundRect(x - 23, -4.5, 6, 9, 2).fill(0xff4a55).stroke({ ...edge, width: 1.8 });

/** A bead of colour behind the weapon, so its original shape and the owner's colour both read. */
export const modGlow = new GraphicsContext()
  .circle(0, 0, 20).fill({ color: WHITE, alpha: 0.14 })
  .circle(0, 0, 17).fill({ color: WHITE, alpha: 0.32 }).stroke({ color: WHITE, width: 2, alpha: 0.8 });

const boomerangs = new Map<string, GraphicsContext>();

/**
 * A fat foam boomerang around its own middle, elbow to the right. `x` moves it, for in the hand. Special ones have a shape
 * of their own: three in a row, a huge one with studs, or one with a bomb in its elbow.
 */
export function boomerangArt(color: number, x = 0, mod?: ModId): GraphicsContext {
  const effect = effectOf(mod);
  const shape = effect === 'freeze' ? undefined : effect;
  const key = `${color} ${x} ${shape}`;
  let g = boomerangs.get(key);
  if (g) return g;
  boomerangs.set(key, g = new GraphicsContext());
  if (shape === 'triple') for (const step of [-12, 0, 12]) bent(g, color, x + step, 0.85);
  else bent(g, color, x, shape === 'giant' ? 1.5 : 1);
  if (shape === 'giant') for (const [along, aside] of [[7, 0], [-4, -13], [-4, 13]]) g.circle(x + along, aside, 4.2).fill(0xffe23d).stroke({ color: INK, width: 2.2 });
  if (shape === 'bomb') {
    g.moveTo(x + 13, -9).quadraticCurveTo(x + 17, -20, x + 24, -17).stroke({ color: INK, width: 5.5, cap: 'round' });
    g.moveTo(x + 13, -9).quadraticCurveTo(x + 17, -20, x + 24, -17).stroke({ color: 0xe6b87d, width: 2.4, cap: 'round' });
    g.circle(x + 9, 0, 11.5).fill(0x23263a).stroke({ color: INK, width: 3 }).circle(x + 5, -4, 3.2).fill({ color: WHITE, alpha: 0.65 });
    g.star(x + 25, -17, 6, 7.5, 3.5).fill(0xffe23d).stroke({ color: 0xff4526, width: 2 });
  }
  return g;
}

function bent(g: GraphicsContext, color: number, x: number, k: number): void {
  const path = (lift: number) => g.moveTo(x - 9 * k, (-16 + lift) * k).lineTo(x + 2 * k, (-7 + lift) * k)
    .quadraticCurveTo(x + 11 * k, lift * k, x + 2 * k, (7 + lift) * k).lineTo(x - 9 * k, (16 + lift) * k);
  const round = { cap: 'round', join: 'round' } as const;
  path(0).stroke({ color: INK, width: 18 * k, ...round });
  path(0).stroke({ color: mix(color, INK, 0.28), width: 12 * k, ...round });
  path(-1).stroke({ color, width: 9.5 * k, ...round });
  // White tips, so the spinning reads.
  for (const side of [-1, 1]) g.moveTo(x - 9 * k, side * 16 * k).lineTo(x - 6 * k, side * 13.5 * k).stroke({ color: WHITE, width: 11.5 * k, ...round });
  g.moveTo(x, -10 * k).quadraticCurveTo(x + 7 * k, -4 * k, x + 6 * k, 0).stroke({ color: WHITE, width: 2.8 * k, alpha: 0.85, cap: 'round' });
}

/** Where the hand holds one, from the middle of the body. */
export const HELD = 27;

/** Every one they have is still out there, or the new one isn't here yet. Until then they can't attack. */
export const emptyHanded = ({ shots }: Pick<Round, 'shots'>, { seat, weapon, cooldown, hand }: Pick<Player, 'seat' | 'weapon' | 'cooldown' | 'hand'>): boolean =>
  weapon === 'boomerang' && (hand !== undefined ? hand <= 0 : cooldown > 0 || shots.some(({ kind, owner }) => kind === 'boomerang' && owner === seat));

/** Drawn pointing right from the middle of the body, so the muzzle sits on the line of fire. */
export const weaponArt: Record<WeaponId, GraphicsContext> = {
  grenade: new GraphicsContext()
    .roundRect(12, -7, 18, 14, 5).fill(0xf4622a).stroke(edge)
    .roundRect(14, -4.5, 11, 3, 1.5).fill({ color: WHITE, alpha: 0.6 })
    .roundRect(27, -9, 8, 18, 3.5).fill(0xffc93a).stroke(edge)
    .ellipse(33, 0, 1.8, 5).fill(INK),
  hammer: new GraphicsContext()
    .roundRect(10, -4, 22, 8, 3.5).fill(0xc47b3b).stroke(edge)
    .roundRect(24, -17, 16, 34, 6).fill(0xffcf33).stroke(edge)
    .roundRect(27, -14, 10, 6, 2.5).fill(0xff4a55)
    .roundRect(27, 8, 10, 6, 2.5).fill(0xff4a55)
    .roundRect(26, -4, 4, 8, 2).fill({ color: WHITE, alpha: 0.55 }),
  boomerang: boomerangArt(0xffcf33, HELD),
  laser: new GraphicsContext()
    .roundRect(8, -6, 15, 12, 5).fill(0xf4f7ff).stroke(edge)
    .roundRect(20, -3.5, 16, 7, 2).fill(0x39406b).stroke(edge)
    .roundRect(11, -10, 11, 5, 2).fill(0x39406b).stroke({ ...edge, width: 1.8 })
    .circle(37, 0, 4.5).fill(0xff4557).stroke(edge)
    .circle(36, -1.5, 1.5).fill(WHITE),
  // A fork with an orb between its two ends.
  yank: new GraphicsContext()
    .roundRect(8, -4, 13, 8, 3.5).fill(0x39406b).stroke(edge)
    .moveTo(36, -12).quadraticCurveTo(20, -14, 20, 0).quadraticCurveTo(20, 14, 36, 12).stroke({ color: INK, width: 8.5, cap: 'round' })
    .moveTo(36, -12).quadraticCurveTo(20, -14, 20, 0).quadraticCurveTo(20, 14, 36, 12).stroke({ color: 0xf4f7ff, width: 4, cap: 'round' })
    .circle(33, 0, 6.5).fill(YANKY).stroke(edge)
    .circle(31, -2, 1.8).fill(WHITE),
  spear: spearArt(42),
};

export const MUZZLE: Record<WeaponId, number> = { grenade: 47 * BODY, hammer: 52 * BODY, boomerang: 48 * BODY, laser: 50 * BODY, yank: 50 * BODY, spear: 50 * BODY };
