import { type RefObject, useEffect, useRef } from "react";

/**
 * When `open` is true, closes the floating UI on the next pointerdown
 * outside `ref` (capture phase so it runs before item clicks are lost to blur).
 */
export function useDismissOnPointerOutside(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  onDismiss: () => void
): void {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const el = ref.current;
      if (el && !el.contains(e.target as Node)) {
        onDismissRef.current();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, ref]);
}
