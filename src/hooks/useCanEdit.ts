import { useAppSelector } from '../store/hooks';

/** False for guest users (view-only). True for staff and admins. */
export function useCanEdit(): boolean {
  const user = useAppSelector((s) => s.auth.user);
  return Boolean(user && !user.isGuest);
}
