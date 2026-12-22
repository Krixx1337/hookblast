import { Arsenal } from './arsenal';
import { Blasts } from './blasts';
import { createBody, type SimBody } from './bodies';
import { Contacts } from './contacts';
import { PlayerControl } from './control';
import { Demolition } from './demolition';
import { ENEMIES } from './enemies';
import { createEnemyContext } from './enemies/context';
import type { EnemyContext } from './enemies/types';
import { Guide } from './guide';
import { Hazards } from './hazards';
import type {
  Bolt, HeistEvent, HeistPhase, HeistState, HeistWorld, LaserState, LevelDefinition, Mods, Pickup, WorldOptions,
} from './heist-types';
import { HookControl } from './hook';
import { Kills } from './kills';
import { createMode } from './modes';
import type { Mode } from './modes/types';
import { Motion } from './motion';
import { Pickups } from './pickups';
import { Random } from './random';
import { TileGrid } from './tiles';
import { DT, TUNING } from './tuning';
import type { BodyKind, HookTarget, PlayerInput, PlayerState, RoomStats, Shell, Vec2, Vortex, WeaponId } from './types';
import { Vitals } from './vitals';
import { clampLength } from './vector';
import { WEAPON_DEFINITIONS } from './weapons';
import type { WeaponDefinition } from './weapons/types';

const FIRST_PHASE = { vault: 'break-in', training: 'break-in', boss: 'boss', rush: 'rush' } as const;

/**
 * One level being played. Holds the shared state and runs its parts in order; each part owns one kind of
 * rule and reaches the others through here.
 */
export class World implements HeistWorld {
  tick = 0;
  readonly player: PlayerState;
  bodies: SimBody[] = [];
  readonly stats: RoomStats = { chain: 0, bestChain: 0, kills: 0, topSpeed: 0, longestAirTime: 0 };
  readonly state: HeistState;

  // Shared by the parts below, not by presentation.
  readonly mods: Readonly<Mods>;
  readonly random: Random;
  readonly grid: TileGrid;
  readonly vitals: Vitals;
  readonly control: PlayerControl;
  readonly hook: HookControl;
  readonly arsenal: Arsenal;
  readonly blasts: Blasts;
  readonly demolition: Demolition;
  readonly motion: Motion;
  readonly kills: Kills;
  readonly contacts: Contacts;
  readonly hazards: Hazards;
  readonly mode: Mode;
  readonly enemyContext: EnemyContext;
  private readonly pickupControl: Pickups;
  private readonly guideControl: Guide;
  private events: HeistEvent[] = [];
  private nextId = 1;

  constructor(
    readonly level: LevelDefinition,
    options: WorldOptions,
    weapons: readonly WeaponDefinition[] = WEAPON_DEFINITIONS,
  ) {
    this.mods = options.mods;
    this.random = new Random(options.seed);
    this.grid = new TileGrid(level);
    this.player = {
      position: { ...level.playerSpawn },
      velocity: { x: 0, y: 0 },
      aim: { x: 1, y: 0 },
      grounded: false,
      weapon: options.weapons[0],
      reload: Object.fromEntries(weapons.map(({ id }) => [id, 1])) as Record<WeaponId, number>,
      hook: { phase: 'idle', position: { ...level.playerSpawn } },
      slamming: false,
      airTime: 0,
      alive: true,
    };
    this.state = {
      phase: FIRST_PHASE[level.kind], time: 0, phaseTime: 0, health: options.health, maxHealth: options.maxHealth,
      invulnerable: 0, loot: 0, gemsFound: 0, hasCore: false, overdrive: false, alarm: 0, exitOpen: false, hits: 0,
    };
    this.vitals = new Vitals(this);
    this.control = new PlayerControl(this);
    this.hook = new HookControl(this);
    this.arsenal = new Arsenal(this, weapons, options.weapons);
    this.blasts = new Blasts(this);
    this.demolition = new Demolition(this);
    this.motion = new Motion(this);
    this.kills = new Kills(this);
    this.contacts = new Contacts(this);
    this.hazards = new Hazards(this);
    this.pickupControl = new Pickups(this);
    this.enemyContext = createEnemyContext(this);
    for (const { kind, position, normal } of level.enemies) this.spawn(kind, position, normal);
    this.mode = createMode(this);
    this.guideControl = new Guide(this);
    this.guideControl.step();
    this.events = [];
  }

  get weapons(): readonly WeaponId[] { return this.arsenal.owned; }
  get tiles(): Readonly<Uint8Array> { return this.grid.tiles; }
  get coreDistance(): Readonly<Float32Array> | undefined { return this.mode.coreDistance; }
  get shells(): readonly Readonly<Shell>[] { return this.arsenal.shells; }
  get vortices(): readonly Readonly<Vortex>[] { return this.arsenal.vortices; }
  get pickups(): readonly Readonly<Pickup>[] { return this.pickupControl.items; }
  get bolts(): readonly Readonly<Bolt>[] { return this.hazards.bolts; }
  get lasers(): readonly LaserState[] { return this.hazards.lasers; }
  get guide(): Readonly<Vec2> { return this.guideControl.heading; }

  previewHook(aim: Vec2, aimAssist: boolean): HookTarget | undefined {
    return this.hook.preview(aim, aimAssist);
  }

  step(input: PlayerInput): HeistEvent[] {
    const { player, state, control, arsenal, hook, contacts } = this;
    this.events = [];
    this.tick += 1;
    const wasSlamming = player.slamming;
    control.previousPosition = { ...player.position };
    for (const body of this.bodies) body.previous = { ...body.position };
    this.vitals.step();

    arsenal.stepVortices();
    if (this.playing) {
      arsenal.select(input.selectWeapon);
      control.step(input);
    }
    arsenal.stepEchoes();
    for (const body of this.bodies) this.motion.step(body);
    arsenal.stepShells();
    this.demolition.step();
    this.blasts.step();
    hook.placeHeld();
    if (this.playing) {
      hook.catchReeled();
      contacts.player(wasSlamming);
    }
    contacts.bodies();
    hook.enforceRange();
    player.velocity = clampLength(player.velocity, TUNING.player.maxSpeed);
    hook.placeHeld();
    this.hazards.stepBolts();
    this.hazards.stepLasers();
    this.pickupControl.step();
    if (this.playing) {
      if (!control.awaitingInput) state.time += DT;
      state.phaseTime += DT;
      this.mode.step();
    }
    this.removeDead();
    this.guideControl.step();
    if (this.playing) control.finish();
    return this.events;
  }

  // For the parts

  emit(event: HeistEvent): void {
    this.events.push(event);
  }

  takeId(): number {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  enterPhase(phase: HeistPhase): void {
    this.state.phase = phase;
    this.state.phaseTime = 0;
  }

  /** Undefined when the place is blocked or the level is full. */
  spawn(kind: BodyKind, position: Vec2, normal?: Vec2): SimBody | undefined {
    const definition = ENEMIES[kind];
    const box = { x: definition.radius, y: definition.radius };
    if (this.bodies.length >= TUNING.bodies.most || this.grid.overlapsBox(position, box)) return undefined;
    const body = createBody(this.takeId(), definition, {
      position, facing: this.random.next() < 0.5 ? -1 : 1, healthScale: this.mods.enemyHealth, ...(normal && { normal }),
    });
    this.bodies.push(body);
    this.emit({ type: 'body-spawn', position: { ...position }, bodyId: body.id });
    return body;
  }

  private get playing(): boolean {
    return this.state.phase !== 'finished';
  }

  private removeDead(): void {
    if (this.bodies.some((body) => body.dead && body.id === this.player.hook.bodyId)) this.hook.shakeOff();
    this.bodies = this.bodies.filter((body) => !body.dead);
  }
}
