import { toast } from "sonner";
import { toastPayloadFromError } from "./userFacingError";

type ToastMessages<T> = {
  loading: string;
  success: string | ((result: T) => string);
  error?: string | ((error: unknown) => string);
};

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
    const payload = toastPayloadFromError(error);
    if (messages.error) {
      if (typeof messages.error === "function") {
        toast.error(messages.error(error), { id });
      } else {
        toast.error(messages.error, { id, description: payload.description });
      }
    } else {
      toast.error(payload.title, { id, description: payload.description });
    }
    throw error;
  }
}
