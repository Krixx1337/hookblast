// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { View } from '../render/camera/view';
import { fakeCanvas } from '../render/fakeCanvas';
import { ARENAS, createRound, step } from '../sim';
import { over, problemWith, type Changes } from '../sim/rules';
import type { ArenaId, EventId, Round } from '../sim/types';
import { castOf } from './cast';
import type { Human } from './couch';
import { behindPanels, Hud } from './hud';
import type { Fixture } from './match';
import { BLOCKER_RULES, cardOf, SPLASH_RULES } from './variants';

fakeCanvas();

const YOU: Human = { device: 'any', gummy: 'cat' };
const FRIEND: Human = { device: { pad: 0 }, gummy: 'blob' };

/** A round just past its countdown, with the HUD over it. */
function show(event: EventId, rules: Changes = {}, { people = [YOU], arena = ARENAS.find((map) => map.event === event)!.id, points = [0, 0, 0, 0], decider }:
{ people?: Human[]; arena?: ArenaId; points?: number[]; decider?: Fixture['decider'] } = {}) {
  const cast = castOf(people, () => 0.5);
  const seats = [0, 1, 2, 3];
  const round = createRound({ event, arena, seed: 3, difficulty: 'normal', rules, drivers: cast.map(({ driver }) => driver) });
  round.tick = round.startsAt + 1;
  const root = document.createElement('div');
  const hud = new Hud(root);
  hud.startRound(cast, { event, arena, seed: 3, seats, rules, ...(decider && { decider }) }, { points, target: 4 });
  const view = new View();
  const find = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  return {
    root, round, find,
    draw: () => hud.update(round, undefined, undefined, view),
    next: () => {
      step(round, []);
      hud.watch(round);
      hud.update(round, undefined, undefined, view);
    },
    /** Another round on the same HUD. */
    again: (event: EventId, rules: Changes) => {
      const arena = ARENAS.find((map) => map.event === event)!.id;
      const other = createRound({ event, arena, seed: 3, difficulty: 'normal', rules, drivers: cast.map(({ driver }) => driver) });
      hud.startRound(cast, { event, arena, seed: 3, seats, rules }, { points, target: 4 });
      hud.update(other, undefined, undefined, view);
    },
    clock: () => find('.clock').find((clock) => !clock.closest('[hidden]'))!,
    badge: (seat: number) => find('.badge')[seat],
  };
}

it('panels step aside for what is behind them on screen, also when the view has moved', () => {
  const view = new View();
  view.resize(2560, 1440);
  const round = { players: [{ position: { x: 1800, y: 60 } }, { position: { x: 1000, y: 900 } }], crates: [], blocks: [], ball: undefined } as unknown as Round;
  // Interface pixels, 1280 across.
  expect(behindPanels(round, view, 1280)).toEqual([{ x: 1200, y: 40 }]);
  view.show({ x: 1800, y: 1400 }, 1);
  const [only, ...more] = behindPanels(round, view, 1280);
  expect(more).toEqual([]);
  expect(only.x).toBeCloseTo((1000 - 840) / 1.5);
  expect(only.y).toBeCloseTo((900 - 860) / 1.5);
});

it('badges step aside where they really are, on a window so wide that their bar starts further in', () => {
  const { root, round, badge, find, draw } = show('dry');
  const place = (element: HTMLElement, box: Partial<Record<'offsetLeft' | 'offsetTop' | 'offsetWidth' | 'offsetHeight', number>>) => {
    for (const [key, value] of Object.entries(box)) Object.defineProperty(element, key, { value });
  };
  // 32:9, measured in the browser. The view here is 16:9, so one interface pixel is 0.75 of the world.
  place(root, { offsetWidth: 2560 });
  place(find('.badges')[0], { offsetLeft: 1280, offsetTop: 8, offsetWidth: 1560, offsetHeight: 62 });
  place(badge(0), { offsetLeft: 0, offsetTop: 0, offsetWidth: 230, offsetHeight: 62 });
  round.crates = [];
  round.players.forEach(({ position }) => Object.assign(position, { x: 960, y: 900 }));
  const seeThrough = (x: number) => {
    Object.assign(round.players[1].position, { x: x * 0.75, y: 30 });
    draw();
    return badge(0).classList.contains('see-through');
  };
  expect(seeThrough(600)).toBe(true);
  expect(seeThrough(100)).toBe(false);
});

describe('at the end of the clock', () => {
  it('a round that was won on time is not in overtime', () => {
    const football = show('football');
    Object.assign(football.round, { score: [1, 0], clock: 1 });
    football.next();
    expect(football.round.over).toBe(true);
    expect(football.clock().textContent).toBe('0:00');

    const teams = show('dry', over(SPLASH_RULES, cardOf('team-up').rules));
    Object.assign(teams.round, { splashes: [2, 0, 0, 0], clock: 1 });
    teams.next();
    expect(teams.round.over).toBe(true);
    expect(teams.clock().textContent).toBe('0:00');
  });

  it.each([
    ['football', [1, 1], 'Golden goal!'],
    ['volley', [2, 2], 'Next point wins!'],
    // The other team may only make it level.
    ['volley', [2, 1], 'Time’s up!'],
  ] as const)('%s at %j says what comes next', (event, score, words) => {
    const { round, draw, clock } = show(event);
    Object.assign(round, { score: [...score], clock: 0 });
    draw();
    expect(clock().textContent).toBe(words);
  });
});

describe('badges', () => {
  it('mark whoever is stuck in frost, with who did it, until they are free', () => {
    const { round, draw, badge } = show('dry', BLOCKER_RULES, { arena: 'blocker' });
    const [, player] = round.players;
    round.tick += 300;
    round.frost = [{ id: 999, x: player.position.x - 100, y: player.position.y - 100, width: 200, height: 200 }];
    player.ice = { from: round.tick - 200, until: Infinity, by: 2 };
    draw();
    expect(badge(1).classList.contains('out')).toBe(true);
    expect(badge(1).querySelector('.taker')!.innerHTML).not.toBe('');
    expect(badge(0).classList.contains('out')).toBe(false);
    player.ice = undefined;
    draw();
    expect(badge(1).classList.contains('out')).toBe(false);
    expect(badge(1).querySelector('.taker')!.innerHTML).toBe('');
  });

  it('mark whoever is caught, and whoever is out with who knocked them out', () => {
    const caught = show('catch');
    caught.round.players[1].caught = { by: 0, tick: 0 };
    caught.draw();
    expect(caught.badge(1).classList.contains('out')).toBe(true);

    const { round, next, badge } = show('dry');
    round.players[1].position = { x: 960, y: 2000 };
    Object.assign(round.players[1], { lastHit: undefined });
    next();
    expect(round.players[1].out).toBeDefined();
    expect(badge(1).classList.contains('out')).toBe(true);
    // Fell in all alone.
    expect(badge(1).querySelector('.taker')!.innerHTML).toBe('');
  });

  it('show match point for who can win the match, which in a showdown is only those in it', () => {
    const marked = (options: Parameters<typeof show>[2]) => show('dry', {}, options).find('.match-point').map(({ dataset }) => dataset.id);
    expect(marked({ points: [3, 1, 3, 0] })).toEqual(['0', '2']);
    expect(marked({ points: [4, 4, 3, 0], decider: [0, 1] })).toEqual(['0', '1']);
  });

  it('show what somebody has out of a crate, also in zCatch, but not what everybody has', () => {
    const { round, draw, badge } = show('catch', cardOf('crates').rules);
    draw();
    const kit = (seat: number) => badge(seat).querySelector('.kit')!;
    expect(kit(0).innerHTML).toBe('');
    Object.assign(round.players[0], { weapon: 'hammer', mod: undefined, ammo: 2 });
    draw();
    expect(kit(0).querySelectorAll('i')).toHaveLength(2);
    expect(kit(1).innerHTML).toBe('');
  });
});

it('says who has the bomb, and turns to hurry only near the end', () => {
  const bomb = (holder: number, fuse: number, people?: Human[]) => {
    const { round, draw, clock } = show('fuse', {}, { people });
    round.bomb = { holder, fuse, fuseMax: 900, cooldown: 0 };
    draw();
    return [clock().textContent, clock().classList.contains('mine'), clock().classList.contains('hurry')];
  };
  expect(bomb(2, 600)).toEqual(['BOMB 10.0s', false, false]);
  expect(bomb(0, 600)).toEqual(['YOU’RE IT! 10.0s', true, false]);
  expect(bomb(0, 120)).toEqual(['YOU’RE IT! 2.0s', true, true]);
  expect(bomb(1, 600, [YOU, FRIEND])).toEqual(['P2 HAS IT! 10.0s', true, false]);
});

/** Every goal in every event that takes it, where no goal is the usual one. Whatever is going on has to be on screen. */
it('has the score, the clock and the fuse of every mix', () => {
  const events = ARENAS.map(({ event }) => event).filter((event, index, all) => event !== 'playground' && all.indexOf(event) === index);
  let mixes = 0;
  for (const event of events) for (const counts of [undefined, 'nothing', 'splashes'] as const) for (const teams of [false, true]) {
    for (const ends of [{}, { seconds: 30 }, { points: 5, seconds: undefined }, { points: 5, seconds: 30 }]) for (const deadly of [false, true]) {
      const rules: Changes = { teams, deadly, goal: { ...(counts && { counts }), ...ends } };
      if (problemWith(event, rules)) continue;
      const { round, next, find } = show(event, rules);
      next();
      if (round.over) continue;
      mixes += 1;
      const { goal } = round.rules;
      const says = (part: string) => find(`.middle .${part}`).filter((element) => !element.closest('[hidden]')).map(({ textContent }) => textContent!);
      const numbers = goal.counts === 'goals' || goal.counts === 'splashes';
      expect({
        score: [...says('us'), ...says('them')], counts: says('counts i'), shares: says('shares').length,
        clock: says('time').map((text) => /^\d:\d\d$/.test(text)), fuse: says('bomb').map((text) => /\d\.\ds$/.test(text)), rising: says('rising'),
      }, `${event} ${JSON.stringify(rules)}`).toEqual({
        score: numbers && round.rules.teams ? ['0', '0'] : [], counts: numbers && !round.rules.teams ? ['0', '0', '0', '0'] : [], shares: goal.counts === 'paint' ? 1 : 0,
        clock: round.clock === undefined ? [] : [true], fuse: round.bomb ? [true] : [], rising: [],
      });
    }
  }
  expect(mixes).toBeGreaterThan(100);
});

describe('several things at once', () => {
  const shown = (find: (selector: string) => HTMLElement[]) => find('.middle .clock, .middle .counts, .middle .shares, .middle .rising, .middle .us')
    .filter((element) => !element.closest('[hidden]')).map(({ className }) => className.split(' ').find((name) => ['time', 'bomb', 'counts', 'shares', 'rising', 'us'].includes(name)));
  const bomb = { holder: 2, fuse: 300, fuseMax: 600, cooldown: 0 };

  it('a bomb goes with rising water, with paint, and with the score of two teams', () => {
    const tide = show('dry');
    Object.assign(tide.round, { bomb, tick: tide.round.startsAt + 60 * 60 });
    tide.draw();
    expect(shown(tide.find)).toEqual(['bomb', 'rising']);
    const paint = show('paint');
    Object.assign(paint.round, { bomb });
    paint.draw();
    expect(shown(paint.find)).toEqual(['time', 'shares', 'bomb']);
    const teams = show('dry', over(SPLASH_RULES, { teams: true }));
    Object.assign(teams.round, { bomb });
    teams.draw();
    expect(shown(teams.find)).toEqual(['us', 'time', 'bomb']);
  });

  it('the clock goes with rising frost, from its warning on', () => {
    const { round, draw, find } = show('dry', BLOCKER_RULES, { arena: 'blocker' });
    draw();
    expect(shown(find)).toEqual(['time']);
    round.tick = round.startsAt + 60 * 60;
    draw();
    expect(shown(find)).toEqual(['time', 'rising']);
    expect(find('.rising')[0].textContent).toBe('Frost rising');
  });

  it('nothing is left over from the round before, and practice has nothing in the middle', () => {
    const { round, draw, find, again } = show('fuse');
    Object.assign(round, { bomb });
    draw();
    expect(shown(find)).toEqual(['bomb']);
    again('football', { practice: true, endless: true, crates: false });
    expect(shown(find)).toEqual([]);
  });

  it('tips go below all of it, and back up in the same frame', () => {
    const { round, draw, find } = show('dry');
    const [middle] = find('.middle');
    Object.defineProperty(middle, 'offsetTop', { value: 6 });
    // As if every part were 50 high.
    Object.defineProperty(middle, 'offsetHeight', { get: () => [...middle.children].filter((part) => !(part as HTMLElement).hidden).length * 50 });
    const top = () => find('.hint')[0].style.top;
    draw();
    expect(top()).toBe('88px');
    Object.assign(round, { bomb, tick: round.startsAt + 60 * 60 });
    draw();
    expect(top()).toBe('114px');
    round.bomb = undefined;
    draw();
    expect(top()).toBe('88px');
  });

  it('speaks up as soon as the round itself says the water or the frost rises', () => {
    for (const { round, find, next } of [show('dry'), show('dry', BLOCKER_RULES, { arena: 'blocker' })]) {
      round.players.forEach((player) => { player.driver = { kind: 'dummy' }; });
      let said = false;
      while (!said && round.tick < round.startsAt + 60 * 60) {
        next();
        said = round.events.some(({ type }) => type === 'tide');
        if (!said && round.tick % 30 === 0) expect(shown(find)).not.toContain('rising');
      }
      expect(said).toBe(true);
      expect(shown(find)).toContain('rising');
    }
  });
});
