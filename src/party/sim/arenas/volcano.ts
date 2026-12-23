import { applyImpulse, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { blastFalloff } from '../combat';
import { dropHook } from '../hooks';
import { stagger } from '../motion';
import { alive, emit, random, type State } from '../state';
import { blockDistance, breakBlocks, strandedBy, terrainOf } from '../terrain';
import { BREAK_REACH, HOOK_BREAK, HOOK_LOCK_TICKS } from '../tuning';
import type { Arena, Layout } from './arena';
import { both, box, dig, hold, mass, on, over, pick } from './grid';

const LAVA = 1008;
const METEOR_WARN = 78;
const METEOR_SPEED = 24;
const METEOR_RADIUS = 135;

const CALDERAS: (() => Layout)[] = [
  // 1. Obsidian Arch: wide brittle volcanic bridge, twin basalt towers, lower magma ledges.
  () => ({
    blocks: [
      ...both([
        ...mass(8, 25, 22, 2),
        ...mass(11, 27, 16),
        box('solid', 5, 21, 3, 5),
        ...mass(4, 15, 7, 2),
        ...mass(2, 28, 4),
        hold(12, 10),
        hold(24, 12),
        hold(3, 21),
      ]),
      ...mass(24, 16, 12, 2),
      hold(29, 7),
    ],
    spawns: [on(14, 25), on(23, 25), on(36, 25), on(45, 25), on(26, 16), on(33, 16)],
    crates: over(14, 29, 45),
  }),
  // 2. Twin Cones: two stepped volcanic islands linked by a fragile slag bridge.
  () => ({
    blocks: [
      ...both([
        ...mass(6, 26, 16, 2),
        ...mass(9, 23, 10, 3),
        ...mass(11, 20, 6, 3),
        ...mass(3, 28, 3),
        hold(6, 14),
        hold(21, 12),
      ]),
      ...mass(22, 24, 16, 2),
      ...mass(25, 13, 10),
      hold(29, 6),
    ],
    spawns: [on(13, 20), on(20, 26), on(39, 26), on(46, 20), on(27, 24), on(32, 24)],
    crates: over(14, 29, 45),
  }),
  // 3. Shattered Caldera: three terraced lava-rock decks with a deep center pit.
  () => ({
    blocks: [
      ...dig(
        [...mass(8, 25, 44, 2), ...mass(12, 27, 36)],
        24, 25, 12, 3,
      ),
      ...both([
        ...mass(9, 17, 11, 2),
        ...mass(10, 19, 2, 6),
        ...mass(3, 27, 4),
        hold(5, 16),
        hold(22, 11),
      ]),
      ...mass(25, 13, 10, 2),
      hold(29, 6),
      hold(29, 21),
    ],
    spawns: [on(15, 25), on(21, 25), on(38, 25), on(44, 25), on(13, 17), on(46, 17)],
    crates: over(15, 29, 44),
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
    const power = (680 + 1100 * player.wobble) * strength;
    applyImpulse(player, scale(lifted, power));
    player.wobble += 0.25 * strength;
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
  tideAfter: 16,
  build: roll => pick(CALDERAS, roll),
  update(round: State) {
    if (!round.meteors) round.meteors = [];
    if (round.over || round.tick <= round.startsAt + 90) return;

    // Spawn a telegraphed volcanic meteor every ~3.5 seconds.
    if ((round.tick - round.startsAt) % 210 === 90 && round.meteors.length < 2) {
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
