import { Application, Container, Graphics } from 'pixi.js';
import { TUNING, WEAPONS, type Body, type RoomDefinition, type RoomEvent, type RoomWorld, type Vec2 } from '@hookblast/momentum';
import {
  addCameraShakeTrauma, createCameraShake, sampleCameraShake, updateCameraShake, type CameraShake,
} from '../game/viewMath';
import type { CueContext } from './audio';
import { BodyViews } from './bodyViews';
import { RoomCamera } from './camera';
import { RoomEffects } from './effects';
import { edgePoint, extendOutwards, raySolids } from './geometry';
import { KeyboardMouseSource, type InputSource } from './input';
import { lookOf } from './look';
import { sampleTrack, type MotionTracker } from './interpolation';
import { CREAM, CYAN, INK, RED, SKY, WHITE, YELLOW } from './palette';
import { PlayerView } from './playerView';
import { weaponLook } from './weapons';

const CHARGE_DISTANCE = (TUNING.bruiser.chargeSpeed * TUNING.bruiser.chargeTicks) / 60;
const PAD_CROSSHAIR_DISTANCE = 170;
/** Faster weapons are ready again before a cue could be read. */
const READABLE_RELOAD = 0.2;
const STILL: Readonly<Vec2> = { x: 0, y: 0 };

export class RoomRenderer {
  readonly app = new Application();
  /** Updated every frame; free-cursor aiming is measured from here. */
  readonly playerScreen: Vec2 = { x: 0, y: 0 };
  private readonly camera = new RoomCamera();
  private readonly scene = new Container();
  private readonly terrain = new Graphics();
  private readonly under = new Graphics();
  private readonly creditedKills = new Set<number>();
  private readonly bodies = new BodyViews((id, position) => {
    // Kills already had their burst; this covers bodies that die on their own.
    if (!this.creditedKills.delete(id)) this.effects.puff(position);
  });
  private readonly player = new PlayerView();
  private readonly over = new Graphics();
  private readonly ui = new Graphics();
  private readonly effects = new RoomEffects({
    shake: (amount) => { this.shake = addCameraShakeTrauma(this.shake, amount); },
    hurt: () => { this.hurt = 1; },
    squashPlayer: (amount) => this.player.kick(amount),
    pulseBody: (id, amount) => this.bodies.pulse(id, amount),
    restartBody: (id) => this.bodies.restart(id),
    recoil: (kick) => this.player.recoil(kick),
    showWeapon: () => this.player.showWeapon(),
  });
  private shake: CameraShake = createCameraShake();
  private hurt = 0;
  private time = 0;
  private reducedMotion = false;
  private readonly playerPosition: Vec2 = { x: 0, y: 0 };
  private readonly hookPosition: Vec2 = { x: 0, y: 0 };
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  async init(host: HTMLElement, room: RoomDefinition): Promise<void> {
    await this.app.init({
      resizeTo: window,
      preference: 'webgl',
      powerPreference: 'high-performance',
      antialias: true,
      background: SKY,
      resolution: Math.min(window.devicePixelRatio, 2),
      autoDensity: true,
      autoStart: false,
      sharedTicker: false,
    });
    host.appendChild(this.app.canvas);
    drawTerrain(this.terrain, room);
    this.scene.addChild(this.terrain, this.under, this.bodies);
    this.effects.init(this.app.renderer, this.scene);
    this.scene.addChild(this.player, this.over);
    this.app.stage.addChild(this.scene, this.ui);

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      this.reducedMotion = motion.matches;
      this.effects.flashes = !motion.matches;
    };
    motion.addEventListener('change', apply);
    apply();
  }

  reset(): void {
    this.bodies.reset();
    this.creditedKills.clear();
    this.player.reset();
    this.effects.clear();
    this.shake = createCameraShake();
    this.hurt = 0;
  }

  handle(event: RoomEvent, context: CueContext, world: RoomWorld): void {
    if (event.type === 'kill') this.creditedKills.add(event.bodyId);
    this.effects.handle(event, context, world.player.velocity, world.player.aim);
  }

  render(world: RoomWorld, tracker: MotionTracker, source: InputSource, alpha: number, dt: number): void {
    const { player } = world;
    this.followPixelRatio();
    this.time += dt;
    this.hurt = Math.max(0, this.hurt - dt * 3);
    this.shake = updateCameraShake(this.shake, dt, !this.reducedMotion);
    const position = sampleTrack(tracker.player, alpha, this.playerPosition);
    sampleTrack(tracker.hook, alpha, this.hookPosition);

    const { width, height } = this.app.screen;
    this.camera.update(position, { width, height });
    const { center, scale } = this.camera;
    const shake = sampleCameraShake(this.shake);
    this.scene.pivot.set(center.x, center.y);
    this.scene.position.set(width / 2 + shake.x, height / 2 + shake.y);
    this.scene.scale.set(scale);
    this.playerScreen.x = width / 2 + (position.x - center.x) * scale;
    this.playerScreen.y = height / 2 + (position.y - center.y) * scale;

    if (source instanceof KeyboardMouseSource) source.followCursor(this.playerScreen);

    this.under.clear();
    this.over.clear();
    this.ui.clear();
    for (const body of world.bodies) this.drawBodyExtras(body, world, tracker, alpha);
    this.player.update(player, position, dt, this.time);
    this.player.drawTrail(this.under, this.time);
    if (player.alive) {
      this.drawAim(world, tracker, source, alpha);
      this.drawRope(world);
    }
    this.bodies.update(world.bodies, tracker, alpha, dt, this.time);
    this.drawVortices(world);
    this.drawShells(world, tracker, alpha);
    this.effects.update(dt);
    this.effects.drawShots(this.over, position);
    this.effects.draw(this.over);
    if (player.alive) this.drawCrosshair(world, source, shake);
    if (this.hurt > 0 && !this.reducedMotion) {
      this.ui.rect(0, 0, width, height).stroke({ width: 26, color: RED, alpha: this.hurt * 0.7, alignment: 1 });
    }
    this.app.render();
  }

  /** Changes with browser zoom, or when the window moves to another monitor. */
  private followPixelRatio(): void {
    const resolution = Math.min(window.devicePixelRatio, 2);
    if (this.app.renderer.resolution === resolution) return;
    this.app.renderer.resolution = resolution;
    this.app.resize();
  }

  private drawBodyExtras(body: Readonly<Body>, world: RoomWorld, tracker: MotionTracker, alpha: number): void {
    const track = tracker.bodies.get(body.id);
    if (!track) return;
    const at = sampleTrack(track, alpha, this.scratch);
    const { radius, velocity } = body;
    if (lookOf(body) === 'mine' && !body.held) {
      // Streak behind it, plus a ring that runs out with the ownership.
      const back = 0.07;
      this.under.moveTo(at.x - velocity.x * back, at.y - velocity.y * back).lineTo(at.x, at.y)
        .stroke({ width: radius * 1.3, color: CYAN, alpha: 0.35, cap: 'round' });
      const left = Math.min(1, body.owned / TUNING.slam.ownedSeconds);
      this.over.moveTo(at.x, at.y - radius * 1.8)
        .arc(at.x, at.y, radius * 1.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
        .stroke({ width: 3, color: CYAN });
    }
    if (body.kind !== 'bruiser') return;
    if (body.health < body.maxHealth) {
      const share = Math.max(0, body.health / body.maxHealth);
      this.over.rect(at.x - radius, at.y - radius * 1.9, radius * 2, 6).fill(INK);
      this.over.rect(at.x - radius + 1, at.y - radius * 1.9 + 1, (radius * 2 - 2) * share, 4).fill(WHITE);
    }
    if (body.phase === 'windup') this.drawLane(body, at, world, CHARGE_DISTANCE, body.phaseProgress);
    else if (body.phase === 'charge') this.drawLane(body, at, world, CHARGE_DISTANCE * (1 - body.phaseProgress), 1);
    else return;
    this.drawEdgeMarker(at);
  }

  /** The strip a charge will sweep. It fills up as the windup runs out. */
  private drawLane(body: Readonly<Body>, at: Readonly<Vec2>, world: RoomWorld, reach: number, progress: number): void {
    const { facing, radius } = body;
    const length = raySolids(at, facing, 0, reach + radius, world.room.solids);
    const top = at.y - radius;
    const strip = (size: number) => this.under.rect(facing > 0 ? at.x : at.x - size, top, size, radius * 2);
    strip(length).fill({ color: RED, alpha: 0.22 });
    strip(length * progress).fill({ color: RED, alpha: 0.35 });
    const spacing = 64;
    for (let along = 40 + ((this.time * 260) % spacing); along < length - 20; along += spacing) {
      const x = at.x + facing * along;
      this.under.moveTo(x - facing * 10, at.y - 13).lineTo(x + facing * 4, at.y).lineTo(x - facing * 10, at.y + 13)
        .stroke({ width: 5, color: RED, alpha: 0.9, cap: 'round', join: 'round' });
    }
  }

  private drawEdgeMarker(at: Readonly<Vec2>): void {
    const { width, height } = this.app.screen;
    const { center, scale } = this.camera;
    const edge = edgePoint(width / 2 + (at.x - center.x) * scale, height / 2 + (at.y - center.y) * scale, width, height, 38);
    if (!edge) return;
    const size = 20 + (this.reducedMotion ? 0 : Math.sin(this.time * 16) * 3);
    const cos = Math.cos(edge.angle);
    const sin = Math.sin(edge.angle);
    this.ui.poly([
      edge.x + cos * size, edge.y + sin * size,
      edge.x - cos * size * 0.7 - sin * size * 0.9, edge.y - sin * size * 0.7 + cos * size * 0.9,
      edge.x - cos * size * 0.7 + sin * size * 0.9, edge.y - sin * size * 0.7 - cos * size * 0.9,
    ]).fill(RED).stroke({ width: 4, color: INK, join: 'round' });
  }

  private drawAim(world: RoomWorld, tracker: MotionTracker, source: InputSource, alpha: number): void {
    const { hook } = world.player;
    const from = this.playerPosition;
    const size = Math.hypot(source.aim.x, source.aim.y) || 1;
    const line = (x: number, y: number, color: number, opacity: number) => {
      const distance = Math.hypot(x - from.x, y - from.y);
      if (distance <= 24) return;
      const start = 24 / distance;
      this.under.moveTo(from.x + (x - from.x) * start, from.y + (y - from.y) * start).lineTo(x, y)
        .stroke({ width: 2.5, color, alpha: opacity });
    };
    const reach = hook.phase === 'holding' ? 260 : TUNING.hook.range;
    const endX = from.x + (source.aim.x / size) * reach;
    const endY = from.y + (source.aim.y / size) * reach;
    if (hook.phase === 'holding') {
      line(endX, endY, CYAN, 0.7);
      return;
    }
    if (hook.phase !== 'idle') {
      line(endX, endY, WHITE, 0.15);
      return;
    }
    // Only the simulation knows where a hook lands, as it bends controller launches.
    const target = world.previewHook(source.aim, source.kind === 'gamepad');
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

  private drawRope(world: RoomWorld): void {
    const { hook } = world.player;
    if (hook.phase === 'idle' || hook.phase === 'holding') return;
    const from = this.playerPosition;
    const to = this.hookPosition;
    this.under.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 8, color: INK, cap: 'round' });
    this.under.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 4, color: CREAM, cap: 'round' });
    this.over.circle(to.x, to.y, hook.phase === 'attached' ? 8 : 6).fill(CREAM).stroke({ width: 3, color: INK });
  }

  /** Swirls inwards to its true reach. The bright inner arc fills up until it pops. */
  private drawVortices(world: RoomWorld): void {
    for (const { position: { x, y }, radius, progress } of world.vortices) {
      this.under.circle(x, y, radius).fill({ color: YELLOW, alpha: 0.1 }).stroke({ width: 4, color: YELLOW, alpha: 0.9 });
      for (let arm = 0; arm < 5; arm += 1) {
        for (let step = 0; step < 16; step += 1) {
          const angle = arm * (Math.PI * 0.4) + step * 0.17 - this.time * 7;
          const distance = radius * (0.95 - step * 0.052);
          if (step === 0) this.under.moveTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
          else this.under.lineTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
        }
        this.under.stroke({ width: 5, color: YELLOW, alpha: 0.45, cap: 'round', join: 'round' });
      }
      for (const phase of [0, 0.5]) {
        const inwards = 1 - ((this.time * 2.5 + phase) % 1);
        this.under.circle(x, y, radius * inwards).stroke({ width: 3, color: YELLOW, alpha: 0.5 * (1 - inwards) });
      }
      this.over.circle(x, y, 18).fill(INK);
      this.over.moveTo(x, y - 18).arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress).stroke({ width: 5, color: YELLOW });
    }
  }

  private drawShells(world: RoomWorld, tracker: MotionTracker, alpha: number): void {
    for (const shell of world.shells) {
      const track = tracker.shells.get(shell.id);
      if (!track) continue;
      const { x, y } = sampleTrack(track, alpha, this.scratch);
      weaponLook(shell.weapon).projectile(this.over, x, y, shell.velocity.x, shell.velocity.y, this.time);
    }
  }

  private drawCrosshair(world: RoomWorld, source: InputSource, shake: Readonly<Vec2>): void {
    let { x, y } = source.aim;
    let sway = shake;
    if (source instanceof KeyboardMouseSource) {
      ({ x, y } = source.aimOffset);
      // A free cursor doesn't shake with the world.
      if (source.cursorFree) sway = STILL;
    } else {
      const size = Math.hypot(x, y) || 1;
      x *= PAD_CROSSHAIR_DISTANCE / size;
      y *= PAD_CROSSHAIR_DISTANCE / size;
    }
    // Near a screen edge the full distance may not fit.
    const { width, height } = this.app.screen;
    x = Math.max(14, Math.min(width - 14, x + this.playerScreen.x + sway.x));
    y = Math.max(14, Math.min(height - 14, y + this.playerScreen.y + sway.y));
    this.ui.circle(x, y, 11).stroke({ width: 6, color: INK, alpha: 0.6 });
    this.ui.circle(x, y, 11).stroke({ width: 2.5, color: WHITE });
    this.ui.circle(x, y, 2.5).fill(WHITE);
    const { weapon, reload } = world.player;
    const progress = reload[weapon];
    if (progress >= 1 || (WEAPONS.find(({ id }) => id === weapon)?.reload ?? 1) < READABLE_RELOAD) return;
    this.ui.circle(x, y, 18).stroke({ width: 5, color: INK, alpha: 0.6 });
    this.ui.moveTo(x, y - 18).arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress).stroke({ width: 3, color: YELLOW });
  }
}

function drawTerrain(g: Graphics, room: RoomDefinition): void {
  // Faint marks give a flat sky something to move against.
  for (let x = 128; x < room.width; x += 128) {
    for (let y = 128; y < room.height; y += 128) {
      g.moveTo(x - 6, y).lineTo(x + 6, y).moveTo(x, y - 6).lineTo(x, y + 6);
    }
  }
  g.stroke({ width: 3, color: INK, alpha: 0.22 });
  // Red bands: nothing down here but a fall.
  const deep = room.fallY + 1200;
  for (const top of [room.height - 110, room.height - 55, room.height]) {
    g.rect(0, top, room.width, deep - top).fill({ color: RED, alpha: 0.3 });
  }
  for (let x = 0; x < room.width; x += 48) {
    g.poly([x, room.fallY, x + 24, room.fallY - 70, x + 48, room.fallY]);
  }
  g.fill(RED);
  const outside = 3000;
  g.rect(-outside, -outside, outside, room.height + outside * 2)
    .rect(room.width, -outside, outside, room.height + outside * 2)
    .rect(0, -outside, room.width, outside)
    .fill(INK);
  // Every outline first, then every fill, so touching blocks merge into one silhouette.
  const solids = room.solids.map((solid) => extendOutwards(solid, room, outside));
  for (const solid of solids) g.rect(solid.x, solid.y, solid.width, solid.height);
  g.stroke({ width: 5, color: CREAM, alignment: 0 });
  for (const solid of solids) g.rect(solid.x, solid.y, solid.width, solid.height);
  g.fill(INK);
}
