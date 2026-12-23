import { distance, type Vec2 } from '@hookblast/physics';
import { floorUnder } from '../sim/queries';
import { BLAST_RADIUS, BODY_RADIUS, DT, TUNING } from '../sim/tuning';
import { HEIGHT, WIDTH, type Block, type Player, type Round } from '../sim/types';
import { roll, type Mind } from './mind';
import { begin, rehearse, type Move, type Outcome } from './moves';
import { adrift, floorAt, floorsOf, gripOn, inside, nameOf, type Floor } from './survey';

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

const swing = (to: number, { block, spot }: Grip, jumps: readonly number[], { hang = false, over }: { hang?: boolean; over?: number }): Move =>
  ({ to, jumps, hook: { spot, hang, over, ...(block.velocity && { block: block.id, from: { x: block.x, y: block.y } }) } });

/** How far one goes along a ceiling at a time. */
const CRAWL = 120;

/** Every way back to safety worth a thought, the obvious ones first. */
function ways(round: Round, mind: Mind, hanging: boolean): Move[] {
  const self = round.players[mind.seat];
  const { position: { x, y } } = self;
  const floors = floorsOf(round)
    .map(floor => ({
      floor, cost: Math.abs(inside(floor, x) - x) + Math.max(0, y - floor.y) * 1.3 + (floor.right - floor.left < 60 ? 60 : 0)
        + (adrift(floor, inside(floor, x)) ? 500 : 0),
    }))
    .sort((a, b) => a.cost - b.cost).slice(0, 3).map(({ floor }) => floor);
  const canJump = self.grounded || self.airJumpsUsed < TUNING.allowedAirJumps;
  const plain = floors.flatMap(floor =>
    (canJump ? [[0], [], [12], [26]] : [[]]).map((jumps): Move => ({ to: inside(floor, x), jumps, drift: floor.velocity?.x })));
  const home = floors[0] ? { x: inside(floors[0], x), y: floors[0].y } : { x: WIDTH / 2, y: HEIGHT / 3 };
  const ropes = grips(round, self, home, 5);
  const swings = ropes.flatMap((grip, i) =>
    (canJump ? i < 2 ? [[0], [], [24]] : [[0], []] : [[]]).map(jumps => swing(home.x, grip, jumps, { over: home.y })));
  const showy: Move[] = [];
  if (self.cooldown < 20 && self.weapon !== 'laser' && self.weapon !== 'hammer' && self.weapon !== 'boomerang') {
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
  // Under a floor: hand over hand along it, to where there is sky above.
  const along = hanging ? [-CRAWL, CRAWL].flatMap(dx => grips(round, { ...self, position: { x: x + dx, y } }, { x: x + dx, y: y - 60 }, 1)) : [];
  const last = [...along, ...ropes].map(grip => swing(grip.spot.x, grip, [], { hang: true }));
  return roll(mind) < mind.skill.tricks * 0.5 ? [...showy, ...swings, ...plain, ...last] : [...plain, ...swings, ...showy, ...last];
}

/** How far it is to the nearest end of the floor overhead. */
function cover(round: Round, { x, y }: Vec2): number {
  const over = floorsOf(round).filter(floor => floor.y < y && floor.left < x && floor.right > x);
  return Math.max(0, ...over.map(({ left, right }) => Math.min(x - left, right - x)));
}

/** How good it would be to end up there. */
function worth(round: Round, { end, position, ticks }: Outcome): number {
  if (end === 'lost') return ticks;
  const dry = Math.min(300, (round.water ?? HEIGHT) - position.y);
  if (end === 'flying') return 120 + (floorUnder(round, position) ? 200 : 0) + dry * 0.3;
  if (end === 'hanging') return 250 + dry * 0.5 - cover(round, position) * 0.4;
  const floor = floorAt(round, position);
  const room = floor ? Math.min(position.x - floor.left, floor.right - position.x, 80) : 0;
  // A floor about to go under, or out of the picture, is no rescue.
  return 600 + room + dry * 0.5 - ticks - Math.max(0, 90 - dry) * 6 - (floor && adrift(floor, position.x) ? 400 : 0);
}

/** Worth at least this much is a landing. */
const LANDING = 600;

/**
 * Look for a way out of a fall. Better players weigh up more ways; anyone may panic. Somebody already
 * hanging on only lets go for a landing, or a drier rope.
 */
export function rescue(round: Round, mind: Mind, hanging = false): void {
  const { skill } = mind;
  const all = ways(round, mind, hanging);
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
  // The longer it dangles, the bigger the leap it dares.
  const waited = hanging && mind.run ? mind.run.age - 90 : 0;
  const patience = waited > 0 ? -60 - waited : 40;
  if (hanging && best!.value < worth(round, { end: 'hanging', position: round.players[mind.seat].position, ticks: 0 }) + patience) return;
  mind.run = begin(best!.move, mind);
  mind.hopeful = best!.value >= LANDING;
}

/**
 * A jump or swing from here that ends on another floor, if there is one. When `anywhere`, any dry floor
 * will do if that one is out of reach.
 */
export function crossing(round: Round, mind: Mind, here: Floor, floor: Floor, goalX: number, anywhere: boolean): Move | undefined {
  const self = round.players[mind.seat];
  const near = inside(floor, self.position.x);
  const drift = floor.velocity?.x;
  const jumps: Move[] = [...new Set([near, inside(floor, goalX)])].flatMap(to => [
    ...[[0], [0, 16], [0, 26], [0, 36]].map(ticks => ({ to, drift, jumps: ticks })),
    { to, drift, jumps: [0, 20], wait: 16 },
  ]);
  const swings = grips(round, self, { x: near, y: floor.y - 60 }, anywhere ? 6 : 3)
    .flatMap(grip => (anywhere ? [[0], [0, 22], []] : [[0]]).map(ticks => swing(near, grip, ticks, { over: floor.y })));
  const blast: Move = {
    to: near, drift, jumps: [0, 24], blast: { aim: { x: Math.sign(self.position.x - near) * 0.35, y: 1 }, below: Infinity },
  };
  const showy = roll(mind) < mind.skill.tricks;
  const blasting = self.weapon !== 'laser' && self.weapon !== 'vortex' && self.weapon !== 'hammer' && self.weapon !== 'boomerang' && !self.cooldown && (anywhere || showy && roll(mind) < mind.style.blasts);
  const all = [...(blasting && showy ? [blast] : []), ...(showy ? [...swings, ...jumps] : [...jumps, ...swings]), ...(blasting && !showy ? [blast] : [])];
  // Without water a long way down is just a long way down.
  const horizon = round.water === undefined && floor.y > here.y + 120 ? 110 : undefined;
  let second: Move | undefined;
  for (const move of all) {
    const { end, position, ticks } = rehearse(round, mind.seat, begin(move, mind), mind.skill.turn, horizon);
    if (end !== 'landed') continue;
    const moved = (drift ?? 0) * ticks * DT;
    if (Math.abs(position.y + BODY_RADIUS - floor.y) < 6 && position.x > floor.left + moved - 5 && position.x < floor.right + moved + 5) return move;
    if (!anywhere || second) continue;
    const other = floorAt(round, position);
    if (other && nameOf(other) !== nameOf(here) && !other.velocity && (round.water ?? HEIGHT) - other.y > 120) second = move;
  }
  return second;
}

/** A swing on a rope that comes right by somebody and doesn't end in the water. */
export function swingBy(round: Round, mind: Mind, goal: Vec2): Move | undefined {
  const self = round.players[mind.seat];
  const middle = { x: (self.position.x + goal.x) / 2, y: Math.min(self.position.y, goal.y) - 200 };
  const beyond = goal.x + Math.sign(goal.x - self.position.x) * 120;
  for (const grip of grips(round, self, middle, 4)) {
    for (const jumps of self.grounded ? [[0], []] : [[]]) {
      const move = swing(beyond, grip, jumps, {});
      let nearest = Infinity;
      const { end, position } = rehearse(round, mind.seat, begin(move, mind), mind.skill.turn, 50, spot => { nearest = Math.min(nearest, distance(spot, goal)); });
      if (nearest < 90 && end !== 'lost' && floorUnder(round, position)) return move;
    }
  }
  return undefined;
}
