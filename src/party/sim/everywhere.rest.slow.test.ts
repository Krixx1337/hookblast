import { EVENTS } from './events';
import { playEverywhere } from './everywhere';
import type { EventId } from './types';

/** These have files of their own. */
const SLOWEST: readonly EventId[] = ['football', 'volley'];

playEverywhere((Object.keys(EVENTS) as EventId[]).filter(event => !SLOWEST.includes(event)));
