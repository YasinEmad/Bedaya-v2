import React, { createContext, useContext, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAccessToken, setAccessToken } from "./api";
import type { AuthUser } from "./types/domain";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthResponse = {
  data?: {
    accessToken?: string;
    user?: AuthUser;
  };
  message?: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  error: string | null;
  clearError: () => void;
  initializeAuth: () => Promise<AuthUser | null>;
  login: (payload: { email: string; password: string }) => Promise<AuthUser>;
  bootstrap: (payload: {
    email: string;
    password: string;
    displayName: string;
    clinicRoles: string[];
  }) => Promise<AuthUser>;
  refreshSession: () => Promise<AuthUser>;
  logout: () => Promise<void>;
};

export const authQueryKey = ["auth", "session"] as const;

async function fetchMe(token: string): Promise<AuthUser | null> {
  const me = await fetch("/api/v1/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
  });
  if (!me.ok) return null;
  const payload = (await me.json()) as { data: AuthUser };
  return payload.data;
}

async function initializeSession(): Promise<AuthUser | null> {
  try {
    let token = getAccessToken();
    if (!token) {
      const res = await fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" });
      if (res.ok) {
        const j = (await res.json()) as AuthResponse;
        if (j.data?.accessToken) {
          token = j.data.accessToken;
          setAccessToken(token);
          if (j.data.user) return j.data.user;
        }
      }
    }

    if (!token) return null;

    let user = await fetchMe(token);
    if (!user) {
      const refreshRes = await fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" });
      if (refreshRes.ok) {
        const refreshed = (await refreshRes.json()) as AuthResponse;
        const freshToken = refreshed.data?.accessToken;
        if (freshToken) {
          setAccessToken(freshToken);
          user = refreshed.data?.user ?? (await fetchMe(freshToken));
        }
      }
    }

    if (!user) {
      setAccessToken(null);
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: authQueryKey,
    queryFn: initializeSession,
    staleTime: 5 * 60 * 1000,
  });

  const loginMutation = useMutation({
    mutationFn: async (payload: { email: string; password: string }) => {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });
      const body = (await res.json()) as AuthResponse;
      if (!res.ok || !body.data?.accessToken || !body.data.user) {
        throw new Error(body.message || "Login failed");
      }
      setAccessToken(body.data.accessToken);
      return body.data.user;
    },
    onSuccess: (user) => {
      setError(null);
      queryClient.setQueryData(authQueryKey, user);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Login failed");
    },
  });

  const bootstrapMutation = useMutation({
    mutationFn: async (payload: {
      email: string;
      password: string;
      displayName: string;
      clinicRoles: string[];
    }) => {
      const res = await fetch("/api/v1/auth/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });
      const body = (await res.json()) as AuthResponse;
      if (!res.ok || !body.data?.accessToken || !body.data.user) {
        throw new Error(body.message || "Setup failed");
      }
      setAccessToken(body.data.accessToken);
      return body.data.user;
    },
    onSuccess: (user) => {
      setError(null);
      queryClient.setQueryData(authQueryKey, user);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Setup failed");
    },
  });

  const refreshMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include" });
      if (!res.ok) {
        setAccessToken(null);
        throw new Error("Refresh failed");
      }
      const body = (await res.json()) as AuthResponse;
      if (!body.data?.accessToken || !body.data.user) {
        setAccessToken(null);
        throw new Error("Refresh failed");
      }
      setAccessToken(body.data.accessToken);
      return body.data.user;
    },
    onSuccess: (user) => {
      setError(null);
      queryClient.setQueryData(authQueryKey, user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/v1/auth/logout", { method: "POST", credentials: "include" });
      setAccessToken(null);
    },
    onSuccess: () => {
      setError(null);
      queryClient.setQueryData(authQueryKey, null);
    },
  });

  const value = useMemo<AuthContextValue>(() => {
    const status: AuthStatus = sessionQuery.isPending
      ? "loading"
      : sessionQuery.data
        ? "authenticated"
        : "unauthenticated";

    return {
      user: sessionQuery.data ?? null,
      status,
      error,
      clearError: () => setError(null),
      initializeAuth: async () => {
        const user = await queryClient.fetchQuery({
          queryKey: authQueryKey,
          queryFn: initializeSession,
        });
        return user ?? null;
      },
      login: async (payload) => loginMutation.mutateAsync(payload),
      bootstrap: async (payload) => bootstrapMutation.mutateAsync(payload),
      refreshSession: async () => refreshMutation.mutateAsync(),
      logout: async () => logoutMutation.mutateAsync(),
    };
  }, [
    sessionQuery.isPending,
    sessionQuery.data,
    error,
    queryClient,
    loginMutation,
    bootstrapMutation,
    refreshMutation,
    logoutMutation,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthSession(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuthSession must be used within <AuthProvider>");
  return ctx;
}
