import type { Contestant } from './match';
import type { Tally } from './tally';

interface AwardKind {
  title: string;
  value(tally: Tally): number;
  /** A good amount for one match. Awards further past it are picked first. */
  good: number;
  /** Below this it isn't worth a mention. */
  least: number;
  line(value: number): string;
}

export interface Award {
  title: string;
  line: string;
  winner: Contestant;
}

/** One gummy is about 40 pixels tall. */
const GUMMY = 40;
const times = (value: number, one: string, many = `${one}s`): string => `${value} ${value === 1 ? one : many}`;

const AWARDS: readonly AwardKind[] = [
  { title: 'Lifeguard’s Nightmare', value: (t) => t.knockouts, good: 8, least: 2, line: (n) => `${times(n, 'rival')} sent swimming` },
  { title: 'Gummy Airlines', value: (t) => Math.round(t.longestFling / GUMMY), good: 12, least: 6, line: (n) => `Flung someone ${n} gummies far` },
  { title: 'Demolition Dept.', value: (t) => t.broken, good: 45, least: 12, line: (n) => `${n} floor tiles, gone` },
  { title: 'Own Worst Enemy', value: (t) => t.selfSplashes, good: 3, least: 2, line: (n) => `Jumped in ${n} times. Nobody asked` },
  { title: 'Not Today!', value: (t) => t.saves, good: 5, least: 2, line: (n) => `${times(n, 'save')} from the brink` },
  { title: 'Human Piñata', value: (t) => t.hitsTaken, good: 45, least: 15, line: (n) => `Took ${n} hits, still smiling` },
  { title: 'Clingy', value: (t) => t.grabs, good: 14, least: 5, line: (n) => `Grabbed ${times(n, 'rival')}. Hug?` },
  { title: 'Spike Lord', value: (t) => t.smashes, good: 7, least: 3, line: (n) => `${n} beach balls punished` },
  { title: 'Duck of Doom', value: (t) => t.balloonHits, good: 6, least: 2, line: (n) => `${n} balloon hits from beyond` },
  { title: 'Shiny! Mine!', value: (t) => t.pickups, good: 6, least: 3, line: (n) => `Grabbed ${n} crates` },
  { title: 'Spring Chicken', value: (t) => t.jumps, good: 260, least: 80, line: (n) => `${n} jumps. Sit down` },
  { title: 'Dry Socks', value: (t) => 10 - t.splashes, good: 9, least: 8, line: (n) => (n === 10 ? 'Never got wet once' : `Only ${times(10 - n, 'swim')} all match`) },
];

const MOST = 4;

/** The match's most remarkable feats, best first. Everyone gets one before anyone gets two. */
export function pickAwards(tallies: readonly Tally[]): Award[] {
  const candidates = AWARDS.flatMap((kind) => {
    const values = tallies.map(kind.value);
    const best = Math.max(...values);
    // A shared record is nobody's story.
    if (best < kind.least || values.filter((value) => value === best).length > 1) return [];
    return [{ score: best / kind.good, winner: values.indexOf(best), title: kind.title, line: kind.line(best) }];
  }).sort((a, b) => b.score - a.score);
  const picked: typeof candidates = [];
  for (let each = 1; each <= 2 && picked.length < 2; each += 1) {
    for (const candidate of candidates) {
      if (picked.length === MOST || picked.includes(candidate)) continue;
      if (picked.filter(({ winner }) => winner === candidate.winner).length < each) picked.push(candidate);
    }
  }
  return picked.map(({ title, line, winner }) => ({ title, line, winner }));
}
