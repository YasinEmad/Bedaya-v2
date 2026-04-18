import { useEffect, useRef } from 'react';
import { useAuthSession } from "../lib/auth";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calls POST /auth/refresh once per day while the app is open; also on tab focus if stale. */
export function useDailyTokenRefresh() {
  const { refreshSession } = useAuthSession();
  const lastRefreshRef = useRef<number>(Date.now());

  useEffect(() => {
    const run = () => {
      lastRefreshRef.current = Date.now();
      void refreshSession();
    };

    const interval = window.setInterval(run, DAY_MS);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefreshRef.current >= DAY_MS) {
        run();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshSession]);
}
