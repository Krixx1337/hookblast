import { AlphaFilter, BlurFilter, Container, Graphics } from 'pixi.js';
import { TILE } from '../../sim/tuning';
import type { Round } from '../../sim/types';
import { INK, mix, WHITE } from '../style';
import type { Scenery } from './look';
import { arch, bulbs, palm, ringFloat } from './scenery';

/** What stands behind each part of the big playground, so you know where you are. Nobody can touch it, so it is pale and a little out of focus. */

const FLOOR = 44 * TILE;
const SEA = 1590;
/** Feet go into the floor by this much. */
const SUNK = 12;
const PARTY = [0xff7f93, 0xffc65a, 0x8fe08a, 0x6fc3ff, 0xc09bff];

function pole(g: Graphics, x: number, top: number, width: number, color: number): void {
  g.roundRect(x - width / 2, top, width, FLOOR + SUNK - top, width / 2).fill(color).stroke({ color: mix(color, INK, 0.35), width: 3 });
  g.roundRect(x - width / 4, top + 6, width / 5, FLOOR - top - 12, width / 10).fill({ color: WHITE, alpha: 0.5 });
}

function parasol(x: number, scale: number, color: number): Graphics {
  const g = new Graphics();
  g.rect(-4, -150, 8, 150 + SUNK).fill(0xe8d9ee);
  g.moveTo(-112, -136).quadraticCurveTo(0, -270, 112, -136).closePath().fill(color).stroke({ color: mix(color, INK, 0.3), width: 3 });
  g.moveTo(-38, -136).quadraticCurveTo(0, -270, 38, -136).closePath().fill(0xfffaf4);
  g.position.set(x, FLOOR);
  g.scale.set(scale);
  return g;
}

/** Flags on a line from pole to pole, all the way down the runway. */
function flags(from: number, to: number, count: number, high: number): Graphics {
  const g = new Graphics();
  const step = (to - from) / count;
  const top = FLOOR - high;
  for (let i = 0; i <= count; i++) {
    pole(g, from + i * step, top - 14, 14, 0xf4f0ff);
    if (i === count) break;
    const x = from + i * step;
    g.moveTo(x, top).quadraticCurveTo(x + step / 2, top + 90, x + step, top).stroke({ color: 0xffffff, width: 4 });
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      const y = top + 180 * t * (1 - t);
      g.poly([x + step * t - 17, y, x + step * t + 17, y, x + step * t, y + 42]).fill(PARTY[(i * 8 + k) % PARTY.length]);
    }
  }
  return g;
}

/** Holds up the weight. `x` is what it hangs from. */
function crane(left: number, right: number, x: number, y: number): Graphics {
  const g = new Graphics();
  const [main, line] = [0xffc94a, 0xa9692a];
  for (const leg of [left, right]) {
    g.rect(leg - 22, y, 44, FLOOR + SUNK - y).fill({ color: main, alpha: 0.35 }).stroke({ color: main, width: 9 });
    for (let at = y; at < FLOOR - 40; at += 64) g.moveTo(leg - 22, at).lineTo(leg + 22, at + 64).moveTo(leg + 22, at).lineTo(leg - 22, at + 64);
    g.stroke({ color: main, width: 6 });
  }
  g.roundRect(left - 60, y - 34, right - left + 120, 34, 8).fill(main).stroke({ color: line, width: 3 });
  for (let at = left - 40; at < right + 30; at += 56) g.poly([at, y - 32, at + 22, y - 32, at + 6, y - 2, at - 16, y - 2]);
  g.fill(mix(INK, main, 0.35));
  return g.roundRect(x - 30, y - 44, 60, 50, 10).fill(0xff7f93).stroke({ color: line, width: 3 });
}

/** The hoop that blew the bubble, stuck in the floor by its handle. */
function wand(x: number, y: number, r: number): Graphics {
  const [main, light] = [0xb57bff, 0xe6d0ff];
  const g = new Graphics();
  pole(g, x, y + r + 8, 30, main);
  g.circle(x, y, r + 18).stroke({ color: mix(main, INK, 0.35), width: 34 }).circle(x, y, r + 18).stroke({ color: main, width: 27 });
  return g.beginPath().arc(x, y, r + 23, Math.PI * 1.08, Math.PI * 1.62).stroke({ color: light, width: 7, cap: 'round' });
}

function balloons(x: number, colors: readonly number[]): Graphics {
  const g = new Graphics();
  const tops = [[-46, -250], [38, -290], [-4, -350]] as const;
  for (const [dx, dy] of tops) g.moveTo(x, FLOOR + SUNK).quadraticCurveTo(x + dx * 0.2, FLOOR + dy * 0.5, x + dx, FLOOR + dy + 40).stroke({ color: 0xffffff, width: 3 });
  tops.forEach(([dx, dy], i) => {
    const color = colors[i % colors.length];
    g.ellipse(x + dx, FLOOR + dy, 36, 44).fill(color).stroke({ color: mix(color, INK, 0.3), width: 3 });
    g.ellipse(x + dx - 12, FLOOR + dy - 16, 8, 12).fill({ color: WHITE, alpha: 0.7 });
  });
  return g;
}

export function playgroundLandmarks({ blocks, areas }: Round): Scenery {
  const at = (col: number) => col * TILE;
  const middle = at(83);
  const craneHalf = 10 * TILE;
  const firstPivot = blocks.find(b => b.pivot)?.pivot;
  const craneLeft = firstPivot ? firstPivot.x - craneHalf : at(102);
  const lights = bulbs([
    // From the last flag to the gate, and on to the crane.
    [at(59), FLOOR - 230, middle - 340, FLOOR - 215, 45], [middle + 340, FLOOR - 215, craneLeft, FLOOR - 300, 40],
  ], 0xffffff, PARTY);
  const view = new Container();
  view.addChild(
    // Slingshot Gauntlet: beach islands, and floats in the water gaps.
    palm(at(6), FLOOR + SUNK, 1.9, 0xc98d5a, 0x5fcf86), palm(at(18.5), FLOOR + SUNK, 1.5, 0xc98d5a, 0x5fcf86), palm(at(29.5), FLOOR + SUNK, 1.25, 0xc98d5a, 0x5fcf86),
    parasol(at(8), 1, 0xff7f93), ringFloat(at(13), SEA + 6, 46, 0xff8fb0, WHITE), ringFloat(at(24), SEA + 6, 54, 0x6fc3ff, 0xfff0a8),
    // Velocity Track runway.
    flags(at(37), at(59), 4, 230),
    // Sparring Hub: a gate right in the middle.
    // Not in every colour, or it gets lost in the rainbow.
    lights.view, arch(middle, FLOOR + SUNK, 390, 76, [0xff6fa3, 0xfffaf4]),
    ...blocks.flatMap(({ pivot }) => (pivot ? [crane(pivot.x - craneHalf, pivot.x + craneHalf, pivot.x, pivot.y)] : [])),
    ...areas.map(({ x, y, radius }) => wand(x, y, radius)),
    balloons(at(163), [0xff9ec4, 0x9be0ff, 0xffe08a]), balloons(at(176), [0xc9a6ff, 0x9bf0c0, 0xff9ec4]),
  );
  view.filters = [new BlurFilter({ strength: 2.5, quality: 2, resolution: 0.5 }), new AlphaFilter({ alpha: 0.62 })];
  return { view, update: lights.update };
}
