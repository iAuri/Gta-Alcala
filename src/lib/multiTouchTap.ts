/**
 * Multi-touch fast-tap fallback for <button> controls.
 *
 * On mobile browsers (especially Chrome Android and iOS Safari), holding and
 * dragging a captured touch control like the VirtualJoystick with one thumb can
 * cause the browser to suppress or drop the synthetic `click` event for a
 * second finger tapping a HUD or navigation button.
 *
 * This module observes `pointerdown` / `pointerup` in the capture phase for
 * non-mouse pointers on `<button>` elements. If a valid tap finishes and the
 * browser has not emitted a native `click` for that tap within 45ms, we
 * programmatically invoke `button.click()` exactly once without interfering
 * with scrolling gestures (`dist > 24px`) or rapid consecutive taps.
 */

interface ActiveTap {
  btn: HTMLButtonElement;
  startX: number;
  startY: number;
  startTime: number;
}

let initialized = false;

export function initMultiTouchButtonSupport(): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  initialized = true;

  const activeTaps = new Map<number, ActiveTap>();
  const pendingFallbackTimers = new Map<HTMLButtonElement, number>();
  const lastClickAt = new WeakMap<HTMLButtonElement, number>();

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    const target = e.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest('button');
    if (!btn || btn.disabled || btn.dataset.noFastTap === 'true') return;

    activeTaps.set(e.pointerId, {
      btn,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
    });
  };

  const onPointerUp = (e: PointerEvent) => {
    const tap = activeTaps.get(e.pointerId);
    if (!tap) return;
    activeTaps.delete(e.pointerId);

    if (!tap.btn.isConnected || tap.btn.disabled) return;

    const elapsed = performance.now() - tap.startTime;
    if (elapsed > 850) return;

    const dist = Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY);
    if (dist > 24) return;

    const rect = tap.btn.getBoundingClientRect();
    const pad = 16;
    if (
      e.clientX < rect.left - pad ||
      e.clientX > rect.right + pad ||
      e.clientY < rect.top - pad ||
      e.clientY > rect.bottom + pad
    ) {
      return;
    }

    const existingTimer = pendingFallbackTimers.get(tap.btn);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }

    const timer = window.setTimeout(() => {
      pendingFallbackTimers.delete(tap.btn);
      const lastClick = lastClickAt.get(tap.btn) ?? 0;
      // Only skip if a click already fired AFTER this tap began
      if (lastClick >= tap.startTime) return;
      if (!tap.btn.isConnected || tap.btn.disabled) return;
      tap.btn.click();
    }, 45);

    pendingFallbackTimers.set(tap.btn, timer);
  };

  const onPointerCancel = (e: PointerEvent) => {
    activeTaps.delete(e.pointerId);
  };

  const onClick = (e: MouseEvent) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest('button');
    if (!btn) return;

    lastClickAt.set(btn, performance.now());
    const pendingTimer = pendingFallbackTimers.get(btn);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      pendingFallbackTimers.delete(btn);
    }
  };

  const onWindowBlur = () => {
    activeTaps.clear();
  };

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', onPointerCancel, true);
  document.addEventListener('click', onClick, true);
  window.addEventListener('blur', onWindowBlur);
}
