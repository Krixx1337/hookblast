import { normalizeOrZero, type Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { effectOf } from '../sim/mods';
import { hasWeapon } from '../sim/rules';
import { physicsAt } from '../sim/physics';
import type { Player, Round } from '../sim/types';
import { createBody, destroyBody } from './characters';
import { createFace } from './face';
import type { Feelings } from './feelings';
import { BODY } from './frame';
import { Guard } from './guard';
import { IceBlock } from './ice';
import { isFrozen } from '../sim/ice';
import { HEART, paceOf, Stretch, type MotionPlan } from './motion';
import { Spring } from './spring';
import { clamp01, INK, TEAMS, WHITE, type SeatLook } from './style';
import { SLASH } from './slash';
import { boomerangArt, emptyHanded, HELD, MOD_COLORS, modGlow, weaponArt } from './weapons';
import { teardown } from './teardown';

const FEET = 14;
/** Drawn larger than the collision box, growing up from the feet, so faces read across a couch. */
const SIZE = 1.5;
const GUN = 1.3;
const DUCK = 1.25;
/** The body rides above the feet by this much. */
const LEGS = 4.5;
/** Feet go dark while there is no jump left in the air. */
const TIRED = 0x574d6e;
const GRIP = 5;
/** How far a duck sits above the waterline. */
const AFLOAT = 15;

const duckArt = {
  back: new GraphicsContext()
    .moveTo(-34, 2).quadraticCurveTo(-44, -8, -42, -20).quadraticCurveTo(-30, -10, -18, -10).lineTo(20, -12)
    .bezierCurveTo(40, -8, 40, 22, 14, 24).lineTo(-14, 24).bezierCurveTo(-28, 24, -34, 14, -34, 2)
    .fill(0xffb31a).stroke({ color: INK, width: 2.8, join: 'round' }),
  front: new GraphicsContext()
    .moveTo(-33, 0).quadraticCurveTo(0, 12, 34, 0).bezierCurveTo(37, 16, 28, 24, 14, 24)
    .lineTo(-14, 24).bezierCurveTo(-28, 24, -34, 14, -33, 0)
    .fill(0xffd52e).stroke({ color: INK, width: 2.8, join: 'round' })
    .moveTo(-17, 9).quadraticCurveTo(-3, 22, 9, 10).stroke({ color: 0xf09a10, width: 3, cap: 'round' }),
  head: new GraphicsContext()
    .poly([11, -4, 25, -1, 24, 5, 11, 6]).fill(0xff7a21).stroke({ color: INK, width: 2.6, join: 'round' })
    .circle(0, 0, 14).fill(0xffd52e).stroke({ color: INK, width: 2.8 })
    .ellipse(-5, -7, 4, 2.4).fill({ color: WHITE, alpha: 0.85 })
    .circle(5, -3, 2.6).fill(INK).circle(4.2, -4, 0.9).fill(WHITE),
  balloon: new GraphicsContext()
    .poly([-3, -9, 3, -9, 0, -4]).fill(WHITE).stroke({ color: INK, width: 2 })
    .ellipse(0, 1, 8, 8.5).fill(WHITE).stroke({ color: INK, width: 2.4 })
    .ellipse(-3, -2, 2, 2.8).fill({ color: WHITE, alpha: 0.9 }),
};
const star = new GraphicsContext().star(0, 0, 5, 6.5, 3).fill(0xffe23d).stroke({ color: INK, width: 1.8, join: 'round' });
const crownArt = new GraphicsContext()
  .poly([-12, -20, -14, -34, -5, -26, 0, -37, 5, -26, 14, -34, 12, -20])
  .fill(0xffd52e)
  .stroke({ color: INK, width: 2.6, join: 'round' })
  .circle(0, -25, 2.2).fill(0xff3b5c)
  .circle(-7.5, -24, 1.7).fill(0x38b6ff)
  .circle(7.5, -24, 1.7).fill(0x38b6ff);

/** Chunky cartoon ticking bomb carried over the Bomb Tag holder's head. */
const bombBody = new GraphicsContext()
  .circle(0, 0, 17).fill(0x23263a).stroke({ color: INK, width: 3.6 })
  .circle(-5.5, -5.5, 4.5).fill({ color: WHITE, alpha: 0.35 })
  .roundRect(-6, -21, 12, 6, 2.5).fill(0x7c86a2).stroke({ color: INK, width: 2.6 })
  .moveTo(0, -21).quadraticCurveTo(6, -31, 14, -27).stroke({ color: INK, width: 5, cap: 'round' })
  .moveTo(0, -21).quadraticCurveTo(6, -31, 14, -27).stroke({ color: 0xe6b87d, width: 2.4, cap: 'round' });
const bombSpark = new GraphicsContext().star(0, 0, 6, 9, 4).fill(0xffdf3d).stroke({ color: 0xff4526, width: 2 });
const bombRing = new GraphicsContext().circle(0, 0, 34).stroke({ color: 0xff3b30, width: 4.5 });

/** Seconds the bomb takes from one to the other. */
const FLIGHT = 0.3;

export class Gummy {
  readonly view = new Container();
  /** Everything, blown up from the feet, so they stay on the floor. */
  private readonly figure = this.view.addChild(new Container());
  /** The rubber duck, behind the water's edge. */
  readonly raft = new Container();
  /** The body, and the ice around it, which keeps its shape. */
  private readonly core = new Container();
  /** Points along the flight, so that it can stretch that way. */
  private readonly flight = new Container();
  /** Turned back upright inside it, around the middle of the body. */
  private readonly upright = new Container();
  private readonly spinner = new Container();
  private readonly body = new Container();
  /** Everything but the feet. */
  private readonly torso = new Container();
  private readonly halo = new Container();
  private readonly haloTorso = new Container();
  readonly art;
  private readonly dangles;
  private readonly feet;
  private readonly arms;
  private readonly face = createFace();
  private readonly crown = new Graphics(crownArt);
  private readonly bombWrap = new Container();
  private readonly bombGlow = new Graphics(bombRing);
  private readonly bombSpark = new Graphics(bombSpark);
  private readonly gun = new Container();
  private readonly gunGlow = this.gun.addChild(new Graphics(modGlow));
  private readonly gunArt = this.gun.addChild(new Graphics(weaponArt.grenade));
  /** Stolen boomerangs, on the back. */
  private readonly spares = [0, 1].map(() => new Graphics());
  private readonly stars = [0, 1, 2, 3].map(() => new Graphics(star));
  private readonly duckBack = new Graphics(duckArt.back);
  private readonly duckHead = new Graphics(duckArt.head);
  private readonly duckFront = new Graphics(duckArt.front);
  private readonly balloon = new Graphics(duckArt.balloon);
  private readonly collar = new Graphics();
  private readonly ice = new IceBlock();
  private readonly guard = new Guard();
  private readonly squash = new Spring(420, 13);
  private readonly swing = new Spring(150, 7);
  private readonly pop = new Spring(500, 16);
  private readonly bump = new Spring(300, 12);
  /** Tumbling through the air after a hit, so a trail follows. */
  flying = false;
  /** That was off a hook, not a hit. */
  flung = false;
  /** Has a weapon in hand, not a water balloon. */
  armed = true;
  /** The bomb on its way over: from where, seen from here, and how far along it is, 0 to 1. */
  private bombFrom?: Vec2;
  private bombFlight = 1;
  /** Seconds since the bomb could be passed on. */
  private bombLive = 1;
  private armLength = 1;
  private readonly stretch = new Stretch();
  private spin = 0;
  private time = Math.random() * 9;
  private lastVx = 0;
  private lastVy = 0;
  private wasReloading = false;
  private wasEmpty = false;
  private gunBehind = false;

  constructor(readonly look: SeatLook, team: number | undefined) {
    this.art = createBody(look);
    const { art, body, torso, halo, haloTorso } = this;
    halo.addChild(haloTorso);
    haloTorso.addChild(new Graphics(art.halo));
    this.dangles = art.dangles.map(d => {
      const back = haloTorso.addChild(new Graphics(d.halo));
      const front = new Graphics(d.context);
      for (const piece of [back, front]) piece.position.set(d.x, d.y);
      // The way it points, away from the middle of the body.
      const far = Math.hypot(d.x, d.y + 5);
      return { ...d, back, front, outX: d.x / far, outY: (d.y + 5) / far };
    });
    const footHalos = [0, 1].map(() => halo.addChild(new Graphics().ellipse(1, 0, 7.5, 4.6).stroke({ color: WHITE, width: 8.5 })));
    this.feet = footHalos.map(back => ({ back, front: new Graphics(art.foot) }));
    this.arms = [-1, 1].map(side => {
      const arm = new Graphics(art.limb);
      arm.position.set(side * 16, 1);
      return arm;
    });
    torso.addChild(this.arms[0], ...this.dangles.map(d => d.front), new Graphics(art.context));
    if (team !== undefined) torso.addChild(headband(TEAMS[team]));
    // Features are bigger than in the menus, as the whole body is only a tile across here.
    this.face.view.scale.set(1.42, 1.28);
    this.crown.visible = false;
    const bombIcon = new Graphics(bombBody);
    this.bombSpark.position.set(14, -27);
    this.bombWrap.addChild(bombIcon, this.bombSpark);
    this.bombWrap.position.set(0, -60);
    this.bombWrap.visible = false;
    this.bombGlow.visible = false;
    torso.addChild(this.face.view, this.crown);
    body.addChild(halo, ...this.feet.map(f => f.front), torso);

    this.spinner.addChild(body);
    this.upright.addChild(this.spinner);
    this.flight.addChild(this.upright);
    this.core.addChild(this.flight, this.ice.view);
    this.collar.moveTo(-10, 0).quadraticCurveTo(0, 6, 10, 0).stroke({ color: INK, width: 8, cap: 'round' })
      .moveTo(-10, 0).quadraticCurveTo(0, 6, 10, 0).stroke({ color: look.color, width: 4.5, cap: 'round' });
    this.balloon.tint = look.color;
    this.raft.addChild(this.duckBack);
    this.figure.scale.set(BODY);
    this.figure.pivot.y = this.figure.y = FEET;
    this.figure.addChild(this.bombGlow, this.raft, this.core, ...this.spares, this.gun, this.arms[1], this.duckFront, this.duckHead, this.collar, this.balloon, this.bombWrap, ...this.stars, this.ice.warm, this.guard.view, this.guard.culprit);
  }

  jump(): void { this.squash.kick(5); }
  /** All jelly at once, also where nothing stretches, like in a bubble. */
  jolt(): void { this.squash.kick(-8); }
  /** `along` is how fast it goes on sideways: a flat landing is a landing too. */
  land(speed: number, along = 0): void { this.squash.kick(-Math.min(9, (speed + 0.3 * Math.max(0, Math.abs(along) - 500)) / 95)); }
  /** Flat against something on that side. */
  splat(way: Vec2, much: number): void { this.stretch.press(way, much); }
  recoil(kick: number): void { this.bump.kick(-kick); }
  catchBomb(from: Vec2): void {
    this.bombFrom = from;
    this.bombFlight = 0;
  }
  /** Squashed along the blow, or from above when it has no direction. */
  hit(power: number, { x, y }: Vec2 = { x: 0, y: 1 }): void { this.stretch.press(x || y ? { x, y } : { x: 0, y: 1 }, Math.min(0.36, power / 2400)); }

  /** `dt` runs with the world, so freezes and slow motion hold the jelly still too. `at` is the drawn position. */
  update(player: Player, round: Round, feelings: Feelings, at: Vec2, dt: number, frozen: boolean, motion: MotionPlan): void {
    // Whoever is in the ice holds still, mid-flail.
    if (!isFrozen(player)) this.time += dt;
    this.ice.update(player, round);
    this.guard.update(round, player.seat, this.look.color, this.time);
    this.core.alpha = this.gun.alpha = this.arms[1].alpha = this.guard.alpha;
    const { time, body, view } = this;
    const { velocity: v, aim, wobble } = player;
    const mood = feelings.mood(player, round);
    const facing = aim.x < 0 ? -1 : 1;
    const speed = Math.hypot(v.x, v.y);
    const afloat = !!player.out;
    const charge = afloat ? 0 : player.charge ?? 0;
    this.flying = feelings.launched && !afloat;
    this.flung = this.flying && feelings.flung;
    this.armed = !afloat;

    view.position.set(at.x, at.y);
    if (frozen && mood === 'ouch') view.x += Math.random() * 6 - 3;
    if (player.heldBy !== undefined) view.x += Math.sin(time * 60) * 1.4;
    if (charge >= 1) view.x += Math.sin(time * 70) * 1.2;

    // Pieces that lag behind changes of speed.
    this.swing.kick((v.x - this.lastVx) * facing * -0.012 + (v.y - this.lastVy) * 0.008);
    this.lastVx = v.x;
    this.lastVy = v.y;
    const swing = this.swing.advance(dt);
    const behind = this.behind(v, speed, facing);
    const trailing = Math.min(1.4, speed / 1100);
    for (const d of this.dangles) {
      const flutter = Math.sin(time * 3.4 + d.x) * 0.06 + Math.sin(time * 21 + d.x) * 0.16 * clamp01(speed / 900);
      const turn = Math.max(-1, Math.min(1, d.sway * swing * 0.8 + Math.abs(d.sway) * trailing * (d.outX * behind.y - d.outY * behind.x) + flutter * (0.4 + Math.abs(d.sway))));
      d.front.rotation = d.back.rotation = turn;
    }

    // Tumble when launched, lean into runs otherwise.
    if (feelings.launched) this.spin += (v.x < 0 ? -1 : 1) * Math.min(15, 4 + speed / 110) * dt;
    else {
      this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin));
      const lean = afloat ? 0 : Math.max(-0.22, Math.min(0.22, v.x / 2600)) + drunk(wobble) * 0.16 * Math.sin(time * 4.3) - facing * 0.45 * charge;
      this.spin += (lean - this.spin) * (1 - Math.exp(-14 * dt));
    }
    this.spinner.rotation = this.ice.view.rotation = this.spin;
    this.pull(player, at, speed, dt, motion);

    // Wobble: looser, faster jelly that also swells a little, so it reads at a glance.
    const loose = drunk(wobble);
    const jiggle = Math.sin(time * 15) * 0.13 * loose + Math.sin(time * 2.6) * 0.018;
    const spring = this.squash.advance(dt);
    const joy = mood === 'joy' && !afloat ? Math.abs(Math.sin(time * 7)) : 0;
    const tall = Math.max(0.55, Math.min(1.5, 1 + spring * 0.5 + jiggle + joy * 0.12 - charge * 0.14));
    const size = SIZE * (1 + 0.1 * clamp01(wobble));
    body.pivot.y = FEET;
    body.position.y = FEET - joy * 13;
    body.scale.set(facing * size / Math.sqrt(tall), size * Math.sqrt(tall) * Math.sqrt(tall));
    body.skew.x = Math.sin(time * 11.3) * 0.16 * loose;

    this.limbs(player, round, mood, facing, at, speed, behind, dt);
    // A swing that hands over the bomb is still seen through.
    const holding = hasWeapon(round, player.seat) || player.cooldown > player.reload / 2;
    this.hands(player, round, at, facing, dt, afloat, holding);

    // A light edge lifts everyone off the backdrop, strongest for humans. It turns hot when the next hit will send them flying.
    const danger = wobble >= 0.95 && !afloat;
    this.halo.alpha = danger || this.look.tag ? 1 : 0.6;
    const pulse = 0.5 + 0.5 * Math.sin(time * 13);
    this.halo.tint = danger ? (pulse > 0.5 ? 0xff2d3d : 0xffe23d) : WHITE;

    this.face.show(mood, Math.sin(time * 1.7) > 0.985);
    this.face.view.position.set(2.5 + aim.x * facing * 1.5, -2.5 + aim.y * 2 + (mood === 'terrified' ? Math.sin(time * 70) * 0.7 : 0));
    this.crown.visible = round.crown === player.seat && !afloat;
    const hasBomb = round.bomb?.holder === player.seat && !afloat;
    this.bombWrap.visible = hasBomb;
    const locked = !!round.bomb?.cooldown;
    this.bombGlow.visible = this.bombSpark.visible = hasBomb && !locked;
    if (hasBomb && round.bomb) {
      const left = clamp01(round.bomb.fuse / Math.max(1, round.bomb.fuseMax));
      const urgency = 1 - left;
      const pulse = 0.5 + 0.5 * Math.sin(time * (10 + urgency * 32));
      this.bombFlight = Math.min(1, this.bombFlight + dt / FLIGHT);
      this.bombLive = locked ? 0 : this.bombLive + dt;
      const far = 1 - this.bombFlight;
      const { x, y } = this.bombFrom ?? { x: 0, y: 0 };
      this.bombWrap.position.set(x * far, -60 - Math.sin(time * 9) * 2.5 + y * far - Math.sin(far * Math.PI) * 55);
      this.bombWrap.rotation = far * (x < 0 ? -1 : 1) * Math.PI * 2;
      // Big while it flies, small and out while it is locked, and it pops when it can be passed on.
      const locks = locked ? 0.95 + 0.7 * Math.sin(far * Math.PI) : 1.2 + 0.7 * Math.exp(-9 * this.bombLive);
      this.bombWrap.scale.set((1 + urgency * 0.25 + pulse * 0.14 * urgency) * locks);
      this.bombSpark.rotation = time * 14;
      this.bombSpark.scale.set(0.85 + pulse * 0.45);
      this.bombGlow.alpha = 0.28 + pulse * (0.35 + urgency * 0.37);
      this.bombGlow.scale.set(0.95 + pulse * (0.12 + urgency * 0.22));
    }

    const seeing = afloat ? 0 : wobble >= 0.95 ? 4 : wobble >= 0.7 ? 3 : wobble >= 0.45 ? 2 : 0;
    this.stars.forEach((s, i) => {
      s.visible = i < seeing;
      if (!s.visible) return;
      const a = time * 4.6 + i * Math.PI * 2 / seeing;
      s.position.set(Math.cos(a) * 33, -56 + Math.sin(a) * 8);
      s.scale.set(1.15 + 0.3 * Math.sin(a));
      s.alpha = Math.sin(a) < -0.3 ? 0.55 : 1;
    });

    this.float(afloat, facing, player, time);
  }

  destroy(): void {
    teardown(this.view);
    destroyBody(this.art);
  }

  /** Where they come from, as the turned and mirrored body sees it. Nothing without any speed. */
  private behind({ x, y }: Vec2, speed: number, facing: number): Vec2 {
    if (!speed) return { x: 0, y: 0 };
    const [cos, sin] = [Math.cos(this.spin) / speed, Math.sin(this.spin) / speed];
    return { x: -(x * cos + y * sin) * facing, y: x * sin - y * cos };
  }

  /** Long along the pull of a hook, or along the flight. The tumbling goes on inside, so it never turns the stretch. */
  private pull(player: Player, at: Vec2, speed: number, dt: number, { stretch }: MotionPlan): void {
    const { flight, upright, spin } = this;
    const { hook, velocity } = player;
    // Ducks bob, and ice doesn't give.
    const stiff = !!player.out || !!player.caught || isFrozen(player);
    if (stiff) this.stretch.rest();
    const roped = hook.phase === 'attached';
    const way = roped ? { x: hook.position.x - at.x, y: hook.position.y - at.y } : velocity;
    const much = stiff ? 0 : roped ? 0.13 + 0.16 * clamp01(speed / 800) : paceOf(speed, stretch) * (this.flying ? stretch.launched : stretch.most);
    const { angle, long, thin, shift } = this.stretch.advance(way, much, dt, player.grounded);
    // Tumbling swings the middle of the body around.
    const [x, y] = [-Math.sin(spin) * HEART, Math.cos(spin) * HEART];
    flight.position.set(x + shift.x, y + shift.y);
    flight.rotation = angle;
    flight.scale.set(long, thin);
    upright.rotation = -angle;
    upright.pivot.set(x, y);
  }

  private limbs(player: Player, round: Round, mood: string, facing: number, at: Vec2, speed: number, behind: Vec2, dt: number): void {
    const { time, feet, arms } = this;
    const flail = mood === 'panic' || mood === 'terrified';
    const run = player.grounded ? clamp01(Math.abs(player.velocity.x) / 260) : 0;
    const phase = time * 24;
    const { hook } = player;
    const reach = hook.phase === 'attached' && !player.grounded && !player.out && player.holding === undefined
      ? normalizeOrZero({ x: (hook.position.x - at.x) * facing, y: hook.position.y - at.y }) : undefined;
    const tired = !player.out && player.airJumpsUsed >= physicsAt(round, player.position).move.allowedAirJumps;
    feet.forEach(({ back, front }, i) => {
      front.tint = tired ? TIRED : WHITE;
      const side = i ? 1 : -1;
      const step = Math.sin(phase + i * Math.PI);
      let x = side * 8.5 + step * 6 * run;
      let y = 9.5 - Math.max(0, Math.cos(phase + i * Math.PI)) * 6 * run;
      if (!player.grounded && !flail) {
        // They stream out behind, but never up under the body: whether they are dark has to show.
        const far = clamp01((speed - 250) / 850);
        x += behind.x * 11 * far + side * 5 * far * Math.max(0, -behind.y);
        y += 3.5 + behind.y * far * (behind.y < 0 ? 3 : 7);
      }
      if (flail) {
        x += side * 4 + Math.cos(time * 34 + i * 2.4) * 8;
        y += 2 + Math.sin(time * 34 + i * 2.4) * 8;
      } else if (reach) {
        // Legs stream out behind whoever is being pulled along.
        x -= reach.x * 9 + Math.sin(time * 19 + i * 2) * 2;
        y -= Math.min(0, reach.y) * 7;
      }
      front.position.set(x, y);
      back.position.set(x, y);
    });

    this.torso.y = this.haloTorso.y = -LEGS - Math.abs(Math.sin(phase)) * 2.5 * run;

    const [free] = arms;
    let long = 1;
    if (flail) {
      free.rotation = 2.4 + Math.sin(time * 38) * 1.2;
      long = 2 + Math.sin(time * 31) * 0.4;
    } else if (player.hook.phase !== 'idle' && !player.out) {
      // The arm hangs down at rest, so subtract a quarter turn to point it at the hook.
      const dx = (player.hook.position.x - at.x) * facing;
      free.rotation = Math.atan2(player.hook.position.y - at.y, dx) - Math.PI / 2;
      long = 2.3;
    } else if (mood === 'joy') free.rotation = 2.6 + Math.sin(time * 14) * 0.4;
    else free.rotation = 0.55 + Math.sin(phase) * 0.7 * run;
    // Stretchy, like everything about them.
    this.armLength += (long - this.armLength) * (1 - Math.exp(-26 * dt));
    free.scale.set(1.15, this.armLength);
  }

  private hands(player: Player, round: Round, at: Vec2, facing: number, dt: number, afloat: boolean, holding: boolean): void {
    const { gun, gunArt, gunGlow, arms } = this;
    const { aim, mod, weapon } = player;
    const art = weapon === 'boomerang' ? boomerangArt(this.look.color, HELD, mod) : weaponArt[weapon];
    const empty = emptyHanded(round, player);
    if (gunArt.context !== art) {
      gunArt.context = art;
      this.pop.kick(9);
    }
    gunGlow.visible = mod !== undefined;
    if (mod) {
      gunGlow.tint = MOD_COLORS[mod];
      gunGlow.x = weapon === 'hammer' ? 32 : HELD;
      gunGlow.scale.set(1, weapon === 'boomerang' ? effectOf(mod) === 'giant' ? 1.8 : 1.4 : 1);
    }
    if (this.wasReloading && player.cooldown <= 0) this.pop.kick(3.5);
    this.wasReloading = player.cooldown > 0;
    if (this.wasEmpty && !empty) this.pop.kick(9);
    this.wasEmpty = empty;
    const pop = this.pop.advance(dt);
    const kick = this.bump.advance(dt) * 7;
    // Winding up swings the arm back over the shoulder. A spear stays on its target, and is pulled straight back.
    const { charge: wound = 0 } = player;
    const spear = weapon === 'spear';
    const charge = spear ? 0 : wound;
    // A slash swings it through, from one end of the crescent to the other.
    const since = player.slashAt === undefined ? Infinity : round.tick - player.slashAt;
    const swing = since >= 0 && since < SLASH.lead + SLASH.ticks + 3 ? SLASH.half * (2 * Math.min(1, Math.max(0, since - SLASH.lead + 1) / SLASH.ticks) - 1) : 0;
    const angle = Math.atan2(aim.y, aim.x) - facing * (1.9 * charge - swing);
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    // Aiming up, the gun goes behind the head and a little further out, so it never covers the face.
    const above = aim.y < -0.4 || charge > 0;
    const reach = (above ? 16 + 6 * charge : 0) - (spear ? 20 * wound : 0);
    if (above !== this.gunBehind) {
      this.gunBehind = above;
      this.figure.setChildIndex(gun, this.figure.getChildIndex(this.core));
    }
    const panicking = player.heldBy !== undefined;
    gun.visible = holding && !empty && !afloat && !player.caught;
    gun.scale.set(GUN * (1 + pop * 0.35), GUN * facing * (1 + pop * 0.35));
    arms[1].scale.set(GUN);
    gun.rotation = angle + (panicking ? Math.sin(this.time * 45) * 0.25 : 0);
    // Held a little low so it doesn't hide the face; the barrel still lies along the aim.
    gun.position.set(x * (kick + reach), y * (kick + reach) + GRIP);
    // The others hang on the back, clear of the body.
    const extra = gun.visible && player.weapon === 'boomerang' ? (player.hand ?? 1) - 1 : 0;
    this.spares.forEach((spare, i) => {
      spare.visible = i < extra;
      if (!spare.visible) return;
      const one = boomerangArt(this.look.color);
      if (spare.context !== one) spare.context = one;
      const [out, up, turn] = i ? [39, 38, 0.95] : [48, 2, 0.1];
      spare.position.set(-facing * out, -up);
      spare.scale.set(-facing * 1.25, 1.25);
      spare.rotation = facing * turn;
    });
    const arm = arms[1];
    arm.visible = !afloat && !player.caught;
    arm.rotation = angle - Math.PI / 2;
    // The near hand grips under the barrel.
    arm.position.set(x * (6 + kick) - y * facing * 6, y * (6 + kick) + x * facing * 6 + GRIP);
    if (!empty) return;
    // Nothing to hold: the hand hangs, and reaches out for a boomerang on its way back.
    const back = round.shots.find(({ kind, owner, returning }) => kind === 'boomerang' && owner === player.seat && returning);
    arm.rotation = back ? Math.atan2(back.position.y - at.y, back.position.x - at.x) - Math.PI / 2 : -facing * 0.4;
    arm.position.set(facing * 13, GRIP);
  }

  private float(afloat: boolean, facing: number, player: Player, time: number): void {
    const { raft, duckFront, duckHead, collar, balloon, view, core } = this;
    raft.visible = duckFront.visible = duckHead.visible = collar.visible = afloat;
    balloon.visible = afloat && player.cooldown <= 0;
    core.y = afloat ? -19 - AFLOAT : 0;
    view.rotation = afloat ? Math.sin(time * 2.1) * 0.07 : 0;
    if (!afloat) return;
    raft.y = duckFront.y = -AFLOAT;
    raft.scale.set(DUCK * facing, DUCK);
    duckFront.scale.set(DUCK * facing, DUCK);
    duckHead.scale.set(DUCK * facing, DUCK);
    collar.scale.set(DUCK);
    balloon.scale.set(DUCK);
    duckHead.position.set(facing * 40, -22 - AFLOAT + Math.sin(time * 4) * 1.2);
    collar.position.set(facing * 36, -5 - AFLOAT);
    balloon.position.set(-facing * 26 + player.aim.x * 4, -44 - AFLOAT + Math.sin(time * 5) * 1.5);
  }
}

function drunk(wobble: number): number {
  return clamp01((wobble - 0.12) / 0.88) ** 1.2;
}

function headband(color: number): Graphics {
  const g = new Graphics();
  for (const [tint, width] of [[INK, 8], [color, 4.6]]) {
    g.moveTo(-17, -16.5).quadraticCurveTo(0, -23, 17, -16.5).stroke({ color: tint, width });
  }
  return g.poly([-17, -17, -29, -23, -27, -12]).fill(color).stroke({ color: INK, width: 2.2, join: 'round' });
}
