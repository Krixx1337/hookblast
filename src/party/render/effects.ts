import type { Vec2 } from '@hookblast/physics';
import type { Texture } from 'pixi.js';
import { effectOf, MODS } from '../sim/mods';
import { BODY_RADIUS, FOOTBALL, PAINT, POWERS } from '../sim/tuning';
import { middleOf } from '../sim/sides';
import type { Block, Round, RoundEvent, Seat, Shot, WeaponId } from '../sim/types';
import type { ArenaLook, Vinyl } from './arenas/look';
import type { BallView } from './ball';
import { ART, BODY } from './frame';
import type { View } from './camera/view';
import { Blasts } from './blasts';
import { Cuttings, isBamboo, isLog, THICK, THIN } from './bamboo';
import type { Blocks } from './blocks';
import { Callouts, type Callout, type words } from './callouts';
import { LIGHT } from './floaty';
import { TOUGH } from './floors';
import type { Gummy } from './gummy';
import { COLD } from './ice';
import type { Goals } from './goals';
import { Halves } from './halves';
import type { Impacts } from './impacts';
import { paceOf, type MotionPlan } from './motion';
import { Particles } from './particles';
import { SLASH } from './slash';
import { mix, TEAMS, WHITE, type SeatLook } from './style';
import type { Speck } from './textures';
import { TimeWarp } from './time';
import { WOOD } from './timber';
import type { Water } from './water';
import { MOD_COLORS, MUZZLE, YANKY } from './weapons';

type Of<T extends RoundEvent['type']> = Extract<RoundEvent, { type: T }>;

const FOAM = 0xe4f8ff;
const weaponNames: Record<WeaponId, string> = { grenade: 'ROCKET', hammer: 'HAMMER', boomerang: 'BOOMERANG', laser: 'LASER', yank: 'YANK ORB', spear: 'SPEAR' };
/** How fast somebody has to go along the floor to kick up dust. Runners never do. */
const SKID = { from: 520, full: 1300 };
/** What can come out of a single hit, the most important first. Only that one gets a word. */
const OUTCOMES: readonly RoundEvent['type'][] = ['splash', 'caught', 'tag', 'smash', 'freeze', 'hit'];
/** How big and how long words are: big about people who play here, small about anybody else. */
const WORDS = {
  knockout: { mine: { size: 46, life: 0.8 }, others: { size: 26, life: 0.55 } },
  small: { size: 24, life: 0.5 },
  /** With several people nearly every word is about one of them. */
  crowd: 36,
};
/** How long news for everybody stays, in seconds. */
const NEWS = 1.2;
const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

export interface Cast {
  looks: readonly SeatLook[];
  gummies: readonly Gummy[];
  blocks: Blocks;
  ball: BallView;
  goals: Goals;
  water: Water;
  arena: ArenaLook;
  /** All it can ask of the camera. */
  camera: { shake(amount: number): void; look(at: Vec2 | undefined): void };
  screen: View;
  impacts: Impacts;
}

/** Turns what happened in a step into everything loud: sparks, blasts, shakes, freezes and words. */
export class Effects {
  readonly sparks: Particles;
  /** Drawn behind the players, so a trail never hides who is flying. */
  readonly trails: Particles;
  readonly blasts = new Blasts();
  readonly halves = new Halves();
  readonly cuttings = new Cuttings();
  readonly callouts;
  readonly warp = new TimeWarp();
  /** Whose colour each player's trail wears: whoever sent them flying. */
  readonly sender: number[];
  private ballTrail: number | undefined;
  /** Tiles that shake, so their break looks like a fall and not like a hit. */
  private readonly crumbling = new Set<number>();

  constructor(
    textures: Record<Speck, Texture>, private readonly cast: Cast, private readonly options: { flashes: boolean },
  ) {
    this.callouts = new Callouts(cast.screen.sight);
    this.sparks = new Particles(textures);
    this.trails = new Particles(textures);
    this.sender = cast.looks.map(l => l.color);
  }

  react(event: RoundEvent, round: Round): void {
    const { cast, cast: { camera }, sparks } = this;
    const { gummies, looks } = cast;
    const where = (seat: Seat) => round.players[seat].position;
    switch (event.type) {
      case 'jump': {
        gummies[event.seat].jump();
        const { x, y } = where(event.seat);
        if (event.air) sparks.add({ look: 'ring', x, y: y + 14, life: 0.25, size: 14, end: 46, color: WHITE, alpha: 0.8 });
        this.dust({ x, y: y + 13 }, 3, 90);
        break;
      }
      case 'land': {
        const { position: { x, y }, velocity } = round.players[event.seat];
        gummies[event.seat].land(event.speed, velocity.x);
        this.skid({ x, y: y + 12 }, velocity.x);
        if (event.speed < 260) break;
        this.dust({ x, y: y + 12 }, Math.min(8, event.speed / 110), 80 + event.speed / 5);
        break;
      }
      case 'fire': return this.fire(event, where(event.seat));
      case 'hook':
        if (event.action === 'attach') this.pop(event.position, looks[event.seat].color, 4, 150);
        break;
      case 'grab': {
        const { x, y } = where(event.victim);
        const by = where(event.seat);
        gummies[event.victim].hit(400, { x: by.x - x, y: by.y - y });
        this.pop({ x, y }, looks[event.seat].color, 8, 260);
        break;
      }
      case 'fling':
        this.sender[event.victim] = looks[event.seat].color;
        gummies[event.victim].hit(event.speed, round.players[event.victim].velocity);
        if (event.speed > 500) this.pop(where(event.victim), looks[event.seat].color, 7, 300);
        break;
      case 'blast': return this.blast(event.position, event.radius, event.weapon, looks[event.owner].color, round);
      case 'hit': return this.hit(event, where(event.seat), round);
      case 'break': return this.break(event, round);
      case 'slash': return this.slash(event, where(event.seat));
      case 'timber': return this.timber(event, round);
      case 'boomerang': return this.boomerang(event, where(event.seat), round);
      case 'crack': return this.crack(event.blocks, round);
      case 'crumble': return this.crumble(event.blocks, round);
      case 'bounce':
        cast.blocks.bounce(event.block, event.strength);
        sparks.add({ look: 'ring', x: event.position.x, y: event.position.y, life: 0.24, size: 20, end: 84, color: 0xffb8dc });
        this.pop(event.position, 0xff7cc0, 5, 240);
        break;
      case 'geyser': {
        const g = round.geysers.find(other => other.id === event.id);
        if (!g || event.phase !== 'erupting') break;
        camera.shake(0.28);
        this.spray({ x: g.x, y: g.y }, 16, 620, g.width);
        break;
      }
      case 'crate': {
        const { x, y } = event.position;
        if (event.action === 'land') this.dust({ x, y: y + 14 }, 6, 130);
        else if (event.action === 'lost') this.plunge(x, round, 0.4);
        else sparks.add({ look: 'ring', x, y: Math.max(20, y), life: 0.6, size: 30, end: 170, color: 0xffe98a });
        break;
      }
      case 'pickup': {
        const { mod, seat, weapon } = event;
        const name = mod ? `${MODS[mod].name.toUpperCase()} ${weaponNames[weapon]}` : weaponNames[weapon];
        this.pop(where(seat), mod ? MOD_COLORS[mod] : 0xffe23d, 10, 300);
        // What everybody else holds is on their badge.
        if (looks[seat].tag) this.say(round, 0, `${name}!`, this.above(seat, round), looks[seat].color, 28, 0.8);
        break;
      }
      case 'paint':
        if (event.how === 'blast') this.pop(event.position, looks[event.seat].color, Math.min(12, 3 + event.edges.length), 420);
        if (event.how === 'drop' || event.how === 'burst') {
          const { color, tag } = looks[event.seat];
          const big = event.how === 'burst';
          this.pop(event.position, color, big ? 34 : 24, big ? 800 : 640);
          this.sparks.add({ look: 'ring', x: event.position.x, y: event.position.y, life: 0.35, size: 40, end: PAINT[event.how] * 2, color });
          // A burst comes with words of its own.
          if (!big) this.mention(round, !!tag, 'SPLAT!', { x: event.position.x, y: event.position.y - 55 * ART }, color, 40);
        }
        break;
      case 'hurry':
        if (event.seconds === 0) {
          this.say(round, 2, 'ALL LEVEL!', this.middle(0.3), 0xffdf3d, 60, NEWS);
          break;
        }
        if (event.seconds <= 3) break;
        // Over any "CAUGHT!" of the same moment.
        if (round.rules.goal.counts === 'held') this.say(round, 2, 'LAST CATCH!', this.middle(0.3), 0xff5aa5, 60, NEWS);
        else this.say(round, 1, 'Last ten!', this.middle(0.3), 0xff5aa5, 50, NEWS);
        break;
      case 'splash': return this.splash(event, round);
      case 'save':
        this.mention(round, this.human(event.seat), this.callouts.pick('save'), this.above(event.seat, round), looks[event.seat].color, 32);
        break;
      case 'tide':
        if (event.phase !== 'warning') break;
        this.say(round, 1, this.callouts.pick('rising'), { x: this.middle().x, y: (round.water ?? round.size.height) - 70 * ART }, 0x8fe9ff, 46, NEWS);
        camera.shake(0.35);
        break;
      case 'spell': {
        const middle = this.middle(0.3);
        if (event.phase === 'warning') this.say(round, 1, 'Getting lighter...', middle, LIGHT, 44, NEWS);
        if (event.phase === 'start') this.say(round, 1, 'LOW GRAVITY!', middle, LIGHT, 54, NEWS);
        if (event.phase === 'fading') this.say(round, 1, 'Heavy again...', middle, LIGHT, 40, 1.1);
        break;
      }
      case 'touch': return this.touch(event, round);
      case 'tag': return this.tag(event, round);
      case 'ball-bounce':
        cast.ball.hit(event.power);
        this.dust(event.position, 4, 120);
        this.ballTrail = undefined;
        break;
      case 'serve':
        this.ballTrail = undefined;
        if (round.ball) {
          const { x, y } = round.ball.position;
          sparks.add({ look: 'ring', x, y, life: 0.4, size: 130, end: 50, color: TEAMS[event.team] });
        }
        break;
      case 'point':
        this.ballTrail = undefined;
        // A football makes its mess when it blows up, a moment later.
        if (round.setup.event === 'football') return this.goal(event, round);
        camera.shake(0.45);
        this.blasts.add('blast', event.position, 90, TEAMS[event.team], 0.4, this.glare);
        this.confetti(event.position, 34, [TEAMS[event.team], WHITE, 0xffe23d]);
        break;
      case 'bang': return this.bang(event, round);
      case 'lodge': {
        const { seat, victim, position, charge } = event;
        this.dust(position, victim === undefined ? 4 + Math.round(5 * charge) : 10, victim === undefined ? 90 + 100 * charge : 210);
        if (victim === undefined) {
          if (charge > 0.5) camera.shake(0.2 * charge * (this.human(seat) ? 1 : 0.5));
          break;
        }
        camera.shake(0.3);
        gummies[victim].hit(700);
        this.mention(round, this.human(seat, victim), 'PINNED!', this.above(victim, round), looks[seat].color, 40);
        break;
      }
      case 'fizzle':
        this.pop(event.position, YANKY, 6, 170);
        sparks.add({ look: 'ring', x: event.position.x, y: event.position.y, life: 0.22, size: 34, end: 8, color: looks[event.seat].color });
        break;
      case 'caught': return this.caught(event, round);
      case 'freed': {
        const { x, y } = event.position;
        gummies[event.seat].hit(500);
        sparks.add({ look: 'ring', x, y, life: 0.45, size: 30, end: 190, color: looks[event.seat].color });
        this.pop({ x, y }, looks[event.seat].color, 9, 320);
        this.mention(round, this.human(event.seat), 'FREE!', this.above(event.seat, round), looks[event.seat].color, 40);
        break;
      }
      case 'freeze': return this.freeze(event, round);
      case 'smash': return this.shatter(event, round);
      case 'thaw':
        this.shards(event.position, 6, 200);
        break;
      case 'over': {
        if (round.setup.event === 'playground') break;
        const last = round.events.find(e => e.type === 'splash' || e.type === 'point' || e.type === 'caught');
        camera.look(last?.position);
        this.warp.finish();
        break;
      }
    }
  }

  /** Once per step: whoever flew into a wall or ceiling is flat against it, with a little dust squeezed out along it. */
  splat(round: Round, { splat }: MotionPlan): void {
    round.players.forEach(({ position: { x, y } }, seat) => {
      const hard = this.cast.impacts.splats[seat];
      const share = hard ? paceOf(hard.speed, splat) : 0;
      if (!hard || !share) return;
      const { way } = hard;
      this.cast.gummies[seat].splat(way, splat.most * (0.4 + 0.6 * share));
      for (let i = 0; i < 2 + 4 * share; i++) {
        const speed = (i % 2 ? 1 : -1) * (70 + 150 * share) * (0.4 + Math.random());
        this.sparks.add({
          look: 'puff', x: x + way.x * BODY_RADIUS, y: y + way.y * BODY_RADIUS, vx: way.y * speed - way.x * 40, vy: way.x * speed - way.y * 40, drag: 5,
          life: 0.25 + Math.random() * 0.12, size: 10 + 5 * share, end: 3, color: WHITE, alpha: 0.8,
        });
      }
    });
  }

  /** Once per step: trails behind shots and the ball, and streaks around anybody a hit sent flying. Their ribbon is a `Ribbon`. */
  trail(round: Round): void {
    for (const p of round.players) {
      const { flying, flung } = this.cast.gummies[p.seat];
      if (p.out || !flying || flung) continue;
      const { position: { x, y }, velocity } = p;
      if (round.tick % 2) continue;
      this.trails.add({
        look: 'streak', x: x + spread(30), y: y + spread(30), vx: velocity.x * 0.25, vy: velocity.y * 0.25,
        life: 0.26, size: 13, end: 4, long: 5, color: WHITE, follow: true,
      });
    }
    for (const shot of round.shots) {
      const { kind, owner, position: { x, y } } = shot;
      if (kind === 'boomerang') {
        this.ribbon(shot, round.tick);
        continue;
      }
      if (kind === 'yank') {
        if (shot.resting) continue;
        this.trails.add({ look: 'dot', x, y, life: 0.4, size: 34, end: 6, color: YANKY, alpha: 0.7 });
        if (round.tick % 4 === 0) this.trails.add({ look: 'ring', x, y, life: 0.35, size: 30, end: 12, color: this.cast.looks[owner].color });
        continue;
      }
      if (kind === 'spear' && shot.resting) continue;
      const color = kind === 'balloon' ? 0x9fe6ff : this.cast.looks[owner].color;
      this.trails.add({ look: 'dot', x, y, life: 0.24, size: 19, end: 3, color: mix(color, WHITE, 0.3), alpha: 0.85 });
    }
    if (round.ball && this.ballTrail !== undefined) {
      const { x, y } = round.ball.position;
      this.trails.add({ look: 'dot', x, y, life: 0.36, size: 54, end: 4, color: this.ballTrail, alpha: 0.6 });
    }
  }

  /**
   * A solid ribbon, thin and pale on the way back, nothing on the floor. It wears the colour of whoever sent it last. A bent
   * throw leaves a longer one, so the bend shows, and one that circles draws its circle with it.
   */
  private ribbon({ owner, sentBy = owner, position: { x, y }, velocity: v, charge = 0, returning, resting, orbiting, curve = 0, mod }: Shot, tick: number): void {
    if (resting) return;
    const { color } = this.cast.looks[sentBy];
    const effect = effectOf(mod);
    const big = effect === 'giant' ? POWERS.size : 1;
    if (effect === 'bomb' && tick % 2 === 0) {
      this.trails.add({ look: 'star', x: x + spread(8), y: y - 12, vx: spread(60), vy: -90, life: 0.3, size: 20, end: 5, color: tick % 4 ? 0xffe23d : 0xff6a2a, spin: 8 });
    }
    if (orbiting) return this.trails.add({ look: 'dot', x, y, life: 0.26, size: 44 * big, end: 14, color, alpha: 0.5 });
    if (sentBy !== owner) return this.trails.add({ look: 'dot', x, y, life: 0.34, size: 46 * big, end: 8, color, alpha: 0.85 });
    const shape = returning ? { life: 0.26, size: 24 * big, color: mix(color, WHITE, 0.45) } : { life: 0.26 + 0.16 * charge + 0.3 * Math.abs(curve), size: 40 * big, color };
    for (const back of [0, 0.5]) this.trails.add({ look: 'dot', x: x - v.x * back / 60, y: y - v.y * back / 60, end: 6, alpha: 0.85, ...shape });
  }

  confetti(at: Vec2, count: number, colors: readonly number[]): void {
    for (let i = 0; i < count; i++) {
      this.sparks.add({
        look: 'confetti', x: at.x, y: at.y, vx: spread(420), vy: -180 - Math.random() * 460, gravity: 620, drag: 1.4,
        life: 1.3 + Math.random() * 0.7, size: 17, color: colors[i % colors.length], angle: Math.random() * 6, spin: spread(12),
      });
    }
  }

  /** `dt` is real time; `world` is the same slowed to match the simulation. */
  advance(dt: number, world: number, round: Round): void {
    this.sparks.advance(world);
    this.trails.advance(world);
    this.blasts.advance(world);
    this.halves.advance(world, round.water, x => this.plunge(x, round, 0.55));
    this.cuttings.advance(world);
    this.callouts.advance(dt);
  }

  private get glare(): number {
    return this.options.flashes ? 1 : 0.45;
  }

  private human(...seats: Seat[]): boolean {
    return seats.some(seat => !!this.cast.looks[seat].tag);
  }

  /** Halfway across the screen, and this far down it. */
  private middle(down = 0.5): Vec2 {
    const { left, top, right, bottom } = this.cast.screen.sight;
    return { x: (left + right) / 2, y: top + (bottom - top) * down };
  }

  private above(seat: Seat, round: Round): Vec2 {
    const { x, y } = round.players[seat].position;
    return { x, y: y - 34 - 44 * ART };
  }

  /** Whether something bigger came out of the same hit, which then has the word. */
  private outdone(type: RoundEvent['type'], seat: Seat, { events }: Round): boolean {
    const bigger = OUTCOMES.slice(0, OUTCOMES.indexOf(type));
    return events.some(event => bigger.includes(event.type) && 'seat' in event && event.seat === seat);
  }

  private get crowded(): boolean {
    return this.cast.looks.filter(({ tag }) => tag).length > 1;
  }

  /** Somebody is out, caught or has the bomb. Without people in it, only where there is room. */
  private announce(round: Round, mine: boolean, word: string, at: Vec2, color: number): void {
    const { size, life } = WORDS.knockout[mine ? 'mine' : 'others'];
    this.say(round, mine ? 2 : 0, word, at, color, mine && this.crowded ? WORDS.crowd : size, life);
  }

  /** Anything smaller. `size` is for people who play here. */
  private mention(round: Round, mine: boolean, word: string, at: Vec2, color: number, size: number, rank: Callout['rank'] = 1): void {
    if (mine) this.say(round, rank, word, at, color, this.crowded ? Math.min(size, WORDS.crowd) : size, 0.8);
    else this.say(round, 0, word, at, color, WORDS.small.size, WORDS.small.life);
  }

  private say(round: Round, rank: Callout['rank'], word: string, at: Vec2, color: number, size: number, life: number): void {
    const around = round.players.map(({ position }) => position);
    this.callouts.show({ word, at, color: mix(color, WHITE, 0.25), size, life, rank }, around);
  }

  private dust({ x, y }: Vec2, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      this.sparks.add({
        look: 'puff', x, y, vx: side * speed * (0.4 + Math.random()), vy: -Math.random() * 60, drag: 5,
        life: 0.3 + Math.random() * 0.15, size: 13 + Math.random() * 7, end: 3, color: WHITE, alpha: 0.85,
      });
    }
  }

  /** Dust that stays behind somebody who comes down fast and flat. */
  private skid({ x, y }: Vec2, along: number): void {
    const share = paceOf(Math.abs(along), SKID);
    for (let i = 0; i < Math.ceil(share * 8); i++) {
      this.sparks.add({
        look: 'puff', x: x - Math.sign(along) * i * 5, y, vx: along * (0.1 + Math.random() * 0.3), vy: -30 - Math.random() * 110 * share, drag: 4,
        life: 0.3 + Math.random() * 0.25, size: 12 + 9 * share, end: 3, color: WHITE, alpha: 0.85,
      });
    }
  }

  private pop({ x, y }: Vec2, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2 + Math.random();
      this.sparks.add({
        look: 'star', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, drag: 4, gravity: 300,
        life: 0.35 + Math.random() * 0.2, size: 15, end: 5, color, spin: spread(9),
      });
    }
  }

  private spray(at: Vec2, count: number, speed: number, width: number): void {
    for (let i = 0; i < count; i++) {
      this.sparks.add({
        look: 'drop', x: at.x + spread(width / 2), y: at.y, vx: spread(speed * 0.5), vy: -speed * (0.35 + Math.random() * 0.75),
        gravity: 1300, life: 0.7 + Math.random() * 0.4, size: 20 + Math.random() * 18, end: 8, color: FOAM, follow: true,
      });
    }
  }

  private fire({ seat, weapon, mod, aim, charge = 0 }: Of<'fire'>, from: Vec2): void {
    const gummy = this.cast.gummies[seat];
    if (!gummy.armed) return;
    const accent = mod ? MOD_COLORS[mod] : undefined;
    if (weapon === 'boomerang' || weapon === 'spear') return this.fling(seat, aim, charge, from, accent);
    gummy.recoil(weapon === 'hammer' ? -22 : 13);
    const at = { x: from.x + aim.x * MUZZLE[weapon], y: from.y + aim.y * MUZZLE[weapon] };
    const angle = Math.atan2(aim.y, aim.x);
    this.sparks.add({ look: 'star', x: at.x, y: at.y, life: 0.12, size: weapon === 'hammer' ? 115 : 66, end: 20, color: accent ?? (weapon === 'hammer' ? 0xffd84d : 0xfff3b0), angle });
    for (let i = 0; i < 3; i++) {
      this.sparks.add({
        look: 'puff', x: at.x, y: at.y, vx: aim.x * 130 + spread(60), vy: aim.y * 130 + spread(60),
        drag: 4, life: 0.35, size: 12, end: 22, color: WHITE, alpha: 0.6,
      });
    }
    if (weapon !== 'hammer') return;
    this.cast.camera.shake(0.38);
    for (let i = 0; i < 11; i++) {
      const a = angle + (i / 10 - 0.5) * 2.0;
      const speed = 520 + Math.random() * 280;
      this.sparks.add({
        look: i % 2 ? 'star' : 'streak', x: from.x + Math.cos(a) * 52, y: from.y + Math.sin(a) * 52,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        drag: 7, life: 0.22, size: i % 2 ? 22 : 16, end: 4, long: 2.8, color: i % 3 ? accent ?? 0xffd84d : 0xff5a4a, follow: true,
      });
    }
  }

  /** The arm swings through. A full throw also cracks the air. */
  private fling(seat: Seat, aim: Vec2, charge: number, from: Vec2, color = this.cast.looks[seat].color): void {
    this.cast.gummies[seat].recoil(-10 - 16 * charge);
    const angle = Math.atan2(aim.y, aim.x);
    const count = 4 + Math.round(6 * charge);
    for (let i = 0; i < count; i++) {
      const a = angle + (i / (count - 1) - 0.5) * 1.5;
      const speed = 300 + 420 * charge + Math.random() * 160;
      this.sparks.add({
        look: 'streak', x: from.x + Math.cos(a) * 30, y: from.y + Math.sin(a) * 30, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        drag: 7, life: 0.2, size: 11 + 5 * charge, end: 3, long: 2.6, color: i % 2 ? WHITE : color, follow: true,
      });
    }
    if (charge < 0.6) return;
    this.sparks.add({ look: 'ring', x: from.x + aim.x * 40, y: from.y + aim.y * 40, life: 0.24, size: 26, end: 60 + 60 * charge, color: WHITE });
    this.cast.camera.shake(0.2 * charge);
  }

  /** Only a few flecks off the tips: the crescent itself says where it cuts. */
  private slash({ seat, aim }: Of<'slash'>, { x, y }: Vec2): void {
    this.cast.gummies[seat].recoil(-16);
    const angle = Math.atan2(aim.y, aim.x);
    for (let i = 0; i < 5; i++) {
      const a = angle + (i / 4 - 0.5) * 2 * SLASH.half;
      this.sparks.add({
        look: 'streak', x: x + Math.cos(a) * SLASH.reach * 0.7, y: y + Math.sin(a) * SLASH.reach * 0.7, vx: -Math.sin(a) * 260, vy: Math.cos(a) * 260,
        drag: 8, life: 0.16, size: 10, end: 3, long: 2.4, color: WHITE, follow: true,
      });
    }
  }

  /** A blow that stops time for a blink, and a spray of sparks the way it goes back. */
  private parry(seat: Seat, at: Vec2, round: Round): void {
    const { color, tag } = this.cast.looks[seat];
    const from = round.players[seat].position;
    this.cast.gummies[seat].recoil(18);
    this.blasts.add('impact', at, 104, color, 0.24, this.glare);
    this.sparks.add({ look: 'ring', x: at.x, y: at.y, life: 0.26, size: 30, end: 190, color: WHITE });
    const away = Math.atan2(at.y - from.y, at.x - from.x);
    for (let i = 0; i < 14; i++) {
      const a = away + spread(1.1);
      const speed = 420 + Math.random() * 640;
      this.sparks.add({
        look: 'streak', x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, gravity: 800, drag: 3,
        life: 0.38, size: 15, end: 3, long: 2.8, color: i % 3 === 0 ? color : i % 3 === 1 ? 0xffe45c : WHITE, follow: true,
      });
    }
    const rivals = round.shots.find(({ kind, sentBy, position }) => kind === 'boomerang' && sentBy === seat && Math.hypot(position.x - at.x, position.y - at.y) < 140)?.owner;
    const mine = this.human(seat, rivals ?? seat);
    this.cast.camera.shake(mine ? 0.4 : 0.2);
    this.warp.hit(mine ? 900 : 600, mine ? 0.9 : 0.35);
    this.mention(round, mine, 'PARRY!', { x: at.x, y: at.y - 66 }, color, 40, tag ? 1 : 0);
  }

  private timber({ load, phase, blocks: ids, position }: Of<'timber'>, round: Round): void {
    const all = round.blocks.filter(block => ids.includes(block.id) || !ids.length && block.load === load);
    // It lands on its underside, not on every tile of it.
    const lowest = Math.max(...all.map(({ y, height }) => y + height));
    const parts = phase === 'land' ? all.filter(({ y, height }) => y + height > lowest - 2) : all;
    const heavy = all.some(isLog);
    if (phase === 'creak') {
      this.cast.camera.shake(0.16);
      this.say(round, 0, 'CREAK...', { x: position.x, y: position.y - 60 }, 0xffc27a, WORDS.small.size, WORDS.small.life);
    }
    if (phase === 'land') {
      this.cast.camera.shake(heavy ? 0.7 : 0.2);
      if (heavy) this.warp.hit(700, 0.55);
    }
    const every = Math.max(1, Math.ceil(parts.length / 10));
    parts.forEach(({ x, y, width, height }, i) => {
      if (i % every) return;
      const count = Math.min(9, Math.max(2, Math.round(width / 40)));
      for (let n = 0; n < count; n++) {
        const at = x + width * (n + 0.5) / count;
        if (phase === 'land') {
          const side = n / count < 0.5 ? -1 : 1;
          this.sparks.add({
            look: 'puff', x: at, y: y + height, vx: side * (120 + Math.random() * 280), vy: -40 - Math.random() * 130, drag: 3.5,
            life: 0.55 + Math.random() * 0.25, size: 34, end: 12, color: 0xf1e3c8, alpha: 0.9,
          });
          this.splinter(at, y + height, 420);
        } else if (phase === 'creak') this.splinter(at, y + height, 170);
        else this.sparks.add({ look: 'streak', x: at, y, vy: -260, life: 0.3, size: 13, end: 4, long: 3.5, color: WHITE, alpha: 0.7, follow: true });
      }
      if (phase !== 'land' || i && i !== parts.length - 1) return;
      for (const end of parts.length === 1 ? [x, x + width] : [i ? x + width : x]) this.sparks.add({ look: 'ring', x: end, y: y + height, life: 0.3, size: 24, end: 130, color: WHITE });
    });
  }

  private splinter(x: number, y: number, speed: number): void {
    this.sparks.add({
      look: 'shard', x, y, vx: spread(speed * 0.7), vy: -speed * (0.4 + Math.random() * 0.6), gravity: 1400, life: 0.5 + Math.random() * 0.2,
      size: 20, end: 9, color: Math.random() < 0.5 ? WOOD.light : WOOD.main, angle: Math.random() * 6, spin: spread(15),
    });
  }

  private boomerang(event: Of<'boomerang'>, owner: Vec2, round: Round): void {
    const { seat, action, position: at } = event;
    const { cast: { gummies, looks }, sparks } = this;
    const { color } = looks[seat];
    const { x, y } = at;
    switch (action) {
      case 'catch':
        // The ring closes on the hand, then stars burst out of it.
        gummies[seat].recoil(24);
        gummies[seat].hit(360, { x: owner.x - x, y: owner.y - y });
        sparks.add({ look: 'ring', x: owner.x, y: owner.y - 6, life: 0.2, size: 120, end: 30, color });
        sparks.add({ look: 'star', x, y, life: 0.16, size: 84, end: 20, color: 0xfff3b0 });
        return this.pop(owner, WHITE, 7, 300);
      case 'pickup':
        gummies[seat].jump();
        sparks.add({ look: 'ring', x, y, life: 0.22, size: 20, end: 74, color });
        return this.pop(at, color, 5, 210);
      case 'recall':
        for (const p of [owner, at]) sparks.add({ look: 'ring', x: p.x, y: p.y, life: 0.3, size: 26, end: 104, color: 0xffe45c });
        return this.pop(at, color, 4, 170);
      case 'bounce':
        sparks.add({ look: 'ring', x, y, life: 0.18, size: 16, end: 62, color: WHITE });
        return this.pop(at, color, 4, 260);
      case 'drop':
        sparks.add({ look: 'star', x, y, life: 0.13, size: 60, end: 20, color: WHITE });
        return this.dust(at, 6, 130);
      case 'lost':
        return round.water === undefined ? this.dust(at, 6, 130) : this.plunge(x, round, 0.35);
      case 'clash': {
        // Both owners may hear about the same one.
        const first = round.events.find(other => other.type === 'boomerang' && other.action === 'clash' && Math.hypot(other.position.x - x, other.position.y - y) < 60);
        if (first === event) this.clash(at, color, round);
        return;
      }
      case 'parry': return this.parry(seat, at, round);
      case 'orbit':
        sparks.add({ look: 'ring', x: owner.x, y: owner.y, life: 0.25, size: 60, end: 170, color });
        return this.pop(at, 0xe9f0ff, 5, 260);
      case 'fling': {
        gummies[seat].recoil(-20);
        sparks.add({ look: 'ring', x, y, life: 0.24, size: 30, end: 124, color: WHITE });
        const away = Math.atan2(y - owner.y, x - owner.x);
        for (let i = 0; i < 7; i++) {
          const a = away + spread(1.5);
          sparks.add({ look: 'streak', x, y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, drag: 6, life: 0.22, size: 14, end: 3, long: 2.8, color: i % 2 ? WHITE : color, follow: true });
        }
        return;
      }
      case 'stray': return sparks.add({ look: 'ring', x, y, life: 0.4, size: 90, end: 34, color: WHITE, alpha: 0.8 });
      case 'steal':
        gummies[seat].jump();
        sparks.add({ look: 'ring', x: owner.x, y: owner.y - 6, life: 0.24, size: 130, end: 30, color });
        this.pop(owner, 0xffe23d, 8, 300);
        return this.mention(round, this.human(seat), 'YOINK!', this.above(seat, round), color, 34, 0);
    }
  }

  private clash(at: Vec2, color: number, round: Round): void {
    this.blasts.add('impact', at, 74, color, 0.18, this.glare);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + spread(0.3);
      const speed = 420 + Math.random() * 420;
      this.sparks.add({
        look: 'streak', x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, gravity: 900, drag: 3,
        life: 0.34, size: 13, end: 3, long: 2.4, color: i % 3 ? 0xffe45c : WHITE, follow: true,
      });
    }
    this.cast.camera.shake(0.28);
    this.warp.hit(500, 0.6);
    this.say(round, 0, 'CLANG!', { x: at.x, y: at.y - 60 }, 0xffe45c, WORDS.small.size, WORDS.small.life);
  }

  private blast(at: Vec2, radius: number, weapon: WeaponId | 'balloon', color: number, round: Round): void {
    if (weapon === 'balloon') {
      this.blasts.add('blast', at, radius, 0x5cc4ff, 0.26, this.glare * 0.8);
      this.spray(at, 10, 330, 16);
      return;
    }
    if (weapon === 'yank') {
      // Everything goes inwards, from as far out as it pulls.
      this.cast.camera.shake(0.24);
      for (const [size, life, tint] of [[1, 0.3, color], [0.75, 0.24, YANKY], [0.5, 0.18, WHITE]] as const) this.sparks.add({ look: 'ring', x: at.x, y: at.y, life, size: radius * 2 * size, end: 16, color: tint });
      for (let i = 0; i < 22; i++) {
        const a = i / 22 * Math.PI * 2 + Math.random() * 0.2;
        const far = radius * (0.7 + Math.random() * 0.3);
        const speed = far / 0.28;
        this.sparks.add({ look: 'streak', x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far, vx: -Math.cos(a) * speed, vy: -Math.sin(a) * speed, life: 0.26, size: 15, end: 4, long: 2.6, color: i % 2 ? YANKY : color, follow: true });
      }
      return;
    }
    this.blasts.add('blast', at, radius, 0xffb01f, 0.36, this.glare);
    this.cast.camera.shake(0.36);
    // Fireballs roll out, then hang as smoke in the shooter's colour.
    const hot = [0xfff08a, 0xffa51f, 0xff5a26];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + Math.random() * 0.5;
      const speed = radius * (2.6 + Math.random() * 2.6);
      const smoke = i % 3 === 0;
      this.trails.add({
        look: 'boom', x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, drag: 6.5, gravity: smoke ? -160 : 0,
        life: smoke ? 0.75 : 0.36 + Math.random() * 0.16, size: 50, end: smoke ? 14 : 6, color: smoke ? mix(color, WHITE, 0.45) : hot[i % 3],
        angle: a, spin: spread(4),
      });
    }
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = radius * (5 + Math.random() * 5);
      this.sparks.add({
        look: 'streak', x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, drag: 5,
        life: 0.26, size: 16, end: 4, long: 2.6, color: i % 2 ? WHITE : hot[0], follow: true,
      });
    }
    if (round.water !== undefined && round.water - at.y < radius) {
      this.cast.water.splash(at.x, 0.8);
      this.spray({ x: at.x, y: round.water }, 9, 480, 50);
    }
  }

  private hit({ seat, by, power, weapon }: Of<'hit'>, { x, y }: Vec2, round: Round): void {
    const { looks, gummies } = this.cast;
    gummies[seat].hit(power, this.cast.impacts.changes[seat]);
    if (by === seat || weapon === 'balloon') return;
    const mine = this.human(seat, by);
    this.sender[seat] = looks[by].color;
    this.warp.hit(power, mine ? 1 : 0.35);
    this.cast.camera.shake(Math.min(0.75, power / 1700) * (mine ? 1 : 0.6));
    this.blasts.add('impact', { x, y }, Math.min(125, 48 + power / 12), looks[by].color, 0.12 + Math.min(0.16, power / 6000), this.glare);
    const count = Math.min(14, 5 + power / 110);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 180 + Math.random() * power * 0.4;
      // Bits of jelly fly off in the colour of whoever got hit.
      this.sparks.add({
        look: 'drop', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 120, gravity: 1100,
        life: 0.5 + Math.random() * 0.3, size: 25, end: 9, color: looks[seat].color, follow: true,
      });
    }
    if (power < 380) return;
    this.pop({ x, y }, looks[by].color, 5, 330);
    if (this.outdone('hit', seat, round)) return;
    const words = weapon === 'body' ? 'body' : 'hit';
    if (words === 'body' || power > 550 && (mine || Math.random() < 0.35)) {
      this.mention(round, mine, this.callouts.pick(words), { x, y: y - 74 }, looks[by].color, 40, 0);
    }
  }

  private freeze({ seat, by, position: { x, y } }: Of<'freeze'>, round: Round): void {
    const mine = this.human(seat, by ?? seat);
    this.sparks.add({ look: 'ring', x, y, life: 0.26, size: 150, end: 50, color: COLD });
    this.pop({ x, y }, WHITE, 8, 260);
    this.shards({ x, y }, 5, 220);
    if (mine) this.cast.camera.shake(0.2);
    if (!this.outdone('freeze', seat, round)) this.mention(round, mine, 'FROZEN!', this.above(seat, round), COLD, 34, this.human(seat) ? 1 : 0);
  }

  private shatter({ seat, by, position }: Of<'smash'>, round: Round): void {
    this.shards(position, 16, 620);
    this.sparks.add({ look: 'ring', x: position.x, y: position.y, life: 0.3, size: 40, end: 170, color: WHITE });
    if (!this.outdone('smash', seat, round)) this.mention(round, this.human(seat, by), 'SMASH!', this.above(seat, round), COLD, 38, 0);
  }

  private shards({ x, y }: Vec2, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      this.sparks.add({
        look: 'shard', x: x + spread(16), y: y + spread(16), vx: spread(speed), vy: -Math.random() * speed, gravity: 1300,
        life: 0.45 + Math.random() * 0.25, size: 24, end: 8, color: i % 3 ? COLD : WHITE, angle: Math.random() * 6, spin: spread(14),
      });
    }
  }

  /** What a tile's pieces are made of. */
  private stuff(block: Block): readonly [Vinyl, Vinyl] {
    const { tough, load } = block;
    if (load !== undefined) return [WOOD, WOOD];
    if (isBamboo(block, this.cast.arena.garden)) return tough ? [THICK, THIN] : [THIN, THIN];
    return tough ? [TOUGH, TOUGH] : this.cast.arena.brittle;
  }

  /** Small chips straight off the top, and no ring: the tile is still there. */
  private crack(ids: readonly number[], round: Round): void {
    const each = Math.min(5, Math.max(2, Math.floor(20 / ids.length)));
    for (const id of ids) {
      const b = round.blocks.find(block => block.id === id);
      if (!b) continue;
      const [x, y] = [b.x + b.width / 2, b.y + 4];
      const { main, light } = this.stuff(b)[1];
      for (let i = 0; i < each; i++) {
        this.sparks.add({
          look: 'shard', x: x + spread(b.width / 2), y, vx: spread(170), vy: -120 - Math.random() * 190, gravity: 1300,
          life: 0.4 + Math.random() * 0.2, size: 19, end: 9, color: i % 2 ? light : main, angle: Math.random() * 6, spin: spread(14),
        });
      }
      this.sparks.add({ look: 'puff', x, y, vy: -40, life: 0.3, size: 14, end: 28, color: 0xfff3d2, alpha: 0.7 });
    }
  }

  /** A little dust trickles out below. The shaking itself is the floor's own. */
  private crumble(ids: readonly number[], round: Round): void {
    const every = Math.ceil(ids.length / 14);
    ids.forEach((id, i) => {
      this.crumbling.add(id);
      const b = i % every ? undefined : round.blocks.find(block => block.id === id);
      if (!b) return;
      this.sparks.add({
        look: 'puff', x: b.x + b.width / 2 + spread(8), y: b.y + b.height + 8, vx: spread(20), vy: 40, gravity: 260,
        life: 0.5, size: 11, end: 4, color: 0xffd9a0, alpha: 0.85,
      });
    });
  }

  private break({ blocks: ids, position: at, by }: Of<'break'>, round: Round): void {
    const each = Math.min(6, Math.max(2, Math.floor(26 / ids.length)));
    for (const id of ids) {
      const b = round.blocks.find(block => block.id === id);
      if (!b) continue;
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      const colors = this.stuff(b);
      const upright = this.cast.blocks.upright(id);
      if (upright !== undefined) this.cuttings.add(b, upright, x < at.x || x === at.x && id % 2 ? -1 : 1);
      if (upright !== undefined) {
        // A clean cut: two halves, a glint and a few leaves.
        this.crumbling.delete(id);
        this.sparks.add({ look: 'streak', x, y, life: 0.14, size: 26, end: 6, long: 3.4, color: WHITE, angle: 0.4 });
        for (let i = 0; i < Math.min(3, each); i++) {
          this.sparks.add({
            look: 'drop', x, y, vx: spread(230), vy: -90 - Math.random() * 220, gravity: 520, drag: 1.6,
            life: 0.7 + Math.random() * 0.3, size: 20, end: 12, color: i % 2 ? THIN.main : THICK.light, angle: Math.random() * 6, spin: spread(9),
          });
        }
        continue;
      }
      if (this.crumbling.delete(id) && by === undefined) {
        // Nobody hit it: it just drops, in a few big pieces.
        for (const side of [-1, 1]) {
          this.sparks.add({
            look: 'shard', x: x + side * b.width / 4, y, vx: side * 30 + spread(30), vy: 40, gravity: 1500,
            life: 0.75, size: 42, end: 26, color: colors[1].main, angle: Math.random() * 6, spin: side * 4,
          });
        }
        continue;
      }
      this.sparks.add({ look: 'ring', x, y, life: 0.2, size: Math.min(b.width, b.height), end: Math.max(b.width, b.height) * 1.5, color: WHITE });
      const away = Math.atan2(y - at.y, x - at.x);
      for (let i = 0; i < each; i++) {
        const a = away + spread(0.9);
        const speed = 160 + Math.random() * 380;
        this.sparks.add({
          look: 'shard', x: x + spread(b.width / 3), y: y + spread(b.height / 3), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 200,
          gravity: 1500, life: 0.5 + Math.random() * 0.3, size: 34, end: 14, color: colors[i % 2].main, angle: Math.random() * 6, spin: spread(16),
        });
      }
    }
  }

  private plunge(x: number, round: Round, power: number): void {
    const y = round.water ?? round.size.height;
    this.cast.water.splash(x, power);
    this.spray({ x, y }, 30 * power, 760 * power + 180, 60);
    // A tall column up the middle, inside the wider fan.
    for (let i = 0; i < 9 * power; i++) {
      this.sparks.add({
        look: 'drop', x: x + spread(10), y, vx: spread(50), vy: -500 - i * 75, gravity: 1300, life: 1, size: 42, end: 12, color: FOAM, follow: true,
      });
    }
    this.sparks.add({ look: 'ring', x, y, life: 0.5, size: 16, end: 66 * power, long: 3.2, color: WHITE });
  }

  private splash(event: Of<'splash'>, round: Round): void {
    const { seat, by, how, trick, position, position: { x } } = event;
    /** Out where they stood, and not in the water. */
    const high = how === 'cut' || how === 'burst' || how === 'crush';
    const { looks } = this.cast;
    const credited = by !== undefined && by !== seat;
    const loser = looks[seat];
    const winner = credited ? looks[by] : loser;
    const bounty = round.crown === seat && credited;
    if (how === 'cut') this.cut(event, round);
    else if (how === 'burst') this.burst(event);
    else if (how === 'crush') this.crush(event);
    else if (round.water !== undefined) this.plunge(x, round, 1.15);
    else this.confetti(position, 22, [loser.color, 0xffdf3d, 0xff5a26]);
    this.cast.camera.shake(0.7);
    const mine = this.human(seat, by ?? seat);
    this.warp.hit(mine ? 1200 : 700, 0.7);
    if (!high && round.water === undefined) {
      this.announce(round, mine, 'BOOM!', { x, y: position.y - 90 }, 0xff6b35);
      return;
    }
    const sea = round.water ?? round.size.height;
    const list: keyof typeof words = how === 'cut' ? trick ?? 'cut' : how;
    // A bounty changes the score, so it is news whoever takes it.
    this.announce(round, mine || bounty, bounty ? 'BOUNTY!' : this.callouts.pick(list), { x, y: high ? position.y - 80 * ART : sea - 130 * ART }, bounty ? 0xffdf3d : winner.color);
    if (bounty) this.confetti({ x, y: sea - 60 }, 18, [0xffdf3d, WHITE, winner.color]);
  }

  /** The nearest boomerang that cuts for this player. */
  private thrown(by: Seat | undefined, { x, y }: Vec2, round: Round): Shot | undefined {
    let best: Shot | undefined;
    let least = Infinity;
    for (const shot of round.shots) {
      if (shot.kind !== 'boomerang' || shot.resting || (shot.sentBy ?? shot.owner) !== by) continue;
      const away = Math.hypot(shot.position.x - x, shot.position.y - y);
      if (away < least) [least, best] = [away, shot];
    }
    return best;
  }

  /** Flat as a pancake, with jelly squirting out to both sides. */
  private crush({ seat, position: { x, y } }: Of<'splash'>): void {
    const { looks, gummies } = this.cast;
    const { color } = looks[seat];
    this.halves.flatten(seat, gummies[seat].art, { x, y });
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      this.sparks.add({
        look: 'drop', x: x + side * BODY_RADIUS, y: y + 8, vx: side * (180 + Math.random() * 460), vy: -40 - Math.random() * 240, gravity: 1100,
        life: 0.45 + Math.random() * 0.3, size: 26, end: 9, color: i % 3 ? color : mix(color, WHITE, 0.5), follow: true,
      });
    }
  }

  /** One clean slice along the way it flew. The freeze holds it for a moment, then the halves hop apart. */
  private cut({ seat, by, trick, position: { x, y } }: Of<'splash'>, round: Round): void {
    const { looks, gummies } = this.cast;
    const { color } = looks[seat];
    const slashed = trick === 'slash' && by !== undefined ? round.players[by].aim : undefined;
    const { x: vx, y: vy } = slashed ?? this.thrown(by, { x, y }, round)?.velocity ?? { x: 1, y: -0.3 };
    this.halves.slash({ x, y: y - 6 }, Math.atan2(vy, vx), looks[by ?? seat].color, this.glare);
    this.halves.add(seat, looks[seat], gummies[seat].art, { x, y }, vx < 0 ? -1 : 1);
    this.jelly({ x, y }, color, 16);
  }

  /** Popped like a balloon, by anything that isn't a blade. */
  private burst({ seat, by, position }: Of<'splash'>): void {
    const { looks } = this.cast;
    this.blasts.add('impact', position, 110, looks[by ?? seat].color, 0.24, this.glare);
    this.jelly(position, looks[seat].color, 30);
  }

  private jelly({ x, y }: Vec2, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 420;
      this.sparks.add({
        look: 'drop', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 160, gravity: 1200,
        life: 0.5 + Math.random() * 0.35, size: 27, end: 9, color: i % 3 ? color : mix(color, WHITE, 0.5), follow: true,
      });
    }
  }

  private caught({ seat, by, position }: Of<'caught'>, round: Round): void {
    const { looks, gummies } = this.cast;
    const mine = this.human(seat, by);
    gummies[seat].jolt();
    this.blasts.add('impact', position, 95, looks[by].color, 0.22, this.glare);
    this.confetti(position, 14, [looks[seat].color, looks[by].color, WHITE]);
    this.cast.camera.shake(mine ? 0.5 : 0.25);
    this.warp.hit(1000, mine ? 0.8 : 0.35);
    this.announce(round, mine, this.callouts.pick('caught'), { x: position.x, y: position.y - 60 * ART }, looks[by].color);
  }

  private goal({ team, own }: Of<'point'>, round: Round): void {
    this.say(round, 2, own === undefined ? 'GOAL!' : 'OWN GOAL!', this.middle(0.36), TEAMS[team], 110, NEWS);
    this.cast.camera.shake(0.35);
  }

  /** The football bursts into its own colours. A soft one only coughs. */
  private bang({ team, position, force, thrown }: Of<'bang'>, round: Round): void {
    const { x, y } = position;
    const color = TEAMS[team];
    const { reach } = FOOTBALL.bang;
    const { colors } = this.cast.ball;
    this.blasts.add('blast', position, reach[0] + (reach[1] - reach[0]) * force, color, 0.35 + 0.2 * force, this.glare);
    this.cast.goals.bulge(position, force);
    this.cast.camera.shake(0.3 + 0.7 * force);
    if (force > 0.5) this.warp.hit(1200 * force, 0.8);
    this.dust(position, 6 + 8 * force, 160 + 260 * force);
    this.confetti(position, 14 + Math.round(40 * force), [color, WHITE, color, 0xffe23d]);
    // Out of the net, back over the pitch.
    const out = x < middleOf(round) ? 1 : -1;
    for (let i = 0; i < 8 + 16 * force; i++) {
      this.sparks.add({
        look: 'shard', x: x + spread(20), y: y + spread(20), vx: out * (Math.random() * (260 + 900 * force) - 80), vy: -160 - Math.random() * (300 + 560 * force),
        gravity: 900, drag: 0.6, life: 1 + Math.random() * 0.6, size: 30 + Math.random() * 22, color: i % 4 ? colors[(i * 5 >> 2) % colors.length] : color, angle: Math.random() * 6, spin: spread(11),
      });
    }
    for (const { seat, power } of thrown) {
      this.sender[seat] = color;
      this.cast.gummies[seat].hit(power, this.cast.impacts.changes[seat]);
    }
  }

  private tag({ seat, by, position: { x, y } }: Of<'tag'>, round: Round): void {
    const mine = this.human(seat);
    if (by !== undefined) {
      const { gummies, looks } = this.cast;
      const from = gummies[by].view.position;
      const to = gummies[seat].view.position;
      gummies[seat].catchBomb({ x: (from.x - to.x) / BODY, y: (from.y - to.y) / BODY });
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        this.trails.add({
          look: 'dot', x: from.x + (to.x - from.x) * t, y: from.y - 60 * BODY + (to.y - from.y) * t - Math.sin(t * Math.PI) * 55 * BODY,
          life: 0.25 + 0.3 * t, size: 22, end: 5, color: i % 2 ? 0xff5a26 : 0xffdf3d, alpha: 0.9,
        });
      }
      if (this.human(by)) {
        this.pop(from, looks[by].color, 12, 380);
        if (!mine) {
          this.announce(round, true, 'PASSED!', { x: from.x, y: from.y - 70 * ART }, 0x5dff8f);
          this.cast.camera.shake(0.4);
        }
      }
    }
    this.sparks.add({ look: 'ring', x, y, life: mine ? 0.4 : 0.25, size: 30, end: mine ? 240 : 120, color: mine ? 0xff3b30 : 0xffdf3d });
    if (mine) {
      this.sparks.add({ look: 'ring', x, y, life: 0.32, size: 20, end: 170, color: 0xffdf3d });
      this.pop({ x, y }, 0xff3b30, 14, 440);
      this.cast.camera.shake(0.55);
      this.warp.hit(950, 0.75);
      this.announce(round, true, 'YOU’RE IT!', { x, y: y - 70 * ART }, 0xff3b30);
    } else {
      this.pop({ x, y }, 0xff5a26, 7, 300);
      if (by === undefined || !this.human(by)) this.announce(round, false, 'TAGGED!', { x, y: y - 55 * ART }, this.cast.looks[seat].color);
    }
  }

  private touch({ seat, position: { x, y }, power, smash }: Of<'touch'>, round: Round): void {
    this.cast.ball.hit(power);
    this.cast.gummies[seat].recoil(4);
    const color = TEAMS[seat < 2 ? 0 : 1];
    this.sparks.add({ look: 'ring', x, y, life: 0.22, size: 30, end: smash ? 150 : 80, color: WHITE });
    this.ballTrail = smash ? color : undefined;
    if (!smash) return;
    this.pop({ x, y }, color, 9, 420);
    this.cast.camera.shake(0.45);
    this.warp.hit(power, 0.7);
    this.mention(round, this.human(seat), this.callouts.pick('smash'), { x, y: y - 50 * ART }, color, 36);
  }
}
