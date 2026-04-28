import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { getAccessToken } from './lib/api';
import { queryKeys } from './lib/queries';

type DashboardDomain = 'patients' | 'labs' | 'pharmacy' | 'clinics';

const DEBOUNCE_MS = 400;

const domainToQueryKey: Record<DashboardDomain, readonly unknown[]> = {
  patients: queryKeys.patients.all,
  labs: queryKeys.labs.all,
  pharmacy: queryKeys.pharmacy.all,
  clinics: queryKeys.clinics.all,
};

async function refreshDomainQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  queryKey: readonly unknown[],
) {
  // Mark stale and also force background refetch for both active and inactive queries.
  await queryClient.invalidateQueries({
    queryKey,
    exact: false,
    refetchType: 'none',
  });
  await queryClient.refetchQueries({
    queryKey,
    exact: false,
    type: 'all',
  });
}

export function RealtimeSync() {
  const queryClient = useQueryClient();
  const pending = useRef<Set<DashboardDomain>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let socket: Socket | null = null;
    let cancelled = false;

    fetch('/api/health')
      .then((r) => {
        if (!r.ok || cancelled) return;
        const token = getAccessToken();
        socket = io({
          path: '/socket.io',
          // Let Socket.IO start with polling and upgrade when possible.
          // This avoids "WebSocket is closed before the connection is established".
          transports: ['polling', 'websocket'],
          auth: {
            token,
          },
        });

        const scheduleFlush = () => {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            if (pending.current.size === 0) return;
            const domains = new Set(pending.current);
            pending.current.clear();
            domains.forEach((domain) => {
              void refreshDomainQueries(queryClient, domainToQueryKey[domain]);
            });
            void refreshDomainQueries(queryClient, queryKeys.report.all);
            void refreshDomainQueries(queryClient, queryKeys.logs.all);
          }, DEBOUNCE_MS);
        };

        socket.on('dashboard:change', (payload: { domain?: DashboardDomain }) => {
          if (payload?.domain) {
            pending.current.add(payload.domain);
          }
          scheduleFlush();
        });

        socket.on('audit:log', () => {
          void refreshDomainQueries(queryClient, queryKeys.logs.all);
        });

        // Handle authentication errors
        socket.on('connect_error', (error: Error) => {
          console.warn('Socket.io connection error:', error.message);
        });

        socket.on('error', (error: Error) => {
          console.warn('Socket.io error:', error.message);
        });
      })
      .catch(() => {
        /* no embedded API (e.g. vite-only dev): skip Socket.IO */
      });

    return () => {
      cancelled = true;
      socket?.close();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [queryClient]);

  return null;
}
