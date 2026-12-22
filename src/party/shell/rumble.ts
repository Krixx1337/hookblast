import type { RoundEvent, Seat } from '../sim/types';

export interface Rumble { seat: Seat; strong: number; weak: number; milliseconds: number }

/** What each seat feels. The strong motor is for being hit, the weak one for doing things. */
export function rumblesFor(events: readonly RoundEvent[]): Rumble[] {
  return events.flatMap((event): Rumble[] => {
    switch (event.type) {
      case 'fire': return [{
        seat: event.seat,
        strong: event.weapon === 'scatter' ? 0.6 : event.weapon === 'hammer' ? 0.55 : 0,
        weak: event.weapon === 'hammer' ? 0.5 : 0.35,
        milliseconds: event.weapon === 'scatter' || event.weapon === 'hammer' ? 160 : 60,
      }];
      case 'hit': {
        const force = Math.min(1, event.power / 1000);
        return [{ seat: event.seat, strong: 0.25 + 0.75 * force, weak: 0.3, milliseconds: 90 + 200 * force }];
      }
      case 'grab': return [{ seat: event.victim, strong: 0.3, weak: 0.5, milliseconds: 120 }, { seat: event.seat, strong: 0, weak: 0.5, milliseconds: 80 }];
      case 'splash': return [
        { seat: event.seat, strong: 1, weak: 0.7, milliseconds: 420 },
        ...(event.by === undefined || event.by === event.seat ? [] : [{ seat: event.by, strong: 0.2, weak: 0.8, milliseconds: 180 }]),
      ];
      case 'touch': return [{ seat: event.seat, strong: event.smash ? 0.6 : 0, weak: 0.4, milliseconds: event.smash ? 140 : 50 }];
      default: return [];
    }
  });
}
