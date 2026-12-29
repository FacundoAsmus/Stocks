"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { AnimationEvent, TransitionEvent } from "react";
import { usePathname } from "next/navigation";

import { StockPageSkeleton } from "@/components/mobile/StockPageSkeleton";
import { snapshotPage, type PageSnapshot } from "@/lib/pageSnapshot";

type SheetRun = {
  phase: "idle" | "entering" | "entered" | "fading" | "exiting";
  /** The stock page has mounted underneath the sheet. */
  ready: boolean;
  animationDone: boolean;
  id: number;
};

const IDLE: SheetRun = { phase: "idle", ready: false, animationDone: false, id: 0 };
// If the stock page never arrives (offline, for example), give the old page back.
const ENTER_TIMEOUT_MS = 12_000;

function isStockPath(path: string) {
  return path.startsWith("/stock/");
}

function isEntering(run: SheetRun) {
  return run.phase === "entering" || run.phase === "entered" || run.phase === "fading";
}

/**
 * Phone: a stock opens as a sheet that rises on the tap itself, without waiting
 * for the route, and closes as a copy of its page that slides back down.
 */
export function StockSheet() {
  const pathname = usePathname();
  const [observedPath, setObservedPath] = useState(pathname);
  const [run, setRun] = useState<SheetRun>(IDLE);
  const [exitSnapshot, setExitSnapshot] = useState<PageSnapshot | null>(null);
  const [underlaySnapshot, setUnderlaySnapshot] = useState<PageSnapshot | null>(null);

  // Update the transition during render so the sheet is present in the same
  // commit as the route change, without an effect-driven flash underneath.
  if (observedPath !== pathname) {
    const wasStock = isStockPath(observedPath);
    const isStock = isStockPath(pathname);
    setObservedPath(pathname);
    // Without a copy (the browser's own back gesture) there is nothing to slide down.
    if (wasStock && !isStock) setRun((current) => exitSnapshot ? { ...IDLE, phase: "exiting", id: current.id + 1 } : IDLE);
  }

  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-stock-sheet", run.phase !== "idle");
    return () => document.documentElement.removeAttribute("data-stock-sheet");
  }, [run.phase]);

  useEffect(() => {
    const begin = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) return;
      if (isStockPath(pathname)) {
        const page = document.querySelector<HTMLElement>(".stock-page-real-frame");
        if (page) setExitSnapshot(snapshotPage(page, [...document.querySelectorAll<HTMLElement>("[data-stock-floating]")]));
        return;
      }
      const page = document.querySelector<HTMLElement>("main");
      if (!page) return;
      setExitSnapshot(null);
      setUnderlaySnapshot(snapshotPage(page));
      setRun((current) => ({ ...IDLE, phase: "entering", id: current.id + 1 }));
    };
    const onDocumentClick = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!link || (link.target && link.target !== "_self")) return;
      let target: URL;
      try { target = new URL(link.href, window.location.href); } catch { return; }
      if (target.origin !== window.location.origin) return;
      if (isStockPath(pathname) !== isStockPath(target.pathname)) begin();
    };
    window.addEventListener("stock-sheet-capture-page", begin);
    document.addEventListener("click", onDocumentClick, true);
    return () => {
      window.removeEventListener("stock-sheet-capture-page", begin);
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, [pathname]);

  useEffect(() => {
    if (run.phase !== "entered" || run.ready) return;
    const timer = window.setTimeout(() => setRun(IDLE), ENTER_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [run.phase, run.ready]);

  // Page copies are large, so let go of them once the motion is over.
  useEffect(() => {
    if (run.phase !== "idle") return;
    setUnderlaySnapshot(null);
    if (!isStockPath(pathname)) setExitSnapshot(null);
  }, [run.phase, pathname]);

  useEffect(() => {
    const onStockPageReady = () => {
      setRun((current) => isEntering(current)
        ? { ...current, ready: true, phase: current.animationDone ? "fading" : current.phase }
        : current);
    };
    window.addEventListener("stock-page-ready", onStockPageReady);
    return () => window.removeEventListener("stock-page-ready", onStockPageReady);
  }, []);

  const mountUnderlay = useCallback((node: HTMLDivElement | null) => { if (node) underlaySnapshot?.mount(node); }, [underlaySnapshot]);
  const mountExit = useCallback((node: HTMLDivElement | null) => { if (node) exitSnapshot?.mount(node); }, [exitSnapshot]);

  function onAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    setRun((current) => {
      if (current.phase === "exiting") return { ...IDLE, id: current.id };
      if (current.phase !== "entering") return current;
      return { ...current, animationDone: true, phase: current.ready ? "fading" : "entered" };
    });
  }

  function onTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== "opacity") return;
    setRun((current) => current.phase === "fading" ? { ...IDLE, id: current.id } : current);
  }

  if (run.phase === "idle") return null;

  return (
    <>
      {isEntering(run) && run.phase !== "fading" && (
        <div ref={mountUnderlay} className="stock-sheet-underlay fixed inset-0 z-[54] overflow-hidden lg:hidden" aria-hidden="true" />
      )}
      {run.phase !== "fading" && <div key={`dim-${run.id}`} className="stock-sheet-dim fixed inset-0 z-[1100] lg:hidden" data-phase={run.phase} aria-hidden="true" />}
      <div
        key={run.id}
        className="stock-sheet-card fixed inset-0 z-[1101] overflow-hidden rounded-t-3xl border border-white/15 bg-background shadow-2xl lg:hidden"
        data-phase={run.phase}
        onAnimationEnd={onAnimationEnd}
        onTransitionEnd={onTransitionEnd}
        aria-hidden="true"
      >
        {run.phase === "exiting" ? <div ref={mountExit} className="absolute inset-0" /> : <StockPageSkeleton />}
      </div>
    </>
  );
}
