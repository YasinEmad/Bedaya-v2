import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getAccessToken, setAccessToken } from '../../lib/api';

export type AuthUser = {
  _id: string;
  email: string;
  displayName: string;
  clinicRoles: string[];
  isAdmin: boolean;
  /** Read-only: can view modules but cannot mutate data. */
  isGuest?: boolean;
  createdAt: string;
  updatedAt: string;
};

type AuthState = {
  user: AuthUser | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
  error: string | null;
};

const initialState: AuthState = {
  user: null,
  status: 'loading',
  error: null,
};

export const initializeAuth = createAsyncThunk('auth/initialize', async () => {
  let token = getAccessToken();
  if (!token) {
    const res = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
    if (res.ok) {
      const j = (await res.json()) as { data?: { accessToken?: string; user?: AuthUser } };
      if (j.data?.accessToken) {
        token = j.data.accessToken;
        setAccessToken(token);
        if (j.data.user) return { user: j.data.user, accessToken: token };
      }
    }
  }
  if (!token) {
    return { user: null as AuthUser | null };
  }
  const me = await fetch('/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  if (!me.ok) {
    const res = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
    if (res.ok) {
      const j = (await res.json()) as { data?: { accessToken?: string; user?: AuthUser } };
      if (j.data?.accessToken) {
        setAccessToken(j.data.accessToken);
        if (j.data.user) return { user: j.data.user, accessToken: j.data.accessToken };
        const me2 = await fetch('/api/v1/auth/me', {
          headers: { Authorization: `Bearer ${j.data.accessToken}` },
          credentials: 'include',
        });
        if (me2.ok) {
          const mj = (await me2.json()) as { data: AuthUser };
          return { user: mj.data, accessToken: j.data.accessToken };
        }
      }
    }
    setAccessToken(null);
    return { user: null as AuthUser | null };
  }
  const mj = (await me.json()) as { data: AuthUser };
  return { user: mj.data, accessToken: token };
});

export const login = createAsyncThunk(
  'auth/login',
  async (payload: { email: string; password: string }, { rejectWithValue }) => {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'include',
    });
    const j = (await res.json()) as { success?: boolean; data?: { accessToken: string; user: AuthUser }; message?: string };
    if (!res.ok || !j.data?.accessToken) {
      return rejectWithValue(j.message || 'Login failed');
    }
    setAccessToken(j.data.accessToken);
    return { user: j.data.user, accessToken: j.data.accessToken };
  },
);

export const bootstrap = createAsyncThunk(
  'auth/bootstrap',
  async (
    payload: { email: string; password: string; displayName: string; clinicRoles: string[] },
    { rejectWithValue },
  ) => {
    const res = await fetch('/api/v1/auth/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'include',
    });
    const j = (await res.json()) as { success?: boolean; data?: { accessToken: string; user: AuthUser }; message?: string };
    if (!res.ok || !j.data?.accessToken) {
      return rejectWithValue(j.message || 'Setup failed');
    }
    setAccessToken(j.data.accessToken);
    return { user: j.data.user, accessToken: j.data.accessToken };
  },
);

export const refreshSession = createAsyncThunk('auth/refreshSession', async () => {
  const res = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
  if (!res.ok) {
    setAccessToken(null);
    throw new Error('Refresh failed');
  }
  const j = (await res.json()) as { data?: { accessToken: string; user: AuthUser } };
  if (!j.data?.accessToken) {
    setAccessToken(null);
    throw new Error('No token');
  }
  setAccessToken(j.data.accessToken);
  return { user: j.data.user, accessToken: j.data.accessToken };
});

export const logout = createAsyncThunk('auth/logout', async () => {
  await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
  setAccessToken(null);
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<AuthUser | null>) {
      state.user = action.payload;
    },
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(initializeAuth.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(initializeAuth.fulfilled, (state, action) => {
        if (action.payload.user) {
          state.user = action.payload.user;
          state.status = 'authenticated';
        } else {
          state.user = null;
          state.status = 'unauthenticated';
        }
      })
      .addCase(initializeAuth.rejected, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
      })
      .addCase(login.pending, (state) => {
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.status = 'authenticated';
      })
      .addCase(login.rejected, (state, action) => {
        state.error = typeof action.payload === 'string' ? action.payload : 'Login failed';
      })
      .addCase(bootstrap.fulfilled, (state, action) => {
        state.user = action.payload.user;
        state.status = 'authenticated';
      })
      .addCase(bootstrap.rejected, (state, action) => {
        state.error = typeof action.payload === 'string' ? action.payload : 'Setup failed';
      })
      .addCase(refreshSession.fulfilled, (state, action) => {
        if (action.payload?.user) state.user = action.payload.user;
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
      });
  },
});

export const { clearError } = authSlice.actions;
export default authSlice.reducer;
