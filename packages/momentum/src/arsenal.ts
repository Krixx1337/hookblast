import { stepBallistic, type BallisticBody } from '@hookblast/physics';
import { isLight, type SimBody } from './bodies';
import { gatherBody, limitLift, pullPlayer } from './movement';
import { PLAYER_BOX } from './control';
import { DT, TUNING } from './tuning';
import type { PlayerState, Shell, Vec2, Vortex, WeaponId } from './types';
import { add, clampLength, direction, length, lerp, scale, sub, sweepCircles } from './vector';
import type { BlastSpec, TraceHit, VortexSpec, WeaponContext, WeaponDefinition } from './weapons/types';
import type { World } from './world';

const { player: PLAYER, weapon: WEAPON } = TUNING;

export const ARSENAL = {
  /** 0.35 s. */
  echoTicks: 21,
  /** Reload speed while Overdrive runs. */
  overdrive: 2,
  bounceKeep: 0.75,
  /** Extra reach of a disc's edge. */
  cutPadding: 6,
  cutPush: 260,
} as const;

interface SimShell extends Shell, BallisticBody {
  readonly gravity: number;
  readonly boosted: boolean;
  readonly pushless: boolean;
  /** Fired by an echo: never moves the player. */
  readonly echo: boolean;
  bounces: number;
  readonly cuts?: { readonly light: number; readonly heavy: number };
  /** Bodies cut since the last bounce. */
  cut: number[];
}

interface SimVortex extends Vortex {
  readonly weapon: WeaponId;
  readonly spec: VortexSpec;
  readonly echo: boolean;
  ticks: number;
}

/** Weapons in hand and everything they have in the air. */
export class Arsenal {
  readonly owned: WeaponId[];
  shells: SimShell[] = [];
  vortices: SimVortex[] = [];
  private readonly reloadLeft = new Map<WeaponId, number>();
  private echoes: { weapon: WeaponId; ghost: PlayerState; ticks: number }[] = [];
  private fireBuffer = 0;
  private previousFire = false;

  constructor(
    private readonly world: World,
    private readonly definitions: readonly WeaponDefinition[],
    owned: readonly WeaponId[],
  ) {
    this.owned = [...owned];
  }

  select(id: WeaponId | undefined): void {
    const { player } = this.world;
    if (id === undefined || id === player.weapon || !this.owned.includes(id)) return;
    player.weapon = id;
    this.fireBuffer = 0;
    this.world.emit({ type: 'weapon-switch', position: { ...player.position }, weapon: id });
  }

  /** A found weapon goes straight to hand. False if it was already owned. */
  gain(id: WeaponId): boolean {
    if (this.owned.includes(id)) return false;
    this.owned.push(id);
    this.select(id);
    return true;
  }

  step(held: boolean): void {
    const { player, state } = this.world;
    const pace = state.overdrive ? ARSENAL.overdrive : 1;
    for (const { id } of this.definitions) this.setReload(id, (this.reloadLeft.get(id) ?? 0) - pace);

    const pressed = held && !this.previousFire;
    this.previousFire = held;
    if (pressed) this.fireBuffer = WEAPON.fireBufferTicks;
    const wanted = held || this.fireBuffer > 0;
    if (this.fireBuffer > 0) this.fireBuffer -= 1;
    const weapon = this.definition(player.weapon);
    if (!weapon) return;
    if (pressed && weapon.press?.(this.context(weapon.id))) {
      this.fireBuffer = 0;
      this.startReload(weapon);
      return;
    }
    if (!wanted || player.reload[weapon.id] < 1) return;
    this.fireBuffer = 0;
    this.startReload(weapon);
    this.world.emit({
      type: 'fire', position: { ...player.position }, weapon: weapon.id, direction: { ...player.aim },
    });
    if (this.world.mods.echo) {
      const ghost = { ...player, position: { ...player.position }, aim: { ...player.aim }, velocity: { x: 0, y: 0 } };
      this.echoes.push({ weapon: weapon.id, ghost, ticks: ARSENAL.echoTicks });
    }
    weapon.fire(this.context(weapon.id));
  }

  stepEchoes(): void {
    for (const echo of this.echoes) echo.ticks -= 1;
    const due = this.echoes.filter((echo) => echo.ticks <= 0);
    if (due.length === 0) return;
    this.echoes = this.echoes.filter((echo) => echo.ticks > 0);
    for (const { weapon, ghost } of due) {
      this.world.emit({ type: 'relic', effect: 'echo', position: { ...ghost.position } });
      this.definition(weapon)?.fire(this.context(weapon, ghost));
    }
  }

  reloadAll(): void {
    for (const { id } of this.definitions) this.setReload(id, 0);
  }

  stepShells(): void {
    // Impacts may spawn more shells, so the ones in flight are taken out first.
    const flying = this.shells;
    this.shells = [];
    const kept = flying.filter((shell) => (shell.cuts ? this.stepDisc(shell) : this.stepShell(shell)));
    this.shells = [...kept, ...this.shells];
  }

  stepVortices(): void {
    const { world } = this;
    const { player, control } = world;
    control.inVortex = false;
    this.vortices = this.vortices.filter((vortex) => {
      const { position, spec } = vortex;
      vortex.ticks += 1;
      vortex.progress = Math.min(1, vortex.ticks * DT / spec.seconds);
      if (vortex.progress > 1 - 1e-9) {
        world.emit({ type: 'vortex-pop', position: { ...position }, radius: spec.radius });
        world.blasts.push({
          ...spec.pop, position, weapon: vortex.weapon, lift: spec.playerLift,
          playerImpulse: vortex.echo ? 0 : spec.pop.playerImpulse,
        });
        return false;
      }
      const toCentre = sub(position, player.position);
      if (player.alive && !vortex.echo && length(toCentre) <= spec.radius) {
        const pulled = pullPlayer(player.velocity, toCentre, spec.playerPull, spec.playerSpeed);
        player.velocity = limitLift(player.velocity, pulled, spec.playerLift, control.moveX);
        control.inVortex = true;
      }
      for (const body of world.bodies) {
        if (body.held || body.dead) continue;
        const inward = sub(position, body.position);
        if (length(inward) > spec.radius + body.radius) continue;
        body.velocity = gatherBody(body.velocity, inward, spec.bodyPull / Math.max(1, body.mass), spec.bodySpeed);
        world.motion.claim(body, vortex.weapon);
      }
      return true;
    });
  }

  private definition(id: WeaponId): WeaponDefinition | undefined {
    return this.definitions.find((weapon) => weapon.id === id);
  }

  private startReload(weapon: WeaponDefinition): void {
    // A reload may end between two ticks. Carrying the rest over keeps the pace right for fast weapons.
    const late = this.reloadLeft.get(weapon.id) ?? 0;
    this.setReload(weapon.id, this.reloadTime(weapon) + (late > -1 && late < 0 ? late : 0));
  }

  private reloadTime(weapon: WeaponDefinition): number {
    return weapon.reloadTicks * this.world.mods.reloadTime;
  }

  private setReload(id: WeaponId, ticks: number): void {
    const weapon = this.definition(id);
    if (!weapon) return;
    this.reloadLeft.set(id, Math.max(-1, ticks));
    this.world.player.reload[id] = 1 - Math.min(1, Math.max(0, ticks) / this.reloadTime(weapon));
  }

  /** What a weapon can see and do. Everything it launches or opens remembers which weapon it was. */
  private context(weapon: WeaponId, ghost?: PlayerState): WeaponContext {
    const { world } = this;
    const { mods } = world;
    const player = ghost ?? world.player;
    const echo = ghost !== undefined;
    const sized = (blast: BlastSpec): BlastSpec => ({
      ...blast,
      radius: blast.radius * mods.blastRadius,
      fullRadius: blast.fullRadius * mods.blastRadius,
      bodyDamage: blast.bodyDamage * mods.weaponDamage,
      tileDamage: blast.tileDamage * mods.weaponDamage,
      playerImpulse: echo ? 0 : blast.playerImpulse,
    });
    return {
      player,
      mods,
      random: (minimum, maximum) => world.random.between(minimum, maximum),
      takeJumpBoost: () => !echo && world.control.takeJumpBoost(),
      spawnShell: ({ velocity, gravity, fuse, boosted = false, pushless = false, bounces = 0, cuts }) => {
        this.shells.push({
          id: world.takeId(), weapon, position: { ...player.position }, velocity: { ...velocity }, gravity, boosted,
          pushless, echo, bounces, age: 0, lifetime: fuse, cut: [], ...(cuts && { cuts }),
        });
      },
      flying: () => this.shells.find((shell) => shell.weapon === weapon && !shell.echo),
      blinkToShell: (velocity) => this.blink(weapon, velocity),
      trace: (heading, range, tileDamage) => this.trace(weapon, player.position, heading, range, tileDamage * mods.weaponDamage),
      explode: (blast) => world.blasts.explode({ ...sized(blast), weapon }),
      cluster: (blast, ticks) => world.blasts.later({ ...sized(blast), weapon, relic: 'cluster', depth: 1 }, ticks),
      openVortex: (spec) => {
        const position = { ...spec.position };
        const radius = spec.radius * mods.vortexRadius;
        const pop = {
          ...spec.pop,
          radius: spec.pop.radius * mods.vortexRadius,
          fullRadius: spec.pop.fullRadius * mods.vortexRadius,
          bodyDamage: spec.pop.bodyDamage * mods.weaponDamage,
        };
        this.vortices.push({
          id: world.takeId(), weapon, position, radius, progress: 0, spec: { ...spec, radius, pop }, echo, ticks: 0,
        });
        world.emit({ type: 'vortex-open', position: { ...position }, radius });
      },
      setPlayerVelocity: (velocity) => {
        if (echo) return;
        const kick = scale(sub(velocity, player.velocity), mods.recoil);
        player.velocity = clampLength(add(player.velocity, kick), PLAYER.maxSpeed);
      },
      pushBody: (body, impulse) => world.motion.push(body as SimBody, impulse, weapon),
      damageBody: (body, amount, source) => {
        world.motion.claim(body as SimBody, weapon);
        world.kills.damage(body as SimBody, amount * mods.weaponDamage, source, length(body.velocity));
      },
      emit: (event) => world.emit(event),
    };
  }

  private trace(weapon: WeaponId, start: Vec2, heading: Vec2, range: number, tileDamage: number): TraceHit {
    const { world } = this;
    const from = { ...start };
    const target = add(from, scale(heading, range));
    const terrain = world.grid.castSegment(from, target);
    let nearest = terrain?.fraction ?? 1;
    let hit: SimBody | undefined;
    for (const body of world.bodies) {
      if (body.held || body.dead) continue;
      const at = sweepCircles(from, target, body.position, body.position, body.radius);
      if (at === undefined || at >= nearest) continue;
      nearest = at;
      hit = body;
    }
    const to = lerp(from, target, nearest);
    world.emit({ type: 'trace', position: from, to, weapon, ...(hit && { bodyId: hit.id }) });
    if (terrain && !hit) world.demolition.shoot(terrain.tile, terrain.point, heading, tileDamage);
    return { position: { ...to }, distance: range * nearest, ...(hit && { body: hit }) };
  }

  /** Returns whether it is still flying. */
  private stepShell(shell: SimShell): boolean {
    const { world } = this;
    const from = { ...shell.position };
    const target = add(from, add(scale(shell.velocity, DT), { x: 0, y: shell.gravity * DT * DT / 2 }));
    const result = stepBallistic(shell, world.grid, { gravity: shell.gravity }, DT);
    let nearest = result.impact?.fraction ?? Infinity;
    let struck = false;
    for (const body of world.bodies) {
      if (body.held || body.dead) continue;
      // Both move this tick: a fast body can cross a shell's path between two positions.
      const at = sweepCircles(from, target, body.previous, body.position, body.radius);
      if (at === undefined || at >= nearest) continue;
      nearest = at;
      struck = true;
      shell.position = lerp(from, target, at);
    }
    if (!struck && !result.hit && !result.expired) return true;
    this.goOff(shell);
    const normal = result.impact?.normal;
    if (struck || result.expired || !normal || shell.bounces <= 0) return false;
    this.shells.push({ ...shell, ...this.reflect(shell, normal), bounces: shell.bounces - 1, pushless: true, boosted: false });
    return false;
  }

  private goOff(shell: SimShell): void {
    const { weapon, position, age, boosted, pushless, echo } = shell;
    const context = echo ? this.context(weapon, this.world.player) : this.context(weapon);
    this.definition(weapon)?.impact?.(context, { position: { ...position }, age, boosted, pushless });
  }

  private reflect(shell: SimShell, normal: Vec2): Pick<SimShell, 'position' | 'velocity'> {
    const { velocity } = shell;
    const into = velocity.x * normal.x + velocity.y * normal.y;
    return {
      position: add(shell.position, scale(normal, 0.5)),
      velocity: scale(sub(velocity, scale(normal, 2 * into)), ARSENAL.bounceKeep),
    };
  }

  /** A disc is as big as the player, so wherever it is, the player fits too. */
  private stepDisc(disc: SimShell): boolean {
    const { world } = this;
    const { cuts } = disc;
    disc.age += DT;
    if (!cuts || disc.age >= disc.lifetime) return false;
    const from = disc.position;
    const before = disc.velocity;
    const moved = world.grid.moveBox(from, before, PLAYER_BOX, DT, { x: 1, y: 1 });
    disc.position = moved.position;
    disc.velocity = moved.velocity;

    for (const body of world.bodies) {
      if (body.held || body.dead || disc.cut.includes(body.id)) continue;
      const reach = PLAYER.halfSize + body.radius + ARSENAL.cutPadding;
      if (sweepCircles(from, disc.position, body.previous, body.position, reach) === undefined) continue;
      disc.cut.push(body.id);
      world.motion.push(body, scale(direction(before, { x: 1, y: 0 }), ARSENAL.cutPush), disc.weapon);
      const amount = (isLight(body) ? cuts.light : cuts.heavy) * world.mods.weaponDamage;
      world.emit({ type: 'impact', position: { ...body.position }, bodyId: body.id, speed: length(before), damage: amount });
      world.kills.damage(body, amount, 'shot', length(before));
    }

    if (!moved.hitX && !moved.hitY) return true;
    for (const heading of [
      ...(moved.hitX ? [{ x: Math.sign(before.x), y: 0 }] : []), ...(moved.hitY ? [{ x: 0, y: Math.sign(before.y) }] : []),
    ]) {
      const ahead = add(disc.position, scale(heading, PLAYER.halfSize + 2));
      world.demolition.shoot(world.grid.indexAt(ahead), ahead, heading, cuts.light);
    }
    disc.cut = [];
    disc.bounces -= 1;
    return disc.bounces >= 0;
  }

  private blink(weapon: WeaponId, velocity: Vec2): void {
    const { world } = this;
    const { player, control } = world;
    const shell = this.shells.find((entry) => entry.weapon === weapon && !entry.echo && entry.cuts);
    if (!shell) return;
    this.shells = this.shells.filter((entry) => entry !== shell);
    const from = { ...player.position };
    // The hook can't stretch along, but a held body comes too.
    if (player.hook.phase !== 'holding') world.hook.shakeOff();
    player.position = { ...shell.position };
    player.velocity = clampLength(velocity, PLAYER.maxSpeed);
    // Nothing in between was touched.
    control.previousPosition = { ...shell.position };
    control.airJumpLift = 0;
    world.emit({ type: 'blink', position: from, to: { ...shell.position } });
  }
}

