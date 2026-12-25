import { SEATS, type RoundEvent, type Seat } from '../sim/types';

export interface Rumble { seat: Seat; strong: number; weak: number; milliseconds: number }

/** What each seat feels. The strong motor is for being hit, the weak one for doing things. */
export function rumblesFor(events: readonly RoundEvent[]): Rumble[] {
  return events.flatMap((event): Rumble[] => {
    switch (event.type) {
      case 'fire': return [{
        seat: event.seat,
        strong: event.charge !== undefined ? 0.35 * event.charge : event.weapon === 'hammer' ? 0.55 : 0,
        weak: event.weapon === 'hammer' ? 0.5 : 0.35,
        milliseconds: event.weapon === 'hammer' ? 160 : 60,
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
      case 'boomerang': {
        const { seat, action } = event;
        if (action === 'catch') return [{ seat, strong: 0.2, weak: 0.6, milliseconds: 80 }];
        if (action === 'pickup' || action === 'recall') return [{ seat, strong: 0, weak: 0.35, milliseconds: 50 }];
        if (action === 'parry') return [{ seat, strong: 0.7, weak: 1, milliseconds: 170 }];
        if (action === 'steal') return [{ seat, strong: 0.2, weak: 0.7, milliseconds: 110 }];
        if (action === 'orbit') return [{ seat, strong: 0, weak: 0.45, milliseconds: 260 }];
        if (action === 'fling') return [{ seat, strong: 0.4, weak: 0.5, milliseconds: 100 }];
        return action === 'clash' ? [{ seat, strong: 0.45, weak: 0.6, milliseconds: 120 }] : [];
      }
      case 'slash': return [{ seat: event.seat, strong: 0, weak: 0.4, milliseconds: 45 }];
      // Everybody feels a tree come down.
      case 'timber': return event.phase === 'fall' ? [] : Array.from({ length: SEATS }, (_, seat) => (
        event.phase === 'land' ? { seat, strong: 0.7, weak: 0.4, milliseconds: 240 } : { seat, strong: 0, weak: 0.25, milliseconds: 180 }));
      case 'tag': return [
        { seat: event.seat, strong: event.by === undefined ? 0 : 0.6, weak: 0.4, milliseconds: event.by === undefined ? 50 : 140 },
        ...(event.by === undefined ? [] : [{ seat: event.by, strong: 0, weak: 0.7, milliseconds: 120 }]),
      ];
      case 'touch': return [{ seat: event.seat, strong: event.smash ? 0.6 : 0, weak: 0.4, milliseconds: event.smash ? 140 : 50 }];
      case 'bang': return event.thrown.map(({ seat, power }) => ({ seat, strong: Math.min(1, 0.25 + power / 1300), weak: 0.4, milliseconds: 120 + power / 6 }));
      case 'lodge': return event.victim === undefined ? [] : [{ seat: event.victim, strong: 0.8, weak: 0.5, milliseconds: 180 }];
      case 'freeze': return [{ seat: event.seat, strong: 0.5, weak: 0.8, milliseconds: 260 }];
      case 'thaw': return [{ seat: event.seat, strong: 0, weak: 0.5, milliseconds: 90 }];
      default: return [];
    }
  });
}
