import { describe, expect, it } from 'vitest';
import { lookOf } from './look';

describe('lookOf', () => {
  it('shows danger even on an owned bruiser', () => {
    expect(lookOf({ held: false, owned: 1, phase: 'windup' })).toBe('danger');
    expect(lookOf({ held: false, owned: 1, phase: 'charge' })).toBe('danger');
    expect(lookOf({ held: false, owned: 1, phase: 'stunned' })).toBe('mine');
    expect(lookOf({ held: true, owned: 0, phase: 'idle' })).toBe('mine');
    expect(lookOf({ held: false, owned: 0, phase: 'stunned' })).toBe('stunned');
  });
});
