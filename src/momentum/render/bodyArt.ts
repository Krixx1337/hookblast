import { GraphicsContext } from 'pixi.js';
import type { BodyKind } from '@hookblast/momentum';
import type { Look } from '../look';
import { CREAM, CYAN, INK, RED, WHITE, YELLOW } from '../palette';
import { mix } from './color';

/** Everything here is drawn for a radius of 100, facing right; views scale it. */
export const ART_RADIUS = 100;

const ROUND = { join: 'round', cap: 'round' } as const;

/** The outline tells who it belongs to: cream is up for grabs, cyan is yours, red hurts. */
const edgeColor = (look: Look): number => (look === 'mine' ? CYAN : look === 'danger' ? RED : CREAM);

type Draw = (g: GraphicsContext, look: Look) => void;

/** Ink shape with an outline that sits outside it. */
function solid(g: GraphicsContext, shape: (g: GraphicsContext) => void, line: number, width: number, fill = INK): void {
  shape(g);
  g.stroke({ width: width * 2, color: line, ...ROUND });
  shape(g);
  g.fill(fill);
}

function cross(g: GraphicsContext, x: number, y: number, size: number, width: number, color: number): void {
  g.moveTo(x - size, y - size).lineTo(x + size, y + size).moveTo(x + size, y - size).lineTo(x - size, y + size)
    .stroke({ width, color, cap: 'round' });
}

const crate: Draw = (g, look) => {
  const line = edgeColor(look);
  solid(g, (s) => s.roundRect(-84, -84, 168, 168, 14), line, 17);
  const plank = mix(INK, line, 0.24);
  g.rect(-70, -70, 140, 38).rect(-70, -19, 140, 38).rect(-70, 32, 140, 38).fill(plank);
  g.moveTo(-60, -60).lineTo(60, 60).moveTo(60, -60).lineTo(-60, 60).stroke({ width: 22, color: line, cap: 'round' });
  g.moveTo(-60, -60).lineTo(60, 60).moveTo(60, -60).lineTo(-60, 60).stroke({ width: 6, color: INK, cap: 'round' });
};

/** A flying saucer with one big curious eye. The rotors spin on their own. */
const drone: Draw = (g, look) => {
  const line = edgeColor(look);
  g.moveTo(-150, -58).lineTo(-70, -10).moveTo(150, -58).lineTo(70, -10).stroke({ width: 40, color: line, cap: 'round' });
  g.moveTo(-150, -58).lineTo(-70, -10).moveTo(150, -58).lineTo(70, -10).stroke({ width: 14, color: INK, cap: 'round' });
  solid(g, (s) => s.circle(0, 0, 90), line, 18);
  g.moveTo(-46, 70).lineTo(-66, 116).moveTo(46, 70).lineTo(66, 116).stroke({ width: 18, color: line, cap: 'round' });
  g.ellipse(0, 46, 60, 26).fill(mix(INK, line, 0.22));
};

/** An angry little bomb on stubby feet. */
const popper: Draw = (g, look) => {
  const line = look === 'mine' ? CYAN : INK;
  g.ellipse(-46, 104, 34, 20).ellipse(46, 104, 34, 20).fill(INK);
  g.moveTo(26, -92).quadraticCurveTo(44, -146, 88, -140).stroke({ width: 22, color: INK, cap: 'round' });
  g.moveTo(26, -92).quadraticCurveTo(44, -146, 88, -140).stroke({ width: 9, color: CREAM, cap: 'round' });
  solid(g, (s) => s.circle(0, 4, 94), line, 15, YELLOW);
  if (look === 'mine') g.circle(0, 4, 94).stroke({ width: 9, color: INK, alignment: 1 });
  g.roundRect(-8, -108, 58, 34, 8).fill(INK);
  g.arc(0, 4, 78, Math.PI * 0.12, Math.PI * 0.62).stroke({ width: 18, color: 0xf2a500, cap: 'round' });
  g.ellipse(-48, -36, 22, 12).fill({ color: WHITE, alpha: 0.85 });
};

const popperFace: Draw = (g, look) => {
  const lit = look === 'danger';
  for (const side of [-1, 1]) {
    g.ellipse(side * 36, 4, lit ? 25 : 20, lit ? 28 : 21).fill(WHITE).stroke({ width: 7, color: INK });
    g.circle(side * 32, 8, lit ? 8 : 11).fill(INK);
    g.moveTo(side * 70, -36).lineTo(side * 14, -14).stroke({ width: 17, color: INK, cap: 'round' });
  }
  if (lit) {
    g.roundRect(-38, 42, 76, 30, 10).fill(INK);
    g.rect(-28, 48, 14, 9).rect(-7, 48, 14, 9).rect(14, 48, 14, 9).rect(-18, 60, 14, 8).rect(4, 60, 14, 8).fill(WHITE);
  } else g.moveTo(-26, 58).quadraticCurveTo(0, 40, 26, 58).stroke({ width: 11, color: INK, cap: 'round' });
};

/** The mount: open side up, wall below. */
const turret: Draw = (g, look) => {
  const line = edgeColor(look);
  solid(g, (s) => s.poly([-118, 104, -92, 40, 92, 40, 118, 104]), CREAM, 14);
  solid(g, (s) => s.moveTo(-82, 44).arc(0, 44, 82, Math.PI, 0).closePath(), line, 15);
  for (const x of [-78, 78]) g.circle(x, 76, 11);
  g.fill(CREAM);
};

/** Points right, turns around 0,0. */
const turretBarrel: Draw = (g, look) => {
  const line = edgeColor(look);
  solid(g, (s) => s.rect(20, -26, 124, 52).rect(126, -40, 40, 80), line, 13);
  solid(g, (s) => s.circle(0, 0, 52), line, 13);
  g.circle(0, 0, 30).fill(look === 'danger' ? RED : look === 'stunned' ? CREAM : WHITE);
  g.circle(10, 0, look === 'danger' ? 9 : 14).fill(INK);
  g.rect(60, -7, 56, 14).fill(mix(INK, line, 0.45));
};

/** All shoulders and horns. */
const bruiser: Draw = (g, look) => {
  const line = edgeColor(look);
  const horn = look === 'danger' ? RED : CREAM;
  // Hunched back rising to the shoulders, head low and forward.
  solid(g, (s) => s.poly([-104, 74, -112, -10, -78, -84, -4, -108, 66, -84, 98, -34, 98, 40, 70, 78]), line, 13);
  solid(g, (s) => s.roundRect(18, -48, 98, 96, 26), line, 11);
  for (const [y, tipY] of [[-34, -84], [6, -40]]) {
    g.poly([64, y - 16, 128, y - 10, 172, tipY, 140, y + 14, 66, y + 14]).stroke({ width: 16, color: INK, ...ROUND });
    g.poly([64, y - 16, 128, y - 10, 172, tipY, 140, y + 14, 66, y + 14]).fill(horn);
  }
  g.moveTo(-84, -26).quadraticCurveTo(-52, -76, 4, -84).stroke({ width: 13, color: mix(INK, line, 0.4), cap: 'round' });
  for (const [x, y] of [[-70, 40], [-30, 52], [-66, 4]]) g.circle(x, y, 8);
  g.fill(mix(INK, line, 0.5));
  if (look === 'stunned') cross(g, 72, -2, 14, 12, WHITE);
  else {
    g.poly([44, -22, 98, 0, 92, 18, 52, 14]).fill(look === 'mine' ? CYAN : look === 'danger' ? RED : WHITE);
    g.circle(80, 6, 7).fill(INK);
  }
  g.roundRect(56, 26, 56, 14, 5).fill(look === 'danger' ? RED : mix(INK, CREAM, 0.7));
};

const bruiserLeg: Draw = (g, look) => solid(g, (s) => s.roundRect(-22, -8, 44, 40, 10), edgeColor(look), 11);

/** A burr of blades around one slit eye. It always hurts, so it is always red until you own it. */
const hunter: Draw = (g, look) => {
  const mine = look === 'mine';
  const points: number[] = [];
  const spikes: readonly (readonly [number, number])[] = [
    [0, 168], [0.72, 118], [1.35, 142], [2.05, 122], [2.62, 160], [3.66, 160], [4.23, 122], [4.93, 142], [5.56, 118],
  ];
  spikes.forEach(([angle, reach], index) => {
    const next = spikes[(index + 1) % spikes.length][0] + (index === spikes.length - 1 ? Math.PI * 2 : 0);
    const between = (angle + next) / 2;
    points.push(Math.cos(angle) * reach, Math.sin(angle) * reach, Math.cos(between) * 74, Math.sin(between) * 74);
  });
  g.poly(points).stroke({ width: 40, color: mine ? CYAN : INK, join: 'miter' });
  g.poly(points).fill(mine ? INK : RED);
  if (mine) g.poly(points).stroke({ width: 10, color: RED, alignment: 1 });
  g.circle(6, 0, 58).fill(INK);
  g.poly([-22, -26, 56, -4, 58, 6, 10, 26, -16, 12]).fill(mine ? CYAN : WHITE);
  g.ellipse(28, 3, 9, 17).fill(INK);
};

export type Part = 'body' | 'face' | 'barrel' | 'leg' | 'rotor' | 'eye' | 'flash';

const rotor: Draw = (g, look) => { g.ellipse(0, 0, 62, 10).fill({ color: edgeColor(look), alpha: 0.9 }); };

const droneEye: Draw = (g, look) => {
  if (look === 'mine') {
    // Dizzy.
    for (let i = 0; i <= 28; i += 1) {
      const angle = i * 0.5;
      const reach = 5 + i * 1.5;
      if (i === 0) g.moveTo(reach, 0);
      else g.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    g.stroke({ width: 11, color: CYAN, ...ROUND });
    return;
  }
  g.circle(0, 0, 48).fill(WHITE);
  g.circle(13, 0, 24).fill(INK).circle(20, -9, 8).fill(WHITE);
};

/** The rough silhouette in white, laid over a body for a moment when it is hit. */
const FLASH: Readonly<Record<Exclude<BodyKind, 'warden'>, (g: GraphicsContext) => GraphicsContext>> = {
  crate: (g) => g.roundRect(-100, -100, 200, 200, 22),
  drone: (g) => g.circle(0, 0, 108),
  popper: (g) => g.circle(0, 4, 109),
  turret: (g) => g.moveTo(-97, 44).arc(0, 44, 97, Math.PI, 0).closePath(),
  bruiser: (g) => g.poly([-117, 84, -125, -14, -86, -96, -4, -121, 74, -96, 128, -40, 126, 52, 78, 90]),
  hunter: (g) => g.star(0, 0, 9, 160, 84, Math.PI / 2),
};

const ART: Readonly<Record<Exclude<BodyKind, 'warden'>, Partial<Record<Part, Draw>>>> = {
  crate: { body: crate },
  drone: { body: drone, eye: droneEye, rotor },
  popper: { body: popper, face: popperFace },
  turret: { body: turret, barrel: turretBarrel },
  bruiser: { body: bruiser, leg: bruiserLeg },
  hunter: { body: hunter },
};

const cache = new Map<string, GraphicsContext>();

export function bodyArt(kind: Exclude<BodyKind, 'warden'>, part: Part, look: Look): GraphicsContext {
  const key = `${kind}:${part}:${look}`;
  let art = cache.get(key);
  if (!art) {
    art = new GraphicsContext();
    if (part === 'flash') FLASH[kind](art).fill(WHITE);
    else ART[kind][part]?.(art, look);
    cache.set(key, art);
  }
  return art;
}
