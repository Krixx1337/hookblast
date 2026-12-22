import { WEAPONS } from '@hookblast/momentum';
import { describe, expect, it } from 'vitest';
import { weaponLook } from './weapons';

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
