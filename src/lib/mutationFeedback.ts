import { toast } from "sonner";

type ToastMessages<T> = {
  loading: string;
  success: string | ((result: T) => string);
  error?: string | ((error: unknown) => string);
};

function resolveError(error: unknown): string {
  if (error && typeof error === 'object' && 'name' in error && (error as { name: string }).name === 'ApiError') {
    const apiErr = error as { message?: string };
    return apiErr.message || 'Operation failed';
  }
  if (error instanceof Error && error.message) return error.message;
  return "Operation failed";
}

export async function runWithToast<T>(
  action: () => Promise<T>,
  messages: ToastMessages<T>,
): Promise<T> {
  const id = toast.loading(messages.loading);
  try {
    const result = await action();
    const msg = typeof messages.success === "function" ? messages.success(result) : messages.success;
    toast.success(msg, { id });
    return result;
  } catch (error) {
    const fallback = resolveError(error);
    const msg = messages.error
      ? (typeof messages.error === "function" ? messages.error(error) : messages.error)
      : fallback;
    toast.error(msg || fallback, { id });
    throw error;
  }
}
