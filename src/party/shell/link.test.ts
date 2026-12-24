import { expect, it } from 'vitest';
import { parseRules, readLink } from './link';

it('reads what to play from a link', () => {
  expect(readLink('?play=catch&map=range&seed=7&rules={"loadout":["grenade"]}')).toEqual(['catch', 'range', 7, { loadout: ['grenade'] }]);
  expect(readLink('?play=dry')).toEqual(['dry', undefined, undefined, undefined]);
  expect(readLink('?twist=moon')).toBeUndefined();
});

it('takes null for what JSON cannot say, and false for no crates', () => {
  const rules = parseRules('{"spells":null,"crates":false}');
  expect('spells' in rules).toBe(true);
  expect(rules).toEqual({ spells: undefined, crates: false });
});

it('takes parts of what is laid over the usual, and physics', () => {
  expect(parseRules('{"strike":"out","crates":{"most":3},"physics":{"move":{"gravity":900}}}')).toMatchObject({ strike: 'out', crates: { most: 3 } });
});

it('takes pools for the loadout and the crates', () => {
  const rules = {
    loadout: ['hammer', { weapon: 'grenade', mod: 'quick', weight: 2 }], deal: 'each',
    crates: { pool: ['hammer', { weapon: 'boomerang', mod: 'bomb', weight: 0.5 }], most: 1, first: [1, 1], gap: [1, 1], from: 0, shots: 2, lasts: 60 },
  };
  expect(readLink(`?play=dry&rules=${JSON.stringify(rules)}`)?.[3]).toEqual(rules);
  for (const bad of [null, 5, {}, 'banana', 'toString', { weapon: 'grenade', mod: 'bomb' }, { weapon: 'laser', mod: 'toString' }, { weapon: 'hammer', mods: [] }, { weapon: 'hammer', weight: 0 }, { weapon: 'hammer', weight: '1' }]) {
    expect(() => parseRules(JSON.stringify({ crates: { pool: [bad] } }))).toThrow(/crates\.pool|fit|modifier/);
    expect(() => parseRules(JSON.stringify({ loadout: ['hammer', bad] }))).toThrow(/loadout|fit|modifier/);
  }
});

it.each([
  ['{"weapon":"hammer"}', '"loadout":["hammer"]'], ['{"mod":"big"}', '"loadout":[{'], ['{"crates":{"weapons":["hammer"]}}', '"crates":{"pool":'],
  ['{"crates":{"rare":{"weapon":"laser","odds":1}}}', '"weight":'], ['{"crates":null}', '"crates":false'],
])('says what %s is called now', (old, now) => {
  expect(() => parseRules(old)).toThrow(now);
});

it.each([
  '?play=dry&rules={"loadout":[{"weapon":"grenade","mod":"triple"}]}', '?play=catch&rules={"loadout":[{"weapon":"laser","mod":"freeze"}]}',
  '?play=chess', '?play=dry&map=moon', '?play=dry&seed=x', '?play=dry&rules=', '?play=dry&rules={', '?play=dry&rules=[]', '?play=dry&rules=null',
  ...['{"loadout":[]}', '{"loadout":"hammer"}', '{"loadout":null}', '{"deal":"some"}', '{"oneHit":true}', '{"strike":"maybe"}', '{"knock":"2"}', '{"crates":5}', '{"crates":true}',
    '{"crates":{"pool":[]}}', '{"crates":{"first":5}}', '{"crates":{"mots":1}}',
    '{"freeze":{"by":"hammer"}}', '{"physics":{"move":{"gravty":1}}}', '{"physics":7}', '{"freeze":{"tick":9}}',
    '{"spells":{"change":{"move":{"gravty":1}},"first":[1,1],"gap":[1,1],"lasts":99}}'].map(rules => `?play=dry&rules=${rules}`),
])('refuses %s', link => {
  expect(() => readLink(link)).toThrow();
});
