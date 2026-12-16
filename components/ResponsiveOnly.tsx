"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// Must match Tailwind's `lg` breakpoint.
const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(DESKTOP_QUERY).matches;
// The server can't know the screen size, so it renders both versions (hidden
// by CSS as before). After hydration only the matching one stays mounted.
const getServerSnapshot = () => null;

function useIsDesktop(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, getSnapshot, getServerSnapshot);
}

type Props = { children: ReactNode; className?: string };

/** Mounts its children only on desktop-width screens (lg and up). */
export function DesktopOnly({ children, className }: Props) {
  if (useIsDesktop() === false) return null;
  return <div className={cn("hidden lg:block", className)}>{children}</div>;
}

/** Mounts its children only on phone/tablet-width screens (below lg). */
export function MobileOnly({ children, className }: Props) {
  if (useIsDesktop() === true) return null;
  return <div className={cn("lg:hidden", className)}>{children}</div>;
}
