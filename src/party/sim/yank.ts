import { distance, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { hit, walled } from './combat';
import { pushBall } from './events';
import { physicsAt } from './physics';
import { canHurt } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, type State } from './state';
import { blockAt } from './terrain';
import { HURT_RADIUS } from './tuning';
import type { Seat, Shot } from './types';

/**
 * The Yank Orb: it sticks to walls and floors, and soon, or when its owner says so, pulls in rivals and balls around it.
 * Whoever or whatever it hits itself is pulled back the way it came, and it goes off right there.
 */

/** This near its middle there is no side to pull from. */
const INSIDE = 24;

/** In the water, or over the middle where everybody has a half. */
export const lost = (round: State, { position, owner }: Shot): boolean => position.y >= (round.water ?? Infinity) || outOfHalf(round, position.x, owner);

/** Pull in everyone around an orb, who can't be its owner or a partner. `struck` is what it hit. */
export function yank(round: State, { position, velocity, owner }: Shot, struck?: Seat | 'ball'): void {
  const center = { ...position };
  const { reach, core } = physicsAt(round, center).yank;
  const back = scale(normalizeOrZero(velocity), -1);
  const wayFrom = (spot: Vec2, direct: boolean): Vec2 => (direct ? back : distance(spot, center) < INSIDE ? { x: 0, y: -1 } : normalizeOrZero(sub(center, spot)));
  emit(round, { type: 'blast', position: center, radius: reach, weapon: 'yank', owner });
  for (const rival of alive(round)) {
    const far = distance(rival.position, center);
    if (far >= reach || !canHurt(round, owner, rival.seat)) continue;
    const direct = struck === rival.seat;
    // Catching and taking out needs a hit or nearly one, and nothing in between.
    const solid = direct || far < core && !walled(round, rival.position, center);
    hit(round, rival, owner, 'yank', wayFrom(rival.position, direct), 1, { solid });
  }
  const { ball } = round;
  if (ball && distance(ball.position, center) < reach) pushBall(round, { by: owner, weapon: 'yank', way: wayFrom(ball.position, struck === 'ball'), strength: 0.6 });
}

/** What an orb or a spear hit in flight. */
export function struckBy(round: State, { kind, owner, position }: Shot): Seat | 'ball' | undefined {
  const { radius } = physicsAt(round, position)[kind === 'spear' ? 'spear' : 'yank'];
  const [rival] = alive(round).filter(({ seat, position: at }) => canHurt(round, owner, seat) && distance(at, position) < HURT_RADIUS + radius)
    .sort((a, b) => distance(a.position, position) - distance(b.position, position));
  if (rival) return rival.seat;
  return round.ball && distance(round.ball.position, position) < round.ball.radius + radius + 0.01 ? 'ball' : undefined;
}

/** An orb that hit something, or whose time is up. */
export function landOrb(round: State, orb: Shot): void {
  if (lost(round, orb)) {
    emit(round, { type: 'fizzle', seat: orb.owner, position: { ...orb.position } });
    return;
  }
  const struck = orb.resting ? undefined : struckBy(round, orb);
  if (struck !== undefined || orb.resting || !stick(round, orb)) yank(round, orb, struck);
}

/** Leave an orb or a spear on the wall or floor it hit. False if it is not at one, because its time ran out in the air. */
export function stick(round: State, orb: Shot): boolean {
  if (!orb.wall) return false;
  const { position } = orb;
  const block = blockAt(round, position);
  round.shots.push(Object.assign(orb, {
    resting: true, age: 0, velocity: { x: 0, y: 0 }, ...(block && { stuckTo: { block: block.id, x: position.x - block.x, y: position.y - block.y } }),
  }));
  return true;
}

/** Keep a stuck orb or spear where it is, also on something that moves. False once it goes off: its time is up, or what it is stuck to is gone. */
export function hang(round: State, orb: Shot, lasts = physicsAt(round, orb.position)[orb.kind === 'spear' ? 'spear' : 'yank'].stick): boolean {
  const { stuckTo } = orb;
  orb.age += 1;
  if (stuckTo) {
    const block = round.blocks.find(({ id }) => id === stuckTo.block);
    if (!block || block.broken) return false;
    orb.position = { x: block.x + stuckTo.x, y: block.y + stuckTo.y };
  }
  return orb.age < lasts && !lost(round, orb);
}
