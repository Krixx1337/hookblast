import { BitmapFont, BitmapText, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Body, HeistWorld, Vec2 } from '@hookblast/momentum';
import type { RoomCamera } from '../camera';
import { edgePoint } from '../geometry';
import { sampleTrack, type MotionTracker } from '../interpolation';
import { lookOf } from '../look';
import { CREAM, CYAN, INK, RED, WHITE, YELLOW } from '../palette';
import { shownReload } from '../weapons';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { approach, clamp01 } from './color';
import type { RenderInput } from './index';

const PAD_CROSSHAIR_DISTANCE = 170;
const STILL: Readonly<Vec2> = { x: 0, y: 0 };
const POPUP_FONT = 'HookblastPopup';
const MAX_POPUPS = 24;
const POPUP_LIFE = 0.85;
const STALL_SECONDS = 3;
const STALL_MOVE_RADIUS = 180;
const WIND_SPEED_START = 750;
const WIND_SPEED_FULL = 1600;

interface PopupEntry {
  view: BitmapText;
  worldX: number;
  worldY: number;
  age: number;
  active: boolean;
}

let popupFontInstalled = false;

function ensurePopupFont(): void {
  if (popupFontInstalled) return;
  popupFontInstalled = true;
  try {
    BitmapFont.install({
      name: POPUP_FONT,
      style: {
        fontFamily: "'Chakra Petch', sans-serif",
        fontSize: 28,
        fontWeight: '700',
        fill: 0xffffff,
        stroke: { color: 0x000000, width: 5, join: 'round' },
      },
      chars: [['0', '9'], ['a', 'z'], ['A', 'Z'], ['+', '+'], ['-', '-'], ['.', '.'], ['!', '!'], [' ', ' '], ['x', 'x']],
      resolution: 2,
      padding: 6,
    });
  } catch {
    // Headless or non-canvas environments skip font atlas installation.
  }
}

export interface OverlayFrame {
  readonly width: number;
  readonly height: number;
  readonly dt: number;
  readonly time: number;
  readonly camera: RoomCamera;
  readonly playerScreen: Readonly<Vec2>;
  readonly shake: Readonly<Vec2>;
  readonly input: RenderInput;
  readonly showCrosshair: boolean;
  readonly lively: boolean;
  readonly flashes: boolean;
  readonly collapsePull?: Readonly<Vec2>;
  readonly collapseGap?: number;
  readonly lockedTurrets?: ReadonlySet<number> | ((id: number) => boolean);
}

/** Screen-space cues: crosshair, guide chevrons, edge markers, collapse/hurt edge glow, loot popups, wind lines and wash. */
export class Overlay extends Container {
  private readonly washView = new Graphics();
  private readonly edges: readonly Sprite[];
  private readonly vector = new Graphics();
  private readonly popupLayer = new Container();
  private readonly popups: PopupEntry[] = [];
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  private hurtAmount = 0;
  private washColor = WHITE;
  private washAlpha = 0;
  private guideAlpha = 0;
  private stallTime = 0;
  private anchorX = 0;
  private anchorY = 0;
  private hasAnchor = false;

  constructor(textures: Record<SpriteName, Texture>) {
    super();
    ensurePopupFont();
    const makeEdge = (rotation: number) => new Sprite({
      texture: textures.edge,
      anchor: { x: 0, y: 0.5 },
      tint: RED,
      rotation,
      alpha: 0,
      visible: false,
    });
    // Left, right, top, bottom.
    this.edges = [
      makeEdge(0),
      makeEdge(Math.PI),
      makeEdge(Math.PI / 2),
      makeEdge(-Math.PI / 2),
    ];
    this.addChild(this.washView, ...this.edges, this.vector, this.popupLayer);
  }

  reset(): void {
    this.hurtAmount = 0;
    this.washAlpha = 0;
    this.guideAlpha = 0;
    this.stallTime = 0;
    this.hasAnchor = false;
    this.washView.clear();
    this.vector.clear();
    for (const edge of this.edges) {
      edge.alpha = 0;
      edge.visible = false;
    }
    for (const popup of this.popups) {
      popup.active = false;
      popup.view.visible = false;
    }
  }

  hurt(): void {
    this.hurtAmount = 1;
  }

  wash(color: number, strength: number): void {
    if (strength <= 0) return;
    this.washColor = color;
    this.washAlpha = Math.max(this.washAlpha, clamp01(strength));
  }

  popup(at: Readonly<Vec2>, text: string, color: number): void {
    let entry = this.popups.find((item) => !item.active);
    if (!entry) {
      if (this.popups.length < MAX_POPUPS) {
        const view = new BitmapText({
          text,
          style: { fontFamily: POPUP_FONT, fontSize: 28, fill: 0xffffff },
          anchor: 0.5,
        });
        this.popupLayer.addChild(view);
        entry = { view, worldX: at.x, worldY: at.y, age: 0, active: true };
        this.popups.push(entry);
      } else {
        // Recycle oldest active popup.
        entry = this.popups.reduce((oldest, item) => (item.age > oldest.age ? item : oldest), this.popups[0]);
      }
    }
    entry.worldX = at.x;
    entry.worldY = at.y - 16;
    entry.age = 0;
    entry.active = true;
    entry.view.text = text;
    entry.view.tint = color;
    entry.view.alpha = 1;
    entry.view.visible = true;
  }

  update(world: HeistWorld, tracker: MotionTracker, alpha: number, frame: OverlayFrame): void {
    const { width, height, dt, time, camera, playerScreen, shake, input, showCrosshair, lively, flashes } = frame;
    this.hurtAmount = Math.max(0, this.hurtAmount - dt * 3);
    this.washAlpha = Math.max(0, this.washAlpha - dt * 2.8);

    this.washView.clear();
    if (flashes && this.washAlpha > 0.01) {
      this.washView.rect(0, 0, width, height).fill({ color: this.washColor, alpha: this.washAlpha });
    }

    this.updateEdges(width, height, time, lively, frame.collapsePull, frame.collapseGap);

    this.vector.clear();
    if (lively && world.player.alive) {
      this.drawWindLines(world.player.velocity, width, height, time);
    }
    if (world.player.alive) {
      this.updateGuide(world, playerScreen, dt, time, lively);
    }
    this.drawEdgeMarkers(world, tracker, alpha, camera, width, height, time, lively, frame.lockedTurrets);
    if (showCrosshair && world.player.alive) {
      this.drawCrosshair(world, input, playerScreen, shake, width, height);
    }
    this.updatePopups(dt, camera, width, height);
  }

  private updateEdges(
    width: number,
    height: number,
    time: number,
    lively: boolean,
    pull?: Readonly<Vec2>,
    gap?: number,
  ): void {
    const danger = gap !== undefined ? clamp01(1 - gap / 900) : 0;
    const closeBase = gap !== undefined ? clamp01(1 - gap / 260) * 0.45 : 0;
    const pulse = lively ? 0.85 + 0.15 * Math.sin(time * (6 + danger * 10)) : 1;
    const hurtEdge = this.hurtAmount * (lively ? 0.72 : 0.35);

    const weights = [
      pull ? Math.max(0, -pull.x) : 0, // left
      pull ? Math.max(0, pull.x) : 0,  // right
      pull ? Math.max(0, -pull.y) : 0, // top
      pull ? Math.max(0, pull.y) : 0,  // bottom
    ];

    const positions: readonly [number, number, number][] = [
      [0, height / 2, height],
      [width, height / 2, height],
      [width / 2, 0, width],
      [width / 2, height, width],
    ];

    for (let i = 0; i < 4; i += 1) {
      const collapseStrength = danger * (weights[i] * 0.85 + closeBase) * pulse;
      const strength = clamp01(Math.max(hurtEdge, collapseStrength));
      const sprite = this.edges[i];
      sprite.visible = strength > 0.015;
      if (!sprite.visible) continue;
      const [x, y, span] = positions[i];
      const depth = 42 + strength * 120;
      sprite.position.set(x, y);
      sprite.scale.set(depth / SPRITE_SIZE, (span + 40) / SPRITE_SIZE);
      sprite.alpha = strength * 0.78;
    }
  }

  private updateGuide(
    world: HeistWorld,
    playerScreen: Readonly<Vec2>,
    dt: number,
    time: number,
    lively: boolean,
  ): void {
    const { position } = world.player;
    const guideLen = Math.hypot(world.guide.x, world.guide.y);
    if (guideLen < 0.01 || world.state.phase === 'rush' || world.state.phase === 'finished') {
      this.guideAlpha = approach(this.guideAlpha, 0, 8, dt);
      return;
    }
    if (!this.hasAnchor) {
      this.anchorX = position.x;
      this.anchorY = position.y;
      this.hasAnchor = true;
      this.stallTime = 0;
    } else if (Math.hypot(position.x - this.anchorX, position.y - this.anchorY) > STALL_MOVE_RADIUS) {
      this.anchorX = position.x;
      this.anchorY = position.y;
      this.stallTime = 0;
    } else {
      this.stallTime += dt;
    }

    const escaping = world.state.phase === 'escape';
    const want = escaping || this.stallTime >= STALL_SECONDS ? 1 : 0;
    this.guideAlpha = approach(this.guideAlpha, want, want > 0 ? 4 : 8, dt);
    if (this.guideAlpha <= 0.02) return;

    const ux = world.guide.x / guideLen;
    const uy = world.guide.y / guideLen;
    const px = -uy;
    const py = ux;
    const color = escaping ? CYAN : CREAM;
    const shift = lively ? (time * 1.4) % 1 : 0.5;

    for (let i = 0; i < 3; i += 1) {
      const t = (shift + i / 3) % 1;
      const distance = 66 + t * 54;
      const alpha = this.guideAlpha * Math.sin(t * Math.PI) * 0.92;
      if (alpha <= 0.02) continue;
      const cx = playerScreen.x + ux * distance;
      const cy = playerScreen.y + uy * distance;
      const back = 10;
      const wing = 11;
      const x1 = cx - ux * back + px * wing;
      const y1 = cy - uy * back + py * wing;
      const x2 = cx + ux * 5;
      const y2 = cy + uy * 5;
      const x3 = cx - ux * back - px * wing;
      const y3 = cy - uy * back - py * wing;
      this.vector.moveTo(x1, y1).lineTo(x2, y2).lineTo(x3, y3)
        .stroke({ width: 9, color: INK, alpha: alpha * 0.85, cap: 'round', join: 'round' });
      this.vector.moveTo(x1, y1).lineTo(x2, y2).lineTo(x3, y3)
        .stroke({ width: 4, color, alpha, cap: 'round', join: 'round' });
    }
  }

  private drawEdgeMarkers(
    world: HeistWorld,
    tracker: MotionTracker,
    alpha: number,
    camera: RoomCamera,
    width: number,
    height: number,
    time: number,
    lively: boolean,
    lockedTurrets?: ReadonlySet<number> | ((id: number) => boolean),
  ): void {
    const toScreen = (wx: number, wy: number) => ({
      x: width / 2 + (wx - camera.center.x) * camera.scale,
      y: height / 2 + (wy - camera.center.y) * camera.scale,
    });
    const isLocked = (id: number) =>
      typeof lockedTurrets === 'function' ? lockedTurrets(id) : lockedTurrets?.has(id) ?? false;

    for (const body of world.bodies) {
      const kind = markerKind(body, isLocked);
      if (!kind) continue;
      const track = tracker.bodies.get(body.id);
      if (!track) continue;
      const at = sampleTrack(track, alpha, this.scratch);
      const screen = toScreen(at.x, at.y);
      const edge = edgePoint(screen.x, screen.y, width, height, 38);
      if (!edge) continue;
      this.drawThreatMarker(kind, edge.x, edge.y, edge.angle, time, lively);
    }

    if (world.state.exitOpen && world.level.exit) {
      const { x, y, width: w, height: h } = world.level.exit;
      const screen = toScreen(x + w / 2, y + h / 2);
      const edge = edgePoint(screen.x, screen.y, width, height, 38);
      if (edge) this.drawThreatMarker('exit', edge.x, edge.y, edge.angle, time, lively);
    }
  }

  private drawThreatMarker(
    kind: MarkerKind,
    x: number,
    y: number,
    angle: number,
    time: number,
    lively: boolean,
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const beat = lively ? Math.sin(time * 16) : 0;

    if (kind === 'warden') {
      const size = 26 + beat * 3;
      this.vector.poly([
        x + cos * size, y + sin * size,
        x - cos * size * 0.65 - sin * size * 0.95, y - sin * size * 0.65 + cos * size * 0.95,
        x - cos * size * 0.35, y - sin * size * 0.35,
        x - cos * size * 0.65 + sin * size * 0.95, y - sin * size * 0.65 - cos * size * 0.95,
      ]).fill(RED).stroke({ width: 5, color: INK, join: 'round' });
      this.vector.circle(x - cos * 4, y - sin * 4, 4.5).fill(WHITE);
      return;
    }

    if (kind === 'popper') {
      const radius = 13 + beat * 2.5;
      this.vector.circle(x, y, radius).fill(beat > 0 ? YELLOW : RED).stroke({ width: 4, color: INK });
      this.vector.circle(x, y, 4).fill(INK);
      return;
    }

    if (kind === 'turret') {
      const size = 14 + beat * 2;
      this.vector.poly([
        x + cos * size, y + sin * size,
        x - sin * size * 0.7, y + cos * size * 0.7,
        x - cos * size, y - sin * size,
        x + sin * size * 0.7, y - cos * size * 0.7,
      ]).fill(RED).stroke({ width: 4, color: INK, join: 'round' });
      this.vector.circle(x, y, 3.5).fill(WHITE);
      return;
    }

    if (kind === 'hunter') {
      const size = 16 + beat * 2;
      this.vector.poly([
        x + cos * size, y + sin * size,
        x - cos * size * 0.8 - sin * size * 0.55, y - sin * size * 0.8 + cos * size * 0.55,
        x - cos * size * 0.3, y - sin * size * 0.3,
        x - cos * size * 0.8 + sin * size * 0.55, y - sin * size * 0.8 - cos * size * 0.55,
      ]).fill(RED).stroke({ width: 3.5, color: INK, join: 'round' });
      return;
    }

    // Bruiser charge or open exit arrow.
    const color = kind === 'exit' ? CYAN : RED;
    const size = 20 + beat * 3;
    this.vector.poly([
      x + cos * size, y + sin * size,
      x - cos * size * 0.7 - sin * size * 0.9, y - sin * size * 0.7 + cos * size * 0.9,
      x - cos * size * 0.7 + sin * size * 0.9, y - sin * size * 0.7 - cos * size * 0.9,
    ]).fill(color).stroke({ width: 4, color: INK, join: 'round' });
  }

  private drawWindLines(velocity: Readonly<Vec2>, width: number, height: number, time: number): void {
    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed < WIND_SPEED_START) return;
    const strength = clamp01((speed - WIND_SPEED_START) / (WIND_SPEED_FULL - WIND_SPEED_START));
    const ux = -velocity.x / speed;
    const uy = -velocity.y / speed;
    const px = -uy;
    const py = ux;
    const count = 6 + Math.round(strength * 14);
    const radius = Math.hypot(width, height) * 0.52;
    const cx = width / 2;
    const cy = height / 2;

    for (let i = 0; i < count; i += 1) {
      const band = ((i * 0.6180339887) % 1) * 2 - 1;
      // Keep the middle clear so the player and targets stay readable.
      const offset = (Math.sign(band) || 1) * (0.38 + Math.abs(band) * 0.62) * Math.min(width, height) * 0.55;
      const travel = ((time * (2.6 + strength * 2.2) + i * 0.37) % 1) * 2 - 1;
      const length = 70 + strength * 140;
      const sx = cx + px * offset + ux * travel * radius;
      const sy = cy + py * offset + uy * travel * radius;
      this.vector.moveTo(sx, sy).lineTo(sx + ux * length, sy + uy * length)
        .stroke({ width: 2 + strength * 1.5, color: i % 3 === 0 ? CYAN : WHITE, alpha: (0.14 + strength * 0.28) * (1 - Math.abs(travel) * 0.5), cap: 'round' });
    }
  }

  private drawCrosshair(
    world: HeistWorld,
    input: RenderInput,
    playerScreen: Readonly<Vec2>,
    shake: Readonly<Vec2>,
    width: number,
    height: number,
  ): void {
    let x = input.aim.x;
    let y = input.aim.y;
    let sway = shake;
    if (input.kind === 'keyboard' && input.aimOffset) {
      x = input.aimOffset.x;
      y = input.aimOffset.y;
      if (input.cursorFree) sway = STILL;
    } else {
      const size = Math.hypot(x, y) || 1;
      x *= PAD_CROSSHAIR_DISTANCE / size;
      y *= PAD_CROSSHAIR_DISTANCE / size;
    }
    x = Math.max(14, Math.min(width - 14, x + playerScreen.x + sway.x));
    y = Math.max(14, Math.min(height - 14, y + playerScreen.y + sway.y));
    this.vector.circle(x, y, 11).stroke({ width: 6, color: INK, alpha: 0.6 });
    this.vector.circle(x, y, 11).stroke({ width: 2.5, color: WHITE });
    this.vector.circle(x, y, 2.5).fill(WHITE);

    const { weapon, reload } = world.player;
    const progress = shownReload(weapon, reload[weapon]);
    if (progress >= 1) return;
    this.vector.circle(x, y, 18).stroke({ width: 5, color: INK, alpha: 0.6 });
    this.vector.moveTo(x, y - 18)
      .arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
      .stroke({ width: 3, color: YELLOW });
  }

  private updatePopups(dt: number, camera: RoomCamera, width: number, height: number): void {
    for (const entry of this.popups) {
      if (!entry.active) continue;
      entry.age += dt;
      if (entry.age >= POPUP_LIFE) {
        entry.active = false;
        entry.view.visible = false;
        continue;
      }
      entry.worldY -= dt * 68;
      const t = entry.age / POPUP_LIFE;
      const pop = t < 0.16 ? 0.7 + (t / 0.16) * 0.45 : 1.15 - Math.min(0.15, (t - 0.16) * 0.5);
      entry.view.position.set(
        width / 2 + (entry.worldX - camera.center.x) * camera.scale,
        height / 2 + (entry.worldY - camera.center.y) * camera.scale,
      );
      entry.view.scale.set(pop);
      entry.view.alpha = t > 0.65 ? clamp01(1 - (t - 0.65) / 0.35) : 1;
    }
  }
}

type MarkerKind = 'bruiser' | 'warden' | 'hunter' | 'popper' | 'turret' | 'exit';

function markerKind(body: Readonly<Body>, isLocked: (id: number) => boolean): MarkerKind | undefined {
  if (body.kind === 'warden') return 'warden';
  if (body.kind === 'bruiser' && (body.phase === 'windup' || body.phase === 'charge')) return 'bruiser';
  if (body.kind === 'hunter' && lookOf(body) !== 'mine') return 'hunter';
  if (body.kind === 'popper' && body.phase === 'windup') return 'popper';
  if (body.kind === 'turret' && body.phase === 'windup' && (isLocked(body.id) || body.phaseProgress >= 0.85)) return 'turret';
  return undefined;
}
