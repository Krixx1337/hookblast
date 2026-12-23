import { applyImpulse, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { blastFalloff } from '../combat';
import { dropHook } from '../hooks';
import { stagger } from '../motion';
import { alive, emit, random, type State } from '../state';
import { blockDistance, breakBlocks, strandedBy, terrainOf } from '../terrain';
import { BREAK_REACH, HOOK_BREAK, HOOK_LOCK_TICKS } from '../tuning';
import type { Arena, Layout } from './arena';
import { both, hold, mass, on, over, pick, slab } from './grid';

const LAVA = 1008;
const METEOR_WARN = 78;
const METEOR_SPEED = 24;
const METEOR_RADIUS = 135;

const CALDERAS: (() => Layout)[] = [
  // The arch: two basalt decks with a bridge of cooled slag between them.
  () => ({
    blocks: [
      ...both([slab(4, 25, 19), slab(4, 16, 11), hold(12, 9), hold(1, 20)]),
      ...mass(23, 25, 14, 2), slab(23, 16, 14), hold(29, 7),
    ],
    spawns: [on(11, 25), on(19, 25), on(40, 25), on(48, 25), on(26, 16), on(33, 16)],
    crates: over(11, 19, 40, 48),
  }),
  // The twin cones: two islands with crumbling shores, linked by a high bridge.
  () => ({
    blocks: [
      ...both([slab(4, 26, 13), ...mass(17, 26, 4, 2), slab(9, 17, 11), hold(5, 12), hold(21, 10)]),
      ...mass(24, 21, 12, 2), slab(25, 11, 10),
    ],
    spawns: [on(8, 26), on(14, 26), on(45, 26), on(51, 26), on(14, 17), on(45, 17)],
    crates: over(9, 15, 44, 50),
  }),
];

function meteorImpact(round: State, x: number, y: number): void {
  const position = { x, y };
  emit(round, { type: 'blast', position, radius: METEOR_RADIUS, weapon: 'grenade', owner: 0 });
  for (const player of alive(round)) {
    const offset = sub(player.position, position);
    const strength = blastFalloff(length(offset), METEOR_RADIUS);
    if (!strength) continue;
    const dir = length(offset) > 0 ? normalizeOrZero(offset) : { x: 0, y: -1 };
    const lifted = normalizeOrZero({ x: dir.x, y: dir.y - 0.45 });
    const power = (520 + 1000 * player.wobble) * strength;
    applyImpulse(player, scale(lifted, power));
    player.wobble += 0.18 * strength;
    player.hitAt = round.tick;
    player.footing = 0;
    stagger(player, power);
    if (power >= HOOK_BREAK) {
      if (player.hook.phase !== 'idle') player.hookLockedUntil = round.tick + HOOK_LOCK_TICKS;
      dropHook(round, player);
    }
  }
  const broken = round.blocks.filter(block => block.kind === 'brittle' && !block.broken && blockDistance(block, position) < BREAK_REACH * 1.25);
  if (!broken.length) return;
  broken.push(...strandedBy(round.blocks, broken));
  breakBlocks(round, broken, position);
}

/** Second World — Volcano: rising lava, obsidian brittle decks, and telegraphed meteor strikes. */
export const volcano: Arena = {
  id: 'volcano',
  name: 'Magma Crater',
  event: 'dry',
  water: LAVA,
  tideAfter: 21,
  build: roll => pick(CALDERAS, roll),
  update(round: State) {
    if (!round.meteors) round.meteors = [];
    if (round.over || round.tick <= round.startsAt + 90) return;

    // Spawn a telegraphed volcanic meteor every ~4.5 seconds.
    if ((round.tick - round.startsAt) % 270 === 90 && round.meteors.length < 2) {
      const survivors = alive(round);
      const target = survivors.length ? survivors[Math.floor(random(round) * survivors.length)] : undefined;
      const x = target
        ? Math.max(240, Math.min(1680, target.position.x + (random(round) - 0.5) * 260))
        : 320 + random(round) * 1280;
      round.meteors.push({ id: round.nextId++, x: Math.round(x), y: -40, warn: METEOR_WARN });
    }

    const world = terrainOf(round).bodies;
    const lava = round.water ?? LAVA;
    round.meteors = round.meteors.filter(meteor => {
      if (meteor.warn > 0) {
        meteor.warn -= 1;
        return true;
      }
      const from = { x: meteor.x, y: meteor.y };
      const to = { x: meteor.x, y: meteor.y + METEOR_SPEED };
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
