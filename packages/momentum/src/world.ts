import { RectCollisionWorld, stepBallistic, type BallisticBody } from '@hookblast/physics';
import { createBody, enterPhase, pickSpawn, steerBruiser, steerDrone, type SimBody } from './bodies';
import { airControl, applyGravity, groundControl, hookPull, redirectOutward, reelHeavy, reelLight } from './movement';
import { Random } from './random';
import { MOMENTUM_ROOM } from './room';
import { DT, TUNING } from './tuning';
import type {
  BodyKind, HookTarget, KillSource, PlayerInput, PlayerState, RoomDefinition, RoomEvent, RoomStats, RoomWorld, Shell, Vec2,
} from './types';
import { add, clampLength, direction, distance, dot, length, lerp, scale, sub, sweepCircles } from './vector';

const { player: PLAYER, hook: HOOK, blast: BLAST, slam: SLAM, bodies: BODIES, bruiser: BRUISER, chain: CHAIN } = TUNING;
const PLAYER_BOX = { x: PLAYER.halfSize, y: PLAYER.halfSize };
const UP: Vec2 = { x: 0, y: -1 };
const KINDS: readonly BodyKind[] = ['drone', 'bruiser', 'crate'];

interface SimShell extends Shell, BallisticBody {
  /** Fired right after a ground jump: hits the shooter at full force. */
  jumpGrace: boolean;
}

const slamDamage = (closing: number): number =>
  closing >= SLAM.minSpeed ? (closing - SLAM.baseSpeed) / SLAM.speedPerDamage : 0;

export class World implements RoomWorld {
  readonly room: RoomDefinition;
  readonly player: PlayerState;
  readonly stats: RoomStats = { chain: 0, bestChain: 0, kills: 0, topSpeed: 0, longestAirTime: 0 };
  tick = 0;
  bodies: SimBody[] = [];
  shells: SimShell[] = [];

  private readonly collision: RectCollisionWorld;
  private readonly random: Random;
  private readonly spawns: Record<BodyKind, readonly Vec2[]>;
  private respawns: { kind: BodyKind; ticks: number }[] = [];
  private events: RoomEvent[] = [];
  private nextId = 1;

  private previousPosition: Vec2;
  private previousJump = false;
  private previousFire = false;
  private previousHook = false;
  private moveX = 0;
  private airJumps: number = PLAYER.airJumps;
  private coyoteTicks = 0;
  private jumpBuffer = 0;
  private ticksSinceJump = 1000;
  private shotTicks = 0;
  private fireBuffer = 0;
  private hookRefillTicks = 0;
  private groundTicks = 0;
  private respawnTicks = 0;
  /** Bruisers can't notice or hit the player until their first input, and briefly after it. */
  private awaitingInput = true;
  private protectionTicks = 0;
  private hangTicks = 0;
  /** Extra hook range left over from attaching to a body's near edge. Eases to 0. */
  private hookSlack = 0;
  private hookSlackStep = 0;
  private hookDirection: Vec2 = { x: 1, y: 0 };

  constructor(room: RoomDefinition = MOMENTUM_ROOM, seed = 1) {
    this.room = room;
    this.collision = new RectCollisionWorld(room.solids);
    this.random = new Random(seed);
    this.spawns = { drone: room.droneSpawns, bruiser: room.bruiserSpawns, crate: room.crateSpawns };
    this.player = {
      position: { ...room.playerSpawn },
      velocity: { x: 0, y: 0 },
      aim: { x: 1, y: 0 },
      grounded: false,
      charges: BLAST.charges,
      refillProgress: 0,
      hook: { phase: 'idle', position: { ...room.playerSpawn } },
      slamming: false,
      airTime: 0,
      alive: true,
    };
    this.previousPosition = { ...room.playerSpawn };
    for (const kind of KINDS) {
      const count = Math.min(BODIES[kind].count, this.spawns[kind].length);
      const inSight = count > 0 && kind !== 'bruiser' && this.spawnInSight(kind);
      for (let index = inSight ? 1 : 0; index < count; index += 1) this.spawnBody(kind);
    }
  }

  step(input: PlayerInput): RoomEvent[] {
    this.events = [];
    this.tick += 1;
    const wasSlamming = this.player.slamming;
    this.previousPosition = { ...this.player.position };
    for (const body of this.bodies) body.previous = { ...body.position };

    if (this.player.alive) this.stepPlayer(input);
    else this.stepRespawn();
    this.previousJump = input.jump;
    this.previousFire = input.fire;
    this.previousHook = input.hook;

    for (const body of this.bodies) this.stepBody(body);
    this.stepShells();
    this.placeHeldBody();
    if (this.player.alive) {
      this.catchReeledBody();
      this.playerContacts(wasSlamming);
    }
    this.bodyContacts();
    this.enforceHookRange();
    this.player.velocity = clampLength(this.player.velocity, PLAYER.maxSpeed);
    this.placeHeldBody();
    this.checkFalls();
    this.removeDead();
    this.stepBodyRespawns();
    this.finishPlayer();
    return this.events;
  }

  previewHook(aim: Vec2, aimAssist: boolean): HookTarget | undefined {
    const { position, aim: current, alive } = this.player;
    if (!alive) return undefined;
    const heading = this.hookHeading(direction(aim, current), aimAssist);
    return this.castHook(position, add(position, scale(heading, HOOK.range)), false);
  }

  // Player

  private stepPlayer(input: PlayerInput): void {
    const { player } = this;
    player.aim = direction(input.aim, player.aim);
    const move = Number.isFinite(input.moveX) ? Math.max(-1, Math.min(1, input.moveX)) : 0;
    this.moveX = Math.abs(move) < PLAYER.moveDeadzone ? 0 : move;

    if (this.awaitingInput && (this.moveX !== 0 || input.jump || input.fire || input.hook)) {
      this.awaitingInput = false;
      this.protectionTicks = PLAYER.spawnProtectionTicks;
    }

    player.grounded = this.onGround();
    if (player.grounded) {
      this.coyoteTicks = PLAYER.coyoteTicks;
      this.airJumps = PLAYER.airJumps;
    }
    player.velocity.y = applyGravity(player.velocity.y, PLAYER.gravity, PLAYER.maxFallSpeed);
    const walking = player.grounded;
    this.stepJump(input.jump && !this.previousJump);

    const hooked = player.hook.phase === 'attached';
    player.velocity.x = walking
      ? groundControl(player.velocity.x, this.moveX, hooked)
      : airControl(player.velocity.x, this.moveX, hooked && length(player.velocity) > HOOK.brakeSpeed);

    this.stepHook(input);
    this.stepFire(input.fire);
    this.stepRefill();

    player.velocity = clampLength(player.velocity, PLAYER.maxSpeed);
    const moved = this.collision.moveBox(player.position, player.velocity, PLAYER_BOX, DT);
    player.position = moved.position;
    player.velocity = moved.velocity;
    this.enforceHookRange();
  }

  private onGround(): boolean {
    const { position, velocity } = this.player;
    return velocity.y >= 0 && this.collision.isGrounded(position, PLAYER_BOX, PLAYER.groundProbe);
  }

  private stepJump(pressed: boolean): void {
    const { player } = this;
    this.ticksSinceJump += 1;
    if (pressed) this.jumpBuffer = PLAYER.jumpBufferTicks + 1;
    if (this.jumpBuffer > 0) {
      if (this.coyoteTicks > 0) {
        // Added to upward speed, so a blast just before the jump isn't wasted.
        player.velocity.y = Math.min(0, player.velocity.y) - PLAYER.jumpSpeed;
        player.grounded = false;
        this.coyoteTicks = 0;
        this.jumpBuffer = 0;
        this.ticksSinceJump = 0;
        this.emitAt('jump');
      } else if (pressed && this.airJumps > 0) {
        const before = length(player.velocity);
        player.velocity.y = Math.min(player.velocity.y - PLAYER.airJumpBoost, -PLAYER.airJumpMinSpeed);
        if (before < SLAM.playerSpeed) player.velocity = clampLength(player.velocity, PLAYER.airJumpSpeedCap);
        this.airJumps -= 1;
        this.jumpBuffer = 0;
        this.emitAt('air-jump');
      }
    }
    if (this.jumpBuffer > 0) this.jumpBuffer -= 1;
    if (!player.grounded && this.coyoteTicks > 0) this.coyoteTicks -= 1;
  }

  private stepFire(held: boolean): void {
    const { player } = this;
    const pressed = held && !this.previousFire;
    if (this.shotTicks > 0) this.shotTicks -= 1;
    if (pressed) this.fireBuffer = BLAST.fireBufferTicks;
    const wanted = held || this.fireBuffer > 0;
    if (this.fireBuffer > 0) this.fireBuffer -= 1;
    if (!wanted || this.shotTicks > 0) return;
    if (player.charges <= 0) {
      if (pressed) this.emitAt('dry-fire');
      return;
    }
    player.charges -= 1;
    this.shotTicks = BLAST.shotTicks;
    this.fireBuffer = 0;
    const speed = BLAST.shellSpeed + Math.max(0, dot(player.velocity, player.aim));
    this.shells.push({
      id: this.takeId(),
      position: { ...player.position },
      velocity: scale(player.aim, speed),
      age: 0,
      lifetime: BLAST.fuse,
      jumpGrace: this.ticksSinceJump <= BLAST.jumpGraceTicks,
    });
    this.emitAt('fire');
  }

  private stepRefill(): void {
    const { player } = this;
    if (this.hookRefillTicks > 0) this.hookRefillTicks -= 1;
    if (player.charges >= BLAST.charges) {
      player.refillProgress = 0;
      return;
    }
    // Paused while skidding at blast speed, or firing backwards would be the fastest way to travel.
    if (!player.grounded || Math.abs(player.velocity.x) > BLAST.refillMaxSpeed) return;
    player.refillProgress += DT / BLAST.refillSeconds;
    if (player.refillProgress >= 1 - 1e-9) {
      player.refillProgress = 0;
      this.gainCharge();
    }
  }

  private gainCharge(): boolean {
    if (this.player.charges >= BLAST.charges) return false;
    this.player.charges += 1;
    this.emitAt('charge-gained');
    return true;
  }

  private finishPlayer(): void {
    const { player, stats } = this;
    if (!player.alive) {
      player.slamming = false;
      return;
    }
    const speed = length(player.velocity);
    const wasGrounded = player.grounded;
    const airTime = player.airTime;
    player.grounded = this.onGround();
    if (player.grounded) {
      if (!wasGrounded && airTime > 0.05) this.emitAt('land');
      player.airTime = 0;
      this.hangTicks = 0;
      this.groundTicks += 1;
      if (this.groundTicks >= CHAIN.groundTicks) this.breakChain();
    } else {
      this.groundTicks = 0;
      if (speed >= HOOK.hangSpeed) this.hangTicks = 0;
      if (speed < HOOK.hangSpeed && player.hook.phase === 'attached') {
        // Letting go for a moment doesn't reset the count; only real speed or the ground does.
        this.hangTicks += 1;
        if (this.hangTicks >= CHAIN.hangTicks) this.breakChain();
      } else {
        player.airTime += DT;
        stats.longestAirTime = Math.max(stats.longestAirTime, player.airTime);
      }
    }
    player.slamming = speed >= SLAM.playerSpeed;
    stats.topSpeed = Math.max(stats.topSpeed, speed);
    if (this.protectionTicks > 0) this.protectionTicks -= 1;
    if (player.hook.phase === 'idle') player.hook.position = { ...player.position };
  }

  private stepRespawn(): void {
    this.respawnTicks -= 1;
    if (this.respawnTicks > 0) return;
    const { player } = this;
    player.alive = true;
    player.position = { ...this.room.playerSpawn };
    this.previousPosition = { ...player.position };
    player.velocity = { x: 0, y: 0 };
    player.charges = BLAST.charges;
    player.refillProgress = 0;
    player.airTime = 0;
    this.airJumps = PLAYER.airJumps;
    this.coyoteTicks = 0;
    this.jumpBuffer = 0;
    this.fireBuffer = 0;
    this.groundTicks = 0;
    this.hangTicks = 0;
    this.protectionTicks = 0;
    this.awaitingInput = true;
    this.emitAt('respawn');
  }

  private get isProtected(): boolean {
    return this.awaitingInput || this.protectionTicks > 0;
  }

  private breakChain(): void {
    const { chain } = this.stats;
    if (chain === 0) return;
    this.stats.chain = 0;
    this.events.push({ type: 'chain-lost', position: { ...this.player.position }, chain });
  }

  // Hook

  private stepHook(input: PlayerInput): void {
    const { player } = this;
    const { hook } = player;
    if (!input.hook) {
      if (hook.phase === 'holding') this.throwHeld();
      else if (hook.phase === 'flying' || hook.phase === 'attached') {
        this.events.push({ type: 'hook-release', position: { ...hook.position } });
      }
      this.setHook('idle', player.position);
      return;
    }
    if (hook.phase === 'idle') {
      if (this.previousHook) return;
      this.hookDirection = this.hookHeading(player.aim, input.aimAssist);
      this.setHook('flying', player.position);
      this.emitAt('hook-launch');
    }
    if (hook.phase === 'flying') this.flyHook();
    else if (hook.phase === 'retracting') {
      const back = sub(player.position, hook.position);
      const reach = length(back);
      const travel = HOOK.flySpeed * DT;
      if (reach <= travel) this.setHook('idle', player.position);
      else hook.position = add(hook.position, scale(back, travel / reach));
    } else if (hook.phase === 'attached') this.pullHook();
  }

  private hookHeading(aim: Vec2, aimAssist: boolean): Vec2 {
    return aimAssist ? this.assistAim(aim) : { ...aim };
  }

  private flyHook(): void {
    const { player } = this;
    const { hook } = player;
    const from = hook.position;
    let target = add(from, scale(this.hookDirection, HOOK.flySpeed * DT));
    const reach = distance(target, player.position);
    const spent = reach >= HOOK.range;
    if (spent) target = add(player.position, scale(sub(target, player.position), HOOK.range / reach));

    const hit = this.castHook(from, target, true);
    if (hit) {
      this.setHook('attached', hit.position, hit.bodyId);
      const excess = distance(player.position, hit.position) - HOOK.range;
      this.hookSlack = hit.bodyId === undefined ? 0 : Math.max(0, excess);
      this.hookSlackStep = this.hookSlack / HOOK.slackTicks;
      this.events.push({ type: 'hook-attach', ...hit, position: { ...hit.position } });
    } else if (spent) {
      this.setHook('retracting', target);
      this.events.push({ type: 'hook-miss', position: { ...target } });
      return;
    } else {
      hook.position = target;
      return;
    }
    if (distance(player.position, hook.position) < BLAST.hookRefillDistance) return;
    // Terrain below the player gives nothing: skimming a floor with quick hooks would beat swinging.
    if (hook.bodyId === undefined && hook.position.y >= player.position.y) return;
    if (this.hookRefillTicks <= 0 && this.gainCharge()) this.hookRefillTicks = BLAST.hookRefillTicks;
  }

  /** First body or terrain a hook tip touches between two points. */
  private castHook(from: Vec2, target: Vec2, bodiesMove: boolean): HookTarget | undefined {
    const terrain = this.collision.castSegment(from, target);
    let nearest = terrain?.fraction ?? Infinity;
    let hit: HookTarget | undefined = terrain && { position: terrain.point };
    for (const body of this.bodies) {
      if (body.held) continue;
      // Bodies move later this tick, so a real tip sweeps against where each is about to go.
      const next = bodiesMove ? this.nudge(body.position, scale(body.velocity, DT), body.radius) : body.position;
      const at = sweepCircles(from, target, body.position, next, body.radius + HOOK.bodyPadding);
      if (at === undefined || at >= nearest) continue;
      nearest = at;
      hit = { position: { ...body.position }, bodyId: body.id };
    }
    return hit;
  }

  private pullHook(): void {
    const { player } = this;
    const { hook } = player;
    this.hookSlack = Math.max(0, this.hookSlack - this.hookSlackStep);
    const body = this.hookedBody();
    if (!body) {
      player.velocity = hookPull(player.velocity, sub(hook.position, player.position), 1);
      return;
    }
    const share = body.mass / (1 + body.mass);
    const toBody = sub(body.position, player.position);
    const toPlayer = scale(toBody, -1);
    player.velocity = hookPull(player.velocity, toBody, share);
    if (body.mass < HOOK.lightMass) {
      body.velocity = reelLight(body.velocity, player.velocity, toPlayer, 1 - share);
      body.owned = SLAM.ownedSeconds;
    } else body.velocity = reelHeavy(body.velocity, toPlayer, 1 - share);
  }

  private hookedBody(): SimBody | undefined {
    const { bodyId } = this.player.hook;
    return bodyId === undefined ? undefined : this.bodies.find((body) => body.id === bodyId);
  }

  private setHook(phase: PlayerState['hook']['phase'], position: Vec2, bodyId?: number): void {
    const { hook } = this.player;
    const held = this.hookedBody();
    this.hookSlack = 0;
    if (held) held.held = phase === 'holding';
    hook.phase = phase;
    hook.position = { ...position };
    if (bodyId === undefined) delete hook.bodyId;
    else hook.bodyId = bodyId;
  }

  private breakHook(): void {
    this.setHook('retracting', this.player.hook.position);
  }

  /** Bends a launch to a visible body near the aim, or to terrain when the straight ray misses. */
  private assistAim(aim: Vec2): Vec2 {
    const { position } = this.player;
    let best: Vec2 | undefined;
    let bestCos: number = HOOK.assistMinCos;
    for (const body of this.bodies) {
      if (body.held) continue;
      const offset = sub(body.position, position);
      const reach = length(offset);
      if (reach < 1e-6 || reach > HOOK.range) continue;
      const cos = dot(offset, aim) / reach;
      if (cos < bestCos || this.collision.castSegment(position, body.position)) continue;
      bestCos = cos;
      best = scale(offset, 1 / reach);
    }
    if (best) return best;
    let left = aim;
    let right = aim;
    for (let index = 0; index <= HOOK.assistSteps; index += 1) {
      for (const ray of [left, right]) {
        if (this.collision.castSegment(position, add(position, scale(ray, HOOK.range - 1)))) return ray;
      }
      const { degreeCos: cos, degreeSin: sin } = HOOK;
      left = { x: left.x * cos - left.y * sin, y: left.x * sin + left.y * cos };
      right = { x: right.x * cos + right.y * sin, y: right.y * cos - right.x * sin };
    }
    return aim;
  }

  /** Keeps player and anchor within range. Lets go only if solids make that impossible. */
  private enforceHookRange(): void {
    const { player } = this;
    if (player.hook.phase !== 'attached') return;
    const body = this.hookedBody();
    const anchor = body ? body.position : player.hook.position;
    player.hook.position = { ...anchor };
    const offset = sub(player.position, anchor);
    const reach = length(offset);
    const range = HOOK.range + this.hookSlack;
    if (reach <= range) return;
    const outward = scale(offset, 1 / reach);
    const excess = reach - range + 0.01;
    const share = body ? body.mass / (1 + body.mass) : 1;
    player.position = this.nudge(player.position, scale(outward, -excess * share), PLAYER.halfSize);
    if (body) {
      body.position = this.nudge(body.position, scale(outward, excess * (1 - share)), body.radius);
      const parting = dot(sub(player.velocity, body.velocity), outward);
      if (parting > 0) {
        player.velocity = sub(player.velocity, scale(outward, parting * share));
        body.velocity = add(body.velocity, scale(outward, parting * (1 - share)));
      }
      player.hook.position = { ...body.position };
    } else {
      player.velocity = redirectOutward(player.velocity, outward, this.moveX);
      // Blocked by a solid: last tick's spot was within range of this fixed anchor.
      if (distance(player.position, anchor) > HOOK.range
        && distance(this.previousPosition, anchor) <= HOOK.range) player.position = { ...this.previousPosition };
    }
    if (distance(player.position, player.hook.position) > range) this.breakHook();
  }

  private catchReeledBody(): void {
    const { player } = this;
    const body = player.hook.phase === 'attached' ? this.hookedBody() : undefined;
    if (!body || body.dead || body.mass >= HOOK.lightMass) return;
    const reach = PLAYER.halfSize + body.radius + HOOK.catchPadding;
    if (sweepCircles(this.previousPosition, player.position, body.previous, body.position, reach) === undefined) return;
    this.setHook('holding', body.position, body.id);
    body.velocity = { ...player.velocity };
    body.owned = 0;
    this.events.push({ type: 'catch', position: { ...body.position }, bodyId: body.id });
    this.placeHeldBody();
  }

  private placeHeldBody(): void {
    const { player } = this;
    if (player.hook.phase !== 'holding') return;
    const body = this.hookedBody();
    if (!body) return;
    // Light bodies are the player's size, so the player's own spot is always free.
    body.position = this.nudge(player.position, scale(player.aim, HOOK.holdDistance), body.radius);
    body.velocity = { ...player.velocity };
    player.hook.position = { ...body.position };
  }

  private throwHeld(): void {
    const { player } = this;
    const body = this.hookedBody();
    if (!body) return;
    this.placeHeldBody();
    // Moving away from the aim never weakens a throw.
    const against = Math.max(0, -dot(player.velocity, player.aim));
    const thrown = add(player.velocity, scale(player.aim, HOOK.throwSpeed + against));
    body.velocity = clampLength(thrown, BODIES.maxSpeed);
    body.owned = SLAM.ownedSeconds;
    body.ignorePlayerTicks = HOOK.throwIgnoreTicks;
    player.velocity = sub(player.velocity, scale(player.aim, HOOK.throwRecoil));
    this.events.push({
      type: 'throw', position: { ...body.position }, bodyId: body.id, direction: { ...player.aim },
    });
  }

  // Blasts

  private stepShells(): void {
    this.shells = this.shells.filter((shell) => {
      const from = { ...shell.position };
      const fall = BLAST.shellGravity * DT * DT / 2;
      const target = add(from, add(scale(shell.velocity, DT), { x: 0, y: fall }));
      const result = stepBallistic(shell, this.collision, { gravity: BLAST.shellGravity }, DT);
      let nearest = result.impact?.fraction ?? Infinity;
      let struck = false;
      for (const body of this.bodies) {
        if (body.held || body.dead) continue;
        // Both move this tick: a fast body can cross a shell's path between two positions.
        const at = sweepCircles(from, target, body.previous, body.position, body.radius);
        if (at === undefined || at >= nearest) continue;
        nearest = at;
        struck = true;
        shell.position = lerp(from, target, at);
      }
      if (struck || result.hit || result.expired) {
        this.explode(shell);
        return false;
      }
      return shell.position.y < this.room.fallY;
    });
  }

  private explode(shell: SimShell): void {
    const centre = { ...shell.position };
    this.events.push({ type: 'explosion', position: centre, radius: BLAST.radius });
    const force = (reach: number): number => {
      if (reach >= BLAST.radius) return 0;
      return Math.min(1, (BLAST.radius - reach) / (BLAST.radius - BLAST.fullRadius));
    };
    const { player } = this;
    if (player.alive) {
      const offset = sub(player.position, centre);
      let strength = force(length(offset));
      const inTime = shell.age < (BLAST.jumpGraceFlightTicks + 0.5) * DT;
      if (shell.jumpGrace && inTime && strength > 0) strength = 1;
      player.velocity = add(player.velocity, scale(direction(offset, UP), BLAST.selfImpulse * strength));
    }
    for (const body of this.bodies) {
      if (body.held || body.dead) continue;
      const offset = sub(body.position, centre);
      const strength = force(Math.max(0, length(offset) - body.radius));
      if (strength <= 0) continue;
      const push = scale(direction(offset, UP), BLAST.bodyImpulse * strength / body.mass);
      body.velocity = clampLength(add(body.velocity, push), BODIES.maxSpeed);
      body.owned = SLAM.ownedSeconds;
      this.damage(body, BLAST.bodyDamage * strength, 'blast', length(push));
    }
  }

  // Bodies

  private stepBody(body: SimBody): void {
    if (body.dead || body.held) return;
    const hooked = this.player.hook.bodyId === body.id;
    if (body.owned > 0) body.owned = Math.max(0, body.owned - DT);
    if (body.ignorePlayerTicks > 0) body.ignorePlayerTicks -= 1;
    if (body.kind === 'drone') {
      if (!hooked) steerDrone(body, this.random);
    } else {
      body.velocity.y = applyGravity(body.velocity.y, BODIES.gravity, BODIES.maxFallSpeed);
      if (body.kind === 'bruiser') {
        if (steerBruiser(body, this.player, this.isProtected, this.room.playerSpawn.x, this.collision)) {
          this.events.push({ type: 'windup', position: { ...body.position }, bodyId: body.id });
        }
      } else if (body.grounded && !hooked && body.owned <= 0) body.velocity.x *= BODIES.groundKeep;
    }
    body.velocity = clampLength(body.velocity, BODIES.maxSpeed);

    const box = { x: body.radius, y: body.radius };
    const before = body.velocity;
    const moved = this.collision.moveBox(body.position, before, box, DT);
    body.position = moved.position;
    body.velocity = moved.velocity;
    if (moved.hitX) body.velocity.x = this.bounce(before.x);
    if (moved.hitY) body.velocity.y = this.bounce(before.y);
    body.grounded = this.collision.isGrounded(body.position, box);

    const closing = Math.max(moved.hitX ? Math.abs(before.x) : 0, moved.hitY ? Math.abs(before.y) : 0);
    // A body being reeled in scrapes round corners without breaking.
    if (!hooked) this.impact(body, closing, 'terrain');
    if (body.phase === 'charge' && moved.hitX) {
      enterPhase(body, 'stunned');
      body.velocity.x = -body.facing * 120;
    }
  }

  private bounce(speed: number): number {
    return Math.abs(speed) < BODIES.restSpeed ? 0 : -speed * BODIES.terrainBounce;
  }

  private playerContacts(wasSlamming: boolean): void {
    const { player } = this;
    const slamming = wasSlamming || length(player.velocity) >= SLAM.playerSpeed;
    for (const body of this.bodies) {
      if (body.dead || body.held) continue;
      const light = body.mass < HOOK.lightMass;
      if (light && player.hook.bodyId === body.id) continue;
      const reach = PLAYER.halfSize + body.radius;
      const at = sweepCircles(
        this.previousPosition, player.position, body.previous, body.position, reach + (slamming ? SLAM.padding : 0),
      );
      if (body.ignorePlayerTicks > 0) continue;
      if (at === undefined) continue;
      const contactPlayer = lerp(this.previousPosition, player.position, at);
      const contactBody = lerp(body.previous, body.position, at);
      const normal = direction(sub(contactBody, contactPlayer), direction(player.velocity, UP));
      const relative = sub(player.velocity, body.velocity);
      const approach = dot(relative, normal);
      const closing = approach > 0 ? length(relative) : 0;

      if (slamming && (light || slamDamage(closing) > 0)) {
        const speed = length(player.velocity);
        const damage = light ? Math.max(body.health, slamDamage(closing)) : slamDamage(closing);
        body.owned = SLAM.ownedSeconds;
        this.events.push({ type: 'impact', position: contactBody, bodyId: body.id, speed: closing, damage });
        if (this.damage(body, damage, 'slam', speed)) {
          player.velocity = scale(player.velocity, SLAM.killKeep);
          this.gainCharge();
          continue;
        }
        this.placeAtContact(contactPlayer);
        const into = dot(player.velocity, normal);
        const bounced = into > 0 ? sub(player.velocity, scale(normal, 2 * into)) : player.velocity;
        player.velocity = scale(bounced, SLAM.bounceKeep);
        body.velocity = add(body.velocity, scale(normal, approach / (1 + body.mass)));
        if (body.kind === 'bruiser') enterPhase(body, 'stunned');
        continue;
      }

      if (body.phase === 'charge') {
        // A charge passes straight through a protected player.
        if (!this.isProtected) this.hitPlayer(body);
        continue;
      }
      if (approach <= 0 || (light && body.owned > 0)) continue;
      if (light) {
        // Light bodies never cost the player speed; they just get out of the way.
        const along = dot(body.velocity, normal);
        const wanted = Math.min(SLAM.shoveSpeed, dot(player.velocity, normal));
        if (wanted > along) body.velocity = add(body.velocity, scale(normal, wanted - along));
        continue;
      }
      this.placeAtContact(contactPlayer);
      player.velocity = sub(player.velocity, scale(normal, approach * body.mass / (1 + body.mass)));
      body.velocity = add(body.velocity, scale(normal, approach / (1 + body.mass)));
      const overlap = reach - distance(player.position, body.position);
      if (overlap > 0) player.position = this.nudge(player.position, scale(normal, -overlap), PLAYER.halfSize);
    }
  }

  /** Contact points are interpolated, so near corners they may be inside a solid. */
  private placeAtContact(position: Vec2): void {
    if (!this.collision.overlapsBox(position, PLAYER_BOX)) this.player.position = position;
  }

  private placeBodyAtContact(body: SimBody, at: number): void {
    const position = lerp(body.previous, body.position, at);
    if (!this.collision.overlapsBox(position, { x: body.radius, y: body.radius })) body.position = position;
  }

  private hitPlayer(body: SimBody): void {
    const { player } = this;
    player.velocity = { x: body.facing * BRUISER.knockX, y: -BRUISER.knockY };
    this.protectionTicks = BRUISER.hitProtectionTicks;
    if (player.hook.phase === 'attached' || player.hook.phase === 'flying') this.breakHook();
    this.events.push({ type: 'player-hit', position: { ...player.position }, bodyId: body.id });
    this.breakChain();
  }

  private bodyContacts(): void {
    for (let first = 0; first < this.bodies.length; first += 1) {
      const a = this.bodies[first];
      for (let second = first + 1; second < this.bodies.length; second += 1) {
        const b = this.bodies[second];
        if (a.dead || a.held) break;
        if (b.dead || b.held) continue;
        const at = sweepCircles(a.previous, a.position, b.previous, b.position, a.radius + b.radius);
        if (at === undefined) continue;
        const normal = direction(
          sub(lerp(b.previous, b.position, at), lerp(a.previous, a.position, at)), { x: 1, y: 0 },
        );
        const relative = sub(a.velocity, b.velocity);
        const approach = dot(relative, normal);
        if (approach > 0) {
          const closing = length(relative);
          // Whatever a projectile hits shares its remaining time, so knock-on kills count too.
          a.owned = Math.max(a.owned, b.owned);
          b.owned = a.owned;
          if (at > 0) {
            // Stop fast bodies at the contact instead of letting them pass through.
            this.placeBodyAtContact(a, at);
            this.placeBodyAtContact(b, at);
          }
          const push = approach * (1 + BODIES.bodyBounce) / (a.mass + b.mass);
          a.velocity = sub(a.velocity, scale(normal, push * b.mass));
          b.velocity = add(b.velocity, scale(normal, push * a.mass));
          this.impact(a, closing, 'throw');
          this.impact(b, closing, 'throw');
        }
        const overlap = a.radius + b.radius - distance(a.position, b.position);
        if (overlap > 0) {
          const apart = direction(sub(b.position, a.position), { x: 1, y: 0 });
          const share = b.mass / (a.mass + b.mass);
          a.position = this.nudge(a.position, scale(apart, -overlap * share), a.radius);
          b.position = this.nudge(b.position, scale(apart, overlap * (1 - share)), b.radius);
        }
      }
    }
  }

  private impact(body: SimBody, closing: number, source: KillSource): void {
    const damage = slamDamage(closing);
    if (damage <= 0 || body.dead) return;
    this.events.push({ type: 'impact', position: { ...body.position }, bodyId: body.id, speed: closing, damage });
    this.damage(body, damage, source, closing);
  }

  /** Returns true if this killed the body. Only kills the player caused are reported and counted. */
  private damage(body: SimBody, amount: number, source: KillSource, speed: number): boolean {
    if (body.dead) return false;
    body.health = Math.max(0, body.health - amount);
    if (body.health > 0) return false;
    body.dead = true;
    if (body.owned > 0) this.creditKill(body, source, speed);
    return true;
  }

  private creditKill(body: SimBody, source: KillSource, speed: number): void {
    const { stats } = this;
    // Crates are ammo: breaking one never feeds the chain.
    if (body.kind !== 'crate') {
      stats.kills += 1;
      stats.chain += 1;
      stats.bestChain = Math.max(stats.bestChain, stats.chain);
    }
    this.events.push({
      type: 'kill', position: { ...body.position }, bodyId: body.id, kind: body.kind, source, speed, chain: stats.chain,
    });
  }

  private checkFalls(): void {
    const { player } = this;
    if (player.alive && player.position.y > this.room.fallY) {
      const held = player.hook.phase === 'holding' ? this.hookedBody() : undefined;
      if (held) held.dead = true;
      this.setHook('idle', player.position);
      player.alive = false;
      player.velocity = { x: 0, y: 0 };
      this.respawnTicks = PLAYER.respawnTicks;
      this.events.push({ type: 'fell', position: { ...player.position } });
      this.breakChain();
    }
    for (const body of this.bodies) {
      if (body.dead || body.position.y <= this.room.fallY) continue;
      body.dead = true;
      if (body.owned > 0) this.creditKill(body, 'terrain', length(body.velocity));
    }
  }

  private removeDead(): void {
    for (const body of this.bodies) {
      if (!body.dead) continue;
      if (this.player.hook.bodyId === body.id) this.breakHook();
      this.respawns.push({ kind: body.kind, ticks: BODIES.respawnTicks });
    }
    this.bodies = this.bodies.filter((body) => !body.dead);
  }

  private stepBodyRespawns(): void {
    this.respawns = this.respawns.filter((entry) => {
      entry.ticks -= 1;
      return entry.ticks > 0 || !this.spawnBody(entry.kind);
    });
  }

  /** Gives a new player something to hook on the first screen, if the room has such a spawn. */
  private spawnInSight(kind: BodyKind): boolean {
    const { position } = this.player;
    const inSight = this.spawns[kind].filter((spawn) => distance(spawn, position) <= BODIES.firstSightDistance
      && !this.collision.castSegment(position, spawn));
    if (inSight.length === 0) return false;
    this.addBody(kind, inSight[Math.floor(this.random.next() * inSight.length)]);
    return true;
  }

  private spawnBody(kind: BodyKind): boolean {
    const position = pickSpawn(this.spawns[kind], this.player.position, this.bodies, this.random);
    if (position) this.addBody(kind, position);
    return position !== undefined;
  }

  private addBody(kind: BodyKind, position: Vec2): void {
    const body = createBody(this.takeId(), kind, position, this.random);
    this.bodies.push(body);
    if (this.tick > 0) this.events.push({ type: 'body-spawn', position: { ...position }, bodyId: body.id });
  }

  // Shared

  /** Moves a box by an offset, stopping at solids. */
  private nudge(position: Vec2, offset: Vec2, halfSize: number): Vec2 {
    return this.collision.moveBox(position, scale(offset, 1 / DT), { x: halfSize, y: halfSize }, DT).position;
  }

  private emitAt(type: 'fire' | 'dry-fire' | 'jump' | 'air-jump' | 'land' | 'respawn' | 'charge-gained' | 'hook-launch'): void {
    this.events.push({ type, position: { ...this.player.position } });
  }

  private takeId(): number {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }
}
