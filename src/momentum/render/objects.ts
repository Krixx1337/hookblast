import { Container, Graphics, GraphicsContext, Sprite, type Texture } from 'pixi.js';
import type { HeistWorld, LaserState, Rect, Vec2 } from '@hookblast/momentum';
import { sampleTrack, type MotionTracker } from '../interpolation';
import { CREAM, CYAN, INK, MINT, PINK, RED, WHITE, YELLOW } from '../palette';
import { weaponLook } from '../weapons';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { approach, mix } from './color';
import { drawWeapon } from './playerView';
import type { View } from './terrainView';
import type { Theme } from './themes';

type Textures = Record<SpriteName, Texture>;

const inView = (view: Readonly<View>, x: number, y: number, room: number): boolean =>
  x > view.left - room && x < view.right + room && y > view.top - room && y < view.bottom + room;

/** The thing you came for: a cut stone in a spinning cage. */
export class CoreView extends Container {
  private readonly halo: Sprite;
  private readonly stone = new Graphics();
  private readonly rings = [new Graphics(), new Graphics()];
  private readonly carried: Vec2 = { x: 0, y: 0 };
  private attached = false;

  constructor(textures: Textures, private readonly home?: Readonly<Vec2>) {
    super();
    this.halo = new Sprite({ texture: textures.soft, anchor: 0.5, tint: CYAN, blendMode: 'add' });
    this.stone.poly([0, -34, 22, -12, 22, 14, 0, 36, -22, 14, -22, -12]).stroke({ width: 10, color: WHITE, join: 'round' });
    this.stone.poly([0, -34, 22, -12, 22, 14, 0, 36, -22, 14, -22, -12]).fill(CYAN).stroke({ width: 5, color: INK, join: 'round' });
    this.stone.poly([0, -34, 22, -12, 0, -4, -22, -12]).fill(WHITE).poly([0, -4, 22, -12, 22, 14, 0, 36]).fill(mix(CYAN, INK, 0.25))
      .poly([-15, -6, -5, -2, -5, 22, -15, 11]).fill({ color: WHITE, alpha: 0.6 });
    for (const ring of this.rings) {
      ring.circle(0, 0, 52).stroke({ width: 9, color: INK }).circle(0, 0, 52).stroke({ width: 4, color: WHITE });
      ring.circle(52, 0, 8).circle(-52, 0, 8).fill(WHITE).stroke({ width: 4, color: INK });
    }
    this.addChild(this.halo, this.rings[1], this.stone, this.rings[0]);
    if (home) this.position.set(home.x, home.y);
  }

  update(hasCore: boolean, alive: boolean, player: Readonly<Vec2>, velocity: Readonly<Vec2>, dt: number, time: number): void {
    this.visible = this.home !== undefined && (!hasCore || alive);
    if (!this.visible) return;
    const beat = Math.sin(time * 3.4);
    if (hasCore) {
      if (!this.attached) {
        this.attached = true;
        this.carried.x = this.x - player.x;
        this.carried.y = this.y - player.y;
      }
      // Circles behind the player, dragging a little, always within reach of the eye.
      const speed = Math.hypot(velocity.x, velocity.y);
      const lag = Math.min(1, speed / 900);
      const wantX = Math.cos(time * 3.2) * 40 * (1 - lag * 0.6) - (velocity.x / (speed || 1)) * 46 * lag;
      const wantY = Math.sin(time * 3.2) * 26 * (1 - lag * 0.6) - 16 - (velocity.y / (speed || 1)) * 46 * lag;
      this.carried.x = approach(this.carried.x, wantX, 10, dt);
      this.carried.y = approach(this.carried.y, wantY, 10, dt);
      this.position.set(player.x + this.carried.x, player.y + this.carried.y);
    } else {
      this.attached = false;
      this.position.set(this.home!.x, this.home!.y + Math.sin(time * 1.8) * 5);
    }
    const size = approach(this.stone.scale.x, hasCore ? 0.46 : 1, 9, dt);
    this.stone.scale.set(size + beat * 0.03 * size);
    this.stone.rotation = hasCore ? Math.sin(time * 5) * 0.25 : 0;
    this.rings.forEach((ring, index) => {
      ring.scale.set(size * Math.cos(time * (1.3 + index * 0.5) + index * 2), size);
      ring.rotation = time * 0.5 * (index ? -1 : 1);
      ring.alpha = hasCore ? 0.6 : 1;
    });
    this.halo.scale.set((hasCore ? 170 : 420 + beat * 40) / SPRITE_SIZE);
    this.halo.alpha = 0.65 + beat * 0.12;
  }
}

/** What the core stood on. Stays behind, dark and empty. */
export function drawPedestal(g: Graphics, core: Readonly<Vec2>, theme: Theme): void {
  for (const side of [-1, 1]) {
    // Two claws, one above and one below.
    const y = core.y + side * 66;
    g.poly([core.x - 44, y + side * 22, core.x - 26, y, core.x + 26, y, core.x + 44, y + side * 22]).stroke({ width: 10, color: CREAM, join: 'round' });
    g.poly([core.x - 44, y + side * 22, core.x - 26, y, core.x + 26, y, core.x + 44, y + side * 22]).fill(theme.steel);
    g.rect(core.x - 18, y + side * 5 - 3, 36, 6).fill(CYAN);
  }
}

/** The way out. Shut while there is nothing to carry through it. */
export class ExitView extends Container {
  private readonly beam: Sprite;
  private readonly glow: Sprite;
  private readonly inside = new Graphics();
  private readonly leaves = [new Graphics(), new Graphics()];
  private readonly arrows = new Graphics();
  private opened = 0;

  constructor(textures: Textures, private readonly rect: Readonly<Rect>, theme: Theme) {
    super();
    const { x, y, width, height } = rect;
    this.position.set(x + width / 2, y + height / 2);
    const w = width / 2;
    const h = height / 2;
    this.beam = new Sprite({ texture: textures.edge, anchor: { x: 0, y: 0.5 }, tint: CYAN, blendMode: 'add', rotation: -Math.PI / 2 });
    this.beam.position.set(0, h);
    this.glow = new Sprite({ texture: textures.soft, anchor: 0.5, tint: CYAN, blendMode: 'add' });
    const frame = new Graphics().roundRect(-w - 16, -h - 18, width + 32, height + 18, 12).stroke({ width: 10, color: CREAM })
      .roundRect(-w - 16, -h - 18, width + 32, height + 18, 12).fill(theme.steel);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) frame.circle(side * (w + 8), -h + 14 + i * (height - 28) / 2, 3.5);
    frame.fill(CREAM);
    this.inside.rect(-w, -h, width, height).fill(CYAN);
    this.leaves.forEach((leaf, index) => {
      const from = index ? 0 : -w;
      leaf.rect(from, -h, w, height).fill(mix(theme.steel, theme.steelLine, 0.6));
      leaf.rect(from + (index ? 0 : w - 4), -h, 4, height).fill(INK);
      for (let i = -1; i < height / 26; i += 1) {
        const at = -h + i * 26;
        leaf.poly([from, at + 22, from + w, at, from + w, at + 9, from, at + 31]);
      }
      leaf.fill({ color: theme.accent, alpha: 0.35 });
    });
    const mask = new Graphics().rect(-w, -h, width, height).fill(WHITE);
    const doors = new Container();
    doors.addChild(this.inside, ...this.leaves, mask);
    doors.mask = mask;
    this.addChild(this.beam, frame, doors, this.glow, this.arrows);
  }

  update(open: boolean, view: Readonly<View>, dt: number, time: number): void {
    this.visible = inView(view, this.x, this.y, 700);
    if (!this.visible) return;
    this.opened = approach(this.opened, open ? 1 : 0, 5, dt);
    const { opened } = this;
    const { width, height } = this.rect;
    this.leaves.forEach((leaf, index) => { leaf.x = (index ? 1 : -1) * opened * (width / 2 - 5); });
    const beat = 0.5 + 0.5 * Math.sin(time * 5);
    this.inside.alpha = 0.55 + beat * 0.45;
    this.beam.visible = this.glow.visible = opened > 0.03;
    this.beam.scale.set((760 * opened) / SPRITE_SIZE, (width * (1.2 + beat * 0.15)) / SPRITE_SIZE);
    this.beam.alpha = 0.75 * opened;
    this.glow.scale.set((width * 3 + beat * 30) / SPRITE_SIZE, (height * 2.4 + beat * 30) / SPRITE_SIZE);
    this.glow.alpha = 0.55 * opened;
    this.arrows.clear();
    if (opened < 0.5) return;
    // Chevrons fall in towards the door.
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 1.1 + i / 3) % 1;
      const y = -height / 2 - 150 + t * 110;
      this.arrows.moveTo(-20, y - 12).lineTo(0, y + 6).lineTo(20, y - 12).stroke({ width: 13, color: INK, alpha: Math.sin(t * Math.PI), cap: 'round', join: 'round' });
      this.arrows.moveTo(-20, y - 12).lineTo(0, y + 6).lineTo(20, y - 12).stroke({ width: 7, color: CYAN, alpha: Math.sin(t * Math.PI), cap: 'round', join: 'round' });
    }
  }
}

/** Gems and hearts are sprites; a weapon stands on a pedestal of light. */
export class PickupViews extends Container {
  private readonly active = new Map<number, { view: Container; seen: number }>();
  private readonly weapons = new Map<string, GraphicsContext>();
  private frame = 0;

  constructor(private readonly textures: Textures) { super(); }

  update(world: HeistWorld, tracker: MotionTracker, alpha: number, view: Readonly<View>, time: number): void {
    this.frame += 1;
    for (const pickup of world.pickups) {
      const track = tracker.pickups.get(pickup.id);
      if (!track) continue;
      let entry = this.active.get(pickup.id);
      if (!entry) {
        entry = { view: this.build(pickup.kind, pickup.weapon), seen: 0 };
        this.active.set(pickup.id, entry);
        this.addChild(entry.view);
      }
      entry.seen = this.frame;
      const { view: shape } = entry;
      sampleTrack(track, alpha, shape.position as Vec2);
      shape.visible = inView(view, shape.x, shape.y, 90);
      if (!shape.visible) continue;
      const phase = time * 3 + pickup.id * 1.7;
      if (pickup.kind === 'weapon') {
        const gun = shape.getChildAt(2);
        gun.y = -8 + Math.sin(phase) * 5;
        shape.getChildAt(0).alpha = 0.5 + Math.sin(phase * 1.4) * 0.12;
      } else {
        shape.y += Math.sin(phase) * 4;
        // A gem turns on its axis; a heart beats.
        if (pickup.kind === 'gem') shape.scale.x = 0.55 + 0.45 * Math.abs(Math.cos(phase * 0.6));
        else shape.scale.set(1 + Math.max(0, Math.sin(phase * 1.6)) ** 4 * 0.22);
      }
    }
    for (const [id, { view: shape, seen }] of this.active) {
      if (seen === this.frame) continue;
      shape.destroy({ children: true });
      this.active.delete(id);
    }
  }

  private build(kind: HeistWorld['pickups'][number]['kind'], weapon = 'grenade'): Container {
    const { textures } = this;
    const holder = new Container();
    if (kind === 'weapon') {
      let art = this.weapons.get(weapon);
      if (!art) this.weapons.set(weapon, art = drawWeapon(weapon));
      const gun = new Graphics(art);
      gun.pivot.set(23, 0);
      gun.scale.set(1.7);
      gun.rotation = -0.16;
      const base = new Graphics().poly([-40, 30, -30, 16, 30, 16, 40, 30]).stroke({ width: 8, color: CREAM, join: 'round' })
        .poly([-40, 30, -30, 16, 30, 16, 40, 30]).fill(INK).rect(-22, 19, 44, 5).fill(YELLOW);
      holder.addChild(new Sprite({ texture: textures.soft, anchor: 0.5, tint: YELLOW, blendMode: 'add', scale: 210 / SPRITE_SIZE }), base, gun);
      return holder;
    }
    const heart = kind === 'heart';
    holder.addChild(
      new Sprite({ texture: textures.soft, anchor: 0.5, tint: heart ? PINK : MINT, blendMode: 'add', alpha: 0.5, scale: (heart ? 120 : 70) / SPRITE_SIZE }),
      new Sprite({ texture: heart ? textures.heart : textures.gem, anchor: 0.5, tint: heart ? PINK : MINT, scale: (heart ? 48 : 27) / SPRITE_SIZE }),
    );
    return holder;
  }

  override destroy(): void {
    super.destroy({ children: true });
    for (const art of this.weapons.values()) art.destroy();
  }
}

/** Emitters always show; the beam says whether it's safe. */
export function drawLaser(g: Graphics, laser: LaserState, time: number, lively: boolean): void {
  const { from, to, phase } = laser;
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const dx = (to.x - from.x) / length;
  const dy = (to.y - from.y) / length;
  if (phase === 'on') {
    const wave = lively ? Math.sin(time * 60) * 1.5 : 0;
    for (const [width, color, alpha] of [[34, RED, 0.25], [18 + wave, RED, 1], [7, WHITE, 1]] as const) {
      g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width, color, alpha, cap: 'round' });
    }
    g.circle(to.x, to.y, 15 + wave * 2).fill(RED).circle(to.x, to.y, 8).fill(WHITE);
  } else if (phase === 'warn') {
    const blink = lively ? 0.55 + 0.45 * Math.sin(time * 26) : 0.8;
    g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: 14, color: RED, alpha: 0.18 });
    for (let at = (time * 160) % 26; at < length; at += 26) {
      const end = Math.min(length, at + 14);
      g.moveTo(from.x + dx * at, from.y + dy * at).lineTo(from.x + dx * end, from.y + dy * end);
    }
    g.stroke({ width: 5, color: RED, alpha: blink });
  } else {
    for (let at = 18; at < length; at += 44) g.circle(from.x + dx * at, from.y + dy * at, 2);
    g.fill({ color: RED, alpha: 0.4 });
  }
  const side = 15;
  g.poly([
    from.x - dy * side - dx * 10, from.y + dx * side - dy * 10, from.x + dy * side - dx * 10, from.y - dx * side - dy * 10,
    from.x + dy * side * 0.6 + dx * 16, from.y - dx * side * 0.6 + dy * 16, from.x - dy * side * 0.6 + dx * 16, from.y + dx * side * 0.6 + dy * 16,
  ]).fill(INK).stroke({ width: 4, color: CREAM, join: 'round' });
  g.circle(from.x + dx * 3, from.y + dy * 3, 6).fill(phase === 'off' ? mix(INK, RED, 0.6) : phase === 'warn' ? RED : WHITE);
}

/** Bolts are red and spiky: small hunters without a mind. */
export function drawBolts(g: Graphics, world: HeistWorld, tracker: MotionTracker, alpha: number, view: Readonly<View>, time: number, scratch: Vec2): void {
  for (const bolt of world.bolts) {
    const track = tracker.bolts.get(bolt.id);
    if (!track) continue;
    const { x, y } = sampleTrack(track, alpha, scratch);
    if (!inView(view, x, y, 60)) continue;
    g.moveTo(x - bolt.velocity.x * 0.09, y - bolt.velocity.y * 0.09).lineTo(x, y).stroke({ width: 13, color: RED, alpha: 0.4, cap: 'round' });
    g.star(x, y, 6, 19, 10, time * 12).fill(RED).stroke({ width: 3.5, color: INK, join: 'round' });
    g.circle(x, y, 6).fill(WHITE);
  }
}

export function drawShells(g: Graphics, world: HeistWorld, tracker: MotionTracker, alpha: number, time: number, scratch: Vec2): void {
  for (const shell of world.shells) {
    const track = tracker.shells.get(shell.id);
    if (!track) continue;
    const { x, y } = sampleTrack(track, alpha, scratch);
    weaponLook(shell.weapon).projectile(g, x, y, shell.velocity.x, shell.velocity.y, time);
  }
}

/** Swirls inwards to its true reach. The bright inner arc fills up until it pops. */
export function drawVortices(under: Graphics, over: Graphics, world: HeistWorld, time: number): void {
  for (const { position: { x, y }, radius, progress } of world.vortices) {
    under.circle(x, y, radius).fill({ color: YELLOW, alpha: 0.12 }).stroke({ width: 5, color: YELLOW, alpha: 0.9 });
    for (let arm = 0; arm < 5; arm += 1) {
      for (let step = 0; step < 14; step += 1) {
        const angle = arm * (Math.PI * 0.4) + step * 0.2 - time * 7;
        const distance = radius * (0.95 - step * 0.06);
        if (step === 0) under.moveTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
        else under.lineTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
      }
    }
    under.stroke({ width: 7, color: YELLOW, alpha: 0.5, cap: 'round', join: 'round' });
    for (const phase of [0, 0.5]) {
      const inwards = 1 - ((time * 2.5 + phase) % 1);
      under.circle(x, y, radius * inwards).stroke({ width: 3, color: WHITE, alpha: 0.5 * (1 - inwards) });
    }
    under.circle(x, y, 22).fill(INK);
    over.moveTo(x, y - 22).arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress).stroke({ width: 6, color: YELLOW });
  }
}
