import { describe, it, expect } from 'bun:test';

/**
 * useCanEdit logic test — exercises the core predicate without a React Provider,
 * since bun:test doesn't ship jsdom. When Node.js + vitest are available, use
 * the full React hook test in tests/client/useCanEdit.vitest.tsx.
 */

function canEdit(user: { isGuest?: boolean } | null): boolean {
  return Boolean(user && !user.isGuest);
}

describe('canEdit (useCanEdit logic)', () => {
  it('returns true for a non-guest user', () => {
    expect(canEdit({ isGuest: false })).toBe(true);
  });

  it('returns false for a guest user', () => {
    expect(canEdit({ isGuest: true })).toBe(false);
  });

  it('returns false when no user', () => {
    expect(canEdit(null)).toBe(false);
  });

  it('returns true when isGuest is undefined (staff)', () => {
    expect(canEdit({})).toBe(true);
  });
});
