"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

// Must outlast the closing transitions of .bubble in globals.css.
const CLOSE_MS = 260;
// A tap older than this did not open the bubble (e.g. it opened from the keyboard).
const TAP_MAX_AGE_MS = 800;

let lastTap = { x: 0, y: 0, at: -Infinity };
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (event) => {
    lastTap = { x: event.clientX, y: event.clientY, at: performance.now() };
  }, { capture: true, passive: true });
}

const GLASS: CSSProperties = {
  background: "linear-gradient(145deg, rgba(8,20,20,0.48), rgba(5,15,15,0.62) 56%, rgba(3,10,10,0.54))",
  boxShadow: "0 24px 70px rgba(0,0,0,0.28), 0 6px 22px rgba(0,0,0,0.14), inset 0 0 18px rgba(0,0,0,0.18)",
};

/**
 * Centered glass bubble over a blurred page. It grows out of the tap that
 * opened it and settles back when closed. Keep it rendered and toggle `open`:
 * the last content stays on screen until the closing motion ends.
 */
export function Bubble({ open, onClose, label, className, style, overlayClassName, zIndex = 9999, children }: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Size and layout of the glass panel. */
  className?: string;
  style?: CSSProperties;
  overlayClassName?: string;
  zIndex?: number;
  children: ReactNode;
}) {
  const [present, setPresent] = useState(open);
  const [shown, setShown] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const content = useRef({ children, label });
  if (open) content.current = { children, label };
  if (open && !present) setPresent(true);

  useLayoutEffect(() => {
    if (!open) {
      setShown(false);
      const timer = window.setTimeout(() => setPresent(false), CLOSE_MS);
      return () => window.clearTimeout(timer);
    }
    const panel = panelRef.current;
    if (panel) {
      // offsetLeft/Top ignore the scale, so this is the panel's resting place.
      const fromTap = performance.now() - lastTap.at < TAP_MAX_AGE_MS;
      panel.style.transformOrigin = fromTap ? `${lastTap.x - panel.offsetLeft}px ${lastTap.y - panel.offsetTop}px` : "center";
      // Commit the hidden state first, so the transition always has a start.
      panel.getBoundingClientRect();
    }
    setShown(true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  if (!open && !present) return null;

  return createPortal(
    <div className={cn("bubble fixed inset-0 flex items-center justify-center p-4", overlayClassName)} data-shown={shown || undefined} style={{ zIndex }}>
      {/* A sibling, not a parent, of the panel: fading a blurred parent makes phones redraw both every frame. */}
      <div className="bubble-backdrop smoked-glass-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={content.current.label}
        className={cn("bubble-panel smoked-glass-surface w-full rounded-3xl border border-white/15", className)}
        style={{ ...GLASS, ...style }}
      >
        {content.current.children}
      </div>
    </div>,
    document.body
  );
}
