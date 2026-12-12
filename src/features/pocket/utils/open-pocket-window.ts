/** Default dimensions for the floating desktop Pocket window. */
export const POCKET_POPUP_WIDTH = 400;
export const POCKET_POPUP_HEIGHT = 680;
export const POCKET_POPUP_NAME = "nextreset-pocket";

/**
 * Builds the `window.open` feature string for a compact, resizable desktop
 * Pocket window positioned near the right edge of the current screen when
 * screen metrics are available.
 */
export function buildPocketPopupFeatures(
  screenWidth?: number,
  screenAvailLeft = 0,
  screenAvailTop = 0,
): string {
  const base = [
    "popup=yes",
    `width=${POCKET_POPUP_WIDTH}`,
    `height=${POCKET_POPUP_HEIGHT}`,
    "resizable=yes",
    "scrollbars=yes",
  ];

  if (
    typeof screenWidth === "number" &&
    Number.isFinite(screenWidth) &&
    screenWidth > POCKET_POPUP_WIDTH
  ) {
    const left = Math.max(
      screenAvailLeft,
      screenAvailLeft + screenWidth - POCKET_POPUP_WIDTH - 24,
    );
    const top = Math.max(screenAvailTop, screenAvailTop + 48);
    base.push(`left=${Math.round(left)}`, `top=${Math.round(top)}`);
  }

  return base.join(",");
}

/**
 * Opens `/pocket` in a compact floating browser window. Returns `true` when
 * the browser allowed the popup and `false` if blocked (so callers can fall
 * back or inform the user).
 */
export function openPocketPopup(): boolean {
  if (typeof window === "undefined") return false;

  const screenWithAvail = window.screen as Screen & {
    availLeft?: number;
    availTop?: number;
  };
  const features = buildPocketPopupFeatures(
    window.screen?.availWidth,
    screenWithAvail.availLeft ?? 0,
    screenWithAvail.availTop ?? 0,
  );

  // Use a named window without `noopener` only for our own same-origin `/pocket`
  // route so repeated clicks focus the existing floating window instead of
  // spawning duplicates.
  const popup = window.open("/pocket", POCKET_POPUP_NAME, features);
  if (!popup) return false;

  popup.focus();
  return true;
}
