import type { Graphics } from 'pixi.js';
import { TILE, TUNING, type Body, type HeistWorld, type Vec2 } from '@hookblast/momentum';
import { sampleTrack, type MotionTracker } from '../interpolation';
import { lookOf } from '../look';
import { CYAN, INK, RED, WHITE, YELLOW } from '../palette';
import type { View } from './terrainView';
import { rayTiles, type Grid } from './tileGrid';

const BRUISER_CHARGE = (TUNING.bruiser.chargeSpeed * TUNING.bruiser.chargeTicks) / 60;
const WARDEN_CHARGE = BRUISER_CHARGE * 1.45;
const TURRET_RANGE = 1600;
const POPPER_RADIUS = 150;

const isBreakable = (tile: number): boolean =>
  tile === TILE.brittle || tile === TILE.safe || tile === TILE.tnt;

/** In-world telegraphs: charge lanes, turret aim lines, popper blast rings, ownership rings and bruiser health. */
export class Telegraphs {
  /** Turret body ids that have received an `aim-lock` event during their current windup. */
  private readonly locked = new Set<number>();
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  lockAim(bodyId: number): void {
    this.locked.add(bodyId);
  }

  isLocked(bodyId: number): boolean {
    return this.locked.has(bodyId);
  }

  reset(): void {
    this.locked.clear();
  }

  draw(
    under: Graphics,
    over: Graphics,
    world: HeistWorld,
    tracker: MotionTracker,
    alpha: number,
    view: Readonly<View>,
    time: number,
    lively: boolean,
  ): void {
    const grid: Grid = { columns: world.level.columns, rows: world.level.rows, tiles: world.tiles };
    const seenLocked = new Set<number>();

    for (const body of world.bodies) {
      const track = tracker.bodies.get(body.id);
      if (!track) continue;
      const at = sampleTrack(track, alpha, this.scratch);

      if (body.kind === 'turret' && body.phase === 'windup' && this.locked.has(body.id)) {
        seenLocked.add(body.id);
      }

      if (lookOf(body) === 'mine' && !body.held) {
        this.drawOwnership(under, over, body, at);
      }

      if (body.kind === 'bruiser') {
        if (body.health < body.maxHealth && inView(view, at.x, at.y, body.radius * 3)) {
          drawHealthBar(over, at, body.radius, body.health / body.maxHealth);
        }
        if (body.phase === 'windup') {
          drawChargeLane(under, grid, at, body.facing, body.radius, BRUISER_CHARGE, body.phaseProgress, time, lively);
        } else if (body.phase === 'charge') {
          drawChargeLane(under, grid, at, body.facing, body.radius, BRUISER_CHARGE * (1 - body.phaseProgress), 1, time, lively);
        }
      } else if (body.kind === 'warden') {
        if (body.phase === 'windup') {
          drawChargeLane(under, grid, at, body.facing, body.radius, WARDEN_CHARGE, body.phaseProgress, time, lively);
        } else if (body.phase === 'charge') {
          drawChargeLane(under, grid, at, body.facing, body.radius, WARDEN_CHARGE * (1 - body.phaseProgress), 1, time, lively);
        }
      } else if (body.kind === 'turret' && body.phase === 'windup' && body.aim) {
        const isLocked = this.locked.has(body.id) || body.phaseProgress >= 0.85;
        drawTurretAim(over, grid, at, body.aim, body.phaseProgress, isLocked, time, lively);
      } else if (body.kind === 'popper' && body.phase === 'windup') {
        if (inView(view, at.x, at.y, POPPER_RADIUS + 40)) {
          drawPopperRing(under, at, body.phaseProgress, time, lively);
        }
      }
    }

    for (const id of this.locked) {
      if (!seenLocked.has(id)) this.locked.delete(id);
    }
  }

  private drawOwnership(under: Graphics, over: Graphics, body: Readonly<Body>, at: Readonly<Vec2>): void {
    const { radius, velocity } = body;
    const back = 0.07;
    under.moveTo(at.x - velocity.x * back, at.y - velocity.y * back).lineTo(at.x, at.y)
      .stroke({ width: radius * 1.3, color: CYAN, alpha: 0.35, cap: 'round' });
    const left = Math.max(0, Math.min(1, body.owned / TUNING.slam.ownedSeconds));
    if (left <= 0) return;
    over.moveTo(at.x, at.y - radius * 1.8)
      .arc(at.x, at.y, radius * 1.8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
      .stroke({ width: 3.5, color: CYAN });
  }
}

function inView(view: Readonly<View>, x: number, y: number, room: number): boolean {
  return x > view.left - room && x < view.right + room && y > view.top - room && y < view.bottom + room;
}

function drawHealthBar(g: Graphics, at: Readonly<Vec2>, radius: number, share: number): void {
  const clamped = Math.max(0, Math.min(1, share));
  const width = radius * 2;
  const x = at.x - radius;
  const y = at.y - radius * 1.9;
  g.rect(x, y, width, 7).fill(INK);
  if (clamped > 0) g.rect(x + 1.5, y + 1.5, (width - 3) * clamped, 4).fill(WHITE);
}

/** The strip a charge will sweep, passing through breakable tiles and stopping at steel. */
function drawChargeLane(
  g: Graphics,
  grid: Grid,
  at: Readonly<Vec2>,
  facing: number,
  radius: number,
  reach: number,
  progress: number,
  time: number,
  lively: boolean,
): void {
  if (reach <= 0) return;
  const dir = facing < 0 ? -1 : 1;
  const length = rayTiles(grid, at, dir, 0, reach + radius, isBreakable);
  if (length <= 4) return;
  const top = at.y - radius;
  const strip = (size: number) => g.rect(dir > 0 ? at.x : at.x - size, top, size, radius * 2);
  strip(length).fill({ color: RED, alpha: 0.2 });
  strip(length * Math.max(0, Math.min(1, progress))).fill({ color: RED, alpha: 0.34 });
  const spacing = 64;
  const shift = lively ? (time * 260) % spacing : 0;
  for (let along = 40 + shift; along < length - 20; along += spacing) {
    const x = at.x + dir * along;
    g.moveTo(x - dir * 10, at.y - 13).lineTo(x + dir * 4, at.y).lineTo(x - dir * 10, at.y + 13)
      .stroke({ width: 5, color: RED, alpha: 0.9, cap: 'round', join: 'round' });
  }
}

/** Thin tracking laser that snaps thick and bright once locked onto a firing line. */
function drawTurretAim(
  g: Graphics,
  grid: Grid,
  at: Readonly<Vec2>,
  aim: Readonly<Vec2>,
  progress: number,
  locked: boolean,
  time: number,
  lively: boolean,
): void {
  const norm = Math.hypot(aim.x, aim.y) || 1;
  const ux = aim.x / norm;
  const uy = aim.y / norm;
  const length = rayTiles(grid, at, ux, uy, TURRET_RANGE);
  if (length <= 4) return;
  const endX = at.x + ux * length;
  const endY = at.y + uy * length;
  if (!locked) {
    const alpha = 0.45 + Math.max(0, Math.min(1, progress)) * 0.45;
    g.moveTo(at.x, at.y).lineTo(endX, endY).stroke({ width: 2.5, color: RED, alpha });
    g.circle(endX, endY, 4.5).fill({ color: RED, alpha });
    return;
  }
  const pulse = lively ? 0.75 + 0.25 * Math.sin(time * 42) : 1;
  g.moveTo(at.x, at.y).lineTo(endX, endY).stroke({ width: 12, color: RED, alpha: 0.38 * pulse, cap: 'round' });
  g.moveTo(at.x, at.y).lineTo(endX, endY).stroke({ width: 5, color: RED, alpha: 0.95, cap: 'round' });
  g.moveTo(at.x, at.y).lineTo(endX, endY).stroke({ width: 2, color: WHITE, alpha: pulse, cap: 'round' });
  g.circle(endX, endY, 8).fill(RED).circle(endX, endY, 4).fill(WHITE);
}

/** Growing fuse circle inside the blast radius so popper detonation is unmistakable. */
function drawPopperRing(g: Graphics, at: Readonly<Vec2>, progress: number, time: number, lively: boolean): void {
  const clamped = Math.max(0, Math.min(1, progress));
  const beat = lively ? 0.5 + 0.5 * Math.sin(time * (14 + clamped * 36)) : 0.6;
  g.circle(at.x, at.y, POPPER_RADIUS).fill({ color: RED, alpha: 0.08 + clamped * 0.14 });
  g.circle(at.x, at.y, POPPER_RADIUS).stroke({ width: 4, color: beat > 0.5 ? YELLOW : RED, alpha: 0.6 + clamped * 0.35 });
  const fuseRadius = Math.max(6, POPPER_RADIUS * clamped);
  g.circle(at.x, at.y, fuseRadius).stroke({ width: 3.5, color: WHITE, alpha: 0.7 + beat * 0.25 });
}
