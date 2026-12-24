import { describe, expect, it } from 'vitest';
import { SafeStore } from './storage';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(key: string) { return map.get(key) ?? null; },
    key(index: number) { return [...map.keys()][index] ?? null; },
    removeItem(key: string) { map.delete(key); },
    setItem(key: string, value: string) { map.set(key, value); },
  };
}

describe('SafeStore', () => {
  it('round-trips JSON values and returns undefined for missing keys', () => {
    const backing = memoryStorage();
    const store = new SafeStore(() => backing);
    expect(store.read('missing')).toBeUndefined();
    expect(store.write('k', { a: 1, b: ['x'] })).toBe(true);
    expect(store.read('k')).toEqual({ a: 1, b: ['x'] });
  });

  it('returns undefined on corrupt JSON instead of throwing', () => {
    const backing = memoryStorage();
    backing.setItem('bad', '{not json');
    const store = new SafeStore(() => backing);
    expect(store.read('bad')).toBeUndefined();
  });

  it('swallows storage access and quota errors', () => {
    const blocked = new SafeStore(() => { throw new Error('SecurityError'); });
    expect(blocked.read('k')).toBeUndefined();
    expect(blocked.write('k', 123)).toBe(false);

    const full = memoryStorage();
    full.setItem = () => { throw new Error('QuotaExceededError'); };
    const fullStore = new SafeStore(() => full);
    expect(fullStore.write('k', 123)).toBe(false);
  });
});
