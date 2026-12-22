import type { CharacterId } from '../render/style';
import { SEATS } from '../sim/types';
import type { Device } from './input';

/** Someone playing in person. */
export interface Human {
  device: Device;
  gummy: CharacterId;
}

export type CouchPress = 'join' | 'leave' | 'previous' | 'next';

const same = (a: Device, b: Device): boolean =>
  (typeof a === 'object' && typeof b === 'object' ? a.pad === b.pad : a === b);

/** Who has joined, and as which gummy. No two people can be the same one. */
export class Couch {
  constructor(readonly humans: Human[], private readonly gummies: readonly CharacterId[]) {}

  /** `favourites` are remembered gummies, by player number. Returns whether anything changed. */
  press(device: Device, press: CouchPress, favourites: readonly string[] = []): boolean {
    const index = this.humans.findIndex((human) => same(human.device, device));
    if (press === 'join') {
      if (index >= 0 || this.humans.length >= SEATS) return false;
      const wanted = this.gummies.find((gummy) => gummy === favourites[this.humans.length] && this.free(gummy));
      this.humans.push({ device, gummy: wanted ?? this.gummies.find((gummy) => this.free(gummy))! });
      return true;
    }
    if (index < 0) return false;
    if (press === 'leave') {
      this.humans.splice(index, 1);
      return true;
    }
    const human = this.humans[index];
    const step = press === 'next' ? 1 : -1;
    const from = this.gummies.indexOf(human.gummy);
    for (let distance = 1; distance < this.gummies.length; distance += 1) {
      const gummy = this.gummies[(from + step * distance + this.gummies.length) % this.gummies.length];
      if (!this.free(gummy)) continue;
      human.gummy = gummy;
      return true;
    }
    return false;
  }

  private free(gummy: CharacterId): boolean {
    return this.humans.every((human) => human.gummy !== gummy);
  }
}
