import { add, scale, type Vec2 } from '@hookblast/physics';
import { Container, Sprite, type Texture } from 'pixi.js';
import { isTeamEvent } from '../sim/rules';
import { HEIGHT, WIDTH, type Frost, type PhysicsArea, type Player, type Round, type Shot } from '../sim/types';
import type { Crosshair } from '.';
import { Veil } from './veil';
import { aimedNow, AimGuide } from './aim';
import { AreaView } from './areas';
import { arenaLook } from './arenas';
import { vignette } from './arenas/scenery';
import { BallView } from './ball';
import { Blocks } from './blocks';
import { Effects } from './effects';
import { Feelings } from './feelings';
import { Floaty } from './floaty';
import { isBig, ZOOM, type Frame } from './frame';
import { Goals } from './goals';
import { Grid } from './grid';
import { Gummy } from './gummy';
import { FrostView } from './ice';
import { Hazards, Roster } from './hazards';
import { History } from './history';
import { Lasers } from './lasers';
import { Marker } from './markers';
import { PaintView } from './paint';
import { Rope } from './ropes';
import { shotView } from './shots';
import { Slashes, Tracks } from './slash';
import { DangerZones } from './timber';
import { clamp01, SEAT_LOOKS, WHITE, type SeatLook } from './style';
import type { Speck } from './textures';
import { Water } from './water';
import { Windup } from './windup';
import { teardown } from './teardown';

interface Actor { look: SeatLook; gummy: Gummy; rope: Rope; marker: Marker; aim: AimGuide; feelings: Feelings; at: Vec2; hook: Vec2; aside: number }

function layer(views: Container[]): Container {
  const group = new Container();
  group.addChild(...views);
  return group;
}

/** How much a backdrop moves along with a big map. */
const DRIFT = 0.15;

/** Everything on screen for one round. A new round gets a new stage. */
export class Stage {
  readonly view = new Container();
  readonly effects: Effects;
  private readonly look;
  private readonly shade = new Sprite(vignette());
  private readonly scenery;
  private readonly landmarks;
  private readonly blocks;
  private readonly paint;
  private readonly water;
  private readonly areas = new Roster((_: PhysicsArea) => new AreaView());
  private readonly frost = new Roster((zone: Frost) => new FrostView(zone));
  private readonly hazards = new Hazards();
  private readonly ball = new BallView();
  private readonly goals = new Goals();
  private readonly shots;
  private readonly actors: Actor[];
  private readonly history = new History();
  private readonly lasers;
  private readonly windup: Windup;
  private readonly slashes: Slashes;
  private readonly tracks: Tracks;
  private readonly danger = new DangerZones();
  private readonly floaty = new Floaty();
  private readonly grid = new Grid();
  private fading = false;
  private readonly veil: Veil;
  private readonly spot = { x: 0, y: 0 };
  private time = 0;
  private sinceConfetti = 0;
  private sinceMote = 0;
  private rising = false;
  private readonly big: boolean;
  /** What the camera shows. The window itself on a map of one screen. */
  private readonly shown: Frame;

  constructor(
    round: Round, seats: readonly SeatLook[], textures: Record<Speck, Texture>,
    private readonly options: { shake: number; flashes: boolean; followCamera?: boolean; zoom?: number; grid?: boolean },
    private readonly frame: Frame,
  ) {
    const looks = round.players.map((_, seat) => seats[seat] ?? SEAT_LOOKS[seat]);
    this.look = arenaLook(round.setup.arena);
    this.big = isBig(round.size);
    this.scenery = this.look.scenery();
    this.landmarks = this.big ? this.look.landmarks?.(round) : undefined;
    this.blocks = new Blocks(round, this.look);
    this.paint = new PaintView(round, looks);
    this.water = new Water(this.look.water, round.size);
    this.shown = this.big ? { ...frame } : frame;
    const colors = looks.map(({ color }) => color);
    this.shots = new Roster((shot: Shot) => shotView(shot, colors));
    const teams = isTeamEvent(round.setup.event);
    this.actors = looks.map((look, seat) => ({
      look, gummy: new Gummy(look, teams ? (seat < 2 ? 0 : 1) : undefined),
      rope: new Rope(look), marker: new Marker(look), aim: new AimGuide(look), feelings: new Feelings(seat), at: { x: 0, y: 0 }, hook: { x: 0, y: 0 }, aside: 0,
    }));
    this.effects = new Effects(textures, {
      looks, gummies: this.actors.map(a => a.gummy), blocks: this.blocks, ball: this.ball, goals: this.goals, water: this.water, arena: this.look, frame, sight: this.shown,
    }, options);

    this.lasers = new Lasers(looks);
    this.windup = new Windup(looks);
    this.slashes = new Slashes(looks);
    this.tracks = new Tracks(looks);
    this.veil = new Veil(round);

    // Humans go on top of bots, and the first human on top of everyone.
    const order = [...this.actors].reverse().sort((a, b) => Number(!!a.look.tag) - Number(!!b.look.tag));
    this.view.addChild(
      this.scenery.view, this.shade, ...(this.landmarks ? [this.landmarks.view] : []), this.floaty.view, this.water.behind, this.veil.view, this.areas.view, this.frost.view, this.blocks.view, ...(round.setup.event === 'football' ? [this.goals.view] : []), this.paint.view, this.danger.view, this.hazards.behind, this.ball.target, this.ball.shadow, this.hazards.front,
      // Blasts go behind the players: whoever got hit, and the face they pull, is the point.
      this.effects.blasts.view, this.effects.cuttings.view, this.effects.trails.view, this.lasers.strings, this.tracks.view, this.windup.view, layer(order.map(a => a.rope.line)), layer(order.map(a => a.gummy.view)), layer(order.map(a => a.rope.hand)),
      this.lasers.view, this.slashes.view, this.shots.view, this.effects.halves.view, this.ball.view, this.water.front, this.effects.sparks.view,
      layer(order.map(a => a.marker.view)), layer(order.map(a => a.aim.view)), this.effects.callouts.view, this.grid.view,
    );
    this.history.start(round);
  }

  observe(round: Round): void {
    this.history.observe(round);
    for (const event of round.events) {
      for (const { feelings } of this.actors) feelings.react(event);
      if (event.type === 'tide') this.rising = true;
      if (event.type === 'spell') this.fading = event.phase === 'fading';
      if (event.type === 'slash') this.slashes.start(event.seat, event.aim);
      this.effects.react(event, round);
    }
    for (const player of round.players) this.actors[player.seat].feelings.advance(player, round.tick);
    this.effects.trail(round);
    if (round.setup.event === 'volley') this.ball.observe(round);
    this.lasers.observe(round);
    this.veil.observe(round);
  }

  draw(simulated: Round, alpha: number, dt: number, aims?: readonly (Crosshair | undefined)[]): void {
    const round = aimedNow(simulated, aims);
    const { effects, history, actors } = this;
    const { warp, camera, sparks } = effects;
    const world = dt * warp.scale;
    this.time += world;

    this.backdrop(round);
    this.landmarks?.update?.(this.time, this.shown, camera.focus);
    this.water.update(round.water, world, this.rising);
    this.areas.update(round.areas, (view, area) => view.update(area, this.time));
    this.frost.update(round.frost, (view, zone) => view.update(zone, this.time));
    this.blocks.update(round, history, alpha, world);
    this.paint.update(round, world);
    this.hazards.update(round, history, alpha, this.time, world, sparks);
    // Everyone's position first, since a hook may end on somebody drawn later.
    for (const player of round.players) {
      const { at } = actors[player.seat];
      history.at('p' + player.seat, player.position, alpha, at);
      if (player.out && round.water !== undefined) at.y = round.water - this.water.heightAt(at.x);
    }
    this.spread(round, world);
    for (const player of round.players) this.act(player, round, alpha, dt, world, aims?.[player.seat]);
    this.veil.update(round, seat => actors[seat].at, this.time, world);
    this.lasers.draw(round, seat => actors[seat].at, alpha, this.time);
    const at = (seat: number) => actors[seat].at;
    this.windup.draw(round, at, this.time);
    this.slashes.draw(round, at, alpha);
    this.tracks.draw(round, at, this.time);
    this.danger.update(round, this.time, world, sparks);
    this.shots.update(round.shots, (view, shot) => {
      history.at('s' + shot.id, shot.position, alpha, this.spot);
      view.view.position.set(this.spot.x, this.spot.y);
      view.update(shot, this.time);
    });
    if (round.ball) history.at('ball', round.ball.position, alpha, this.spot);
    this.ball.update(round.ball, round, this.spot, this.time, world);
    this.goals.advance(world);
    this.grid.update(round, !!this.options.grid);
    this.ambience(round, world);
    const humans = round.players.filter(({ driver }) => driver.kind === 'human');
    const solo = this.options.followCamera && humans.length === 1 && !humans[0].out ? this.actors[humans[0].seat].at : undefined;
    // Last One Dry has open sides, and whoever is out there should see their way back.
    const loose = round.setup.event === 'dry' ? round.players.filter(({ out }) => !out).map(({ seat }) => this.actors[seat].at) : [];
    effects.advance(dt, world, round, solo, loose, this.big ? this.crowd(round) : undefined);
    if (this.big) Object.assign(this.shown, this.sight());

    this.view.pivot.set(camera.focus.x, camera.focus.y);
    this.view.position.set(WIDTH / 2 + camera.offset.x, HEIGHT / 2 + camera.offset.y);
    this.view.scale.set(camera.zoom);
    // Keep the distant sky and vignette seamless when follow camera zooms out and centers on the player.
    this.scenery.view.position.set((camera.focus.x - WIDTH / 2) * 0.8, (camera.focus.y - HEIGHT / 2) * 0.8);
    if (this.big) this.settle(round);
    const pad = 60 / camera.zoom;
    const spanX = (this.frame.right - this.frame.left) / camera.zoom + pad * 2;
    const spanY = (this.frame.bottom - this.frame.top) / camera.zoom + pad * 2;
    this.shade.position.set(camera.focus.x - spanX / 2, camera.focus.y - spanY / 2);
    this.shade.setSize(spanX, spanY);
    const { left, top, right, bottom, scale: sharp } = this.sight();
    this.floaty.update(round, this.fading, { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad, scale: sharp }, this.time, world, sparks);
  }

  /** The people, bots only when there is nobody else. A dummy never counts: it gets knocked far away. */
  private crowd({ players }: Round): (Vec2 | undefined)[] {
    const kind = players.some(({ driver }) => driver.kind === 'human') ? 'human' : 'bot';
    const those = players.map(player => player.driver.kind === kind);
    const playing = players.some(({ out, seat }) => those[seat] && !out);
    return players.map(({ seat, out }) => (those[seat] && !(playing && out) ? this.actors[seat].at : undefined));
  }

  /** A backdrop is as big as one screen, so on a big map it drifts by slowly, and stays that big when the camera moves out. */
  private settle({ size }: Round): void {
    const { focus, zoom } = this.effects.camera;
    const grown = Math.max(1, 1 / zoom);
    const middle = { x: focus.x - (focus.x - size.width / 2) * DRIFT * grown, y: focus.y - (focus.y - size.height / 2) * DRIFT * grown };
    this.scenery.view.scale.set(ZOOM * grown);
    this.scenery.view.position.set(middle.x - WIDTH / 2 * grown, middle.y - HEIGHT / 2 * grown);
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
    this.water.destroy();
    this.hazards.destroy();
    teardown(this.view);
  }

  private backdrop(round: Round): void {
    const { left, top, right, bottom } = this.frame;
    // Shakes and pushes move the picture a little, never past this.
    this.shade.position.set(left - 30, top - 30);
    this.shade.setSize(right - left + 60, bottom - top + 60);
    const dry = round.players.filter(({ out }) => !out);
    const { x, y } = dry.length ? scale(dry.reduce((sum, { position }) => add(sum, position), { x: 0, y: 0 }), 1 / dry.length) : { x: WIDTH / 2, y: HEIGHT / 2 };
    this.scenery.update?.(this.time, { left: left / ZOOM, top: top / ZOOM, right: right / ZOOM }, { x: x / ZOOM, y: y / ZOOM });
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

  private act(player: Player, round: Round, alpha: number, dt: number, world: number, crosshair?: Crosshair): void {
    const { gummy, rope, marker, aim, feelings, at, hook } = this.actors[player.seat];
    if (player.holding !== undefined) {
      const held = this.actors[player.holding].at;
      hook.x = held.x;
      hook.y = held.y;
    } else this.history.at('h' + player.seat, player.hook.position, alpha, hook);
    gummy.update(player, round, feelings, at, world, this.effects.warp.frozen);
    // Everyone plops in one after another at the start of a round.
    const enter = clamp01((round.tick - player.seat * 7) / 16) - 1;
    gummy.view.scale.set(round.tick > 60 ? 1 : Math.max(0.001, 1 + 2.7 * enter ** 3 + 1.7 * enter ** 2));
    if (player.caught) gummy.view.scale.set(0.68);
    gummy.view.visible = marker.view.visible = !this.effects.halves.has(player.seat);
    rope.update(player, at, hook, this.time);
    marker.update(player, round, at, dt, this.sight());
    aim.update(player, round, at, this.sight(), crosshair);
  }

  /** The part of the world on screen, as the camera last stood. */
  private sight(): Frame {
    const { frame: { left, top, right, bottom, scale }, effects: { camera: { focus, zoom } } } = this;
    const [halfX, halfY] = [(right - left) / 2 / zoom, (bottom - top) / 2 / zoom];
    return { left: focus.x - halfX, right: focus.x + halfX, top: focus.y - halfY, bottom: focus.y + halfY, scale };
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
      const { left, top, right, bottom } = this.shown;
      const { x, y, width, height } = this.big ? { x: left, y: top, width: right - left, height: bottom - top } : { x: 0, y: 0, width: WIDTH, height: HEIGHT };
      effects.sparks.add({
        look: 'dot', x: x + Math.random() * width, y: y + height * (0.28 + Math.random() * 0.6), vx: Math.random() * 30 - 15, vy: -look.motes.rise * ZOOM,
        life: 3.5, size: 3 * ZOOM, end: 7 * ZOOM, color: look.motes.color, alpha: 0.7,
      });
    }
  }
}
