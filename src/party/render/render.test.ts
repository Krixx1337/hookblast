import { createCharacterState } from '@hookblast/physics';
import { describe, expect, it, vi } from 'vitest';
import { ROOM } from '../sim/fixtures';
import { physicsOf, rulesOf } from '../sim/rules';
import { BOOMERANG } from '../sim/tuning';
import type { Player, Round, Shot } from '../sim/types';
import { calloutPose, createPicker, findSpot, words } from './callouts';
import { View } from './camera/view';
import { createBody } from './characters';
import { fakeCanvas } from './fakeCanvas';
import { Feelings } from './feelings';
import { Halves } from './halves';
import { History } from './history';
import { edgeArrow } from './markers';
import { shotView } from './shots';
import { SLASH, slashPose } from './slash';
import { fade } from './particles';
import { Spring } from './spring';
import { mix, SEAT_LOOKS } from './style';
import { Surface } from './surface';
import { TimeWarp } from './time';
import { emptyHanded } from './weapons';

const player = (extra: Partial<Player> = {}): Player => ({
  ...createCharacterState({ x: 100, y: 100 }), seat: 0, driver: { kind: 'human' }, aim: { x: 1, y: 0 },
  wobble: 0, own: { weapon: 'grenade' }, weapon: 'grenade', ammo: Infinity, cooldown: 0, reload: 40, hitAt: 0, ...extra,
});
const round = (extra: Partial<Round> = {}): Round => ({
  setup: { event: 'dry', arena: 'raft', seed: 1, drivers: [], difficulty: 'normal' }, rules: rulesOf({ event: 'dry' }), size: ROOM, physics: physicsOf({ event: 'dry' }), tick: 0, startsAt: 0, players: [player()],
  blocks: [], shots: [], crates: [], geysers: [], areas: [], frost: [], water: 680, score: [0, 0], splashes: [0, 0, 0, 0], events: [], over: false, winners: [], ...extra,
});

describe('time', () => {
  const lasts = (power: number, importance = 1) => {
    const warp = new TimeWarp();
    warp.hit(power, importance);
    let ms = 0;
    while (warp.frozen && ms < 1000) { warp.advance(0.001); ms++; }
    return ms;
  };

  it('freezes longer for harder hits, less between bots, and not at all for taps', () => {
    expect(lasts(1200)).toBeGreaterThan(lasts(500) * 1.5);
    expect(lasts(1200)).toBeLessThan(150);
    expect(lasts(1200, 0.35)).toBeLessThan(lasts(1200) / 2);
    expect(lasts(100)).toBe(0);
  });

  it('does not freeze again straight away in a busy fight', () => {
    const warp = new TimeWarp();
    warp.hit(1200, 1);
    warp.advance(0.13);
    warp.hit(1200, 1);
    expect(warp.scale).toBe(1);
    warp.advance(0.2);
    warp.hit(1200, 1);
    expect(warp.scale).toBeLessThan(0.1);
  });

  it('slows the last knockout, then eases back to full speed without stopping', () => {
    const warp = new TimeWarp();
    warp.finish();
    expect(warp.scale).toBeLessThan(0.3);
    let last = warp.scale;
    for (let i = 0; i < 100; i++) {
      warp.advance(1 / 60);
      expect(warp.scale).toBeGreaterThanOrEqual(last);
      last = warp.scale;
    }
    expect(last).toBe(1);
  });
});

describe('callouts', () => {
  const edges = { left: 0, top: 80, right: 1280, bottom: 720 };
  const want = { x: 500, y: 300, w: 200, h: 50 };

  it('stay put when nobody is in the way, and step aside when somebody is', () => {
    expect(findSpot(want, [{ x: 0, y: 600, w: 90, h: 90 }], edges)).toEqual({ x: 500, y: 300, clear: true });
    const player = { x: 560, y: 290, w: 90, h: 80 };
    const spot = findSpot(want, [player], edges);
    expect(spot.clear).toBe(true);
    expect(spot.x + want.w <= player.x || spot.x >= player.x + player.w || spot.y + want.h <= player.y || spot.y >= player.y + player.h).toBe(true);
  });

  it('are two words at most', () => {
    expect(Object.values(words).flat().filter(word => word.split(' ').length > 2)).toEqual([]);
  });

  it('stay below the score and inside the window, and own up when there is no room', () => {
    const corner = findSpot({ ...want, x: 1250, y: 0 }, [], edges);
    expect(corner).toEqual({ x: 1080, y: 80, clear: true });
    expect(findSpot(want, [{ x: 0, y: 0, w: 1280, h: 720 }], edges).clear).toBe(false);
  });
});

describe('history', () => {
  const move = (r: Round, x: number) => { r.players[0].position = { x, y: 100 }; };

  it('blends between the last two steps', () => {
    const r = round();
    const history = new History();
    history.start(r);
    move(r, 110);
    history.observe(r);
    move(r, 130);
    history.observe(r);
    const at = (alpha: number) => history.at('p0', r.players[0].position, alpha, { x: 0, y: 0 }).x;
    expect([at(0), at(0.5), at(1)]).toEqual([110, 120, 130]);
  });

  it('jumps instead of sliding when something wraps round or first appears', () => {
    const r = round({ blocks: [{ id: 7, kind: 'raft', x: 1290, y: 500, width: 90, height: 30, broken: false, velocity: { x: 60, y: 0 } }] });
    const history = new History();
    history.start(r);
    r.blocks[0].x = -100;
    r.shots = [{ id: 3, kind: 'grenade', owner: 0, position: { x: 50, y: 60 }, velocity: { x: 0, y: 0 }, age: 0 }];
    history.observe(r);
    expect(history.at('b7', r.blocks[0], 0, { x: 0, y: 0 }).x).toBe(-100);
    expect(history.at('s3', r.shots[0].position, 0, { x: 0, y: 0 })).toEqual({ x: 50, y: 60 });
  });
});

describe('feelings', () => {
  const hit = (power: number, by = 1) => ({ type: 'hit', seat: 0, by, power, wobble: 0.3, weapon: 'grenade' }) as const;

  it('tells a throw off a hook from a hit, whichever came last', () => {
    const feelings = new Feelings(0);
    const fling = { type: 'fling', seat: 1, victim: 0, speed: 700 } as const;
    const hit = { type: 'hit', seat: 0, by: 1, power: 900, wobble: 0.3, weapon: 'grenade' } as const;
    feelings.react(fling);
    expect(feelings).toMatchObject({ launched: true, flung: true });
    feelings.react(hit);
    expect(feelings).toMatchObject({ launched: true, flung: false });
    feelings.react(fling);
    expect(feelings.flung).toBe(true);
  });

  it('winces, panics while flying, and calms down after landing', () => {
    const feelings = new Feelings(0);
    const p = player({ velocity: { x: 900, y: -300 } });
    feelings.react(hit(900));
    expect(feelings.mood(p, round())).toBe('ouch');
    for (let i = 0; i < 12; i++) feelings.advance(p, 0);
    expect(feelings.mood(p, round())).toBe('panic');
    Object.assign(p, { grounded: true, velocity: { x: 0, y: 0 } });
    feelings.advance(p, 0);
    expect(feelings.launched).toBe(false);
  });

  it('is not hurt by its own blast jump', () => {
    const feelings = new Feelings(0);
    feelings.react(hit(900, 0));
    expect(feelings.launched).toBe(false);
    expect(feelings.mood(player(), round())).toBe('ready');
  });

  it('shows being held over anything else, and wobble in two stages', () => {
    const feelings = new Feelings(0);
    expect(feelings.mood(player({ wobble: 0.55 }), round())).toBe('woozy');
    expect(feelings.mood(player({ wobble: 0.9 }), round())).toBe('dizzy');
    expect(feelings.mood(player({ wobble: 0.9, heldBy: 2 }), round())).toBe('terrified');
  });

  it('keeps a war face for a while after shooting, then relaxes', () => {
    const feelings = new Feelings(0);
    const p = player({ grounded: true });
    feelings.react({ type: 'fire', seat: 0, weapon: 'grenade', position: p.position, aim: p.aim });
    for (let tick = 1; tick <= 30; tick++) feelings.advance(p, tick);
    expect(feelings.mood(p, round({ tick: 30 }))).toBe('fierce');
    expect(feelings.mood(p, round({ tick: 200 }))).toBe('ready');
  });

  it('enjoys a swing only while off the ground', () => {
    const feelings = new Feelings(0);
    const hook = { ...player().hook, phase: 'attached' as const };
    expect(feelings.mood(player({ hook, grounded: false }), round())).toBe('whee');
    expect(feelings.mood(player({ hook, grounded: true }), round())).toBe('ready');
  });

  it('is smug about knocking someone else out, not about falling in', () => {
    const splash = (seat: number, by: number) => ({ type: 'splash', seat, by, how: 'blast', position: { x: 0, y: 0 } }) as const;
    const feelings = new Feelings(0);
    feelings.react(splash(0, 0));
    expect(feelings.mood(player(), round())).toBe('ready');
    feelings.react(splash(2, 0));
    expect(feelings.mood(player(), round())).toBe('smug');
  });
});

describe('small motions', () => {
  it('fades a speck only at the end of its life', () => {
    expect(fade(0.3, 1)).toBe(1);
    expect(fade(0.9, 1)).toBeLessThan(0.5);
    expect(fade(1, 1)).toBe(0);
  });

  it('pops a callout in past full size and lifts it out', () => {
    expect(calloutPose(0).scale).toBeCloseTo(0);
    expect(calloutPose(0.1).scale).toBeGreaterThan(1);
    expect(calloutPose(0.5)).toMatchObject({ scale: 1, alpha: 1 });
    expect(calloutPose(1).alpha).toBeCloseTo(0);
  });

  it('never repeats a phrase twice running', () => {
    const pick = createPicker(() => 0);
    const said = Array.from({ length: 6 }, () => pick('blast'));
    expect(said.every(word => words.blast.includes(word))).toBe(true);
    expect(said.every((word, i) => word !== said[i - 1])).toBe(true);
  });

  it('settles springs and water, even after a very slow frame', () => {
    const spring = new Spring(420, 13);
    spring.kick(9);
    spring.advance(0.05);
    expect(Math.abs(spring.value)).toBeGreaterThan(0.05);
    for (let i = 0; i < 20; i++) spring.advance(5);
    expect(Math.abs(spring.value)).toBeLessThan(0.01);

    const water = new Surface(133);
    water.disturb(600, -400, 26);
    water.advance(1 / 60);
    expect(water.at(600)).toBeLessThan(0);
    for (let i = 0; i < 12; i++) water.advance(1 / 60);
    // The splash travels outwards.
    expect(Math.abs(water.at(740))).toBeGreaterThan(0.5);
    for (let i = 0; i < 600; i++) water.advance(1 / 60);
    expect(Math.max(...water.heights.map(Math.abs))).toBeLessThan(0.5);
  });

  it('points at players outside the window only', () => {
    const { sight: same } = new View();
    expect(edgeArrow({ x: 640, y: 5 }, same)).toBeUndefined();
    const up = edgeArrow({ x: 640, y: -200 }, same)!;
    // A wide window shows more of the sea to the sides.
    const wide = new View();
    wide.resize(3840, 1080);
    expect(edgeArrow({ x: -100, y: 300 }, same)).toBeDefined();
    expect(edgeArrow({ x: -100, y: 300 }, wide.sight)).toBeUndefined();
    expect(up.x).toBe(640);
    expect(up.y).toBeGreaterThan(0);
    expect(up.angle).toBeCloseTo(-Math.PI / 2);
    // Below the badges, also when the view moves out and they stay as big. They end 107 interface pixels down.
    for (const zoom of [0.5, 1, 2]) {
      const view = new View();
      view.show({ x: 960, y: 540 }, zoom);
      const at = edgeArrow({ x: 960, y: -2000 }, view.sight, zoom)!;
      expect(view.toScreen(at).y * 1280 / 1920).toBeGreaterThan(107);
    }
  });

  it('mixes colours channel by channel', () => {
    expect(mix(0x000000, 0xff8040, 0.5)).toBe(0x804020);
  });
});

describe('boomerangs', () => {
  fakeCanvas();
  const mine = (extra: Partial<Shot> = {}): Shot => ({ id: 1, kind: 'boomerang', owner: 0, position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, age: 5, ...extra });

  it('leave the hand empty while they are away, wherever they are, or until a new one comes', () => {
    const holder = player({ weapon: 'boomerang' });
    expect(emptyHanded(round(), holder)).toBe(false);
    expect(emptyHanded(round({ shots: [mine()] }), holder)).toBe(true);
    expect(emptyHanded(round({ shots: [mine({ resting: true })] }), holder)).toBe(true);
    expect(emptyHanded(round({ shots: [mine({ owner: 1 })] }), holder)).toBe(false);
    expect(emptyHanded(round(), { ...holder, cooldown: 20 })).toBe(true);
    // Reloading anything else doesn't take it out of the hand.
    expect(emptyHanded(round(), player({ cooldown: 20 }))).toBe(false);
  });

  it('count what is in the hand, where the round says so', () => {
    const holder = player({ weapon: 'boomerang', hand: 1, cooldown: 12 });
    // One of two is out there, and the other can still be used.
    expect(emptyHanded(round({ shots: [mine()] }), holder)).toBe(false);
    expect(emptyHanded(round(), { ...holder, hand: 0 })).toBe(true);
  });

  it('look exactly as big as they cut, whatever they are up to', () => {
    const states: Partial<Shot>[] = [{}, { charge: 1 }, { returning: true }, { orbiting: true }, { sentBy: 1 }, { mod: 'bomb' }, { mod: 'big' }, { mod: 'big', sentBy: 1 }];
    for (const state of states) {
      const shot = mine({ age: 30, velocity: { x: 900, y: 0 }, ...state });
      const view = shotView(shot, [0xff0000, 0x00ff00]);
      view.update(shot, 0);
      const { minX, maxX, minY, maxY } = view.view.getBounds();
      const reach = BOOMERANG.reach * (state.mod === 'big' ? 2 : 1);
      const seen = Math.max(-minX, maxX, -minY, maxY);
      expect(seen, JSON.stringify(state)).toBeGreaterThan(reach * 0.93);
      expect(seen, JSON.stringify(state)).toBeLessThan(reach * 1.1);
    }
  });

  it('slash at full size for as long as it cuts, and are gone soon after', () => {
    const poses = Array.from({ length: 14 }, (_, tick) => slashPose(tick));
    const { lead, ticks } = SLASH;
    expect(poses.slice(0, lead).every(pose => pose! < 0.5)).toBe(true);
    expect(poses.slice(lead, lead + ticks).every(pose => pose === 1)).toBe(true);
    expect(poses[lead + ticks + 1]).toBeLessThan(1);
    expect(poses.at(-1)).toBeUndefined();
    expect(slashPose(Infinity)).toBeUndefined();
  });

  it('flatten a gummy that falls in once, a moment after', () => {
    const halves = new Halves();
    halves.flatten(1, createBody(SEAT_LOOKS[1]), { x: 400, y: 300 });
    const plops: number[] = [];
    let seconds = 0;
    while (halves.has(1) && seconds < 5) {
      halves.advance(1 / 60, 700, x => plops.push(x));
      seconds += 1 / 60;
    }
    expect(plops).toEqual([400]);
    expect(seconds).toBeGreaterThan(0.5);
    expect(seconds).toBeLessThan(1.7);
  });

  it('cut a gummy in two halves that each fall in once, and only then it is whole again', () => {
    const halves = new Halves();
    halves.add(2, SEAT_LOOKS[2], createBody(SEAT_LOOKS[2]), { x: 500, y: 300 }, 1);
    const plops: number[] = [];
    let seconds = 0;
    while (halves.has(2) && seconds < 5) {
      halves.advance(1 / 60, 700, x => plops.push(x));
      seconds += 1 / 60;
    }
    expect(plops).toHaveLength(2);
    expect(Math.min(...plops)).toBeLessThan(500);
    expect(Math.max(...plops)).toBeGreaterThan(500);
    expect(seconds).toBeLessThan(1.7);
    expect(halves.has(2)).toBe(false);
  });

  it('do not leave halves hanging where there is no water', () => {
    const halves = new Halves();
    halves.add(0, SEAT_LOOKS[0], createBody(SEAT_LOOKS[0]), { x: 500, y: 300 }, -1);
    const plop = vi.fn();
    for (let i = 0; i < 120; i++) halves.advance(1 / 60, undefined, plop);
    expect(halves.has(0)).toBe(false);
    expect(plop).not.toHaveBeenCalled();
  });
});
