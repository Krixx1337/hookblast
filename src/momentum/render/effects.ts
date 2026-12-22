import type { Graphics } from 'pixi.js';
import { TILE, TILE_SIZE, type BodyKind, type HeistEvent, type HeistWorld, type Vec2 } from '@hookblast/momentum';
import { fadeOut } from '../geometry';
import { CREAM, CYAN, INK, MINT, PINK, RED, WHITE, YELLOW } from '../palette';
import { weaponLook, type WeaponLook } from '../weapons';
import { SHARDS } from './atlas';
import type { Particles } from './particles';
import { Strokes } from './strokes';
import type { Theme } from './themes';

/** What an event does to things the effects don't draw themselves. */
export interface EffectTargets {
  shake(amount: number): void;
  /** Red screen edge. */
  hurt(): void;
  /** The whole screen tints for a moment. */
  wash(color: number, strength: number): void;
  squashPlayer(amount: number): void;
  wince(): void;
  cheer(seconds: number): void;
  cutTrail(): void;
  pulseBody(id: number, amount: number): void;
  restartBody(id: number): void;
  /** Knocks the player's weapon back, 0..1. */
  recoil(kick: number): void;
  showWeapon(): void;
  pressBouncer(at: Readonly<Vec2>): void;
  lightTnt(index: number): void;
  popup(at: Readonly<Vec2>, text: string, color: number): void;
  lockAim(id: number): void;
}

/** Blasts further away than this, about the edge of the view, don't shake it. */
const SHAKE_REACH = 900;
/** Tiles further from the player than this break unseen. */
const DEBRIS_REACH = 1250;
const DEBRIS: Record<BodyKind, number> = { drone: 14, crate: 10, popper: 10, turret: 16, bruiser: 26, hunter: 14, warden: 90 };
const GOLD = 0xffc23d;
const SAND = [0xffdcae, 0xf0bd85, 0xe3a66d, 0xfff0c9] as const;

export class Effects {
  private readonly strokes = new Strokes();
  /** Only the player fires, so one is enough. */
  private flash?: { look: WeaponLook; angle: number; age: number; size: number };
  private chain = 0;
  private pendingLoot = 0;
  private lootWait = 0;
  private readonly lootAt: Vec2 = { x: 0, y: 0 };
  /** Off: no filled flashes. */
  flashes = true;
  theme?: Theme;

  constructor(private readonly particles: Particles, private readonly targets: EffectTargets) {}

  reset(theme: Theme): void {
    this.theme = theme;
    this.strokes.clear();
    this.flash = undefined;
    this.chain = this.pendingLoot = this.lootWait = 0;
  }

  update(dt: number): void {
    if (this.flash) this.flash.age += dt;
    if (this.pendingLoot === 0) return;
    // Loot often comes in handfuls: one number, not ten.
    this.lootWait -= dt;
    if (this.lootWait > 0) return;
    this.targets.popup(this.lootAt, `+${this.pendingLoot}`, MINT);
    this.pendingLoot = 0;
  }

  draw(under: Graphics, over: Graphics, player: Readonly<Vec2>, dt: number): void {
    this.drawMuzzle(under, over, player);
    this.strokes.draw(under, over, dt);
  }

  /** The flash stays on the player, who may be moving fast. */
  private drawMuzzle(under: Graphics, g: Graphics, player: Readonly<Vec2>): void {
    const { flash } = this;
    if (!flash) return;
    const { look, angle, age, size } = flash;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const wedge = (start: number, length: number, width: number, color: number, alpha: number) => {
      const x = player.x + cos * start;
      const y = player.y + sin * start;
      g.poly([
        x - sin * width * 0.18, y + cos * width * 0.18,
        x + cos * length * 0.6 - sin * width * 0.5, y + sin * length * 0.6 + cos * width * 0.5,
        x + cos * length, y + sin * length,
        x + cos * length * 0.6 + sin * width * 0.5, y + sin * length * 0.6 - cos * width * 0.5,
        x + sin * width * 0.18, y - cos * width * 0.18,
      ]).fill({ color, alpha });
    };
    // The jet outlasts the gap between shots, so steady fire burns as one flame.
    if (look.jet && age < 0.11) {
      const fade = 1 - age / 0.11;
      wedge(34, 115 * size * (0.6 + 0.4 * fade), 38, YELLOW, 0.5 * fade + 0.2);
      wedge(34, 62 * size, 18, WHITE, 0.5 + 0.3 * fade);
      if (this.flashes) under.circle(player.x, player.y, 58 * size).fill({ color: YELLOW, alpha: 0.1 * fade });
    }
    if (age >= look.flash.life) return;
    const left = 1 - age / look.flash.life;
    wedge(34, look.flash.length * size * 1.15, look.flash.width * (0.5 + 0.5 * left), YELLOW, left);
    wedge(34, look.flash.length * size * 0.6, look.flash.width * 0.5 * left, WHITE, left);
  }

  handle(event: HeistEvent, context: { speed: number; fallSpeed: number }, world: HeistWorld): void {
    const { targets, strokes, particles } = this;
    const { player } = world;
    const at = event.position;
    const away = Math.hypot(at.x - player.position.x, at.y - player.position.y);
    const shakeFrom = (amount: number, near: number) => targets.shake(amount * fadeOut(away, near, SHAKE_REACH));
    switch (event.type) {
      case 'fire': {
        const look = weaponLook(event.weapon);
        const { count, speed, spread } = look.sparks;
        const { direction } = event;
        this.sparks({ x: at.x + direction.x * 34, y: at.y + direction.y * 34 }, YELLOW, count, [speed * 0.35, speed], direction, spread);
        this.flash = { look, angle: Math.atan2(direction.y, direction.x), age: 0, size: 0.8 + Math.random() * 0.4 };
        targets.recoil(look.kick);
        if (look.kick >= 1) targets.shake(0.16);
        break;
      }
      case 'weapon-switch':
        targets.showWeapon();
        break;
      case 'trace':
        strokes.tracer(at, event.to, weaponLook(event.weapon).tracer);
        this.sparks(event.to, YELLOW, event.bodyId === undefined ? 1 : 2, [60, 240]);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.3);
        break;
      case 'vortex-open':
        strokes.ring(at, YELLOW, 10, event.radius, 0.2, 8);
        break;
      case 'vortex-pop':
        if (this.flashes) strokes.disc(at, YELLOW, 10, event.radius * 0.35, 0.12);
        strokes.ring(at, YELLOW, event.radius * 0.2, event.radius, 0.28, 14);
        this.sparks(at, YELLOW, 22, [260, 950]);
        shakeFrom(0.22, event.radius);
        break;
      case 'weapons-reloaded':
        strokes.ring(at, YELLOW, 74, 24, 0.22, 7);
        this.sparks(at, YELLOW, 8, [120, 260]);
        targets.showWeapon();
        break;
      case 'jump':
        this.dust(at, 7, 170);
        targets.squashPlayer(-0.26);
        break;
      case 'air-jump':
        strokes.ring({ x: at.x, y: at.y + 14 }, WHITE, 8, 40, 0.24, 5);
        this.dust(at, 5, 130);
        targets.squashPlayer(-0.3);
        break;
      case 'land': {
        const force = Math.min(1, Math.max(0, context.fallSpeed - 200) / 1200);
        targets.squashPlayer(0.1 + force * 0.36);
        if (force > 0) this.dust(at, 3 + Math.round(force * 14), 120 + force * 320);
        if (force > 0.6) {
          targets.shake(force * 0.22);
          this.chips({ x: at.x, y: at.y + 10 }, 5, 300, -Math.PI / 2, 2.2);
        }
        break;
      }
      case 'respawn':
        strokes.ring(at, WHITE, 60, 14, 0.3, 5);
        targets.cutTrail();
        targets.squashPlayer(-0.3);
        break;
      case 'hook-launch':
        this.sparks(at, CREAM, 3, [80, 200], player.aim, 0.5);
        break;
      case 'hook-miss':
        this.sparks(at, WHITE, 4, [30, 120]);
        break;
      case 'hook-release':
        // The rope vanishing and its sound are the whole message.
        break;
      case 'hook-attach':
        this.sparks(at, CREAM, 8, [100, 340]);
        strokes.ring(at, CREAM, 4, 26, 0.18, 5);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.4);
        break;
      case 'catch':
        strokes.ring(at, CYAN, 40, 14, 0.18, 6);
        if (event.bodyId !== undefined) targets.pulseBody(event.bodyId, 0.6);
        targets.squashPlayer(0.15);
        break;
      case 'throw':
        this.sparks(at, CYAN, 12, [220, 640], event.direction, 0.6);
        targets.pulseBody(event.bodyId, 0.8);
        targets.squashPlayer(-0.18);
        break;
      case 'explosion':
        this.explosion(at, event.radius);
        shakeFrom(0.16 + Math.min(0.3, event.radius / 700), event.radius);
        break;
      case 'impact': {
        const force = Math.min(1, event.speed / 2000);
        this.sparks(at, WHITE, 3 + Math.round(force * 9), [100, 220 + force * 560]);
        targets.pulseBody(event.bodyId, 0.35 + force * 0.65);
        break;
      }
      case 'kill':
        this.kill(event, world, shakeFrom);
        break;
      case 'player-hit':
        // Every hit that costs something also comes as `hurt`, which shows it.
        targets.pulseBody(event.bodyId, 0.4);
        break;
      case 'hurt':
        strokes.ring(at, RED, 16, 110, 0.32, 13);
        this.sparks(at, RED, 18, [220, 720]);
        particles.burst(at, { sprites: ['heart'], colors: [RED], count: 1, size: [40, 26], speed: [230, 300], angle: -Math.PI / 2, spread: 0.7, life: [0.7, 0.7], alpha: [1, 0], gravity: 900, spin: 4 });
        targets.shake(0.5);
        targets.squashPlayer(0.36);
        targets.wince();
        targets.hurt();
        break;
      case 'heal':
        strokes.ring(at, PINK, 12, 62, 0.4, 8);
        particles.burst(at, { sprites: ['heart'], colors: [PINK], count: 6, size: [22, 8], speed: [60, 190], angle: -Math.PI / 2, spread: 2, life: [0.5, 0.9], alpha: [1, 0], gravity: -120, scatter: 30 });
        targets.cheer(1);
        break;
      case 'fell':
        this.debris(at, [RED], 14, 700, { x: 0, y: -300 });
        targets.shake(0.2);
        break;
      case 'chain-lost':
        this.chain = 0;
        break;
      case 'windup':
        strokes.ring(at, RED, 84, 34, 0.32, 8);
        break;
      case 'body-spawn':
        targets.restartBody(event.bodyId);
        strokes.ring(at, CREAM, 48, 16, 0.3, 4);
        particles.burst(at, { sprites: ['puff'], colors: [WHITE], count: 4, size: [26, 40], speed: [30, 110], life: [0.2, 0.4], alpha: [0.6, 0], scatter: 16 });
        break;
      case 'tiles-broken':
        this.tilesBroken(event, away, shakeFrom, world, context.speed);
        break;
      case 'tnt-lit':
        targets.lightTnt(event.tile);
        strokes.ring(at, YELLOW, 30, 14, 0.2, 5);
        break;
      case 'bounce':
        targets.pressBouncer(at);
        strokes.ring(at, PINK, 14, 70, 0.28, 9);
        this.sparks(at, PINK, 10, [180, 560], event.normal, 1.5);
        targets.squashPlayer(0.4);
        break;
      case 'pickup':
        this.pickup(at, event.kind);
        break;
      case 'loot':
        this.pendingLoot += Math.round(event.amount);
        this.lootWait = 0.16;
        this.lootAt.x = at.x;
        this.lootAt.y = at.y;
        break;
      case 'core-grabbed':
        if (this.flashes) {
          strokes.disc(at, WHITE, 40, 900, 0.4, 0.75);
          targets.wash(CYAN, 0.55);
        }
        for (const [to, life] of [[260, 0.4], [620, 0.7], [1100, 1]]) strokes.ring(at, CYAN, 30, to, life, 20);
        this.sparks(at, CYAN, 46, [300, 1500]);
        particles.burst(at, { sprites: ['star'], colors: [CYAN, WHITE], count: 16, size: [60, 10], speed: [120, 700], life: [0.4, 1], alpha: [1, 0], drag: 2, spin: 3, glow: true });
        targets.shake(0.9);
        targets.cheer(1.4);
        break;
      case 'alarm':
        targets.wash(RED, 0.4);
        targets.shake(0.25);
        break;
      case 'exit-open':
        strokes.ring(at, CYAN, 20, 200, 0.6, 12);
        this.sparks(at, CYAN, 20, [160, 620]);
        break;
      case 'finished':
        if (event.outcome === 'escaped') this.sparks(at, CYAN, 40, [300, 1200]);
        else if (event.outcome === 'died') {
          this.debris(at, [CYAN, WHITE, INK], 26, 760);
          strokes.ring(at, RED, 20, 260, 0.5, 18);
          targets.shake(0.8);
        }
        break;
      case 'aim-lock':
        targets.lockAim(event.bodyId);
        strokes.ring(at, RED, 60, 22, 0.16, 7);
        break;
      case 'popper-armed':
        strokes.ring(at, RED, 22, 72, 0.3, 7);
        break;
      case 'bolt-fired':
        strokes.ring(at, RED, 10, 46, 0.2, 9);
        this.sparks(at, RED, 8, [120, 420]);
        targets.pulseBody(event.bodyId, 0.25);
        break;
      case 'bolt-hit':
        strokes.ring(at, RED, 6, 34, 0.2, 7);
        this.sparks(at, RED, 9, [120, 460]);
        break;
      case 'boss-phase':
        if (this.flashes) strokes.disc(at, WHITE, 40, 420, 0.25, 0.6);
        for (const [to, life] of [[300, 0.35], [700, 0.7]]) strokes.ring(at, RED, 60, to, life, 24);
        this.debris(at, [INK, CREAM, 0x5d4690], 40, 1100);
        targets.shake(0.8);
        break;
      case 'blink':
        this.blink(at, event.to);
        break;
      case 'time-bonus':
        targets.popup({ x: at.x, y: at.y - 26 }, `+${Math.round(event.seconds * 10) / 10}s`, CYAN);
        break;
      case 'relic':
        this.relic(event, shakeFrom);
        break;
      default:
        event satisfies never;
    }
  }

  private kill(event: Extract<HeistEvent, { type: 'kill' }>, world: HeistWorld, shakeFrom: (amount: number, near: number) => void): void {
    const { targets, strokes, particles } = this;
    const { position: at, kind } = event;
    // The world only reports the player's kills. Broken crates don't lengthen the chain.
    const mine = event.chain > this.chain;
    this.chain = event.chain;
    const force = Math.min(1, event.speed / 2200);
    const carry = event.source === 'slam' ? { x: world.player.velocity.x * 0.55, y: world.player.velocity.y * 0.55 } : undefined;
    const accent = kind === 'crate' ? CREAM : kind === 'popper' ? YELLOW : kind === 'hunter' ? RED : CREAM;
    this.debris(at, [INK, INK, accent, mine ? CYAN : CREAM], DEBRIS[kind], 320 + force * 720, carry);
    if (kind === 'crate') return;
    strokes.ring(at, mine ? CYAN : CREAM, 12, 70 + force * 90, 0.3, 11);
    if (this.flashes) strokes.disc(at, WHITE, 14, 52 + force * 20, 0.1, 0.95);
    // A cartoon pow.
    particles.burst(at, { sprites: ['star'], colors: [mine ? CYAN : WHITE], count: 3, size: [90 + force * 90, 20], speed: [0, 40], life: [0.12, 0.22], alpha: [1, 0], spin: 6, glow: true });
    particles.burst(at, { sprites: ['puff'], colors: [WHITE, CREAM], count: 5, size: [22, 50], speed: [60, 240], life: [0.2, 0.5], alpha: [0.7, 0], drag: 4, carry });
    if (kind === 'warden') {
      targets.wash(WHITE, this.flashes ? 0.8 : 0);
      for (const [to, life] of [[320, 0.5], [760, 0.9], [1300, 1.3]]) strokes.ring(at, CYAN, 40, to, life, 30);
      this.sparks(at, CYAN, 60, [300, 1600]);
      shakeFrom(1, 1000);
    } else shakeFrom(0.2 + force * 0.16 + (kind === 'bruiser' ? 0.18 : 0), 400);
    if (event.chain >= 5 && mine) targets.cheer(0.8);
  }

  /** The heart of it: weight, dust and a shake that match how much came down. */
  private tilesBroken(
    event: Extract<HeistEvent, { type: 'tiles-broken' }>,
    away: number,
    shakeFrom: (amount: number, near: number) => void,
    world: HeistWorld,
    playerSpeed: number,
  ): void {
    const { particles, theme } = this;
    const { columns } = world.level;
    const { tiles, was, direction, cause } = event;
    const collapse = cause === 'collapse';
    const { position: eye } = world.player;
    const dirSize = Math.hypot(direction.x, direction.y) || 1;
    const baseDirX = direction.x / dirSize;
    const baseDirY = direction.y / dirSize;
    const baseAngle = Math.atan2(baseDirY, baseDirX);
    // A big blast shares its debris between tiles, so it costs no more than a small one.
    const share = Math.max(0.25, Math.min(1, 9 / tiles.length));
    tiles.forEach((tile, index) => {
      const at = { x: (tile % columns + 0.5) * TILE_SIZE, y: (Math.floor(tile / columns) + 0.5) * TILE_SIZE };
      if (Math.hypot(at.x - eye.x, at.y - eye.y) > DEBRIS_REACH) return;
      const kind = was[index];
      if (collapse) {
        // Torn off whole and dragged in.
        particles.burst(at, {
          sprites: [kind === TILE.steel || kind === TILE.spikes ? 'block' : 'brick'], colors: [WHITE], count: 1, size: [38, 9],
          speed: [160, 420], angle: baseAngle, spread: 1.1, life: [0.5, 0.95], alpha: [1, 0.2], gravity: 260, spin: 7,
        });
        if (Math.random() < 0.4) this.sparks(at, RED, 1, [80, 300]);
        return;
      }
      const outX = at.x - event.position.x;
      const outY = at.y - event.position.y;
      const outLength = Math.hypot(outX, outY);
      const tileAngle = outLength > 1
        ? Math.atan2(baseDirY + (outY / outLength) * 0.85, baseDirX + (outX / outLength) * 0.85)
        : baseAngle;
      const pieces = Math.max(1, Math.round((kind === TILE.brittle ? 6 : 5) * share));
      const colors = kind === TILE.brittle ? SAND : kind === TILE.safe ? [0x6d7fa8, 0x9fb2d9, INK] : kind === TILE.tnt ? [YELLOW, INK] : [theme?.steelLine ?? INK, CREAM];
      const speedScale = cause === 'hit' ? Math.max(180, playerSpeed * 0.5) : 420;
      const throwSpeed = 260 + Math.min(680, speedScale);
      particles.burst(at, {
        sprites: SHARDS, colors, count: pieces, size: [25, 13], speed: [throwSpeed * 0.3, throwSpeed], angle: tileAngle, spread: 1.9,
        carry: { x: 0, y: -150 }, life: [0.8, 1.7], alpha: [1, 0.9], gravity: 1500, spin: 13, scatter: 22, solid: true,
      });
      // A few fly wide, past the camera.
      if (Math.random() < 0.3) {
        particles.burst(at, { sprites: SHARDS, colors, count: 1, size: [38, 60], speed: [500, 900], angle: tileAngle, spread: 1.4, life: [0.5, 0.8], alpha: [1, 0.6], gravity: 900, spin: 9 });
      }
      particles.burst(at, {
        sprites: ['puff'], colors: [WHITE, kind === TILE.brittle ? 0xffe6c4 : 0xe8e4f4], count: Math.max(1, Math.round(2 * share)), size: [24, 58], speed: [20, 190], angle: tileAngle, spread: 2.6,
        life: [0.3, 0.75], alpha: [0.75, 0], drag: 3.5, scatter: 20,
      });
      if (kind === TILE.safe) this.gold(at);
    });
    if (collapse) {
      if (tiles.length > 2) shakeFrom(0.05, 200);
      return;
    }
    this.strokes.ring(event.position, CREAM, 14, 46 + Math.min(90, tiles.length * 9), 0.22, 9);
    if (away < DEBRIS_REACH) shakeFrom(Math.min(0.62, 0.17 + tiles.length * 0.035), 500);
  }

  private gold(at: Readonly<Vec2>): void {
    this.particles.burst(at, {
      sprites: ['coin', 'coin', 'gem'], colors: [GOLD, GOLD, 0xffe08a], count: 11, size: [19, 15], speed: [180, 620], angle: -Math.PI / 2, spread: 2.4,
      life: [0.9, 1.7], alpha: [1, 1], gravity: 1500, spin: 14, solid: true, scatter: 14,
    });
    this.particles.burst(at, { sprites: ['star'], colors: [WHITE, GOLD], count: 5, size: [42, 6], speed: [40, 260], life: [0.25, 0.6], alpha: [1, 0], spin: 3, glow: true });
  }

  private explosion(at: Readonly<Vec2>, radius: number): void {
    const { strokes, particles } = this;
    if (this.flashes) {
      strokes.disc(at, WHITE, radius * 0.3, radius * 0.5, 0.08, 1);
      strokes.disc(at, YELLOW, radius * 0.25, radius * 0.8, 0.2, 0.85);
    }
    strokes.ring(at, YELLOW, 20, radius, 0.3, 13);
    strokes.ring(at, WHITE, 10, radius * 0.85, 0.2, 5);
    const big = Math.min(2, radius / 135);
    this.sparks(at, YELLOW, Math.round(16 * big), [220, 780]);
    particles.burst(at, {
      sprites: ['puff'], colors: [YELLOW, 0xffe98f, WHITE], count: Math.round(7 * big), size: [48 * big, 14], speed: [80, 420], life: [0.18, 0.42], alpha: [0.95, 0.2], drag: 5, spin: 3,
    });
    particles.burst(at, {
      sprites: ['puff'], colors: [INK, 0x3a2a66], count: Math.round(5 * big), size: [22, 60], speed: [60, 260], life: [0.4, 0.85], alpha: [0.4, 0], drag: 4, gravity: -140,
    });
  }

  private pickup(at: Readonly<Vec2>, kind: 'gem' | 'heart' | 'weapon'): void {
    const { strokes, particles, targets } = this;
    const color = kind === 'gem' ? MINT : kind === 'heart' ? PINK : YELLOW;
    strokes.ring(at, color, 8, kind === 'gem' ? 34 : 80, 0.26, kind === 'gem' ? 5 : 10);
    particles.burst(at, { sprites: ['star'], colors: [color, WHITE], count: kind === 'gem' ? 5 : 14, size: [34, 5], speed: [70, kind === 'gem' ? 260 : 460], life: [0.2, 0.5], alpha: [1, 0], spin: 4, drag: 3, glow: true });
    if (kind === 'weapon') targets.showWeapon();
    if (kind !== 'gem') targets.cheer(1);
  }

  private blink(from: Readonly<Vec2>, to: Readonly<Vec2>): void {
    const { strokes, targets, particles } = this;
    strokes.beam(from, to, CYAN, 34, 0.3);
    strokes.ring(from, CYAN, 40, 8, 0.2, 8);
    strokes.ring(to, CYAN, 10, 80, 0.28, 11);
    const steps = Math.max(2, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 46));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      particles.burst({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, { sprites: ['star', 'dot'], colors: [CYAN, WHITE], count: 2, size: [26, 4], speed: [20, 150], life: [0.2, 0.5], alpha: [1, 0], scatter: 26, glow: true });
    }
    targets.cutTrail();
    targets.squashPlayer(-0.35);
    targets.shake(0.14);
  }

  private relic(event: Extract<HeistEvent, { type: 'relic' }>, shakeFrom: (amount: number, near: number) => void): void {
    const { strokes, particles, targets } = this;
    const { position: at, to } = event;
    switch (event.effect) {
      case 'lightning':
        if (to) strokes.lightning(at, to, CYAN);
        this.sparks(to ?? at, CYAN, 8, [150, 480]);
        break;
      case 'meteor':
        strokes.ring(at, CYAN, 20, 190, 0.32, 20);
        this.chips(at, 14, 620, -Math.PI / 2, 2.8);
        this.sparks(at, CYAN, 16, [300, 900]);
        shakeFrom(0.35, 600);
        break;
      case 'echo':
        strokes.ring(at, CYAN, 8, 44, 0.3, 4);
        break;
      case 'volatile':
      case 'explosive-throw':
        strokes.ring(at, CYAN, 16, 120, 0.3, 10);
        this.sparks(at, CYAN, 10, [200, 700]);
        break;
      case 'cluster':
        this.sparks(at, YELLOW, 8, [260, 700]);
        break;
      case 'second-wind':
        strokes.ring(at, PINK, 30, 420, 0.7, 22);
        particles.burst(at, { sprites: ['heart'], colors: [PINK, WHITE], count: 18, size: [34, 10], speed: [150, 620], life: [0.5, 1.1], alpha: [1, 0], drag: 2, spin: 5 });
        targets.wash(PINK, 0.6);
        break;
      case 'leech':
        strokes.beam(at, to ?? at, PINK, 10, 0.3);
        particles.burst(at, { sprites: ['heart'], colors: [PINK], count: 4, size: [24, 8], speed: [60, 200], life: [0.4, 0.7], alpha: [1, 0] });
        break;
      default:
        event.effect satisfies never;
    }
  }

  /** A body that died without the player's help. */
  puff(at: Readonly<Vec2>): void {
    this.debris(at, [INK, CREAM], 8, 300);
    this.strokes.ring(at, CREAM, 8, 34, 0.2, 4);
  }

  private sparks(at: Readonly<Vec2>, color: number, count: number, speed: readonly [number, number], direction?: Readonly<Vec2>, spread = 0.8): void {
    this.particles.burst(at, {
      sprites: ['streak'], colors: [color, color, WHITE], count, speed, size: [34, 8], life: [0.14, 0.36], alpha: [1, 0.3], drag: 3, stretch: 0.0012,
      angle: direction && Math.atan2(direction.y, direction.x), spread: direction ? spread : undefined, glow: color !== RED,
    });
  }

  private debris(at: Readonly<Vec2>, colors: readonly number[], count: number, speed: number, carry?: Readonly<Vec2>): void {
    this.particles.burst(at, {
      sprites: SHARDS, colors, count, size: [23, 8], speed: [speed * 0.25, speed], life: [0.5, 1.1], alpha: [1, 0.9], gravity: 1400, spin: 14, carry, solid: true,
    });
  }

  /** Bits of whatever was hit. */
  private chips(at: Readonly<Vec2>, count: number, speed: number, angle: number, spread: number): void {
    this.particles.burst(at, { sprites: SHARDS, colors: [this.theme?.steelLine ?? INK, CREAM], count, size: [15, 7], speed: [speed * 0.4, speed], angle, spread, life: [0.4, 0.9], gravity: 1400, spin: 14, solid: false });
  }

  private dust(at: Readonly<Vec2>, count: number, speed: number): void {
    for (const side of [0, Math.PI]) {
      this.particles.burst({ x: at.x, y: at.y + 13 }, {
        sprites: ['puff'], colors: [WHITE, CREAM], count: Math.ceil(count / 2), size: [14, 30], speed: [speed * 0.3, speed], angle: side + (side ? 0.25 : -0.25), spread: 0.7,
        life: [0.18, 0.45], alpha: [0.7, 0], drag: 4,
      });
    }
  }
}
