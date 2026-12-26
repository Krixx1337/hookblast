import { add, scale, type Vec2 } from '@hookblast/physics';
import { Container, Sprite, type Texture } from 'pixi.js';
import { isGone } from '../sim/queries';
import type { Frost, PhysicsArea, Player, Round, Shot } from '../sim/types';
import type { Aims, Crosshair } from '.';
import { Veil } from './veil';
import { aimedNow, AimGuide } from './aim';
import { AreaView } from './areas';
import { arenaLook } from './arenas';
import { lookIn, type ArenaLook } from './arenas/look';
import { vignette } from './arenas/scenery';
import { BallView } from './ball';
import { Blocks } from './blocks';
import { AwayView } from './camera/away';
import { pastOf } from './camera/past';
import { cameraFor, crowdOf, isDone, shotFor, soloOf, type CameraPlan } from './camera/plans';
import { Rig } from './camera/rig';
import { ASTRAY, clamp } from './camera/shots';
import { REACH, type View } from './camera/view';
import { Effects } from './effects';
import { Feelings } from './feelings';
import { Floaty } from './floaty';
import { ART } from './frame';
import { Goals } from './goals';
import { Grid } from './grid';
import { Gummy } from './gummy';
import { FrostView } from './ice';
import { Hazards, Roster } from './hazards';
import { History } from './history';
import { Impacts } from './impacts';
import { Lasers } from './lasers';
import { motionFor, type MotionChanges, type MotionPlan } from './motion';
import { BallMarker, Marker } from './markers';
import { PaintView } from './paint';
import { paletteOf, Ribbon } from './ribbons';
import { Rope } from './ropes';
import { shotView } from './shots';
import { Slashes } from './slash';
import { DangerZones } from './timber';
import { clamp01, SEAT_LOOKS, TEAMS, WHITE, type SeatLook } from './style';
import type { Speck } from './textures';
import { Water } from './water';
import { Windup } from './windup';
import { teardown } from './teardown';

interface Actor { look: SeatLook; gummy: Gummy; ribbon: Ribbon; rope: Rope; marker: Marker; aim: AimGuide; feelings: Feelings; at: Vec2; hook: Vec2; aside: number }

function layer(views: Container[]): Container {
  const group = new Container();
  group.addChild(...views);
  return group;
}

/** How much a backdrop drifts by while the view moves, and the most it ever does, in world pixels. */
const DRIFT = 0.2;
const SWAY = { x: 400, y: 200 };

/** Everything on screen for one round. A new round gets a new stage. */
export class Stage {
  readonly view = new Container();
  readonly effects: Effects;
  private readonly camera: Rig;
  private readonly away = new AwayView();
  private readonly look: ArenaLook;
  private readonly shade = new Sprite(vignette());
  private readonly scenery;
  private readonly landmarks;
  private readonly blocks;
  private readonly paint;
  readonly sea;
  private readonly areas = new Roster((_: PhysicsArea) => new AreaView());
  private readonly frost = new Roster((zone: Frost) => new FrostView(zone));
  private readonly hazards = new Hazards();
  private readonly ball;
  private readonly ballMarker: BallMarker;
  private readonly goals;
  private readonly shots;
  private readonly actors: Actor[];
  private readonly history = new History();
  private readonly impacts: Impacts;
  private readonly lasers;
  private readonly windup: Windup;
  private readonly slashes: Slashes;
  private readonly danger: DangerZones;
  private readonly floaty = new Floaty();
  private readonly grid = new Grid();
  private fading = false;
  private readonly veil: Veil;
  private readonly spot = { x: 0, y: 0 };
  private time = 0;
  private sinceConfetti = 0;
  private sinceMote = 0;
  private rising = false;

  constructor(
    round: Round, seats: readonly SeatLook[], textures: Record<Speck, Texture>,
    private readonly options: { shake: number; flashes: boolean; followCamera?: boolean; zoom?: number; camera?: Partial<CameraPlan>; motion?: MotionChanges; grid?: boolean },
    private readonly screen: View,
  ) {
    const looks = round.players.map((_, seat) => seats[seat] ?? SEAT_LOOKS[seat]);
    this.look = lookIn(round, arenaLook(round.setup.arena));
    this.scenery = this.look.scenery();
    this.landmarks = this.look.landmarks?.(round);
    this.blocks = new Blocks(round, this.look);
    this.danger = new DangerZones(this.look);
    this.paint = new PaintView(round, looks);
    this.sea = new Water(this.look.water, round.size, pastOf(round.size, cameraFor(round, this.look.camera, options.camera).zoom[0]));
    this.goals = new Goals(round);
    this.ball = new BallView(round.setup.event);
    this.ballMarker = new BallMarker(round.setup.event);
    const colors = looks.map(({ color }) => color);
    this.shots = new Roster((shot: Shot) => shotView(shot, colors));
    const teams = round.rules.teams;
    const palette = paletteOf([...colors, ...TEAMS]);
    this.actors = looks.map((look, seat) => ({
      look, gummy: new Gummy(look, teams ? (seat < 2 ? 0 : 1) : undefined),
      ribbon: new Ribbon(look.color, palette), rope: new Rope(look), marker: new Marker(look), aim: new AimGuide(look), feelings: new Feelings(seat), at: { x: 0, y: 0 }, hook: { x: 0, y: 0 }, aside: 0,
    }));
    this.camera = new Rig(screen);
    this.impacts = new Impacts(round);
    this.effects = new Effects(textures, {
      looks, gummies: this.actors.map(a => a.gummy), blocks: this.blocks, ball: this.ball, goals: this.goals, water: this.sea, arena: this.look, screen, camera: this.camera, impacts: this.impacts,
    }, options);

    this.lasers = new Lasers(looks);
    this.windup = new Windup(looks);
    this.slashes = new Slashes(looks);
    this.veil = new Veil(round);

    // Humans go on top of bots, and the first human on top of everyone.
    const order = [...this.actors].reverse().sort((a, b) => Number(!!a.look.tag) - Number(!!b.look.tag));
    this.view.addChild(
      this.scenery.view, this.shade, ...(this.landmarks ? [this.landmarks.view] : []), this.floaty.view, this.sea.behind, this.veil.view, this.areas.view, this.frost.view, this.blocks.view, ...(round.setup.event === 'football' ? [this.goals.view] : []), this.paint.view, this.danger.view, this.hazards.behind, this.ball.target, this.ball.shadow, this.hazards.front,
      // Blasts go behind the players: whoever got hit, and the face they pull, is the point.
      this.effects.blasts.view, this.effects.cuttings.view, layer(order.map(a => a.ribbon.view)), this.effects.trails.view, this.lasers.strings, this.windup.view, layer(order.map(a => a.rope.line)), layer(order.map(a => a.gummy.view)), layer(order.map(a => a.rope.hand)),
      this.lasers.view, this.slashes.view, this.shots.view, this.effects.halves.view, this.ball.view, this.sea.front, this.effects.sparks.view,
      layer(order.map(a => a.marker.view)), this.ballMarker.view, layer(order.map(a => a.aim.view)), this.effects.callouts.view, this.grid.view,
    );
    this.history.start(round);
    // Already in place, for whatever happens before the first picture.
    this.place(round, 1, 0);
    this.shoot(round, 1, 0);
  }

  /** By seat: name tags, and the arrows for whoever is out of view. */
  get markers(): readonly Marker[] { return this.actors.map(({ marker }) => marker); }

  observe(round: Round): void {
    this.history.observe(round);
    this.impacts.observe(round);
    for (const event of round.events) {
      for (const { feelings } of this.actors) feelings.react(event);
      if (event.type === 'tide') this.rising = true;
      if (event.type === 'spell') this.fading = event.phase === 'fading';
      if (event.type === 'slash') this.slashes.start(event.seat, event.aim);
      this.effects.react(event, round);
    }
    for (const player of round.players) this.actors[player.seat].feelings.advance(player, round.tick);
    this.effects.trail(round);
    const motion = motionFor(this.options.motion);
    this.effects.splat(round, motion);
    for (const player of round.players) this.trail(player, motion);
    if (round.setup.event === 'volley') this.ball.observe(round);
    this.lasers.observe(round);
    this.veil.observe(round);
  }

  draw(simulated: Round, alpha: number, dt: number, aim?: Aims): void {
    const { effects, history, actors, screen } = this;
    const { warp, sparks } = effects;
    const world = dt * warp.scale;
    this.time += world;

    this.sea.update(simulated.water, world, this.rising);
    this.place(simulated, alpha, world);
    warp.advance(dt);
    this.shoot(simulated, alpha, dt);
    // The mouse points through where the view is now.
    const aims = aim?.();
    const round = aimedNow(simulated, aims);
    this.backdrop(round);
    this.landmarks?.update?.(this.time, screen.sight, screen.focus);
    this.areas.update(round.areas, (view, area) => view.update(area, this.time));
    this.frost.update(round.frost, (view, zone) => view.update(zone, this.time, round.frost, round.size));
    this.blocks.update(round, history, alpha, world);
    this.paint.update(round, world);
    this.hazards.update(round, history, alpha, this.time, world, sparks);
    const motion = motionFor(this.options.motion);
    for (const player of round.players) this.act(player, round, alpha, dt, world, motion, aims?.[player.seat]);
    this.veil.update(round, seat => actors[seat].at, this.time, world);
    this.lasers.draw(round, seat => actors[seat].at, alpha, this.time);
    const at = (seat: number) => actors[seat].at;
    this.windup.draw(round, at, this.time);
    this.slashes.draw(round, at, alpha);
    this.danger.update(round, this.time, world, sparks);
    this.shots.update(round.shots, (view, shot) => {
      history.at('s' + shot.id, shot.position, alpha, this.spot);
      view.view.position.set(this.spot.x, this.spot.y);
      view.update(shot, this.time);
    });
    if (round.ball) history.at('ball', round.ball.position, alpha, this.spot);
    this.ball.update(round.ball, round, this.spot, this.time, world, motion);
    this.ballMarker.update(round, this.spot, this.time, screen);
    this.goals.advance(world);
    this.grid.update(round, !!this.options.grid);
    this.ambience(round, world);
    effects.advance(dt, world, round);
    const pad = 60 / screen.zoom;
    const { left, top, right, bottom } = screen.sight;
    const around = { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad };
    this.shade.position.set(around.left, around.top);
    this.shade.setSize(around.right - around.left, around.bottom - around.top);
    this.floaty.update(round, this.fading, around, this.time, world, sparks);
  }

  /** Everyone's position first: the view goes along with them, and a hook may end on somebody drawn later. */
  private place(round: Round, alpha: number, world: number): void {
    for (const player of round.players) {
      const { at } = this.actors[player.seat];
      this.history.at('p' + player.seat, player.position, alpha, at);
      if (isGone(player) && round.water !== undefined) at.y = round.water - this.sea.heightAt(at.x);
    }
    this.spread(round, world);
  }

  /** Moves the view. */
  private shoot(round: Round, alpha: number, dt: number): void {
    const { actors, camera, effects, options, screen, screen: { focus, offset }, view } = this;
    const { players, size } = round;
    const { pane } = screen;
    const plan = cameraFor(round, this.look.camera, options.camera);
    const solo = options.followCamera ? soloOf(round) : undefined;
    const crowd = crowdOf(round);
    camera.advance(dt, shotFor(plan, !!solo, size, pane), {
      size, pane, plan, close: options.zoom ?? 1, you: solo && (this.away.aim(round, solo.seat, seat => actors[seat].at, alpha) ?? actors[solo.seat].at),
      crowd: players.map(player => (crowd.includes(player) ? actors[player.seat].at : undefined)),
      ball: plan.ball && round.ball ? this.history.at('ball', round.ball.position, alpha, { x: 0, y: 0 }) : undefined,
      loose: plan.sides ? players.filter(player => !player.out && !isDone(round, player)).map(({ seat }) => actors[seat].at) : [],
    }, effects.warp.drama, options.shake);
    view.pivot.set(focus.x, focus.y);
    view.position.set(offset.x, offset.y);
    view.scale.set(screen.zoom);
  }

  destroy(): void {
    // These hold drawings or textures that the tree itself doesn't own.
    for (const { gummy, marker, rope, aim } of this.actors) {
      gummy.destroy();
      marker.destroy();
      rope.destroy();
      aim.destroy();
    }
    this.paint.destroy();
    this.sea.destroy();
    this.hazards.destroy();
    teardown(this.view);
  }

  /**
   * The backdrop is as big as one screen, and stays that big when the view moves out. It drifts by slowly as the view
   * crosses the map, on a large one slower still, so that it never runs out.
   */
  private backdrop(round: Round): void {
    const { scenery, screen: { focus, sight: { left, top, right }, zoom } } = this;
    const grown = Math.max(1, 1 / zoom);
    const drift = (at: number, end: number, most: number) => clamp((at - end / 2) * Math.min(DRIFT, most / (end / 2 + ASTRAY)), -most, most) * grown;
    const { width, height } = round.size;
    const [atX, atY] = [focus.x - drift(focus.x, width, SWAY.x) - REACH.width / 2 * grown, focus.y - drift(focus.y, height, SWAY.y) - REACH.height / 2 * grown];
    const size = ART * grown;
    scenery.view.position.set(atX, atY);
    scenery.view.scale.set(size);
    const dry = round.players.filter(({ out }) => !out);
    const { x, y } = dry.length ? scale(dry.reduce((sum, { position }) => add(sum, position), { x: 0, y: 0 }), 1 / dry.length) : focus;
    scenery.update?.(this.time, { left: (left - atX) / size, top: (top - atY) / size, right: (right - atX) / size }, { x: (x - atX) / size, y: (y - atY) / size });
  }

  /** Gummies on top of each other are drawn a little apart, so both faces show. */
  private spread(round: Round, dt: number): void {
    const { actors } = this;
    for (const { seat, out, position } of round.players) {
      let want = 0;
      for (const other of round.players) {
        if (other.seat === seat || !!other.out !== !!out) continue;
        const [dx, dy] = [position.x - other.position.x, Math.abs(position.y - other.position.y)];
        // Ducks and team mates pass through each other, everyone else already keeps some distance.
        const room = out ? 64 : 42;
        if (Math.abs(dx) > room || dy > 34) continue;
        const side = Math.abs(dx) > 1 ? Math.sign(dx) : seat < other.seat ? -1 : 1;
        want += side * (room - Math.abs(dx)) / 2 * (1 - dy / 34);
      }
      const actor = actors[seat];
      const most = out ? 32 : 12;
      actor.aside += (Math.max(-most, Math.min(most, want)) - actor.aside) * (1 - Math.exp(-12 * dt));
      actor.at.x += actor.aside;
    }
  }

  /** Nobody trails on a duck, in a bubble or in pieces. */
  private trail({ seat, position, velocity, out, caught }: Player, motion: MotionPlan): void {
    const { ribbon, aside, feelings: { launched, flung } } = this.actors[seat];
    const here = !out && !caught && !this.effects.halves.has(seat);
    ribbon.observe(position, aside, here ? { speed: Math.hypot(velocity.x, velocity.y), launched, flung, sender: this.effects.sender[seat] } : undefined, motion);
  }

  private act(player: Player, round: Round, alpha: number, dt: number, world: number, motion: MotionPlan, crosshair?: Crosshair): void {
    const { gummy, ribbon, rope, marker, aim, feelings, at, hook } = this.actors[player.seat];
    if (player.holding !== undefined) {
      const held = this.actors[player.holding].at;
      hook.x = held.x;
      hook.y = held.y;
    } else this.history.at('h' + player.seat, player.hook.position, alpha, hook);
    gummy.update(player, round, feelings, at, world, this.effects.warp.frozen, motion);
    // Everyone plops in one after another at the start of a round.
    const enter = clamp01((round.tick - player.seat * 7) / 16) - 1;
    gummy.view.scale.set(round.tick > 60 ? 1 : Math.max(0.001, 1 + 2.7 * enter ** 3 + 1.7 * enter ** 2));
    if (player.caught) gummy.view.scale.set(0.68);
    // Popped and not back yet, or still in pieces. Whoever is back in is always there to see.
    const gone = player.out?.back !== undefined;
    gummy.view.visible = marker.view.visible = !gone && !(player.out && this.effects.halves.has(player.seat));
    ribbon.draw(at, alpha, motion);
    rope.update(player, at, hook, this.time);
    marker.update(player, round, at, dt, this.screen);
    aim.update(player, round, at, this.screen.sight, crosshair);
    if (gone) aim.view.visible = false;
  }

  private ambience(round: Round, world: number): void {
    const { effects, look, actors } = this;
    this.sinceConfetti += world;
    if (round.over && round.setup.event !== 'playground' && this.sinceConfetti > 0.12) {
      this.sinceConfetti = 0;
      for (const seat of round.winners) {
        const { at, look: { color } } = actors[seat];
        effects.confetti({ x: at.x, y: at.y - 20 }, 3, [color, WHITE, 0xffe23d]);
      }
    }
    this.sinceMote += world;
    if (look.motes && this.sinceMote > 0.3) {
      this.sinceMote = 0;
      const { left, top, right, bottom } = this.screen.sight;
      effects.sparks.add({
        look: 'dot', x: left + Math.random() * (right - left), y: top + (bottom - top) * (0.28 + Math.random() * 0.6), vx: Math.random() * 30 - 15, vy: -look.motes.rise * ART,
        life: 3.5, size: 3 * ART, end: 7 * ART, color: look.motes.color, alpha: 0.7,
      });
    }
  }
}
