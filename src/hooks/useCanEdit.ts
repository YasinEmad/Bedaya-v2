import { useAuthSession } from "../lib/auth";

/** False for guest users (view-only). True for staff and admins. */
export function useCanEdit(): boolean {
  const { user } = useAuthSession();
  return Boolean(user && !user.isGuest);
}
