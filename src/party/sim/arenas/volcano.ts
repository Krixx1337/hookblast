import { applyImpulse, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { blastFalloff } from '../combat';
import { stagger } from '../motion';
import { alive, emit, random, type State } from '../state';
import { blockDistance, damageBlocks, terrainOf } from '../terrain';
import { METEOR } from '../tuning';
import type { Arena, Layout } from './arena';
import { gridOf, hold, mass, on, over, slab } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const { both, pick } = gridOf(SIZE);

const LAVA = 1030;

const CALDERAS: (() => Layout)[] = [
  // Caldera Bowl: high outer obsidian rims stepping down to a wide, unroofed brittle slag floor in the center.
  () => ({
    blocks: [
      ...both([slab(3, 15, 9), slab(10, 24, 12), hold(2, 20), hold(6, 10), hold(24, 17)]),
      ...mass(22, 24, 16, 2),
    ],
    spawns: [on(5, 15), on(9, 15), on(50, 15), on(54, 15), on(15, 24), on(44, 24)],
    crates: over(7, 16, 43, 52),
  }),
  // Obsidian Spires: four staggered basalt pillars linked by exposed brittle bridges under open sky.
  () => ({
    blocks: [
      ...both([
        slab(4, 21, 6, 5), slab(19, 17, 6, 4), slab(19, 21, 6, 5),
        ...mass(10, 24, 9, 2),
        hold(1, 17), hold(14, 15), hold(27, 12),
      ]),
      ...mass(25, 24, 10, 2),
    ],
    spawns: [on(6, 21), on(53, 21), on(20, 17), on(23, 17), on(36, 17), on(39, 17)],
    crates: over(7, 22, 37, 52),
  }),
];

function meteorImpact(round: State, x: number, y: number): void {
  const position = { x, y };
  emit(round, { type: 'blast', position, radius: METEOR.radius, weapon: 'grenade', owner: 0 });
  for (const player of alive(round)) {
    const offset = sub(player.position, position);
    const strength = blastFalloff(length(offset), METEOR);
    if (!strength) continue;
    const dir = length(offset) > 0 ? normalizeOrZero(offset) : { x: 0, y: -1 };
    const lifted = normalizeOrZero({ x: dir.x, y: dir.y - 0.45 });
    const power = (520 + 1000 * player.wobble) * strength;
    applyImpulse(player, scale(lifted, power));
    player.wobble += 0.18 * strength;
    player.hitAt = round.tick;
    player.footing = 0;
    stagger(player, power);
  }
  const struck = round.blocks.filter(block => block.kind === 'brittle' && !block.broken && blockDistance(block, position) < METEOR.bite);
  damageBlocks(round, struck, position);
}

/** Second World — Volcano: rising lava, obsidian brittle decks, and telegraphed meteor strikes. */
export const volcano: Arena = {
  id: 'volcano',
  name: 'Magma Crater',
  event: 'dry',
  size: SIZE,
  water: LAVA,
  tideAfter: 16,
  build: roll => pick(CALDERAS, roll),
  update(round: State) {
    const { width } = round.size;
    if (!round.meteors) round.meteors = [];
    if (round.over || round.tick <= round.startsAt + 90) return;

    // Spawn a telegraphed volcanic meteor every ~4.5 seconds.
    if ((round.tick - round.startsAt) % 270 === 90 && round.meteors.length < 2) {
      const survivors = alive(round);
      const target = survivors.length ? survivors[Math.floor(random(round) * survivors.length)] : undefined;
      const x = target
        ? Math.max(240, Math.min(width - 240, target.position.x + (random(round) - 0.5) * 260))
        : 320 + random(round) * (width - 640);
      round.meteors.push({ id: round.nextId++, x: Math.round(x), y: -40, warn: METEOR.warn });
    }

    const world = terrainOf(round).bodies;
    const lava = round.water ?? LAVA;
    round.meteors = round.meteors.filter(meteor => {
      if (meteor.warn > 0) {
        meteor.warn -= 1;
        return true;
      }
      const from = { x: meteor.x, y: meteor.y };
      const to = { x: meteor.x, y: meteor.y + METEOR.speed };
      const hit = world.castSegment(from, to);
      if (hit) {
        meteorImpact(round, meteor.x, from.y + (to.y - from.y) * hit.fraction);
        return false;
      }
      meteor.y = to.y;
      if (meteor.y >= lava) {
        meteorImpact(round, meteor.x, lava);
        return false;
      }
      return true;
    });
  },
};
