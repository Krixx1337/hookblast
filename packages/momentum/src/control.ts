import { DEMOLITION } from './demolition';
import { TILE } from './heist-types';
import { touchedTile } from './motion';
import { airControl, applyGravity, groundControl } from './movement';
import { DT, TUNING } from './tuning';
import type { PlayerInput, Vec2 } from './types';
import { clampLength, direction, length, lerp, scale } from './vector';
import type { World } from './world';

const { player: PLAYER, slam: SLAM, chain: CHAIN, weapon: WEAPON } = TUNING;
export const PLAYER_BOX = { x: PLAYER.halfSize, y: PLAYER.halfSize };

export const SURFACES = {
  bouncerSpeed: 950,
  spikeKnock: 620,
  /** Share of the speed left after ramming through a wall, at most once a tick. */
  ramKeep: 0.97,
  meteor: { radius: 150, fullRadius: 60, bodyImpulse: 900, bodyDamage: 45, tileDamage: 30, playerImpulse: 0 },
  meteorTicks: 18,
  /** Meteors need this much speed into the surface; brushing along one is not a landing. */
  meteorSpeed: 350,
} as const;

/** Running, jumping, and what the ground does back. */
export class PlayerControl {
  moveX = 0;
  previousPosition: Vec2;
  /**
   * Upward speed that came from the last air jump alone. Slams leave it out, so a double jump never
   * kills by itself.
   */
  airJumpLift = 0;
  /** A vortex is pulling the player, so friction must not hold them back. */
  inVortex = false;
  /** Nothing notices or hurts the player until their first input, and briefly after it. */
  awaitingInput = true;
  private protectionTicks = 0;
  private previousJump = false;
  private airJumps: number;
  private coyoteTicks = 0;
  private jumpBuffer = 0;
  private boostTicks = 0;
  private groundTicks = 0;
  private hangTicks = 0;
  private meteorTicks = 0;
  /** Velocity averaged over several ticks, to see through the jitter of hanging. */
  private drift: Vec2 = { x: 0, y: 0 };

  constructor(private readonly world: World) {
    this.previousPosition = { ...world.player.position };
    this.airJumps = world.mods.airJumps;
  }

  get protected(): boolean {
    return this.awaitingInput || this.protectionTicks > 0;
  }

  /** Speed that counts for slamming. */
  get slamSpeed(): number {
    const { x, y } = this.world.player.velocity;
    return length({ x, y: y < 0 ? Math.min(0, y + this.airJumpLift) : y });
  }

  get slamsNow(): boolean {
    return this.slamSpeed >= SLAM.playerSpeed * this.world.mods.slamThreshold;
  }

  /** One shot soon after each ground jump may count as part of it. */
  takeJumpBoost(): boolean {
    const boosted = this.boostTicks > 0;
    this.boostTicks = 0;
    return boosted;
  }

  step(input: PlayerInput): void {
    const { player, grid, hook, arsenal } = this.world;
    player.aim = direction(input.aim, player.aim);
    const move = Number.isFinite(input.moveX) ? Math.max(-1, Math.min(1, input.moveX)) : 0;
    this.moveX = Math.abs(move) < PLAYER.moveDeadzone ? 0 : move;
    if (this.awaitingInput && (this.moveX !== 0 || input.jump || input.fire || input.hook)) {
      this.awaitingInput = false;
      this.protectionTicks = PLAYER.spawnProtectionTicks;
    }

    player.grounded = grid.isGrounded(player.position, PLAYER_BOX, PLAYER.groundControlProbe);
    if (player.grounded) {
      this.coyoteTicks = PLAYER.coyoteTicks;
      this.airJumps = this.world.mods.airJumps;
    }
    player.velocity.y = applyGravity(player.velocity.y, PLAYER.gravity, PLAYER.maxFallSpeed);
    const walking = player.grounded;
    this.jump(input.jump && !this.previousJump);
    this.previousJump = input.jump;

    // Friction would cancel most of a body's or vortex's pull, so it waits while nothing is held.
    const carried = this.inVortex || (player.hook.phase === 'attached' && player.hook.bodyId !== undefined);
    if (this.moveX !== 0 || !carried) {
      player.velocity.x = (walking ? groundControl : airControl)(player.velocity.x, this.moveX);
    }

    hook.step(input);
    arsenal.step(input.fire);

    player.velocity = clampLength(player.velocity, PLAYER.maxSpeed);
    this.move();
    hook.enforceRange();
  }

  /** Runs last in a tick, once everything that moves the player has. */
  finish(): void {
    const { world } = this;
    const { player, stats } = world;
    if (world.state.phase === 'finished') return;
    const speed = length(player.velocity);
    this.drift = lerp(player.velocity, this.drift, CHAIN.driftKeep);
    player.grounded = this.onGround();
    if (player.grounded) {
      if (player.airTime > 0.05) world.emit({ type: 'land', position: { ...player.position } });
      player.airTime = 0;
      this.hangTicks = 0;
      this.groundTicks += 1;
      if (this.groundTicks >= CHAIN.groundTicks) this.breakChain();
    } else {
      this.groundTicks = 0;
      const still = length(this.drift) < CHAIN.hangSpeed;
      if (!still) this.hangTicks = 0;
      if (still && player.hook.phase === 'attached') {
        // Letting go for a moment doesn't reset the count; only real speed or the ground does.
        this.hangTicks += 1;
        if (this.hangTicks >= CHAIN.hangTicks) this.breakChain();
      } else {
        player.airTime += DT;
        stats.longestAirTime = Math.max(stats.longestAirTime, player.airTime);
      }
    }
    if (player.velocity.y >= 0) this.airJumpLift = 0;
    player.slamming = this.slamsNow;
    stats.topSpeed = Math.max(stats.topSpeed, speed);
    if (this.protectionTicks > 0) this.protectionTicks -= 1;
    if (this.meteorTicks > 0) this.meteorTicks -= 1;
    if (player.hook.phase === 'idle') player.hook.position = { ...player.position };
  }

  /** Overdrive keeps every chain alive. */
  breakChain(): void {
    const { stats, state, player } = this.world;
    const { chain } = stats;
    if (chain === 0 || state.overdrive) return;
    stats.chain = 0;
    this.world.emit({ type: 'chain-lost', position: { ...player.position }, chain });
  }

  private onGround(): boolean {
    const { position, velocity } = this.world.player;
    return velocity.y >= 0 && this.world.grid.isGrounded(position, PLAYER_BOX, PLAYER.groundProbe);
  }

  private jump(pressed: boolean): void {
    const { player } = this.world;
    if (this.boostTicks > 0) this.boostTicks -= 1;
    if (pressed) this.jumpBuffer = PLAYER.jumpBufferTicks + 1;
    if (this.jumpBuffer > 0) {
      if (this.coyoteTicks > 0) {
        // Added to upward speed, so a blast just before the jump isn't wasted.
        player.velocity.y = Math.min(0, player.velocity.y) - PLAYER.jumpSpeed;
        player.grounded = false;
        this.coyoteTicks = 0;
        this.jumpBuffer = 0;
        this.airJumpLift = 0;
        this.boostTicks = WEAPON.jumpBoostTicks + 1;
        this.world.emit({ type: 'jump', position: { ...player.position } });
      } else if (pressed && this.airJumps > 0) {
        const before = player.velocity.y;
        player.velocity.y = Math.min(before - PLAYER.airJumpBoost, -PLAYER.airJumpMinSpeed);
        this.airJumpLift += Math.min(0, before) - player.velocity.y;
        this.airJumps -= 1;
        this.jumpBuffer = 0;
        this.world.emit({ type: 'air-jump', position: { ...player.position } });
      }
    }
    if (this.jumpBuffer > 0) this.jumpBuffer -= 1;
    if (!player.grounded && this.coyoteTicks > 0) this.coyoteTicks -= 1;
  }

  private move(): void {
    const { player, grid, demolition, contacts, mods } = this.world;
    const slamming = this.slamsNow;
    if (slamming) {
      const margin = mods.wreckingBall ? DEMOLITION.wreckingMargin : DEMOLITION.margin;
      const power = Math.max(DEMOLITION.brittleHealth, contacts.slam(length(player.velocity)));
      const broke = demolition.ram(player.position, player.velocity, PLAYER.halfSize, { power, margin });
      if (broke && !mods.wreckingBall) player.velocity = scale(player.velocity, SURFACES.ramKeep);
    }
    const before = player.velocity;
    const moved = grid.moveBox(player.position, before, PLAYER_BOX, DT);
    player.position = moved.position;
    player.velocity = moved.velocity;
    // Clipping a ledge counts as touching down, as in Teeworlds.
    if (moved.grounded) this.airJumps = mods.airJumps;
    if (moved.hitX) this.touch({ x: -Math.sign(before.x), y: 0 }, Math.abs(before.x), slamming);
    if (moved.hitY) this.touch({ x: 0, y: -Math.sign(before.y) }, Math.abs(before.y), slamming);
  }

  /** Hit a surface with this speed straight into it. */
  private touch(normal: Vec2, into: number, slamming: boolean): void {
    const { world } = this;
    const { player } = world;
    const tile = touchedTile(world, player.position, PLAYER.halfSize, normal);
    const throwOff = (speed: number): Vec2 => (normal.x !== 0
      ? { x: normal.x * speed, y: player.velocity.y } : { x: player.velocity.x, y: normal.y * speed });
    if (tile === TILE.bouncer) {
      player.velocity = throwOff(Math.max(SURFACES.bouncerSpeed, into));
      this.airJumps = world.mods.airJumps;
      this.airJumpLift = 0;
      world.emit({ type: 'bounce', position: { ...player.position }, normal: { ...normal } });
    } else if (tile === TILE.spikes) {
      const thrown = throwOff(SURFACES.spikeKnock);
      // Off a wall of spikes the player also needs a little height to recover.
      if (normal.x !== 0) thrown.y = Math.min(thrown.y, -SURFACES.spikeKnock / 2);
      if (!world.vitals.hurt('spikes', thrown)) player.velocity = thrown;
    } else if (slamming && world.mods.meteor && into >= SURFACES.meteorSpeed && this.meteorTicks === 0) {
      this.meteorTicks = SURFACES.meteorTicks;
      world.blasts.explode({
        ...SURFACES.meteor, position: { ...player.position },
        radius: SURFACES.meteor.radius * world.mods.blastRadius,
        fullRadius: SURFACES.meteor.fullRadius * world.mods.blastRadius,
        bodyDamage: SURFACES.meteor.bodyDamage * world.mods.weaponDamage, relic: 'meteor', depth: 1,
      });
    }
  }
}
