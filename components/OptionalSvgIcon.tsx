"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

type OptionalSvgIconProps = {
  name: string;
  selected?: boolean;
  fallbackToBaseWhenSelected?: boolean;
  className: string;
  colorClassName?: string;
  color?: string;
};

const ERROR_SRC = "/icons/icon-error.svg";

/**
 * Shared, module-level icon cache: every SVG is fetched once per page load and
 * kept as an inline data: URL. Swapping an icon (e.g. star -> star-selected)
 * then never waits on the network or on an image decode, so there is no blank
 * frame. `null` means the file is missing.
 */
const iconCache = new Map<string, string | null>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let cacheVersion = 0;

function notify() {
  cacheVersion += 1;
  listeners.forEach((listener) => listener());
}

function loadIcon(src: string) {
  if (iconCache.has(src) || pending.has(src)) return;
  pending.add(src);
  fetch(src)
    .then(async (response) => {
      const type = response.headers.get("content-type") ?? "";
      if (!response.ok || !type.includes("svg")) return null;
      const text = await response.text();
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    })
    .catch(() => null)
    .then((dataUrl) => {
      pending.delete(src);
      iconCache.set(src, dataUrl);
      notify();
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => cacheVersion;
// Server render and hydration see an empty cache, matching the SSR markup.
const getServerSnapshot = () => -1;

/**
 * Loads user-provided SVGs from public/icons, tinting the SVG through a mask.
 * Missing files fall back to the red `icon-error.svg` marker.
 */
export function OptionalSvgIcon({
  name,
  selected,
  fallbackToBaseWhenSelected = false,
  className,
  colorClassName = "text-accent",
  color,
}: OptionalSvgIconProps) {
  const isSelected = selected === true;
  const baseSrc = `/icons/${name}.svg`;
  const selectedSrc = `/icons/${name}-selected.svg`;
  const src = isSelected ? selectedSrc : baseSrc;
  // A toggleable icon (selected passed at all) preloads both states up front.
  const isToggle = selected !== undefined;

  const version = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = version !== -1;

  useEffect(() => {
    loadIcon(src);
    if (isToggle) loadIcon(isSelected ? baseSrc : selectedSrc);
    if (isSelected && fallbackToBaseWhenSelected) loadIcon(baseSrc);
  }, [baseSrc, fallbackToBaseWhenSelected, isSelected, isToggle, selectedSrc, src]);

  const lookup = (source: string) => (hydrated ? iconCache.get(source) : undefined);
  const primary = lookup(src);
  const base = isSelected && fallbackToBaseWhenSelected ? lookup(baseSrc) : undefined;

  const primaryMissing = primary === null && (!isSelected || !fallbackToBaseWhenSelected || base === null);
  useEffect(() => {
    if (primaryMissing && name !== "icon-error") loadIcon(ERROR_SRC);
  }, [name, primaryMissing]);

  const errorUrl = primaryMissing && name !== "icon-error" ? lookup(ERROR_SRC) : undefined;
  const resolved = primary || base || errorUrl || null;
  const usingErrorIcon = !primary && !base && !!errorUrl;

  // While a new state is still loading, keep showing the previous one instead
  // of blanking the icon.
  const lastShown = useRef<string | null>(null);
  if (resolved) lastShown.current = resolved;
  const visibleUrl = resolved ?? (primary === undefined ? lastShown.current : null);
  const isError = usingErrorIcon || name === "icon-error";

  return (
    <span
      aria-hidden="true"
      className={cn("inline-block shrink-0", isError ? "text-negative" : colorClassName, className)}
      style={{
        // Keep the sized slot in the layout, but hide it until the mask is
        // loaded so a tinted square never flashes during icon loading.
        visibility: visibleUrl ? "visible" : "hidden",
        backgroundColor: visibleUrl ? (isError ? "currentColor" : color ?? "currentColor") : "transparent",
        maskImage: visibleUrl ? `url("${visibleUrl}")` : undefined,
        maskPosition: "center",
        maskRepeat: "no-repeat",
        maskSize: "contain",
        WebkitMaskImage: visibleUrl ? `url("${visibleUrl}")` : undefined,
        WebkitMaskPosition: "center",
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskSize: "contain",
      }}
    />
  );
}
