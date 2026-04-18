import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import * as auth from "../../../src/lib/auth";
import type { AuthUser } from "../../../src/lib/types/domain";
import { useCanEdit } from "../../../src/hooks/useCanEdit";

vi.mock("../../../src/lib/auth", () => ({
  useAuthSession: vi.fn(),
}));

const baseUser: AuthUser = {
  _id: "u1",
  email: "user@test.com",
  displayName: "User",
  clinicRoles: [],
  isAdmin: false,
  createdAt: "",
  updatedAt: "",
};

function mockAuthSession(user: AuthUser | null) {
  vi.mocked(auth.useAuthSession).mockReturnValue({
    user,
    status: user ? "authenticated" : "unauthenticated",
    error: null,
    clearError: vi.fn(),
    initializeAuth: vi.fn(),
    login: vi.fn(),
    bootstrap: vi.fn(),
    refreshSession: vi.fn(),
    logout: vi.fn(),
  });
}

describe("useCanEdit (Node/Vitest)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true for non-guest users", () => {
    mockAuthSession({ ...baseUser, isGuest: false });
    const { result } = renderHook(() => useCanEdit());
    expect(result.current).toBe(true);
  });

  it("returns false for guest users", () => {
    mockAuthSession({ ...baseUser, isGuest: true });
    const { result } = renderHook(() => useCanEdit());
    expect(result.current).toBe(false);
  });
});
