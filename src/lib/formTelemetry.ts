import { useEffect, useRef } from "react";
import { apiFetch, getAccessToken } from "./api";

export type FormTelemetryOutcome = "submitted" | "cancelled" | "abandoned";

const OPEN_URL = "/api/v1/telemetry/form-open";
const CLOSE_URL = "/api/v1/telemetry/form-close";

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function postJsonSilently(url: string, body: unknown) {
  void apiFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    /* swallow telemetry errors so they never affect UX */
  });
}

function sendBeaconClose(sessionId: string) {
  const payload = JSON.stringify({ sessionId, outcome: "abandoned" });
  try {
    const token = getAccessToken();
    void fetch(CLOSE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: payload,
      credentials: "include",
      keepalive: true,
    }).catch(() => {
      /* ignore */
    });
    return;
  } catch {
    /* fall through to sendBeacon as a last resort */
  }
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon(CLOSE_URL, blob);
    }
  } catch {
    /* ignore */
  }
}

export type UseFormTelemetryReturn = {
  /** Mark the current session as a successful submit. Call this in the form's submit success path. */
  markSubmitted: () => void;
};

/**
 * Records an open/close session every time `open` flips false -> true and back.
 * - Sessions where the user never interacts (no input/change/keydown and no submit)
 *   are silently dropped — they never hit the server.
 * - The first interaction backdates `openedAt` to the moment the form actually opened.
 * - On close: POST /telemetry/form-close with the recorded outcome (default "cancelled").
 * - On beforeunload while a session is live: sends a keepalive close with outcome "abandoned".
 */
export function useFormTelemetry(
  formId: string,
  formLabel: string,
  open: boolean,
): UseFormTelemetryReturn {
  const sessionRef = useRef<string | null>(null);
  const openedAtRef = useRef<string | null>(null);
  const interactedRef = useRef<boolean>(false);
  const openSentRef = useRef<boolean>(false);
  const outcomeRef = useRef<FormTelemetryOutcome>("cancelled");
  const lastOpenRef = useRef<boolean>(false);

  useEffect(() => {
    const wasOpen = lastOpenRef.current;
    lastOpenRef.current = open;

    if (!wasOpen && open) {
      sessionRef.current = makeUuid();
      openedAtRef.current = new Date().toISOString();
      interactedRef.current = false;
      openSentRef.current = false;
      outcomeRef.current = "cancelled";
      return;
    }

    if (wasOpen && !open) {
      const sessionId = sessionRef.current;
      const interacted = interactedRef.current;
      const openSent = openSentRef.current;
      const outcome = outcomeRef.current;

      sessionRef.current = null;
      openedAtRef.current = null;
      interactedRef.current = false;
      openSentRef.current = false;
      outcomeRef.current = "cancelled";

      if (!sessionId) return;
      if (!interacted) return;
      if (!openSent) return;

      postJsonSilently(CLOSE_URL, { sessionId, outcome });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const markInteraction = (event: Event) => {
      if (interactedRef.current) return;

      // Ignore programmatic events (e.g. dispatched from React internals)
      if (event.isTrusted === false) return;

      const target = event.target as Node | null;
      // Ignore interactions on the document body itself (e.g. clicks on the
      // backdrop) — we want input/change/keydown to come from inside the form.
      if (event.type === "keydown") {
        const e = event as KeyboardEvent;
        // Pure modifier keys aren't interactions
        if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Escape"].includes(e.key)) {
          return;
        }
      }
      if (event.type === "pointerdown") {
        // Only count pointer events on form controls inside an interactive element
        const el = target as HTMLElement | null;
        if (!el || typeof el.closest !== "function") return;
        const interactive = el.closest(
          "input, textarea, select, button, [role='button'], [role='option'], [role='menuitem'], [role='checkbox'], [role='radio'], [role='switch'], [role='tab'], [contenteditable='true']",
        );
        if (!interactive) return;
      }

      interactedRef.current = true;

      const sessionId = sessionRef.current;
      const openedAt = openedAtRef.current;
      if (sessionId && openedAt && !openSentRef.current) {
        openSentRef.current = true;
        postJsonSilently(OPEN_URL, {
          sessionId,
          formId,
          formLabel,
          openedAt,
        });
      }
    };

    document.addEventListener("keydown", markInteraction, true);
    document.addEventListener("input", markInteraction, true);
    document.addEventListener("change", markInteraction, true);
    document.addEventListener("pointerdown", markInteraction, true);

    return () => {
      document.removeEventListener("keydown", markInteraction, true);
      document.removeEventListener("input", markInteraction, true);
      document.removeEventListener("change", markInteraction, true);
      document.removeEventListener("pointerdown", markInteraction, true);
    };
  }, [open, formId, formLabel]);

  useEffect(() => {
    function handleBeforeUnload() {
      const id = sessionRef.current;
      if (!id) return;
      if (!interactedRef.current) return;
      if (!openSentRef.current) return;
      sendBeaconClose(id);
      sessionRef.current = null;
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    return () => {
      const id = sessionRef.current;
      if (!id) return;
      if (!interactedRef.current) return;
      if (!openSentRef.current) return;
      const outcome = outcomeRef.current;
      sessionRef.current = null;
      postJsonSilently(CLOSE_URL, { sessionId: id, outcome });
    };
  }, []);

  return {
    markSubmitted: () => {
      // Submitting counts as interaction even if no other event fired.
      interactedRef.current = true;
      const sessionId = sessionRef.current;
      const openedAt = openedAtRef.current;
      if (sessionId && openedAt && !openSentRef.current) {
        openSentRef.current = true;
        postJsonSilently(OPEN_URL, {
          sessionId,
          formId,
          formLabel,
          openedAt,
        });
      }
      outcomeRef.current = "submitted";
    },
  };
}
