export const NAV_START_EVENT = "recall:nav-start";

export function emitNavStart() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
}
