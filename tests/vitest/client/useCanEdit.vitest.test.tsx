import React from 'react';
import { describe, expect, it } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import authReducer from '../../../src/store/slices/authSlice';
import { useCanEdit } from '../../../src/hooks/useCanEdit';

function buildStore(user: { isGuest?: boolean } | null) {
  const store = configureStore({
    reducer: { auth: authReducer },
  });
  store.dispatch({
    type: 'auth/setUser',
    payload: user
      ? {
          _id: 'u1',
          email: 'user@test.com',
          displayName: 'User',
          clinicRoles: [],
          isAdmin: false,
          createdAt: '',
          updatedAt: '',
          ...user,
        }
      : null,
  });
  return store;
}

describe('useCanEdit (Node/Vitest)', () => {
  it('returns true for non-guest users', () => {
    const store = buildStore({ isGuest: false });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(() => useCanEdit(), { wrapper });
    expect(result.current).toBe(true);
  });

  it('returns false for guest users', () => {
    const store = buildStore({ isGuest: true });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(() => useCanEdit(), { wrapper });
    expect(result.current).toBe(false);
  });
});
