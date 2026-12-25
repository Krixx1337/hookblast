import { expect, it } from 'vitest';
import { rulesOf, type Changes } from '../sim/rules';
import { SafeStore } from './controls/storage';
import { createMatch, type Fixture } from './match';
import { Notes } from './notes';

function fresh(saved?: string) {
  const data = new Map(saved === undefined ? [] : [['hookblast-party-notes', saved]]);
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) } as unknown as Storage;
  return { notes: new Notes(new SafeStore(() => storage)), again: () => new Notes(new SafeStore(() => storage)) };
}

/** What a noted line would call `party.start` with. */
function started(line: string): unknown[] {
  let got: unknown[] = [];
  new Function('party', line.slice(line.indexOf('party.')))({ start: (...args: unknown[]) => { got = args; } });
  return got;
}
const plain: Fixture = { event: 'dry', arena: 'raft', seed: 7, seats: [0, 1, 2, 3] };

it('notes every round with what plays it again, over a reload', () => {
  const { notes, again } = fresh();
  const rules: Changes = { loadout: ['hammer'], spells: undefined, crates: false };
  notes.rate(plain, 31.4, true);
  notes.rate({ ...plain, seed: 8, twist: 'moon' }, 20, false);
  notes.rate({ ...plain, seed: 9, rules }, 12, true);
  const lines = again().list().split('\n');
  expect(lines.map(line => line.slice(0, 8))).toEqual(['good 12s', 'good 31s', 'bad  20s']);
  expect(lines.map(started)).toEqual([['dry', 'raft', 9, rules], ['dry', 'raft', 7], ['dry', 'raft', 8, undefined, 'moon']]);
  expect('spells' in (started(lines[0])[3] as object)).toBe(true);
});

it('notes a mixed mode by its own name, with all of its rules', () => {
  const { notes } = fresh();
  const fixture = createMatch('bonk', 3).next();
  notes.rate(fixture, 30, true);
  expect(started(notes.list())).toEqual(['bonk', fixture.arena, fixture.seed, fixture.rules]);
});

it('names a rated variant and replays its dealt rules after a reload', () => {
  const { notes, again } = fresh();
  const rules: Changes = { loadout: ['hammer'], endless: true, crates: false };
  notes.rate({ ...plain, rules, variant: { name: 'Hammer Time', line: 'All hammers, infinite swings!' } }, 20, true);
  const line = again().list();
  expect(line).toContain('Hammer Time');
  expect(started(line)).toEqual(['dry', 'raft', 7, rules]);
});

it('replays the starting standings for Bounty notes and keeps older notes playable', () => {
  const { notes, again } = fresh();
  const standings = [0, 1, 4, 2];
  notes.rate({ ...plain, twist: 'bounty' }, 30, true);
  notes.rate({ ...plain, seed: 8, twist: 'bounty' }, 30, true, standings);
  notes.rate({ ...plain, seed: 9, twist: 'moon' }, 30, true, standings);
  expect(again().list().split('\n').map(started)).toEqual([
    ['dry', 'raft', 9, undefined, 'moon'],
    ['dry', 'raft', 8, undefined, 'bounty', standings],
    ['dry', 'raft', 7, undefined, 'bounty'],
  ]);
});

it('replays old ice and boomerang cards with kits, leaving new plain lasers alone', () => {
  const saved = { mode: 'dry', arena: 'raft', seed: 2, seconds: 15, good: true };
  const { notes, again } = fresh(JSON.stringify([
    { ...saved, rules: { weapon: 'hammer', freeze: { by: ['hammer'], ticks: 80 }, crates: null } },
    { ...saved, rules: { crates: { weapons: ['boomerang'], powers: ['giant', 'bomb'] } } },
  ]));
  notes.rate({ ...plain, rules: { loadout: ['laser'] } }, 20, true);
  expect(again().list().split('\n').map(line => started(line)[3])).toEqual([
    { loadout: ['laser'] },
    { crates: { pool: [{ weapon: 'boomerang', mod: 'big' }, { weapon: 'boomerang', mod: 'bomb' }] } },
    { loadout: [{ weapon: 'hammer', mod: 'freeze' }], freeze: { ticks: 80 }, crates: false },
  ]);
});

it('applies old freeze settings to inherited weapons and crates', () => {
  const saved = { arena: 'raft', seed: 2, seconds: 15, good: true };
  const { notes } = fresh(JSON.stringify([
    { ...saved, mode: 'dry', rules: { freeze: { by: ['grenade'] } } },
    { ...saved, mode: 'fuse', rules: { freeze: { by: [] } } },
  ]));
  const [fuse, dry] = notes.list().split('\n').map(line => started(line)[3] as Changes);
  expect(fuse).toEqual({ loadout: ['hammer'], crates: { pool: [{ weapon: 'hammer', weight: 1 }, { weapon: 'laser', weight: 1 }] } });
  expect(dry.loadout).toEqual([{ weapon: 'grenade', mod: 'freeze' }]);
  expect(dry.crates && dry.crates.pool).toContainEqual({ weapon: 'laser', weight: 0.4 });
});

it('replays notes from before there were pools', () => {
  const saved = { arena: 'raft', seed: 2, seconds: 15, good: true, kits: true };
  const drops = { most: 1, first: [60, 0], gap: [240, 0], from: 0 };
  const { notes, again } = fresh(JSON.stringify([
    { ...saved, mode: 'catch', rules: { mod: 'quick' } },
    { ...saved, mode: 'bonk', rules: { weapon: 'hammer', mod: 'freeze', endless: true, crates: null } },
    { ...saved, mode: 'fuse', rules: { crates: { ...drops, weapons: ['hammer', 'boomerang'], rare: { weapon: 'laser', mod: 'freeze', odds: 0.2 } } } },
  ]));
  const list = () => again().list().split('\n').map(line => started(line)[3] as Changes);
  const old: Changes[] = [
    { crates: { ...drops as object, pool: ['hammer', 'boomerang', { weapon: 'laser', mod: 'freeze', weight: 0.5 }], shots: undefined, lasts: undefined } },
    { loadout: [{ weapon: 'hammer', mod: 'freeze' }], endless: true, crates: false },
    { loadout: [{ weapon: 'laser', mod: 'quick' }] },
  ];
  expect(list()).toEqual(old);
  // Not the one shot that Bomb Tag's own crates have.
  expect(rulesOf({ event: 'fuse', rules: list()[0] }).crates!.shots).toBeUndefined();
  // Saving another one keeps them.
  notes.rate(plain, 30, false);
  expect(list().slice(0, 3)).toEqual(old);
});

it('takes a second thought about the same round, and only that one', () => {
  const { notes } = fresh();
  notes.rate(plain, 30, true);
  notes.rate({ ...plain }, 30, true);
  const last = { ...plain, seed: 8 };
  notes.rate(last, 30, true);
  notes.rate(last, 30, false);
  expect(notes.list().split('\n').map(line => line.slice(0, 4))).toEqual(['good', 'good', 'bad ']);
});

it.each(['{', '7', '[null, 5, {"good":true}]'])('starts over from a broken save: %s', saved => {
  const { notes } = fresh(saved);
  expect(notes.list()).toContain('Nothing rated yet');
  expect(notes.rate(plain, 30, true)).toBe(true);
  expect(notes.list().split('\n')).toHaveLength(1);
});
