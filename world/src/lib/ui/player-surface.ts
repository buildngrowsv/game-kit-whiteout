"use client";

/** Keep keyboard input and focus on one standalone player, even in a sandbox. */
export function bindPlayerFocus(canvas: HTMLCanvasElement, signal: AbortSignal, input: () => void) {
  canvas.addEventListener("keydown", input, { signal, capture: true });
  // Entering the playfield via Tab retains the browser focus ring. A
  // pointer player steering with keys need not see a permanent blue frame.
  canvas.addEventListener("blur", () => { canvas.style.removeProperty("outline"); }, { signal });
  canvas.addEventListener("pointerdown", () => {
    input();
    canvas.style.outline = "none";
    canvas.focus({ preventScroll: true });
  }, { signal, capture: true });
}

/** Capture one drag and release it on cancellation, suspension or transfer. */
export function bindPlayerDrag(
  canvas: HTMLCanvasElement, signal: AbortSignal,
  enabled: () => boolean, move: (dx: number, dy: number) => void,
) {
  const events = { signal };
  let pointer: number | null = null, x = 0, y = 0;

  function release() {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
  }
  canvas.addEventListener("pointerdown", event => {
    if (pointer !== null || event.button !== 0 || !enabled()) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    x = event.clientX;
    y = event.clientY;
  }, events);
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    move(event.clientX - x, event.clientY - y);
    x = event.clientX;
    y = event.clientY;
  }, events);
  const end = (event: PointerEvent) => {
    if (event.pointerId === pointer) release();
  };
  canvas.addEventListener("pointerup", end, events);
  canvas.addEventListener("pointercancel", end, events);
  canvas.addEventListener("lostpointercapture", end, events);
  signal.addEventListener("abort", release, { once: true });
  return release;
}

/** Local panels in exported players have no document overlay stack. */
export function bindPlayerPanelDismiss(
  root: HTMLElement, panel: HTMLElement, signal: AbortSignal, dismiss: () => void,
) {
  const outside = (event: Event) => {
    if (!event.composedPath().includes(panel)) dismiss();
  };
  root.addEventListener("pointerdown", outside, { signal, capture: true });
  root.addEventListener("focusin", outside, { signal });
}
