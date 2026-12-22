import type { Body } from '@hookblast/momentum';

export type Look = 'neutral' | 'mine' | 'danger' | 'stunned';

/** Danger wins over ownership: a charging bruiser hurts whoever it belongs to. */
export function lookOf(body: Readonly<Pick<Body, 'held' | 'owned' | 'phase'>>): Look {
  if (body.phase === 'windup' || body.phase === 'charge') return 'danger';
  if (body.held || body.owned > 0) return 'mine';
  return body.phase === 'stunned' ? 'stunned' : 'neutral';
}
