/**
 * Focus the first tab-relevant control inside a dialog/drawer/sheet so Tab/Shift+Tab
 * works immediately without a prior click. Skips the drawer header (e.g. close)
 * so the first stop is usually the main form.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function isSkippedOverlayChrome(el: HTMLElement): boolean {
  if (el.closest('[data-slot="drawer-header"]')) return true;
  if (el.closest('[data-slot="dialog-header"]')) return true;
  if (el.closest('[data-slot="sheet-header"]')) return true;
  if (el.closest("[inert]")) return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  return false;
}

function isRoughlyVisible(el: HTMLElement): boolean {
  if (typeof window === "undefined") return true;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rects = el.getClientRects();
  return rects.length > 0;
}

export function focusFirstFieldInOverlayContent(root: HTMLElement): void {
  const elements = root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (isSkippedOverlayChrome(el)) continue;
    if (!isRoughlyVisible(el)) continue;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
    return;
  }
}
