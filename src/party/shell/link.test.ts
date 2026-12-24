import { expect, it } from 'vitest';
import { parseRules, readLink } from './link';

it('reads what to play from a link', () => {
  expect(readLink('?play=catch&map=range&seed=7&rules={"weapon":"grenade"}')).toEqual(['catch', 'range', 7, { weapon: 'grenade' }]);
  expect(readLink('?play=dry')).toEqual(['dry', undefined, undefined, undefined]);
  expect(readLink('?twist=moon')).toBeUndefined();
});

it('takes null for what JSON cannot say', () => {
  const rules = parseRules('{"crates":null,"endless":true}');
  expect('crates' in rules).toBe(true);
  expect(rules.crates).toBeUndefined();
});

it('takes parts of what is laid over the usual, and physics', () => {
  expect(parseRules('{"strike":"out","freeze":{"by":["hammer"]},"physics":{"move":{"gravity":900}}}')).toMatchObject({ strike: 'out' });
});

it.each([
  '?play=chess', '?play=dry&map=moon', '?play=dry&seed=x', '?play=dry&rules=', '?play=dry&rules={', '?play=dry&rules=[]', '?play=dry&rules=null',
  ...['{"weapon":"banana"}', '{"weapon":"toString"}', '{"weapon":null}', '{"oneHit":true}', '{"strike":"maybe"}', '{"knock":"2"}', '{"crates":{"most":1}}', '{"crates":5}',
    '{"crates":{"weapons":["banana"],"most":1,"first":[1,1],"gap":[1,1],"from":0}}', '{"crates":{"weapons":["hammer"],"most":1,"first":5,"gap":[1,1],"from":0}}',
    '{"freeze":{"by":"hammer"}}', '{"physics":{"move":{"gravty":1}}}', '{"physics":7}'].map(rules => `?play=dry&rules=${rules}`),
])('refuses %s', link => {
  expect(() => readLink(link)).toThrow();
});
