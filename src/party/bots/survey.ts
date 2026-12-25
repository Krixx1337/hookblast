import { clamp, type Vec2 } from '@hookblast/physics';
import { BODY_RADIUS } from '../sim/tuning';
import type { Block, Round } from '../sim/types';

/** A run of floor without gaps. */
export interface Floor {
  left: number;
  right: number;
  y: number;
  /** Set when it moves. */
  velocity?: Vec2;
}

const STANDABLE = new Set<Block['kind']>(['solid', 'brittle', 'raft', 'belt', 'spring']);
const surveys = new WeakMap<Round, { tick: number; floors: Floor[] }>();

/** Every floor above the water with room to stand on it. Shared by all bots in a tick. */
export function floorsOf(round: Round): Floor[] {
  const known = surveys.get(round);
  if (known?.tick === round.tick) return known.floors;
  const blocks = round.blocks.filter(({ kind }) => kind !== 'weight' && kind !== 'anchor');
  const floors: Floor[] = [];
  const pieces = blocks
    .filter(({ kind, y }) => STANDABLE.has(kind) && y > 20 && y < (round.water ?? round.size.height) - 6)
    .flatMap(top => open(top, blocks))
    .sort((a, b) => a.y - b.y || a.left - b.left);
  for (const piece of pieces) {
    const last = floors.at(-1);
    if (last && last.y === piece.y && piece.left - last.right < 1.5) last.right = Math.max(last.right, piece.right);
    else if (piece.right > 10 && piece.left < round.size.width - 10) floors.push(piece);
  }
  surveys.set(round, { tick: round.tick, floors });
  return floors;
}

/** The parts of a block's top that nothing rests on. */
function open({ x, y, width, velocity }: Block, blocks: readonly Block[]): Floor[] {
  let free: Floor[] = [{ left: x, right: x + width, y, velocity }];
  for (const above of blocks) {
    // Less headroom than a body needs counts as covered.
    if (above.y >= y || above.y + above.height <= y - 2 * BODY_RADIUS) continue;
    const from = above.x;
    const to = above.x + above.width;
    if (to <= x || from >= x + width) continue;
    free = free.flatMap(part => (to <= part.left || from >= part.right ? [part]
      : [{ ...part, right: from }, { ...part, left: to }].filter(({ left, right }) => right - left > 6)));
  }
  return free;
}

/** The floor a body stands on, or hovers just above. */
export function floorAt(round: Round, { x, y }: Vec2, reach = 8): Floor | undefined {
  return floorsOf(round).find(floor => x > floor.left - 13 && x < floor.right + 13 && floor.y - y - 14 > -4 && floor.y - y - 14 < reach);
}

/** Whether standing here soon means riding out of the picture. */
export function adrift({ size }: Round, { velocity }: Floor, x: number): boolean {
  const soon = x + (velocity?.x ?? 0) * 1.4;
  return velocity !== undefined && (soon < 70 || soon > size.width - 70);
}

/** The closest x with both feet on this floor. */
export const inside = ({ left, right }: Floor, x: number, margin = 30): number =>
  right - left < margin * 2 ? (left + right) / 2 : clamp(x, left + margin, right - margin);

/** The point of a block closest to a body, slightly inside so a hook surely bites. */
export function gripOn({ x, y, width, height }: Block, from: Vec2): Vec2 {
  const inset = Math.min(12, width / 2, height / 2);
  return { x: clamp(from.x, x + inset, x + width - inset), y: clamp(from.y, y + inset, y + height - inset) };
}

/** Roughly what one jump, or a jump and a swing, can cover. */
const LEAP = { across: 330, up: 300 };

/** A name for a floor that lasts until it moves or breaks. */
export const nameOf = ({ left, y }: Floor): string => `${Math.round(left)},${Math.round(y)}`;

/** The next floor on the way from one to another, in hops a jumper can make, avoiding `barred` ones. */
export function wayTo(round: Round, from: Floor, goal: Floor, barred: ReadonlySet<string>): Floor | undefined {
  const floors = floorsOf(round).filter(floor => floor === from || !barred.has(nameOf(floor)));
  if (!floors.includes(goal)) return undefined;
  const cost = new Map<Floor, number>([[goal, 0]]);
  // Outwards from the goal, cheapest first, until it reaches the bot's own floor.
  const open = [goal];
  while (open.length) {
    open.sort((a, b) => cost.get(b)! - cost.get(a)!);
    const floor = open.pop()!;
    if (floor === from) break;
    for (const other of floors) {
      const across = Math.max(0, floor.left - other.right, other.left - floor.right);
      if (other === floor || across > LEAP.across || other.y - floor.y > LEAP.up) continue;
      const total = cost.get(floor)! + 150 + across + Math.abs(other.y - floor.y) * 0.5;
      if (total >= (cost.get(other) ?? Infinity)) continue;
      if (!cost.has(other)) open.push(other);
      cost.set(other, total);
    }
  }
  const step = (floor: Floor) => {
    const across = Math.max(0, floor.left - from.right, from.left - floor.right);
    return across > LEAP.across || from.y - floor.y > LEAP.up ? Infinity : cost.get(floor)! + across + Math.abs(from.y - floor.y) * 0.5;
  };
  let best: Floor | undefined;
  for (const floor of cost.keys()) if (floor !== from && step(floor) < (best ? step(best) : Infinity)) best = floor;
  return best;
}
