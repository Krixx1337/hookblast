import { Application, Container, Graphics, type Texture } from 'pixi.js';
import {
  TILE,
  TILE_SIZE,
  TUNING,
  type Body,
  type EnemySpawn,
  type HeistEvent,
  type HeistWorld,
  type Outcome,
  type Vec2,
} from '@hookblast/momentum';
import {
  addCameraShakeTrauma,
  createCameraShake,
  sampleCameraShake,
  updateCameraShake,
  type CameraShake,
} from '../../game/viewMath';
import { RoomCamera } from '../camera';
import { MotionTracker, sampleTrack } from '../interpolation';
import { CREAM, CYAN, INK, RED, WHITE } from '../palette';
import { createAtlas, type SpriteName } from './atlas';
import { Backdrop } from './backdrop';
import { Bodies } from './bodies';
import { CollapseView } from './collapseView';
import { clamp01 } from './color';
import { Effects } from './effects';
import { IdleScene } from './idleWorld';
import { CoreView, ExitView, PickupViews, drawBolts, drawLaser, drawPedestal, drawShells, drawVortices } from './objects';
import { Outro } from './outro';
import { Overlay } from './overlay';
import { Particles } from './particles';
import { PlayerView } from './playerView';
import { Telegraphs } from './telegraphs';
import { TerrainView, type View } from './terrainView';
import { THEMES } from './themes';
import { isSolid, solidAtPoint, type Grid } from './tileGrid';

export interface RenderInput {
  readonly aim: Vec2;
  /** CSS px from the player to the cursor. Keyboard and mouse only. */
  readonly aimOffset?: Vec2;
  /** The cursor isn't captured, so it doesn't shake with the world. */
  readonly cursorFree?: boolean;
  readonly kind: 'keyboard' | 'gamepad';
}

export interface TickContext {
  /** Player speed before the tick. */
  readonly speed: number;
  /** Player's downward speed before the tick. */
  readonly fallSpeed: number;
}

const DEFAULT_NORMAL: Readonly<Vec2> = { x: 0, y: -1 };
const IDLE_INPUT: RenderInput = { aim: { x: 1, y: -0.2 }, kind: 'gamepad' };

/** The whole in-game picture. Reads the world, never writes to it. */
export class GameRenderer {
  /** The player's place on screen in CSS px, updated on render. Free-cursor aiming is measured from here. */
  readonly playerScreen: Vec2 = { x: 0, y: 0 };

  private readonly app: Application;
  private readonly textures: Record<SpriteName, Texture>;
  private readonly camera = new RoomCamera();
  private readonly backdropSlot = new Container();
  private readonly scene = new Container();
  private readonly terrainSlot = new Container();
  private readonly pedestal = new Graphics();
  private readonly exitSlot = new Container();
  private readonly tntBlink = new Graphics();
  private readonly under = new Graphics();
  private readonly pickupSlot = new Container();
  private readonly bodies: Bodies;
  private readonly particles: Particles;
  private readonly playerView: PlayerView;
  private readonly coreSlot = new Container();
  private readonly over = new Graphics();
  private readonly collapseSlot = new Container();
  private readonly telegraphs = new Telegraphs();
  private readonly overlay: Overlay;
  private readonly outroView: Outro;
  private readonly effects: Effects;
  private readonly creditedKills = new Set<number>();
  private readonly litTnt = new Map<number, number>();
  private readonly turretNormals = new Map<number, Readonly<Vec2>>();
  private turretSpawns: readonly EnemySpawn[] = [];

  private backdrop?: Backdrop;
  private terrain?: TerrainView;
  private exit?: ExitView;
  private core?: CoreView;
  private pickups?: PickupViews;
  private collapse?: CollapseView;
  private grid?: Grid;
  private tracker?: MotionTracker;
  private idleScene?: IdleScene;
  private idleActive = false;

  private shake: CameraShake = createCameraShake();
  private shakeScale = 1;
  private flashes = true;
  private reducedMotion = false;
  private time = 0;

  private readonly playerPosition: Vec2 = { x: 0, y: 0 };
  private readonly hookPosition: Vec2 = { x: 0, y: 0 };
  private readonly scratch: Vec2 = { x: 0, y: 0 };
  private readonly pullScratch: Vec2 = { x: 0, y: 0 };
  private readonly view: View = { left: 0, top: 0, right: 0, bottom: 0 };

  static async create(host: HTMLElement): Promise<GameRenderer> {
    const app = new Application();
    const resizeTarget = host.clientWidth > 0 && host.clientHeight > 0 ? host : window;
    await app.init({
      resizeTo: resizeTarget,
      preference: 'webgl',
      powerPreference: 'high-performance',
      antialias: true,
      background: THEMES.depot.steel,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      autoStart: false,
      sharedTicker: false,
    });
    host.appendChild(app.canvas);
    return new GameRenderer(app);
  }

  private constructor(app: Application) {
    this.app = app;
    this.canvas = app.canvas;
    this.textures = createAtlas();
    this.particles = new Particles(this.textures);
    this.playerView = new PlayerView(this.textures);
    this.overlay = new Overlay(this.textures);
    this.outroView = new Outro(this.textures);
    this.bodies = new Bodies((id, position) => {
      if (!this.creditedKills.delete(id)) this.effects.puff(position);
    });
    this.effects = new Effects(this.particles, {
      shake: (amount) => {
        if (!this.reducedMotion && this.shakeScale > 0) {
          this.shake = addCameraShakeTrauma(this.shake, amount * this.shakeScale);
        }
      },
      hurt: () => this.overlay.hurt(),
      wash: (color, strength) => this.overlay.wash(color, strength),
      squashPlayer: (amount) => this.playerView.kick(amount),
      wince: () => this.playerView.wince(),
      cheer: (seconds) => this.playerView.cheer(seconds),
      cutTrail: () => this.playerView.cutTrail(),
      pulseBody: (id, amount) => this.bodies.pulse(id, amount),
      restartBody: (id) => this.bodies.restart(id),
      recoil: (kick) => this.playerView.recoil(kick),
      showWeapon: () => this.playerView.showWeapon(),
      pressBouncer: (at) => this.terrain?.press(at),
      lightTnt: (index) => {
        if (!this.litTnt.has(index)) this.litTnt.set(index, 0);
      },
      popup: (at, text, color) => this.overlay.popup(at, text, color),
      lockAim: (id) => this.telegraphs.lockAim(id),
    });

    this.scene.addChild(
      this.terrainSlot,
      this.pedestal,
      this.exitSlot,
      this.tntBlink,
      this.under,
      this.pickupSlot,
      this.bodies,
      this.particles.solid,
      this.playerView,
      this.coreSlot,
      this.over,
      this.particles.glow,
      this.collapseSlot,
    );
    this.app.stage.addChild(this.backdropSlot, this.scene, this.overlay, this.outroView);
  }

  readonly canvas: HTMLCanvasElement;

  /** `color` is 0xRRGGBB, `trail` an index into PLAYER_TRAILS. */
  setPlayerStyle(style: { color: number; trail: number }): void {
    this.playerView.setStyle(style.color, style.trail);
  }

  setQuality(options: { shake: number; flashes: boolean; reducedMotion: boolean }): void {
    this.shakeScale = Math.max(0, options.shake);
    this.flashes = options.flashes && !options.reducedMotion;
    this.reducedMotion = options.reducedMotion;
    this.effects.flashes = this.flashes;
    if (this.collapse) this.collapse.reducedMotion = this.reducedMotion;
    if (this.reducedMotion || this.shakeScale <= 0) this.shake = createCameraShake();
  }

  /** Drops everything from the last level and builds this one. */
  startLevel(world: HeistWorld): void {
    this.idleActive = false;
    this.setupLevel(world);
  }

  /** Call after every simulation tick. */
  afterTick(world: HeistWorld, events: readonly HeistEvent[], context: TickContext): void {
    if (!this.tracker || this.idleActive) this.startLevel(world);
    this.tracker!.afterTick(world, events);
    for (const event of events) {
      if (event.type === 'kill') this.creditedKills.add(event.bodyId);
      if (event.type === 'tiles-broken') {
        for (const tile of event.tiles) {
          this.terrain?.markTile(tile);
          this.collapse?.removeTile(tile);
          this.litTnt.delete(tile);
        }
      }
      this.effects.handle(event, context, world);
    }
  }

  render(world: HeistWorld, input: RenderInput, alpha: number, dt: number): void {
    if (!this.tracker || this.idleActive) this.startLevel(world);
    this.renderFrame(world, input, alpha, dt, true);
  }

  /** The title backdrop, for when there is no world. */
  renderIdle(dt: number): void {
    if (!this.idleScene) this.idleScene = new IdleScene();
    if (!this.idleActive) {
      this.setupLevel(this.idleScene.world);
      this.idleActive = true;
    }
    const stepDt = Math.min(Math.max(0, dt), 0.1);
    const events = this.idleScene.advance(stepDt);
    this.tracker!.afterTick(this.idleScene.world, events);
    if (events.some((event) => event.type === 'respawn')) {
      this.playerView.cutTrail();
    }
    this.renderFrame(this.idleScene.world, IDLE_INPUT, 1, stepDt, false);
  }

  /** A finishing flourish over the last world. Keep calling `render` to play it. */
  outro(kind: Outcome): void {
    this.outroView.start(kind);
  }

  destroy(): void {
    this.clearLevelViews();
    this.overlay.destroy({ children: true });
    this.outroView.destroy({ children: true });
    this.app.destroy(true, { children: true, texture: true, textureSource: true });
  }

  private setupLevel(world: HeistWorld): void {
    this.clearLevelViews();
    this.creditedKills.clear();
    this.litTnt.clear();
    this.turretNormals.clear();
    this.turretSpawns = world.level.enemies.filter((enemy) => enemy.kind === 'turret');
    this.bodies.reset();
    this.particles.clear();
    this.playerView.reset();
    this.telegraphs.reset();
    this.overlay.reset();
    this.outroView.reset();
    this.shake = createCameraShake();

    const theme = THEMES[world.level.theme];
    const grid: Grid = { columns: world.level.columns, rows: world.level.rows, tiles: world.tiles };
    this.grid = grid;

    const levelSize = { width: grid.columns * TILE_SIZE, height: grid.rows * TILE_SIZE };
    this.backdrop = new Backdrop(theme, levelSize, this.textures, seedFromName(world.level.name));
    this.backdropSlot.addChild(this.backdrop);

    this.terrain = new TerrainView(grid, theme);
    this.terrainSlot.addChild(this.terrain);

    this.pedestal.clear();
    if (world.level.core) drawPedestal(this.pedestal, world.level.core, theme);

    if (world.level.exit) {
      this.exit = new ExitView(this.textures, world.level.exit, theme);
      this.exitSlot.addChild(this.exit);
    }

    this.core = new CoreView(this.textures, world.level.core);
    this.coreSlot.addChild(this.core);

    this.pickups = new PickupViews(this.textures);
    this.pickupSlot.addChild(this.pickups);

    this.particles.map = { solidAt: (x, y) => solidAtPoint(grid, x, y) };
    this.effects.reset(theme);
    this.effects.flashes = this.flashes;
    this.tracker = new MotionTracker(world);

    if (world.coreDistance) this.ensureCollapse(world.coreDistance);
  }

  private clearLevelViews(): void {
    this.backdrop?.destroy();
    this.backdrop = undefined;
    this.terrain?.destroy();
    this.terrain = undefined;
    this.exit?.destroy({ children: true });
    this.exit = undefined;
    this.core?.destroy({ children: true });
    this.core = undefined;
    this.pickups?.destroy();
    this.pickups = undefined;
    this.collapse?.destroy();
    this.collapse = undefined;
    this.pedestal.clear();
    this.tntBlink.clear();
    this.under.clear();
    this.over.clear();
  }

  private ensureCollapse(distance: Readonly<Float32Array>): void {
    if (this.collapse || !this.grid) return;
    this.collapse = new CollapseView(this.grid, distance, this.textures);
    this.collapse.reducedMotion = this.reducedMotion;
    this.collapseSlot.addChild(this.collapse);
  }

  private renderFrame(world: HeistWorld, input: RenderInput, alpha: number, dt: number, interactive: boolean): void {
    const tracker = this.tracker!;
    const stepDt = Math.min(Math.max(0, dt), 0.1);
    const lively = !this.reducedMotion;

    this.followPixelRatio();
    this.time += stepDt;
    this.shake = updateCameraShake(this.shake, stepDt, lively && this.shakeScale > 0);

    const position = sampleTrack(tracker.player, alpha, this.playerPosition);
    sampleTrack(tracker.hook, alpha, this.hookPosition);

    const { width, height } = this.app.screen;
    // Camera is strictly locked to the character at fixed zoom (no smoothing, no lead, no zoom).
    this.camera.update(position, { width, height });
    const { center, scale } = this.camera;
    const shake = lively && this.shakeScale > 0 ? sampleCameraShake(this.shake) : { x: 0, y: 0, rotation: 0 };

    this.backdropSlot.position.set(width / 2, height / 2);
    this.backdropSlot.scale.set(scale);
    this.backdrop?.update(center, { width: width / scale, height: height / scale }, this.time);

    this.scene.pivot.set(center.x, center.y);
    this.scene.position.set(width / 2 + shake.x, height / 2 + shake.y);
    this.scene.scale.set(scale);

    this.playerScreen.x = width / 2 + (position.x - center.x) * scale;
    this.playerScreen.y = height / 2 + (position.y - center.y) * scale;

    const halfW = (width / 2) / scale + 64;
    const halfH = (height / 2) / scale + 64;
    this.view.left = center.x - halfW;
    this.view.right = center.x + halfW;
    this.view.top = center.y - halfH;
    this.view.bottom = center.y + halfH;

    if (world.coreDistance) this.ensureCollapse(world.coreDistance);
    const collapseActive = Boolean(this.collapse && world.state.collapse);
    if (this.collapse) {
      this.collapse.visible = collapseActive;
      if (world.state.collapse) {
        this.collapse.update(world.state.collapse.front, this.view, this.particles, stepDt, this.time);
      }
    }

    this.terrain?.update(
      this.view,
      position,
      stepDt,
      collapseActive ? (chunk) => this.collapse!.buried(chunk) : undefined,
    );
    this.exit?.update(world.state.exitOpen, this.view, stepDt, this.time);
    this.drawLitTnt(world, stepDt, lively);

    this.under.clear();
    this.over.clear();

    const danger = world.state.collapse ? clamp01(1 - world.state.collapse.gap / 600) : 0;
    this.playerView.update(world.player, position, {
      dt: stepDt,
      time: this.time,
      aim: input.aim,
      danger,
      hasCore: world.state.hasCore,
      invulnerable: world.state.invulnerable,
      lively,
    });
    this.playerView.drawTrail(this.under, this.time);

    this.core?.update(world.state.hasCore, world.player.alive, position, world.player.velocity, stepDt, this.time);
    this.pickups?.update(world, tracker, alpha, this.view, this.time);

    this.bodies.update(
      world.bodies,
      tracker,
      alpha,
      this.view,
      { dt: stepDt, time: this.time, player: position, lively },
      this.wallNormalFor,
      world.state.boss?.phase ?? 1,
    );

    this.telegraphs.draw(this.under, this.over, world, tracker, alpha, this.view, this.time, lively);

    if (world.player.alive) {
      if (interactive) this.drawAim(world, tracker, input, alpha);
      this.drawRope(world);
    }

    for (const laser of world.lasers) drawLaser(this.over, laser, this.time, lively);
    drawVortices(this.under, this.over, world, this.time);
    drawBolts(this.over, world, tracker, alpha, this.view, this.time, this.scratch);
    drawShells(this.over, world, tracker, alpha, this.time, this.scratch);

    this.particles.step(stepDt);
    this.effects.update(stepDt);
    this.effects.draw(this.under, this.over, position, stepDt);

    const collapsePull = collapseActive ? this.collapse!.pull(position, this.pullScratch) : undefined;
    this.overlay.update(world, tracker, alpha, {
      width,
      height,
      dt: stepDt,
      time: this.time,
      camera: this.camera,
      playerScreen: this.playerScreen,
      shake,
      input,
      showCrosshair: interactive,
      lively,
      flashes: this.flashes,
      collapsePull,
      collapseGap: world.state.collapse?.gap,
      lockedTurrets: (id) => this.telegraphs.isLocked(id),
    });

    this.outroView.update(stepDt, width, height, this.playerScreen, lively);
    this.app.render();
  }

  /** Changes with browser zoom, or when the window moves to another monitor. */
  private followPixelRatio(): void {
    const resolution = Math.min(window.devicePixelRatio || 1, 2);
    if (this.app.renderer.resolution === resolution) return;
    this.app.renderer.resolution = resolution;
    this.app.resize();
  }

  /** Matches each turret body to the nearest turret spawn in `level.enemies` for its wall normal. */
  private readonly wallNormalFor = (body: Readonly<Body>): Readonly<Vec2> => {
    if (body.kind !== 'turret') return DEFAULT_NORMAL;
    const cached = this.turretNormals.get(body.id);
    if (cached) return cached;
    let best: Readonly<Vec2> | undefined;
    let bestDist = Infinity;
    for (const spawn of this.turretSpawns) {
      const dx = spawn.position.x - body.position.x;
      const dy = spawn.position.y - body.position.y;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = spawn.normal;
      }
    }
    if (!best && this.grid) {
      // Fallback: infer from neighbouring solid tiles if a turret was spawned dynamically.
      const col = Math.floor(body.position.x / TILE_SIZE);
      const row = Math.floor(body.position.y / TILE_SIZE);
      if (isSolid(this.grid, col, row + 1)) best = { x: 0, y: -1 };
      else if (isSolid(this.grid, col, row - 1)) best = { x: 0, y: 1 };
      else if (isSolid(this.grid, col - 1, row)) best = { x: 1, y: 0 };
      else if (isSolid(this.grid, col + 1, row)) best = { x: -1, y: 0 };
    }
    const resolved = best ?? DEFAULT_NORMAL;
    this.turretNormals.set(body.id, resolved);
    return resolved;
  };

  private drawLitTnt(world: HeistWorld, dt: number, lively: boolean): void {
    this.tntBlink.clear();
    if (this.litTnt.size === 0) return;
    const { columns } = world.level;
    for (const [tile, age] of this.litTnt) {
      if (world.tiles[tile] !== TILE.tnt) {
        this.litTnt.delete(tile);
        continue;
      }
      const nextAge = age + dt;
      this.litTnt.set(tile, nextAge);
      const x = (tile % columns) * TILE_SIZE;
      const y = Math.floor(tile / columns) * TILE_SIZE;
      const flash = lively ? Math.sin(nextAge * 44) > 0 : nextAge > 0.08;
      this.tntBlink.roundRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4, 4)
        .fill({ color: flash ? WHITE : RED, alpha: flash ? 0.88 : 0.45 });
    }
  }

  private drawAim(world: HeistWorld, tracker: MotionTracker, input: RenderInput, alpha: number): void {
    const { hook } = world.player;
    const from = this.playerPosition;
    const size = Math.hypot(input.aim.x, input.aim.y) || 1;
    const line = (x: number, y: number, color: number, opacity: number) => {
      const distance = Math.hypot(x - from.x, y - from.y);
      if (distance <= 24) return;
      const start = 24 / distance;
      this.under.moveTo(from.x + (x - from.x) * start, from.y + (y - from.y) * start).lineTo(x, y)
        .stroke({ width: 2.5, color, alpha: opacity });
    };
    const reach = hook.phase === 'holding' ? 260 : TUNING.hook.range;
    const endX = from.x + (input.aim.x / size) * reach;
    const endY = from.y + (input.aim.y / size) * reach;
    if (hook.phase === 'holding') {
      line(endX, endY, CYAN, 0.7);
      return;
    }
    if (hook.phase !== 'idle') {
      line(endX, endY, WHITE, 0.15);
      return;
    }
    const target = world.previewHook(input.aim, input.kind === 'gamepad');
    line(target?.position.x ?? endX, target?.position.y ?? endY, WHITE, 0.35);
    if (!target) return;
    const body = target.bodyId === undefined ? undefined : world.bodies.find(({ id }) => id === target.bodyId);
    const track = body && tracker.bodies.get(body.id);
    if (body && track) {
      const at = sampleTrack(track, alpha, this.scratch);
      this.over.circle(at.x, at.y, body.radius * 1.7).stroke({ width: 3, color: CREAM });
    } else {
      this.over.circle(target.position.x, target.position.y, 8).stroke({ width: 3, color: CREAM });
    }
  }

  private drawRope(world: HeistWorld): void {
    const { hook } = world.player;
    if (hook.phase === 'idle' || hook.phase === 'holding') return;
    const from = this.playerPosition;
    const to = this.hookPosition;
    this.under.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 8, color: INK, cap: 'round' });
    this.under.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 4, color: CREAM, cap: 'round' });
    this.over.circle(to.x, to.y, hook.phase === 'attached' ? 8 : 6).fill(CREAM).stroke({ width: 3, color: INK });
  }
}

function seedFromName(name: string): number {
  let hash = 17;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(hash) + 1;
}
