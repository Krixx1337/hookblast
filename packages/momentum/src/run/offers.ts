import type { Rarity, RelicId } from '../heist-types';
import { Random } from '../random';
import type { WeaponId } from '../types';
import { RELICS, type RunRelic } from './relics';
import { mixSeed } from './seeds';

export const OFFER_COUNT = 3;
const OFFER_STREAM = 0x0ffe75;

/** Chance weight of one relic by how many levels are behind the player. */
const RARITY_WEIGHTS: readonly Readonly<Record<Rarity, number>>[] = [
  { common: 10, rare: 3, legendary: 0.5 },
  { common: 10, rare: 5, legendary: 1 },
  { common: 10, rare: 6, legendary: 2 },
  { common: 9, rare: 8, legendary: 3 },
  { common: 8, rare: 9, legendary: 4 },
  { common: 6, rare: 9, legendary: 6 },
];

export interface OfferRequest {
  readonly seed: number;
  readonly depth: number;
  /** Rerolls already used on this draft. */
  readonly rerolls: number;
  readonly pool: readonly RelicId[];
  readonly owned: readonly RelicId[];
  readonly weapons: readonly WeaponId[];
  readonly maxHearts: number;
  /** Already seen in this draft; these come back only when nothing else is left. */
  readonly shown: readonly RelicId[];
}

/** The most hearts relics can give. */
export const HEART_LIMIT = 6;

function allowed(relic: RunRelic, request: OfferRequest): boolean {
  const hearts = request.maxHearts + (relic.hearts ?? 0);
  return request.pool.includes(relic.id)
    && (relic.stackable === true || !request.owned.includes(relic.id))
    && (relic.needs === undefined || request.weapons.includes(relic.needs))
    && hearts >= 1 && hearts <= HEART_LIMIT;
}

/**
 * A weighted shuffle of every relic, whoever is asking. Filtering afterwards means what you own
 * only takes relics out of the line, so two players of the same daily see nearly the same offers.
 */
function shuffled(seed: number, depth: number, rerolls: number): RunRelic[] {
  const random = new Random(mixSeed(seed, OFFER_STREAM, depth, rerolls));
  const weights = RARITY_WEIGHTS[Math.min(depth, RARITY_WEIGHTS.length - 1)];
  const left = [...RELICS];
  const order: RunRelic[] = [];
  while (left.length > 0) {
    let roll = random.next() * left.reduce((sum, { rarity }) => sum + weights[rarity], 0);
    let index = left.findIndex(({ rarity }) => (roll -= weights[rarity]) < 0);
    if (index < 0) index = left.length - 1;
    order.push(...left.splice(index, 1));
  }
  return order;
}

export function drawOffers(request: OfferRequest): readonly RunRelic[] {
  const line = shuffled(request.seed, request.depth, request.rerolls).filter((relic) => allowed(relic, request));
  const fresh = line.filter(({ id }) => !request.shown.includes(id));
  const candidates = [...fresh, ...line.filter((relic) => !fresh.includes(relic))];
  // One curse per draft, so there is always a safe pick, unless curses are all that is left.
  const firstCurse = candidates.find(({ cursed }) => cursed);
  const mild = candidates.filter((relic) => !relic.cursed || relic === firstCurse);
  return [...mild, ...candidates.filter((relic) => !mild.includes(relic))].slice(0, OFFER_COUNT);
}
