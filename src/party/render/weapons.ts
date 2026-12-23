import { GraphicsContext } from 'pixi.js';
import type { WeaponId } from '../sim/types';
import { BODY } from './frame';
import { INK, WHITE } from './style';

const edge = { color: INK, width: 2.4, join: 'round' } as const;

/** Drawn pointing right from the middle of the body, so the muzzle sits on the line of fire. */
export const weaponArt: Record<WeaponId, GraphicsContext> = {
  grenade: new GraphicsContext()
    .roundRect(12, -7, 18, 14, 5).fill(0xf4622a).stroke(edge)
    .roundRect(14, -4.5, 11, 3, 1.5).fill({ color: WHITE, alpha: 0.6 })
    .roundRect(27, -9, 8, 18, 3.5).fill(0xffc93a).stroke(edge)
    .ellipse(33, 0, 1.8, 5).fill(INK),
  scatter: new GraphicsContext()
    .roundRect(9, -6, 14, 12, 4).fill(0xe8edf5).stroke(edge)
    .rect(13, -6, 4, 12).fill(0x2f6fe0)
    .poly([19, -6, 35, -13, 35, 13, 19, 6]).fill(0xff3b52).stroke(edge)
    .poly([21, -4, 32, -8.5, 32, -5, 21, -1.5]).fill({ color: WHITE, alpha: 0.5 })
    .ellipse(35, 0, 4, 13).fill(0xffe066).stroke(edge)
    .ellipse(35.5, 0, 2, 9).fill(INK),
  vortex: new GraphicsContext()
    .roundRect(10, -6, 17, 12, 6).fill(0x5b2ad0).stroke(edge)
    .roundRect(15, -9, 4, 18, 2).fill(0x35e6e0).stroke({ ...edge, width: 1.8 })
    .roundRect(21, -8, 4, 16, 2).fill(0x35e6e0).stroke({ ...edge, width: 1.8 })
    .circle(32, 0, 8).fill(0xb98cff).stroke(edge)
    .circle(30, -2.5, 2.6).fill(WHITE),
  hammer: new GraphicsContext()
    .roundRect(10, -4, 22, 8, 3.5).fill(0xc47b3b).stroke(edge)
    .roundRect(24, -17, 16, 34, 6).fill(0xffcf33).stroke(edge)
    .roundRect(27, -14, 10, 6, 2.5).fill(0xff4a55)
    .roundRect(27, 8, 10, 6, 2.5).fill(0xff4a55)
    .roundRect(26, -4, 4, 8, 2).fill({ color: WHITE, alpha: 0.55 }),
  boomerang: new GraphicsContext()
    .moveTo(14, -15)
    .quadraticCurveTo(39, -11, 37, 0)
    .quadraticCurveTo(39, 11, 14, 15)
    .quadraticCurveTo(26, 6, 25, 0)
    .quadraticCurveTo(26, -6, 14, -15)
    .closePath()
    .fill(0x2be7e2).stroke(edge)
    .moveTo(18, -11)
    .quadraticCurveTo(34, -8, 33, 0)
    .quadraticCurveTo(34, 8, 18, 11)
    .quadraticCurveTo(27, 5, 27, 0)
    .quadraticCurveTo(27, -5, 18, -11)
    .closePath()
    .fill({ color: WHITE, alpha: 0.45 })
    .circle(31, 0, 5.5).fill(0xffcf33).stroke({ ...edge, width: 2 })
    .circle(30, -1.5, 1.8).fill(WHITE),
  laser: new GraphicsContext()
    .roundRect(8, -6, 15, 12, 5).fill(0xf4f7ff).stroke(edge)
    .roundRect(20, -3.5, 16, 7, 2).fill(0x39406b).stroke(edge)
    .roundRect(11, -10, 11, 5, 2).fill(0x39406b).stroke({ ...edge, width: 1.8 })
    .circle(37, 0, 4.5).fill(0xff4557).stroke(edge)
    .circle(36, -1.5, 1.5).fill(WHITE),
};

export const MUZZLE: Record<WeaponId, number> = { grenade: 47 * BODY, scatter: 50 * BODY, vortex: 50 * BODY, hammer: 52 * BODY, boomerang: 48 * BODY, laser: 50 * BODY };
