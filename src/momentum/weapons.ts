import type { Graphics } from 'pixi.js';
import { WEAPONS } from '@hookblast/momentum';
import type { Cue } from './audio';
import { CYAN, INK, WHITE, YELLOW } from './palette';

/** Everything the client knows about one weapon. */
export interface WeaponLook {
  /**
   * Polygons as flat x, y lists, pointing right from the player's centre.
   * Used both in the player's hand and as the HUD icon.
   */
  shape: readonly (readonly number[])[];
  /** Muzzle flash in world pixels, and seconds. */
  flash: { length: number; width: number; life: number };
  sparks: { count: number; speed: number; spread: number };
  /** How hard firing squashes the player and knocks the weapon back, 0..1. */
  kick: number;
  /** Lines for hitscan shots. `streak` is the visible share of the path. */
  tracer: { width: number; life: number; streak: number };
  /** Keeps a flame burning at the muzzle for as long as it fires. */
  jet?: boolean;
  /** Draws the projectile, if it has one. */
  projectile(g: Graphics, x: number, y: number, velocityX: number, velocityY: number, time: number): void;
  sounds: readonly Cue[];
}

function drawGrenade(g: Graphics, x: number, y: number, velocityX: number, velocityY: number, time: number): void {
  g.moveTo(x - velocityX * 0.045, y - velocityY * 0.045).lineTo(x, y).stroke({ width: 7, color: YELLOW, alpha: 0.45, cap: 'round' });
  g.circle(x, y, 8).fill(YELLOW).stroke({ width: 3, color: INK });
  g.moveTo(x + 5, y - 6).lineTo(x + 10, y - 12).stroke({ width: 3, color: INK });
  g.star(x + 11, y - 13, 5, 6, 2.5, time * 20).fill(WHITE);
}

function drawOrb(g: Graphics, x: number, y: number, velocityX: number, velocityY: number, time: number): void {
  g.moveTo(x - velocityX * 0.03, y - velocityY * 0.03).lineTo(x, y).stroke({ width: 14, color: YELLOW, alpha: 0.25, cap: 'round' });
  g.circle(x, y, 11).fill(INK).stroke({ width: 3, color: YELLOW });
  for (const turn of [0, Math.PI]) {
    const angle = time * 18 + turn;
    g.moveTo(x + Math.cos(angle) * 17, y + Math.sin(angle) * 17).arc(x, y, 17, angle, angle + 1.7)
      .stroke({ width: 3, color: YELLOW, cap: 'round' });
  }
}

/** A thin spinning disc, tilted into its flight. */
function drawDisc(g: Graphics, x: number, y: number, velocityX: number, velocityY: number, time: number): void {
  g.moveTo(x - velocityX * 0.05, y - velocityY * 0.05).lineTo(x, y).stroke({ width: 9, color: CYAN, alpha: 0.45, cap: 'round' });
  g.circle(x, y, 13).fill(INK).circle(x, y, 10).fill(CYAN).circle(x, y, 5).fill(INK);
  for (let i = 0; i < 3; i += 1) {
    const angle = time * 26 + i * Math.PI * 2 / 3;
    g.moveTo(x + Math.cos(angle) * 11, y + Math.sin(angle) * 11).lineTo(x + Math.cos(angle + 0.5) * 20, y + Math.sin(angle + 0.5) * 20);
  }
  g.stroke({ width: 4, color: WHITE, cap: 'round' });
}

const GRENADE: WeaponLook = {
  shape: [[12, -4, 28, -4, 28, 4, 12, 4], [25, -8, 34, -8, 34, 8, 25, 8]],
  flash: { length: 26, width: 22, life: 0.07 },
  sparks: { count: 6, speed: 380, spread: 0.7 },
  kick: 0.35,
  tracer: { width: 4, life: 0.08, streak: 0.4 },
  projectile: drawGrenade,
  sounds: [{ sample: 'launcher', volume: 0.5, rate: 1 }],
};

/** One entry per weapon id. Anything missing looks and sounds like a grenade launcher. */
const LOOKS: Readonly<Partial<Record<string, WeaponLook>>> = {
  grenade: GRENADE,
  shotgun: {
    shape: [[10, -6, 34, -6, 34, -1, 10, -1], [10, 1, 34, 1, 34, 6, 10, 6], [17, -9, 23, -9, 23, 9, 17, 9]],
    flash: { length: 62, width: 74, life: 0.09 },
    sparks: { count: 10, speed: 620, spread: 0.6 },
    kick: 1,
    tracer: { width: 5, life: 0.1, streak: 0.5 },
    projectile: drawGrenade,
    sounds: [{ sample: 'explosion', volume: 0.42, rate: 1.7, length: 0.3 }, { sample: 'launcher', volume: 0.5, rate: 0.7 }],
  },
  gatling: {
    shape: [[8, -8, 19, -8, 19, 8, 8, 8], [19, -7, 38, -7, 38, -4, 19, -4], [19, -1.5, 38, -1.5, 38, 1.5, 19, 1.5], [19, 4, 38, 4, 38, 7, 19, 7]],
    flash: { length: 24, width: 12, life: 0.05 },
    sparks: { count: 1, speed: 340, spread: 0.5 },
    kick: 0.12,
    tracer: { width: 3, life: 0.07, streak: 0.3 },
    jet: true,
    projectile: drawGrenade,
    sounds: [{ sample: 'launcher', volume: 0.2, rate: 1.9, length: 0.09 }],
  },
  vortex: {
    shape: [[10, -4, 23, -4, 23, 4, 10, 4], [21, -4, 32, -12, 37, -8, 28, 0, 37, 8, 32, 12, 21, 4]],
    flash: { length: 20, width: 34, life: 0.1 },
    sparks: { count: 5, speed: 200, spread: 1.4 },
    kick: 0.25,
    tracer: { width: 4, life: 0.08, streak: 0.4 },
    projectile: drawOrb,
    sounds: [{ sample: 'respawn', volume: 0.45, rate: 0.7, length: 0.35 }, { sample: 'airJump', volume: 0.35, rate: 0.55 }],
  },
  blink: {
    shape: [[10, -3, 22, -3, 22, 3, 10, 3], [20, -9, 27, -12, 36, -9, 40, 0, 36, 9, 27, 12, 20, 9, 25, 4, 29, 0, 25, -4]],
    flash: { length: 30, width: 18, life: 0.07 },
    sparks: { count: 5, speed: 420, spread: 0.4 },
    kick: 0.2,
    tracer: { width: 4, life: 0.08, streak: 0.4 },
    projectile: drawDisc,
    sounds: [{ sample: 'airJump', volume: 0.45, rate: 1.7 }, { sample: 'launcher', volume: 0.25, rate: 1.6, length: 0.12 }],
  },
};

export function weaponLook(weapon: string): WeaponLook {
  return Object.hasOwn(LOOKS, weapon) ? LOOKS[weapon]! : GRENADE;
}

/** Seconds. Faster weapons are ready again before a cue could be read, so theirs would only flicker. */
const READABLE_RELOAD = 0.2;
const TOO_FAST = new Set<string>(WEAPONS.filter(({ reload }) => reload < READABLE_RELOAD).map(({ id }) => id));

/** Reload progress to show: 0..1, where 1 is ready. */
export function shownReload(weapon: string, progress: number): number {
  return TOO_FAST.has(weapon) ? 1 : progress;
}
