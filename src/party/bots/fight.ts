import { distance, length, sub, type Vec2 } from '@hookblast/physics';
import { physicsAt } from '../sim/physics';
import { against, aimAt, coast, floorBelow, floorUnder, hookTarget, traceShot } from '../sim/queries';
import { mates } from '../sim/rules';
import type { Body } from '../sim/state';
import { blockDistance, isWeak, strandedBy } from '../sim/terrain';
import { BODY_RADIUS, CRATE, DT } from '../sim/tuning';
import type { Block, Input, Player, Round } from '../sim/types';
import { pointing, turnTo } from './hand';
import { lootFor } from './loot';
import { roll, wander, type Mind, type Sight } from './mind';
import { chooseRival, hunting, splash } from './paint';
import { incoming as noticed } from './reads';
import { tilesOf } from './scene';
import { orb } from './orb';
import { choosePrey, snipe, snipeOf } from './snipe';
import { floorAt } from './survey';
import { heave, heaving } from './spear';
import { flick, toss } from './toss';

/** Pick somebody to go after. What a bot likes matters most, then grudges, and never three on one. */
export function chooseTarget(round: Round, mind: Mind): void {
  const { seat, style, target, skill } = mind;
  const self = round.players[seat];
  if (round.bomb) {
    if (round.bomb.holder === seat) {
      const rivals = against(round, seat).filter(({ out }) => !out);
      rivals.sort((a, b) => distance(a.position, self.position) - distance(b.position, self.position));
      mind.target = rivals[0]?.seat;
    } else {
      // Another runner: whoever gets hit is easier to catch, and hits do nothing to the carrier.
      const runners = against(round, seat).filter(({ seat: other, out }) => !out && other !== round.bomb!.holder);
      runners.sort((a, b) => distance(a.position, self.position) - distance(b.position, self.position));
      mind.target = runners[0]?.seat ?? round.bomb.holder;
    }
    return;
  }
  if (round.rules.strike === 'catch') return choosePrey(round, mind);
  if (target !== undefined && !round.players[target].out && round.tick < mind.targetUntil) return;
  mind.targetUntil = round.tick + 90 + skill.think + Math.floor(roll(mind) * 150);
  if (round.paint) {
    mind.target = chooseRival(round, mind);
    return;
  }
  let best = -Infinity;
  mind.target = undefined;
  for (const rival of against(round, seat)) {
    if (rival.out) continue;
    const near = Math.max(0, 1 - distance(rival.position, self.position) / 800);
    const score = style.prey(round, self, rival) * 0.8 + near * 0.45 + mind.grudge[rival.seat] * 0.5 - mind.heat[rival.seat] * 0.55
      - (rival.seat === target ? 0.35 : 0) - (rival.driver.kind === 'human' ? skill.mercy : 0) + roll(mind) * 0.6;
    if (score > best) [best, mind.target] = [score, rival.seat];
  }
}

/** Where a rival will be, judging from how they looked a moment ago. */
export function expect(round: Round, { position, velocity, grounded, hanging }: Sight, ticks: number, lead: number): Vec2 {
  // A swing comes back: don't follow it out.
  if (hanging) return { x: position.x + velocity.x * 0.08, y: position.y + velocity.y * 0.08 };
  const time = ticks * DT * lead;
  const x = position.x + velocity.x * time;
  if (grounded) return { x, y: position.y };
  const guess = coast(round, { position, velocity }, ticks, lead);
  const floor = floorUnder(round, { x: guess.x, y: Math.min(guess.y, position.y) });
  return { x: guess.x, y: floor ? Math.min(guess.y, floor.y - BODY_RADIUS) : guess.y };
}

/** How long bots leave someone alone after a hook let go of them. */
const MERCY_TICKS = 45;

const nothing = { fire: false, hook: false };

/** Aim, trigger and rival hook. `free` is false while the hook is busy with something else. */
export function fight(round: Round, mind: Mind, free: boolean): Pick<Input, 'aim' | 'fire' | 'hook'> {
  const self = round.players[mind.seat];
  // Only grenades paint.
  if (round.paint && self.weapon === 'grenade' && !hunting(round, mind)) return splash(round, mind);
  const { grenade, hammer, spear } = physicsAt(round, self.position, self.mod);
  const { target, skill, sights, style } = mind;
  if (target === undefined) return { ...nothing, aim: self.aim };
  const sight = sights[0][target];
  const late = sights.length - 1;

  const lifting = self.weapon === 'spear' && self.charge !== undefined && heaving(mind);
  if (free && !lifting && wantsToGrab(round, mind, sight)) {
    const spot = expect(round, sight, late + 5, mind.lead);
    const off = turnTo(mind, sub(spot, self.position), skill.turn);
    const ready = off < 0.05 && self.hook.phase === 'idle' && !self.previousHook;
    if (ready) {
      const caught = hookTarget(round, mind.seat, pointing(mind));
      if (caught?.kind === 'player') mind.grabUntil = round.tick + 12;
      mind.grabAt = round.tick + (caught?.kind === 'player' ? 40 + roll(mind) * 120 / (0.2 + style.grabs) : 15);
      return { aim: pointing(mind), fire: false, hook: caught?.kind === 'player' };
    }
    return { ...nothing, aim: pointing(mind) };
  }

  const { weapon } = self;
  const tossing = weapon !== 'laser' && (self.charge !== undefined || !!mind.toss?.spinning || !!mind.toss?.tapping || noticed(round, mind) !== undefined);
  const busy = weapon === 'laser' ? snipeOf(mind).firesAt !== undefined : weapon === 'boomerang' && tossing || lifting;
  const gift = free && !busy ? wantedCrate(round, mind) : undefined;
  if (gift) {
    const off = turnTo(mind, sub(gift, self.position), skill.turn);
    const hook = off < 0.05 && !self.previousHook;
    if (hook) {
      mind.grabUntil = round.tick + 12;
      mind.crateAt = round.tick + 60;
    }
    return { aim: pointing(mind), fire: false, hook };
  }
  if (weapon === 'laser') return snipe(round, mind);
  if (weapon === 'boomerang') return toss(round, mind);
  if (weapon === 'yank') return orb(round, mind);
  const big = weapon === 'spear' ? heave(round, mind) : undefined;
  if (big) return big;
  const melee = weapon === 'hammer';
  const incoming = melee && !self.cooldown && skill.tricks > 0.3
    ? round.shots.find(({ kind, owner, position, age, resting }) => owner !== mind.seat && !mates(round, owner, mind.seat) && (!resting || kind === 'yank') && age > skill.reaction && distance(position, self.position) < hammer.range) : undefined;
  if (incoming) {
    // Return to sender.
    const off = turnTo(mind, sub(incoming.position, self.position), skill.turn);
    return { aim: pointing(mind), fire: off < 0.55, hook: false };
  }
  const reach = distance(self.position, sight.position);
  // A spear they don't wind up is a tap.
  const { speed } = weapon === 'spear' ? spear : grenade;
  const flight = speed > 0 ? reach / speed / DT : 0;
  let spot = expect(round, sight, late + (melee ? 2 : flight), mind.lead);
  const floor = floorUnder(round, spot);
  if (floor && weapon === 'grenade') {
    // From underneath there is only the floor to hit.
    spot = mind.atFloor || self.position.y > floor.y + BODY_RADIUS ? undermine(round, floor.y, spot, self.position) : { x: spot.x, y: spot.y - 5 };
  }
  const wanted = melee ? sub(spot, self.position) : aimAt(round, self.position, spot, weapon) ?? sub(spot, self.position);
  const angle = Math.atan2(wanted.y, wanted.x) + mind.miss;
  const off = turnTo(mind, { x: Math.cos(angle), y: Math.sin(angle) }, skill.turn);
  const aim = pointing(mind);
  const urgent = round.bomb?.holder === mind.seat && weapon === 'hammer';
  if (self.cooldown || (!urgent && round.tick < mind.fireAt) || off > (weapon === 'hammer' ? 0.65 : 0.04)) return { ...nothing, aim };

  if (!worthShooting(round, mind, spot, wanted)) {
    mind.fireAt = round.tick + 5;
    return { ...nothing, aim };
  }
  // A duel gets hotter than a brawl.
  const duel = round.players.filter(({ out }) => !out).length === 2 ? 0.6 : 1;
  mind.fireAt = round.tick + (melee ? Math.min(hammer.reload, grenade.reload) : grenade.reload) + skill.rest * style.rest * duel * (0.4 + roll(mind) * 1.2);
  mind.miss = wander(mind) * skill.error;
  mind.lead = 1 + wander(mind) * skill.misjudge;
  // Floor with cracks in it is worth finishing.
  const cracked = !!floor && tilesOf(round).some(tile => tile.cracked && !tile.broken && tile.y === floor.y && Math.abs(middle(tile) - spot.x) < 50);
  mind.atFloor = roll(mind) < style.floorShots + (cracked ? 0.35 : 0);
  return { hook: false, fire: true, aim };
}

/**
 * Where to hit the ground to take away the most floor, best of all the piece somebody is about to stand on.
 * Works from underneath too.
 */
function undermine(round: Round, y: number, victim: Vec2, from: Vec2): Vec2 {
  const ground = tilesOf(round).filter(tile => tile.kind === 'brittle' && !tile.broken
    && Math.abs(middle(tile) - victim.x) < 200 && tile.y >= y - 1 && tile.y < y + 100);
  const { bite } = physicsAt(round, victim).blast;
  let best = { x: victim.x, y: y + 2 };
  let most = 0;
  for (const { x: left, y: top, width, height } of ground) {
    const point = { x: left + width / 2, y: from.y > top + height ? top + height - 2 : top + 2 };
    if (top > y + 1 || Math.abs(point.x - victim.x) > 85) continue;
    const struck = ground.filter(tile => blockDistance(tile, point) < bite);
    const gone = struck.filter(isWeak);
    gone.push(...strandedBy(ground, gone));
    const support = ground.some(tile => Math.abs(middle(tile) - victim.x) < tile.width / 2 && !gone.includes(tile)) ? 0 : 3;
    // From the near side, and not right under them: that would toss them clear of the hole.
    // Cracks are only half the work, and floor that shakes goes without help.
    const value = gone.filter(({ crumbleAt }) => crumbleAt === undefined).length * 0.5
      + struck.filter(tile => !gone.includes(tile)).length * 0.2 + support + (Math.abs(point.x - victim.x) > 30 ? 0.5 : 0)
      + ((from.x - victim.x) * (point.x - victim.x) > 0 ? 0.3 : 0);
    if (value > most) [most, best] = [value, point];
  }
  return best;
}

const middle = ({ x, width }: Block): number => x + width / 2;

function worthShooting(round: Round, mind: Mind, spot: Vec2, wanted: Vec2): boolean {
  const self = round.players[mind.seat];
  const reach = distance(self.position, spot);
  if (self.weapon === 'hammer') return reach < physicsAt(round, self.position, self.mod).hammer.range * (round.bomb?.holder === mind.seat ? 1.08 : 0.92);
  if (self.weapon !== 'grenade' && self.weapon !== 'spear') return false;
  const { position, hits } = traceShot(round, mind.seat, wanted, self.weapon);
  // Next to somebody does nothing.
  if (self.weapon === 'spear') return hits !== undefined;
  // Do not blow up in your own face, or saw off your own branch.
  if (distance(self.position, position) < 85) return false;
  return distance(position, spot) < (mind.atFloor ? 50 : 75) || hits !== undefined;
}

/** Rivals move while the hook flies, so not from the very end of it. */
const grabRange = (round: Round, { position }: Player): number => physicsAt(round, position).move.hookLength - 40;

/** A crate close enough to reel in instead of walking over. */
export function wantedCrate(round: Round, mind: Mind): Vec2 | undefined {
  const self = round.players[mind.seat];
  if (round.tick < mind.crateAt || self.hook.phase !== 'idle') return undefined;
  const crate = lootFor(round, self).find(({ position }) => {
    const reach = distance(position, self.position);
    return reach < grabRange(round, self) - 20 && reach > CRATE.reach * 2 && position.y > 30;
  });
  if (!crate) return undefined;
  // Not everybody thinks of it every time.
  if (roll(mind) > mind.style.crates * (0.3 + mind.skill.tricks)) {
    mind.crateAt = round.tick + 40;
    return undefined;
  }
  return { x: crate.position.x, y: crate.position.y + (crate.falling ? 10 : 0) };
}

function wantsToGrab(round: Round, mind: Mind, sight: Sight): boolean {
  if (!round.rules.hook) return false;
  const self = round.players[mind.seat];
  // No use pulling somebody in with empty hands.
  if (self.weapon === 'boomerang' && !self.hand) return false;
  const { target, style, skill } = mind;
  const reach = distance(self.position, sight.position);
  // The rules allow hooking someone over and over. Bots don't, or three of them would never let you play.
  if (round.tick - ((round.players[target!] as Body).flungAt ?? -Infinity) < MERCY_TICKS) return false;
  if (round.bomb) {
    if (round.bomb.holder !== mind.seat) return false;
    return reach < grabRange(round, self) && reach > 110 && round.players[target!].heldBy === undefined && round.bomb.cooldown <= 12;
  }
  if (round.tick < mind.grabAt) return false;
  if (reach > grabRange(round, self) || reach < 90 || round.players[target!].heldBy !== undefined) return false;
  // With one hit enough, being pulled in is the end of it. Now and then is plenty.
  if (self.weapon === 'boomerang' && roll(mind) > 0.2) {
    mind.grabAt = round.tick + 90;
    return false;
  }
  // Nothing beats grabbing somebody in the middle of their rescue.
  if (style.grabs > 0.5 && !sight.grounded && !floorBelow(round, sight.position)) return true;
  if (roll(mind) < 0.12 && roll(mind) > style.grabs * (0.4 + skill.tricks)) {
    // Thought about it, shot instead.
    mind.grabAt = round.tick + 60;
    return false;
  }
  return style.grabs > 0.5 || throwSide(round, self, sight.position) !== 0;
}

/** Which way a rival pulled past this player would drop into the water. 0 when neither. */
function throwSide(round: Round, self: Player, from: Vec2): number {
  const side = Math.sign(self.position.x - from.x) || 1;
  return [90, 180, 270].some(dx => !floorBelow(round, { x: self.position.x + side * dx, y: self.position.y })) ? side : 0;
}

/** Holding a rival: run for the nearest drop with them in tow, and let go as they fly past. */
export function drag(round: Round, mind: Mind): Input {
  const self = round.players[mind.seat];
  const victim = round.players[self.holding!];
  mind.grabUntil = 0;
  const away = Math.sign(self.position.x - victim.position.x) || 1;
  const floor = floorAt(round, self.position);
  const room = floor ? (away > 0 ? floor.right - self.position.x : self.position.x - floor.left) : 0;
  const held = round.tick - (self as Body).grabbedAt;
  const passing = held > 8 && distance(self.position, victim.position) < 105;
  const doomed = !floorBelow(round, coast(round, victim, 24));
  // Too long, and they slip out by themselves without the throw.
  const thrown = length(victim.velocity) > 330 && passing && (doomed || room > 420) || held > 62;
  // Swing the free gun around for the follow-up.
  const off = turnTo(mind, sub(victim.position, self.position), mind.skill.turn);
  const point = self.weapon === 'hammer' && !self.cooldown && distance(self.position, victim.position) < 130;
  if (thrown || point) mind.fireAt = Math.min(mind.fireAt, round.tick + 6);
  return {
    move: room > 45 || !floor ? away : 0, jump: self.grounded && roll(mind) < 0.05 + 0.1 * mind.skill.tricks,
    aim: pointing(mind), hook: !thrown, fire: self.weapon === 'boomerang' ? flick(round, mind, off) : point,
  };
}

/** Held by a rival: shoot them, and pull the other way. */
export function struggle(round: Round, mind: Mind, steer: number): Input {
  const self = round.players[mind.seat];
  const holder = round.players[self.heldBy!];
  const off = turnTo(mind, sub(holder.position, self.position), mind.skill.turn);
  const away = Math.sign(self.position.x - holder.position.x) || 1;
  const fire = self.weapon === 'boomerang' ? flick(round, mind, off) : off < 0.15 && !self.cooldown && round.tick >= mind.fireAt - 40;
  return {
    move: steer || away, jump: !self.previousJump && roll(mind) < 0.04 + mind.skill.tricks * 0.12, aim: pointing(mind), hook: false, fire,
  };
}
