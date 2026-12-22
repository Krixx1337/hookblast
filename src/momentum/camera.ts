import type { Vec2 } from '@hookblast/momentum';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;
const ZOOM_START_SPEED = 500;
const ZOOM_FULL_SPEED = 1900;
const FAST_ZOOM = 0.66;
const ZOOM_OUT_TIME = 0.3;
const ZOOM_IN_TIME = 0.75;
const LOOK_SECONDS = 0.24;
const LOOK_START_SPEED = 180;
/** Largest look-ahead, as a share of the visible width and height. */
const LOOK_LIMIT_X = 0.24;
const LOOK_LIMIT_Y = 0.2;
const LOOK_TIME = 0.32;
/** Smallest share of the view kept between the player and the screen edge. */
const EDGE_MARGIN = 0.12;

export interface Size { width: number; height: number }

interface Spring { value: number; velocity: number }

/** Critically damped, so the camera eases in as well as out. Independent of frame rate. */
export function smoothDamp(spring: Spring, target: number, smoothTime: number, dt: number): void {
  if (dt <= 0) return;
  const omega = 2 / smoothTime;
  const decay = Math.exp(-omega * dt);
  const offset = spring.value - target;
  const drift = (spring.velocity + omega * offset) * dt;
  spring.velocity = (spring.velocity - omega * drift) * decay;
  spring.value = target + (offset + drift) * decay;
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

function clampToRoom(center: number, visible: number, size: number): number {
  return visible >= size ? size / 2 : clamp(center, visible / 2, size - visible / 2);
}

export class RoomCamera {
  readonly center: Vec2 = { x: 0, y: 0 };
  /** Screen pixels per world pixel. */
  scale = 1;
  private readonly zoom: Spring = { value: 1, velocity: 0 };
  private readonly lookX: Spring = { value: 0, velocity: 0 };
  private readonly lookY: Spring = { value: 0, velocity: 0 };

  reset(): void {
    for (const spring of [this.zoom, this.lookX, this.lookY]) { spring.value = 0; spring.velocity = 0; }
    this.zoom.value = 1;
  }

  update(player: Readonly<Vec2>, velocity: Readonly<Vec2>, viewport: Size, room: Size, dt: number): void {
    const speed = Math.hypot(velocity.x, velocity.y);
    const t = clamp((speed - ZOOM_START_SPEED) / (ZOOM_FULL_SPEED - ZOOM_START_SPEED), 0, 1);
    const targetZoom = 1 - (1 - FAST_ZOOM) * t * t * (3 - 2 * t);
    smoothDamp(this.zoom, targetZoom, targetZoom < this.zoom.value ? ZOOM_OUT_TIME : ZOOM_IN_TIME, dt);

    const baseScale = Math.min(viewport.width / VIEW_WIDTH, viewport.height / VIEW_HEIGHT);
    this.scale = Math.max(0.05, baseScale * this.zoom.value);
    const width = viewport.width / this.scale;
    const height = viewport.height / this.scale;

    // Small hops and precise steps shouldn't sway the view.
    const weight = speed > LOOK_START_SPEED ? (speed - LOOK_START_SPEED) / speed : 0;
    const limitX = width * LOOK_LIMIT_X;
    const limitY = height * LOOK_LIMIT_Y;
    smoothDamp(this.lookX, clamp(velocity.x * weight * LOOK_SECONDS, -limitX, limitX), LOOK_TIME, dt);
    smoothDamp(this.lookY, clamp(velocity.y * weight * LOOK_SECONDS, -limitY, limitY), LOOK_TIME, dt);

    const reachX = width * (0.5 - EDGE_MARGIN);
    const reachY = height * (0.5 - EDGE_MARGIN);
    // The player outranks the room edge: leaving the room must not leave the screen.
    this.center.x = clamp(clampToRoom(player.x + this.lookX.value, width, room.width), player.x - reachX, player.x + reachX);
    this.center.y = clamp(clampToRoom(player.y + this.lookY.value, height, room.height), player.y - reachY, player.y + reachY);
  }
}
