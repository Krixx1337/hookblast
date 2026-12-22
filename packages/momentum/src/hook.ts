import type { SimBody } from './bodies';
import { TILE } from './heist-types';
import { dragPlayer, pullPlayer, reelHeavy, reelLight } from './movement';
import { DT, TUNING } from './tuning';
import type { HookTarget, PlayerInput, PlayerState, Vec2 } from './types';
import { add, clampLength, direction, distance, dot, length, scale, sub, sweepCircles } from './vector';
import type { World } from './world';

const { player: PLAYER, hook: HOOK, bodies: BODIES } = TUNING;

/** Where a hook tip ends, and the tile it bites into: -1 for a body or the edge of the level. */
interface Landing extends HookTarget {
  readonly tile: number;
}

const land = ({ position, bodyId }: Landing): HookTarget =>
  ({ position: { ...position }, ...(bodyId !== undefined && { bodyId }) });

/** A held body this far from the player's hands is stuck behind something, and slips. */
const LOST = 110;

/** The terrain hook, and catching and throwing bodies with it. */
export class HookControl {
  /** Extra hook range left over from attaching to a body's near edge. Eases to 0. */
  private slack = 0;
  private slackStep = 0;
  private heading: Vec2 = { x: 1, y: 0 };
  /** Tile the hook sits in, if any. */
  private tile = -1;

  constructor(private readonly world: World) {}

  private get range(): number {
    return HOOK.range * this.world.mods.hookRange;
  }

  preview(aim: Vec2, aimAssist: boolean): HookTarget | undefined {
    const { position, aim: current, alive } = this.world.player;
    if (!alive) return undefined;
    const heading = this.bend(direction(aim, current), aimAssist);
    const tip = add(position, scale(heading, HOOK.launchOffset));
    const hit = this.cast(tip, position, add(position, scale(heading, this.range)), false);
    return hit && land(hit);
  }

  step(input: PlayerInput): void {
    const { player } = this.world;
    const { hook } = player;
    if (!input.hook) {
      if (hook.phase === 'holding') this.throwHeld();
      else if (hook.phase === 'flying' || hook.phase === 'attached') {
        this.world.emit({ type: 'hook-release', position: { ...hook.position } });
      }
      this.set('idle', player.position);
      return;
    }
    if (hook.phase === 'attached' && this.tile >= 0 && this.world.grid.tiles[this.tile] === TILE.empty) {
      this.world.emit({ type: 'hook-release', position: { ...hook.position } });
      this.shakeOff();
    }
    if (hook.phase === 'idle') {
      this.heading = this.bend(player.aim, input.aimAssist);
      this.set('flying', add(player.position, scale(this.heading, HOOK.launchOffset)));
      this.world.emit({ type: 'hook-launch', position: { ...player.position } });
      this.fly(player.position);
    } else if (hook.phase === 'flying') this.fly(hook.position);
    else if (hook.phase === 'retracting') {
      // Stays retracted until the button is released.
      const back = sub(player.position, hook.position);
      const reach = length(back);
      const travel = HOOK.flySpeed * DT / 2;
      hook.position = reach <= travel ? { ...player.position } : add(hook.position, scale(back, travel / reach));
    } else if (hook.phase === 'attached') this.pull();
  }

  private bend(aim: Vec2, aimAssist: boolean): Vec2 {
    return aimAssist ? this.assist(aim) : { ...aim };
  }

  /** Bodies are swept from `bodiesFrom`: on launch that is the player, so close ones are caught too. */
  private fly(bodiesFrom: Vec2): void {
    const { player } = this.world;
    const { hook } = player;
    const from = hook.position;
    let target = add(from, scale(this.heading, HOOK.flySpeed * DT));
    const reach = distance(target, player.position);
    const spent = reach >= this.range;
    if (spent) target = add(player.position, scale(sub(target, player.position), this.range / reach));

    const hit = this.cast(from, bodiesFrom, target, true);
    if (hit) {
      this.set('attached', hit.position, hit.bodyId);
      const excess = distance(player.position, hit.position) - this.range;
      this.slack = hit.bodyId === undefined ? 0 : Math.max(0, excess);
      this.slackStep = this.slack / HOOK.slackTicks;
      this.tile = hit.tile;
      this.world.emit({ type: 'hook-attach', ...land(hit) });
    } else if (spent) {
      this.set('retracting', target);
      this.world.emit({ type: 'hook-miss', position: { ...target } });
    } else hook.position = target;
  }

  /** First body or terrain a hook tip touches between two points. */
  private cast(tip: Vec2, bodiesFrom: Vec2, target: Vec2, bodiesMove: boolean): Landing | undefined {
    // On launch the tip starts ahead of the player, but a body behind a thin wall stays out of reach.
    let nearest = this.world.grid.castSegment(bodiesFrom, target)?.fraction ?? Infinity;
    let hit: Landing | undefined;
    for (const body of this.world.bodies) {
      if (body.held || body.dead) continue;
      // Bodies move later this tick, so a real tip sweeps against where each is about to go.
      const next = bodiesMove ? this.world.motion.nudge(body.position, scale(body.velocity, DT), body.radius) : body.position;
      const at = sweepCircles(bodiesFrom, target, body.position, next, body.radius + HOOK.bodyPadding);
      if (at === undefined || at >= nearest) continue;
      nearest = at;
      hit = { position: { ...body.position }, bodyId: body.id, tile: -1 };
    }
    if (hit) return hit;
    const terrain = this.world.grid.castSegment(tip, target);
    return terrain && { position: terrain.point, tile: terrain.tile };
  }

  private pull(): void {
    const { player } = this.world;
    const { hook } = player;
    this.slack = Math.max(0, this.slack - this.slackStep);
    const body = this.body;
    if (!body) {
      player.velocity = dragPlayer(player.velocity, sub(hook.position, player.position), this.world.control.moveX);
      return;
    }
    const share = this.world.motion.hookShare(body);
    const toBody = sub(body.position, player.position);
    const toPlayer = scale(toBody, -1);
    player.velocity = pullPlayer(player.velocity, toBody, HOOK.pull * share, HOOK.bodyPullSpeed);
    if (this.world.motion.liftable(body)) {
      body.velocity = reelLight(body.velocity, player.velocity, toPlayer, 1 - share);
      this.world.motion.claim(body);
    } else body.velocity = reelHeavy(body.velocity, toPlayer, 1 - share);
  }

  get body(): SimBody | undefined {
    const { bodyId } = this.world.player.hook;
    return bodyId === undefined ? undefined : this.world.bodies.find((body) => body.id === bodyId);
  }

  private set(phase: PlayerState['hook']['phase'], position: Vec2, bodyId?: number): void {
    const { hook } = this.world.player;
    const held = this.body;
    this.slack = 0;
    this.tile = -1;
    if (held) held.held = phase === 'holding';
    hook.phase = phase;
    hook.position = { ...position };
    if (bodyId === undefined) delete hook.bodyId;
    else hook.bodyId = bodyId;
  }

  /** Lets go of whatever the hook has, if anything. A new grab needs a new press. */
  shakeOff(): void {
    const { hook } = this.world.player;
    if (hook.phase !== 'idle') this.set('retracting', hook.position);
  }

  drop(): void {
    this.set('idle', this.world.player.position);
  }

  /** Bends a launch to a visible body near the aim, or to terrain when the straight ray misses. */
  private assist(aim: Vec2): Vec2 {
    const { position } = this.world.player;
    let best: Vec2 | undefined;
    let bestCos: number = HOOK.assistMinCos;
    for (const body of this.world.bodies) {
      if (body.held || body.dead) continue;
      const offset = sub(body.position, position);
      const reach = length(offset);
      if (reach < 1e-6 || reach > this.range) continue;
      const cos = dot(offset, aim) / reach;
      if (cos < bestCos || this.world.grid.castSegment(position, body.position)) continue;
      bestCos = cos;
      best = scale(offset, 1 / reach);
    }
    if (best) return best;
    let left = aim;
    let right = aim;
    for (let index = 0; index <= HOOK.assistSteps; index += 1) {
      for (const ray of [left, right]) {
        const tip = add(position, scale(ray, HOOK.launchOffset));
        if (this.world.grid.castSegment(tip, add(position, scale(ray, this.range - 1)))) return ray;
      }
      const { degreeCos: cos, degreeSin: sin } = HOOK;
      left = { x: left.x * cos - left.y * sin, y: left.x * sin + left.y * cos };
      right = { x: right.x * cos + right.y * sin, y: right.y * cos - right.x * sin };
    }
    return aim;
  }

  /** Keeps a hooked body within range of the player. Lets go only if solids make that impossible. */
  enforceRange(): void {
    const { player } = this.world;
    const body = player.hook.phase === 'attached' ? this.body : undefined;
    if (!body) return;
    player.hook.position = { ...body.position };
    const offset = sub(player.position, body.position);
    const reach = length(offset);
    const range = this.range + this.slack;
    if (reach <= range) return;
    const outward = scale(offset, 1 / reach);
    const excess = reach - range + 0.01;
    const share = this.world.motion.hookShare(body);
    player.position = this.world.motion.nudge(player.position, scale(outward, -excess * share), PLAYER.halfSize);
    body.position = this.world.motion.nudge(body.position, scale(outward, excess * (1 - share)), body.radius);
    const parting = dot(sub(player.velocity, body.velocity), outward);
    if (parting > 0) {
      player.velocity = sub(player.velocity, scale(outward, parting * share));
      body.velocity = add(body.velocity, scale(outward, parting * (1 - share)));
    }
    player.hook.position = { ...body.position };
    if (distance(player.position, body.position) > range) this.shakeOff();
  }

  catchReeled(): void {
    const { player } = this.world;
    const body = player.hook.phase === 'attached' ? this.body : undefined;
    if (!body || body.dead || !this.world.motion.liftable(body)) return;
    const reach = PLAYER.halfSize + body.radius + HOOK.catchPadding;
    if (sweepCircles(this.world.control.previousPosition, player.position, body.previous, body.position, reach) === undefined) return;
    this.set('holding', body.position, body.id);
    body.velocity = { ...player.velocity };
    body.owned = 0;
    delete body.movedBy;
    this.world.emit({ type: 'catch', position: { ...body.position }, bodyId: body.id });
    this.placeHeld();
  }

  placeHeld(): void {
    const { player } = this.world;
    if (player.hook.phase !== 'holding') return;
    const body = this.body;
    if (!body) return;
    if (body.radius <= PLAYER.halfSize) {
      // No bigger than the player, so the player's own spot is always free.
      body.position = this.world.motion.nudge(player.position, scale(player.aim, HOOK.holdDistance), body.radius);
    } else {
      const hands = add(player.position, scale(player.aim, PLAYER.halfSize + body.radius + 4));
      body.position = this.world.motion.nudge(body.position, sub(hands, body.position), body.radius);
      if (distance(body.position, player.position) > LOST) {
        this.shakeOff();
        return;
      }
    }
    body.velocity = { ...player.velocity };
    player.hook.position = { ...body.position };
  }

  private throwHeld(): void {
    const { player } = this.world;
    const body = this.body;
    if (!body) return;
    this.placeHeld();
    if (!body.held) return;
    // Moving away from the aim never weakens a throw.
    const against = Math.max(0, -dot(player.velocity, player.aim));
    const thrown = add(player.velocity, scale(player.aim, HOOK.throwSpeed + against));
    body.velocity = clampLength(thrown, BODIES.maxSpeed);
    this.world.motion.claim(body);
    body.thrown = true;
    body.ignorePlayerTicks = HOOK.throwIgnoreTicks;
    player.velocity = sub(player.velocity, scale(player.aim, HOOK.throwRecoil));
    this.world.emit({
      type: 'throw', position: { ...body.position }, bodyId: body.id, direction: { ...player.aim },
    });
  }
}
