import { WEAPONS } from '@hookblast/momentum';
import { describe, expect, it } from 'vitest';
import { shownReload, weaponLook } from './weapons';

describe('weaponLook', () => {
  it('gives every weapon its own silhouette', () => {
    const shapes = WEAPONS.map(({ id }) => JSON.stringify(weaponLook(id).shape));
    expect(new Set(shapes).size).toBe(WEAPONS.length);
  });

  it('falls back for a weapon without an entry', () => {
    expect(weaponLook('made-up')).toBe(weaponLook('grenade'));
    expect(weaponLook('toString')).toBe(weaponLook('grenade'));
  });
});

describe('shownReload', () => {
  it('shows weapons that reload too fast to read as ready', () => {
    for (const { id, reload } of WEAPONS) expect(shownReload(id, 0.3)).toBe(reload < 0.2 ? 1 : 0.3);
    expect(WEAPONS.some(({ id }) => shownReload(id, 0) === 1)).toBe(true);
  });
});
