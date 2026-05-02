import { ApiError } from "./api";

export type ToastErrorPayload = {
  title: string;
  description?: string;
};

function isLikelyNetworkFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const m = error.message.toLowerCase();
  if (error.name === "TypeError" && (m.includes("fetch") || m.includes("network"))) return true;
  if (m.includes("failed to fetch") || m.includes("networkerror") || m.includes("load failed")) return true;
  return false;
}

function statusHint(status: number): string | undefined {
  switch (status) {
    case 400:
      return "Invalid request — check the entered data.";
    case 401:
      return "Sign in again or refresh the page.";
    case 403:
      return "You do not have permission for this action.";
    case 404:
      return "The item was not found — it may have been removed.";
    case 409:
      return "This conflicts with existing data (e.g. duplicate).";
    case 413:
      return "The payload is too large.";
    case 429:
      return "Too many requests — wait a moment and try again.";
    case 500:
    case 502:
    case 503:
    case 504:
      return "Server error — try again later or contact support.";
    default:
      return undefined;
  }
}

function formatDetails(details: unknown): string | undefined {
  if (details === undefined || details === null) return undefined;
  if (typeof details === "string") return details.trim() || undefined;
  if (Array.isArray(details)) {
    const lines = details.map((x) => String(x).trim()).filter(Boolean);
    return lines.length ? lines.join("\n") : undefined;
  }
  if (typeof details === "object") {
    const entries = Object.entries(details as Record<string, unknown>);
    if (entries.length === 0) return undefined;
    if (entries.length <= 8) {
      return entries
        .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join("\n");
    }
    try {
      return JSON.stringify(details);
    } catch {
      return String(details);
    }
  }
  return String(details);
}

/**
 * Turns any thrown value into a Sonner-friendly title + optional description.
 */
export function toastPayloadFromError(
  error: unknown,
  opts?: { fallbackTitle?: string },
): ToastErrorPayload {
  if (error instanceof ApiError) {
    const title =
      error.message.trim() ||
      `Request failed (${error.status})`;
    const detailStr = formatDetails(error.details);
    const genericStatusOnly = /^Request failed:\s*\d+\s*$/i.test(error.message.trim());
    const hint = statusHint(error.status);
    const descriptionParts: string[] = [];
    if (detailStr) descriptionParts.push(detailStr);
    if (genericStatusOnly && hint) descriptionParts.push(hint);
    const description =
      descriptionParts.length > 0 ? descriptionParts.join("\n\n") : undefined;
    return { title, description };
  }

  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return {
        title: "Request cancelled",
        description: "The operation was stopped before it finished.",
      };
    }
    if (isLikelyNetworkFailure(error)) {
      return {
        title: "Could not reach the server",
        description: "Check your internet connection and try again.",
      };
    }
    if (error.message.trim()) {
      return { title: error.message.trim() };
    }
  }

  return {
    title: opts?.fallbackTitle?.trim() || "Something went wrong",
    description: "Try again. If it keeps happening, contact support.",
  };
}

/**
 * Client-side validation summary for forms (bullet list in toast description).
 */
export function formatValidationMessages(messages: string[]): ToastErrorPayload {
  const unique = [...new Set(messages.map((m) => m.trim()).filter(Boolean))];
  if (unique.length === 0) {
    return {
      title: "Some fields are invalid",
      description: "Review the form and correct any highlighted fields.",
    };
  }
  return {
    title: unique.length === 1 ? "Fix the highlighted field" : "Fix the highlighted fields",
    description: unique.map((m) => `• ${m}`).join("\n"),
  };
}

/**
 * Recursively collect user-facing strings from react-hook-form `errors` object.
 */
export function collectFormErrorMessages(errors: Record<string, unknown>): string[] {
  const out: string[] = [];

  function visit(node: unknown): void {
    if (node == null) return;
    if (typeof node === "object" && node !== null && "message" in node) {
      const m = (node as { message?: unknown }).message;
      if (typeof m === "string" && m.trim()) out.push(m.trim());
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (typeof node === "object" && node !== null) {
      for (const v of Object.values(node)) visit(v);
    }
  }

  visit(errors);
  return [...new Set(out)];
}
