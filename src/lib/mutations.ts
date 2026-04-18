import { useMutation } from "@tanstack/react-query";
import { useAuthSession } from "./auth";

export function useLoginMutation() {
  const auth = useAuthSession();
  return useMutation({
    mutationFn: async (payload: { email: string; password: string }) => auth.login(payload),
  });
}

export function useBootstrapMutation() {
  const auth = useAuthSession();
  return useMutation({
    mutationFn: async (payload: {
      email: string;
      password: string;
      displayName: string;
      clinicRoles: string[];
    }) => auth.bootstrap(payload),
  });
}

export function useRefreshSessionMutation() {
  const auth = useAuthSession();
  return useMutation({
    mutationFn: async () => auth.refreshSession(),
  });
}

export function useLogoutMutation() {
  const auth = useAuthSession();
  return useMutation({
    mutationFn: async () => auth.logout(),
  });
}
