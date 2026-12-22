import {
  TILE,
  TILE_SIZE,
  type Body,
  type HeistEvent,
  type HeistState,
  type HeistWorld,
  type LevelDefinition,
  type Pickup,
  type PlayerState,
  type Vec2,
} from '@hookblast/momentum';

const COLS = 90;
const ROWS = 22;
const START_X = 12 * TILE_SIZE;
const LOOP_X = 76 * TILE_SIZE;
const RUN_SPEED = 560;

/**
 * A scripted fake HeistWorld for the title screen: the tee carries the core through a neon vault
 * corridor, swinging on ceiling anchors while the red collapse surges just behind.
 */
export class IdleScene {
  readonly world: HeistWorld;
  private readonly tiles: Uint8Array;
  private readonly coreDistance: Float32Array;
  private readonly player: PlayerState;
  private readonly state: HeistState;
  private readonly guide: Vec2 = { x: 1, y: 0 };
  private readonly bodies: Body[];
  private readonly pickups: Pickup[];
  private readonly anchors: readonly Vec2[];
  private elapsed = 0;

  constructor() {
    this.tiles = new Uint8Array(COLS * ROWS);
    this.coreDistance = new Float32Array(COLS * ROWS);
    const set = (c: number, r: number, tile: number) => {
      if (c >= 0 && r >= 0 && c < COLS && r < ROWS) this.tiles[r * COLS + c] = tile;
    };

    // Floor and ceiling.
    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < 3; r += 1) set(c, r, TILE.steel);
      for (let r = ROWS - 3; r < ROWS; r += 1) set(c, r, TILE.steel);
      // Occasional ceiling rafters and floor steps.
      if (c % 11 === 0 && c > 6 && c < COLS - 6) {
        set(c, 3, TILE.steel);
        set(c + 1, 3, TILE.steel);
      }
      if (c % 14 === 5 && c > 8 && c < COLS - 8) {
        set(c, ROWS - 4, TILE.steel);
        set(c + 1, ROWS - 4, TILE.steel);
        set(c + 2, ROWS - 4, TILE.steel);
      }
    }
    // Side walls.
    for (let r = 0; r < ROWS; r += 1) {
      set(0, r, TILE.steel);
      set(1, r, TILE.steel);
      set(COLS - 1, r, TILE.steel);
      set(COLS - 2, r, TILE.steel);
    }
    // Floating steel islands & brittle pillars.
    const anchors: Vec2[] = [];
    for (let c = 14; c < COLS - 10; c += 10) {
      for (let w = 0; w < 3; w += 1) set(c + w, 6, TILE.steel);
      anchors.push({ x: (c + 1.5) * TILE_SIZE, y: 7 * TILE_SIZE });
      if (c % 20 === 4) {
        for (let r = 13; r < ROWS - 3; r += 1) set(c + 1, r, TILE.brittle);
      }
      if (c % 20 === 14) {
        set(c + 1, ROWS - 4, TILE.safe);
        set(c + 2, ROWS - 4, TILE.tnt);
      }
    }
    this.anchors = anchors;

    // Smooth left-to-right distance field so the collapse marches right behind the runner.
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const yOff = Math.abs(r - ROWS * 0.5) * 14;
        this.coreDistance[r * COLS + c] = c * TILE_SIZE + yOff;
      }
    }

    const level: LevelDefinition = {
      kind: 'vault',
      name: 'Title',
      theme: 'depot',
      columns: COLS,
      rows: ROWS,
      tiles: this.tiles,
      playerSpawn: { x: START_X, y: 12 * TILE_SIZE },
      core: { x: 6 * TILE_SIZE, y: 11 * TILE_SIZE },
      exit: { x: (COLS - 6) * TILE_SIZE, y: (ROWS - 7) * TILE_SIZE, width: 3 * TILE_SIZE, height: 4 * TILE_SIZE },
      enemies: [],
      reinforcements: [],
      pickups: [],
      lasers: [],
      hints: [],
      parSeconds: 60,
    };

    this.player = {
      position: { x: START_X, y: 12 * TILE_SIZE },
      velocity: { x: RUN_SPEED, y: 0 },
      aim: { x: 1, y: -0.25 },
      grounded: false,
      weapon: 'grenade',
      reload: { grenade: 1, shotgun: 1, gatling: 1, vortex: 1, blink: 1 },
      hook: { phase: 'idle', position: { x: START_X, y: 12 * TILE_SIZE } },
      slamming: true,
      airTime: 1,
      alive: true,
    };

    this.bodies = [
      makeBody(1, 'drone', 24 * TILE_SIZE, 11 * TILE_SIZE, 20),
      makeBody(2, 'drone', 44 * TILE_SIZE, 10 * TILE_SIZE, 20),
      makeBody(3, 'drone', 64 * TILE_SIZE, 12 * TILE_SIZE, 20),
    ];

    this.pickups = [
      { id: 1, kind: 'gem', position: { x: 20 * TILE_SIZE, y: 12 * TILE_SIZE } },
      { id: 2, kind: 'gem', position: { x: 35 * TILE_SIZE, y: 10.5 * TILE_SIZE } },
      { id: 3, kind: 'gem', position: { x: 52 * TILE_SIZE, y: 12 * TILE_SIZE } },
      { id: 4, kind: 'gem', position: { x: 68 * TILE_SIZE, y: 10.5 * TILE_SIZE } },
    ];

    this.state = {
      phase: 'escape',
      time: 0,
      phaseTime: 0,
      health: 3,
      maxHealth: 3,
      invulnerable: 0,
      loot: 0,
      gemsFound: 0,
      hasCore: true,
      overdrive: true,
      alarm: 0,
      collapse: { front: START_X - 240, gap: 240 },
      exitOpen: true,
      hits: 0,
    };

    const self = this;
    this.world = {
      level,
      get tick() { return Math.floor(self.elapsed * 60); },
      player: this.player,
      weapons: ['grenade'],
      tiles: this.tiles,
      coreDistance: this.coreDistance,
      bodies: this.bodies,
      shells: [],
      vortices: [],
      pickups: this.pickups,
      bolts: [],
      lasers: [],
      state: this.state,
      guide: this.guide,
      stats: { chain: 3, bestChain: 3, kills: 0, topSpeed: RUN_SPEED, longestAirTime: 2 },
      previewHook: () => undefined,
      step: () => [],
    };
  }

  /** Advances the scripted escape and returns any synthetic events (such as respawn on loop). */
  advance(dt: number): HeistEvent[] {
    const events: HeistEvent[] = [];
    this.elapsed += dt;
    this.state.time = this.elapsed;
    this.state.phaseTime = this.elapsed;

    const span = LOOP_X - START_X;
    const prevX = this.player.position.x;
    const raw = (this.elapsed * RUN_SPEED) % span;
    const x = START_X + raw;
    const wrapped = x < prevX - 200;

    // Gentle swinging arc through the corridor.
    const swing = Math.sin(this.elapsed * 2.4);
    const y = 12.2 * TILE_SIZE + swing * 2.4 * TILE_SIZE;
    const vy = Math.cos(this.elapsed * 2.4) * 2.4 * TILE_SIZE * 2.4;

    this.player.position.x = x;
    this.player.position.y = y;
    this.player.velocity.x = RUN_SPEED;
    this.player.velocity.y = vy;
    this.player.aim.x = 0.92;
    this.player.aim.y = -0.38 + swing * 0.2;
    this.player.slamming = true;

    // Attach hook when passing below a ceiling anchor.
    const anchor = this.anchors.find((a) => a.x > x - 40 && a.x < x + 210);
    if (anchor) {
      this.player.hook.phase = 'attached';
      this.player.hook.position.x = anchor.x;
      this.player.hook.position.y = anchor.y;
    } else {
      this.player.hook.phase = 'idle';
      this.player.hook.position.x = x;
      this.player.hook.position.y = y;
    }

    const gap = 250 + Math.sin(this.elapsed * 1.1) * 55;
    this.state.collapse = { front: x - gap, gap };

    // Gently bob the background drones.
    this.bodies.forEach((body, index) => {
      body.position.y = (10.5 + (index % 2) * 1.5) * TILE_SIZE + Math.sin(this.elapsed * 2 + index * 2) * 24;
    });

    if (wrapped) {
      events.push({ type: 'respawn', position: { x, y } });
    }
    return events;
  }
}

function makeBody(id: number, kind: Body['kind'], x: number, y: number, radius: number): Body {
  return {
    id,
    kind,
    radius,
    mass: 1,
    maxHealth: 20,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    health: 20,
    held: false,
    owned: 0,
    phase: 'idle',
    phaseProgress: 0,
    facing: 1,
  };
}
