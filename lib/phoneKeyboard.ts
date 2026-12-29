"use client";

import { useEffect, useState } from "react";

/** Smaller gaps come from Safari's own toolbars, not a keyboard. */
const MIN_KEYBOARD_PX = 80;

/** Height in px that the on-screen keyboard covers, or 0. Tracked only while `active`. */
export function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      setInset(window.innerHeight - viewport.height > MIN_KEYBOARD_PX ? Math.max(0, Math.round(covered)) : 0);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      setInset(0);
    };
  }, [active]);
  return active ? inset : 0;
}

/** True when some element between the finger and the page can still scroll this way. */
function canScroll(target: EventTarget | null, dx: number, dy: number) {
  const sideways = Math.abs(dx) > Math.abs(dy);
  for (let node = target instanceof Element ? target : null; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (!/auto|scroll/.test(sideways ? style.overflowX : style.overflowY)) continue;
    const position = sideways ? node.scrollLeft : node.scrollTop;
    const room = sideways ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight;
    // A reversed list, like the search results, counts from 0 at its end down to -room.
    const first = !sideways && style.flexDirection === "column-reverse" ? -room : 0;
    const delta = sideways ? dx : dy;
    // A finger moving down (positive) scrolls toward the start.
    if (delta > 0 ? position > first + 1 : position < first + room - 1) return true;
  }
  return false;
}

/**
 * Stops drags from moving the page while a typing bar is open. `overflow: hidden`
 * is not enough: iPhone still lets a finger pan the page behind the keyboard,
 * which drags the bar out of place. Lists inside the overlay keep scrolling.
 */
export function useBlockPageDrag(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let start = { x: 0, y: 0 };
    let blocked: boolean | null = null;
    const onStart = (event: TouchEvent) => {
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      blocked = null;
    };
    const onMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      // Decided once per drag, on its first movement.
      blocked ??= !canScroll(event.target, event.touches[0].clientX - start.x, event.touches[0].clientY - start.y);
      if (blocked && event.cancelable) event.preventDefault();
    };
    document.addEventListener("touchstart", onStart, { passive: true, capture: true });
    document.addEventListener("touchmove", onMove, { passive: false, capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
    };
  }, [active]);
}

/** For a typing bar's onTouchEnd: raise the keyboard without Safari scrolling the page to the input. */
export function focusWithoutScroll(event: React.TouchEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  if (document.activeElement === input) return;
  event.preventDefault();
  input.focus({ preventScroll: true });
}
