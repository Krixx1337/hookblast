import { AlphaFilter, BlurFilter, Container, Graphics } from 'pixi.js';
import { TILE } from '../../sim/tuning';
import type { Round } from '../../sim/types';
import { INK, mix, WHITE } from '../style';
import type { Scenery } from './look';
import { arch, cloud, palm, ringFloat } from './scenery';

/** What stands behind each part of the big playground, so you know where you are. Nobody can touch it, so it is pale and a little out of focus. */

/** Feet go into the floor by this much. */
const SUNK = 12;

function parasol(x: number, y: number, scale: number, color: number): Graphics {
  const g = new Graphics();
  g.rect(-4, -150, 8, 150 + SUNK).fill(0xe8d9ee);
  g.moveTo(-112, -136).quadraticCurveTo(0, -270, 112, -136).closePath().fill(color).stroke({ color: mix(color, INK, 0.3), width: 3 });
  g.moveTo(-38, -136).quadraticCurveTo(0, -270, 38, -136).closePath().fill(0xfffaf4);
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}

/** Holds up the weight. `x` is what it hangs from. */
function crane(left: number, right: number, x: number, y: number, floor: number): Graphics {
  const g = new Graphics();
  const [main, line] = [0xffc94a, 0xa9692a];
  for (const leg of [left, right]) {
    g.rect(leg - 22, y, 44, floor + SUNK - y).fill({ color: main, alpha: 0.35 }).stroke({ color: main, width: 9 });
    for (let at = y; at < floor - 40; at += 64) g.moveTo(leg - 22, at).lineTo(leg + 22, at + 64).moveTo(leg + 22, at).lineTo(leg - 22, at + 64);
    g.stroke({ color: main, width: 6 });
  }
  g.roundRect(left - 60, y - 34, right - left + 120, 34, 8).fill(main).stroke({ color: line, width: 3 });
  for (let at = left - 40; at < right + 30; at += 56) g.poly([at, y - 32, at + 22, y - 32, at + 6, y - 2, at - 16, y - 2]);
  g.fill(mix(INK, main, 0.35));
  return g.roundRect(x - 30, y - 44, 60, 50, 10).fill(0xff7f93).stroke({ color: line, width: 3 });
}

function balloons(x: number, y: number, colors: readonly number[]): Graphics {
  const g = new Graphics();
  const tops = [[-46, -250], [38, -290], [-4, -350]] as const;
  for (const [dx, dy] of tops) g.moveTo(x, y + SUNK).quadraticCurveTo(x + dx * 0.2, y + dy * 0.5, x + dx, y + dy + 40).stroke({ color: 0xffffff, width: 3 });
  tops.forEach(([dx, dy], i) => {
    const color = colors[i % colors.length];
    g.ellipse(x + dx, y + dy, 36, 44).fill(color).stroke({ color: mix(color, INK, 0.3), width: 3 });
    g.ellipse(x + dx - 12, y + dy - 16, 8, 12).fill({ color: WHITE, alpha: 0.7 });
  });
  return g;
}

/** Brick, with two bands round the top and a puff of steam. */
function chimney(x: number, y: number, height: number, width: number): Graphics {
  const [main, band] = [0xd9a08c, 0xfff1e4];
  const g = new Graphics();
  const top = y - height;
  const half = (at: number) => width / 2 * (0.72 + 0.28 * at / height);
  cloud(g, x + width * 0.5, top - 34, width / 150);
  cloud(g, x + width * 1.5, top - 120, width / 210);
  g.poly([x - half(0), top, x + half(0), top, x + half(height), y + SUNK, x - half(height), y + SUNK]).fill(main).stroke({ color: mix(main, INK, 0.35), width: 3 });
  for (const at of [34, 84]) g.rect(x - half(at), top + at, half(at) * 2, 24).fill(band);
  return g.roundRect(x - half(0) - 10, top - 8, half(0) * 2 + 20, 24, 8).fill(mix(main, INK, 0.2));
}

/** Drawn around its own middle, so that it can turn. */
function gear(x: number, y: number, r: number, teeth: number, color: number): Graphics {
  const g = new Graphics();
  const points = Array.from({ length: teeth * 4 }, (_, i) => {
    const angle = (i + 0.5) / (teeth * 4) * Math.PI * 2;
    const reach = i % 4 < 2 ? r : r * 0.82;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  }).flat();
  g.poly(points).fill(color).stroke({ color: mix(color, INK, 0.35), width: 4, join: 'round' });
  g.circle(0, 0, r * 0.56).fill(mix(color, WHITE, 0.4)).circle(0, 0, r * 0.2).fill(mix(color, INK, 0.35));
  g.position.set(x, y);
  return g;
}

/** A temple gate: two posts, a beam and a roof that turns up at the ends. */
function gate(x: number, y: number, width: number, height: number): Graphics {
  const [main, roof] = [0xf08a72, 0x7d7a9c];
  const g = new Graphics();
  const [half, top] = [width / 2, y - height];
  for (const side of [-1, 1]) {
    const foot = x + side * half;
    g.poly([foot - side * 16 - 20, top, foot - side * 16 + 20, top, foot + 24, y + SUNK, foot - 24, y + SUNK]).fill(main);
    g.rect(foot - 32, y - 34, 64, 34 + SUNK).fill(roof);
  }
  g.rect(x - half - 34, top + 96, width + 68, 34).rect(x - 18, top, 36, 100).fill(mix(main, INK, 0.12));
  const wing = half + 110;
  return g.moveTo(x - wing, top - 52).quadraticCurveTo(x, top + 14, x + wing, top - 52).lineTo(x + wing - 26, top + 20).quadraticCurveTo(x, top + 46, x - wing + 26, top + 20).closePath()
    .fill(roof).stroke({ color: mix(roof, INK, 0.3), width: 3 });
}

function pine(x: number, y: number, scale: number): Graphics {
  const leaf = 0x7fc4b4;
  const g = new Graphics().rect(-16, -70, 32, 70 + SUNK).fill(0xb08a78);
  for (const [foot, wide, high] of [[-44, 140, 170], [-150, 112, 150], [-244, 82, 136]]) {
    g.moveTo(0, foot - high).quadraticCurveTo(wide * 0.4, foot - high * 0.35, wide, foot).quadraticCurveTo(0, foot + 26, -wide, foot).quadraticCurveTo(-wide * 0.4, foot - high * 0.35, 0, foot - high)
      .fill(leaf).stroke({ color: mix(leaf, INK, 0.25), width: 3 });
    const [low, side] = [foot - high * 0.42, wide * 0.42];
    g.moveTo(0, foot - high).lineTo(side, low).quadraticCurveTo(side * 0.5, low + 26, side * 0.2, low + 4).quadraticCurveTo(-side * 0.3, low + 34, -side, low).closePath().fill(WHITE);
  }
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}

export function playgroundLandmarks({ blocks, size, water = size.height }: Round): Scenery {
  const at = (col: number) => col * TILE;
  /** The ground there, or else the water. */
  const ground = (x: number) => Math.min(water, ...blocks.filter(b => b.kind === 'solid' && b.x <= x && x < b.x + b.width && b.y + b.height >= size.height).map(b => b.y));
  /** Something with its feet on the ground at a column. */
  const stand = <T>(col: number, draw: (x: number, y: number) => T): T => draw(at(col), ground(at(col)));
  const palms = ([[31.5, 1.7], [47, 1.35], [66, 1.9]] as const).map(([col, scale]) => stand(col, (x, y) => palm(x, y + SUNK, scale, 0xc98d5a, 0x5fcf86)));
  const gears = [gear(at(20.5), at(38), 120, 12, 0x9fb4d6), gear(at(24.4), at(41.2), 70, 7, 0xffc98a)];
  const view = new Container();
  view.addChild(
    // Spring Works.
    stand(10.5, (x, y) => chimney(x, y, 520, 120)), stand(6.5, (x, y) => chimney(x, y, 400, 90)), ...gears,
    // Lagoon.
    ...palms, stand(62, (x, y) => parasol(x, y, 1, 0xff7f93)), ringFloat(at(42), water + 6, 50, 0xff8fb0, WHITE), ringFloat(at(56), water + 6, 46, 0x6fc3ff, 0xfff0a8),
    // Picnic Hill.
    stand(86, (x, y) => arch(x + at(3), y + SUNK, 250, 56, [0xff6fa3, 0xfffaf4])),
    stand(74, (x, y) => balloons(x, y, [0xff9ec4, 0x9be0ff, 0xffe08a])), stand(98.5, (x, y) => balloons(x, y, [0xc9a6ff, 0x9bf0c0, 0xff9ec4])),
    // Bell Temple.
    stand(115, (x, y) => gate(x, y, 400, 390)),
    // Hot Quarry.
    ...blocks.flatMap(({ pivot }) => (pivot ? [crane(pivot.x - at(4), pivot.x + at(4), pivot.x, pivot.y, ground(pivot.x))] : [])),
    // Ice Vault.
    stand(161, (x, y) => pine(x, y, 1.45)), stand(168.5, (x, y) => pine(x, y, 1.1)),
  );
  view.filters = [new BlurFilter({ strength: 2.5, quality: 2, resolution: 0.5 }), new AlphaFilter({ alpha: 0.62 })];
  return {
    view,
    update(time) {
      // Teeth in teeth: the small one is quicker, the other way round.
      gears[0].rotation = time * 0.2;
      gears[1].rotation = -time * 0.2 * 12 / 7;
    },
  };
}
