import { distance, type Vec2 } from '@hookblast/physics';
import { floorUnder } from '../sim/queries';
import { BLAST_RADIUS, BODY_RADIUS, DT, TUNING } from '../sim/tuning';
import { HEIGHT, WIDTH, type Block, type Player, type Round } from '../sim/types';
import { roll, type Mind } from './mind';
import { begin, rehearse, type Move, type Outcome } from './moves';
import { floorAt, floorsOf, gripOn, inside, type Floor } from './survey';

interface Grip {
  block: Block;
  spot: Vec2;
}

/** Hookable spots within reach, nearest to where the bot wants to be first. */
function grips(round: Round, { position }: Player, goal: Vec2, count: number): Grip[] {
  return round.blocks
    .filter(({ kind, y }) => kind !== 'net' && y < (round.water ?? HEIGHT))
    .map(block => ({ block, spot: gripOn(block, position) }))
    .filter(({ spot }) => {
      const reach = distance(spot, position);
      return reach < TUNING.hookLength - 25 && reach > 50 && spot.y < position.y + 40;
    })
    .map(grip => ({
      ...grip, cost: distance(grip.spot, goal) + (grip.spot.y > position.y ? 150 : 0) - (grip.block.kind === 'anchor' ? 80 : 0),
    }))
    .sort((a, b) => a.cost - b.cost)
    // Neighbouring planks are the same idea.
    .filter(({ spot }, i, all) => all.findIndex(other => distance(other.spot, spot) < 45) === i)
    .slice(0, count);
}

const swing = (to: number, { block, spot }: Grip, jumps: readonly number[], hang = false): Move =>
  ({ to, jumps, hook: block.velocity ? { spot, block: block.id, from: { x: block.x, y: block.y }, hang } : { spot, hang } });

/** Every way back to safety worth a thought, the obvious ones first. */
function ways(round: Round, mind: Mind): Move[] {
  const self = round.players[mind.seat];
  const { position: { x, y } } = self;
  const floors = floorsOf(round)
    .map(floor => ({
      floor, cost: Math.abs(inside(floor, x) - x) + Math.max(0, y - floor.y) * 1.3 + (floor.right - floor.left < 60 ? 60 : 0),
    }))
    .sort((a, b) => a.cost - b.cost).slice(0, 3).map(({ floor }) => floor);
  const canJump = self.grounded || self.airJumpsUsed < TUNING.allowedAirJumps;
  const plain = floors.flatMap(floor =>
    (canJump ? [[0], [], [12], [26]] : [[]]).map((jumps): Move => ({ to: inside(floor, x), jumps, drift: floor.velocity?.x })));
  const home = floors[0] ? { x: inside(floors[0], x), y: floors[0].y } : { x: WIDTH / 2, y: HEIGHT / 3 };
  const ropes = grips(round, self, home, 5);
  const swings = ropes.flatMap((grip, i) =>
    (canJump ? i < 2 ? [[0], [], [24]] : [[0], []] : [[]]).map(jumps => swing(home.x, grip, jumps)));
  const showy: Move[] = [];
  if (self.cooldown < 20) {
    const away = Math.sign(x - home.x) || 1;
    if (self.weapon === 'vortex') {
      for (const { spot } of ropes.slice(0, 1)) {
        showy.push({ to: home.x, jumps: [], blast: { aim: { x: spot.x - x, y: spot.y - y }, below: Infinity } });
      }
    } else {
      const below = self.weapon === 'scatter' ? Infinity : BLAST_RADIUS * 0.6;
      showy.push(...[0.6, 0.2].map(side => ({ to: home.x, jumps: [], blast: { aim: { x: away * side, y: 1 }, below } })));
      if (canJump) showy.push({ to: home.x, jumps: [30], blast: { aim: { x: away * 0.5, y: 1 }, below } });
    }
  }
  const last = ropes.map(grip => swing(grip.spot.x, grip, [], true));
  return roll(mind) < mind.skill.tricks * 0.5 ? [...showy, ...swings, ...plain, ...last] : [...plain, ...swings, ...showy, ...last];
}

/** How good it would be to end up there. */
function worth(round: Round, { end, position, ticks }: Outcome): number {
  if (end === 'lost') return ticks;
  const dry = Math.min(300, (round.water ?? HEIGHT) - position.y);
  if (end === 'flying') return 120 + (floorUnder(round, position) ? 200 : 0) + dry * 0.3;
  if (end === 'hanging') return 250 + dry * 0.5;
  const floor = floorAt(round, position);
  const room = floor ? Math.min(position.x - floor.left, floor.right - position.x, 80) : 0;
  // A floor about to go under is no rescue.
  return 600 + room + dry * 0.5 - ticks - Math.max(0, 90 - dry) * 6;
}

/** Worth at least this much is a landing. */
const LANDING = 600;

/**
 * Look for a way out of a fall. Better players weigh up more ways; anyone may panic. Somebody already
 * hanging on only lets go for a landing, or a drier rope.
 */
export function rescue(round: Round, mind: Mind, hanging = false): void {
  const { skill } = mind;
  const all = ways(round, mind);
  mind.saving = true;
  mind.planAt = round.tick + 10 + skill.reaction;
  if (!all.length) return;
  if (!hanging && roll(mind) < skill.panic) {
    mind.run = begin(all[Math.floor(roll(mind) * Math.min(all.length, 8))], mind);
    mind.hopeful = true;
    return;
  }
  const seen = all.filter(() => roll(mind) < skill.options / all.length);
  let best: { move: Move; value: number } | undefined;
  for (const move of seen.length ? seen : all.slice(0, 1)) {
    const value = worth(round, rehearse(round, mind.seat, begin(move, mind), skill.turn));
    if (!best || value > best.value) best = { move, value };
    if (value > LANDING + 80) break;
  }
  if (hanging && best!.value < worth(round, { end: 'hanging', position: round.players[mind.seat].position, ticks: 0 }) + 40) return;
  mind.run = begin(best!.move, mind);
  mind.hopeful = best!.value >= LANDING;
}

/** A jump or swing from here that ends on another floor, if there is one. */
export function crossing(round: Round, mind: Mind, floor: Floor, goalX: number): Move | undefined {
  const self = round.players[mind.seat];
  const near = inside(floor, self.position.x);
  const drift = floor.velocity?.x;
  const jumps: Move[] = [...new Set([near, inside(floor, goalX)])].flatMap(to => [
    ...[[0], [0, 16], [0, 26], [0, 36]].map(ticks => ({ to, drift, jumps: ticks })),
    { to, drift, jumps: [0, 20], wait: 16 },
  ]);
  const swings = grips(round, self, { x: near, y: floor.y - 60 }, 3).map(grip => swing(near, grip, [0]));
  const blast: Move = {
    to: near, drift, jumps: [0, 24], blast: { aim: { x: Math.sign(self.position.x - near) * 0.35, y: 1 }, below: Infinity },
  };
  const showy = roll(mind) < mind.skill.tricks;
  const blasting = showy && self.weapon !== 'vortex' && !self.cooldown && roll(mind) < mind.style.blasts;
  const all = [...(blasting ? [blast] : []), ...(showy ? [...swings, ...jumps] : [...jumps, ...swings])];
  return all.find(move => {
    const { end, position, ticks } = rehearse(round, mind.seat, begin(move, mind), mind.skill.turn);
    const moved = (drift ?? 0) * ticks * DT;
    return end === 'landed' && Math.abs(position.y + BODY_RADIUS - floor.y) < 6
      && position.x > floor.left + moved - 5 && position.x < floor.right + moved + 5;
  });
}
