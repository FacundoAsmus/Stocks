"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { MouseEvent } from "react";

import { MARKET_HEATMAP_GROUPS } from "@/lib/marketHeatmap";
import { blendHeatGrids, buildHeatGrid, HEAT_SCALE_GRADIENT, heatColor, heatForChange, paintHeatGrid, type HeatGrid } from "@/lib/heatField";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";
import { StockAIChat } from "@/components/mobile/StockAIChat";
import { DesktopStockDetail } from "@/components/DesktopStockDetail";
import { ErrorState } from "@/components/ErrorState";
import type { getStockDetail } from "@/lib/finnhub";

type StockDetail = Awaited<ReturnType<typeof getStockDetail>>;
type DetailPayload = {
  stock: StockDetail;
  currentPrice: number;
  sentiment: { score: number; drivers: string[] };
  metrics: Record<string, number | string | null> | undefined;
};

type HeatmapStock = {
  symbol: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  weight: number;
};

type Rectangle = { x: number; y: number; width: number; height: number };

function makeTreemap(items: HeatmapStock[], bounds: Rectangle): Map<string, Rectangle> {
  const output = new Map<string, Rectangle>();
  const place = (group: HeatmapStock[], box: Rectangle) => {
    if (!group.length) return;
    if (group.length === 1) { output.set(group[0].symbol, box); return; }

    const total = group.reduce((sum, item) => sum + Math.max(item.weight, 1), 0);
    let splitAt = 1;
    let leftWeight = Math.max(group[0].weight, 1);
    while (splitAt < group.length - 1 && leftWeight < total / 2) {
      leftWeight += Math.max(group[splitAt].weight, 1);
      splitAt += 1;
    }
    const ratio = Math.min(0.8, Math.max(0.2, leftWeight / total));
    const first = group.slice(0, splitAt);
    const second = group.slice(splitAt);
    if (box.width >= box.height) {
      const width = box.width * ratio;
      place(first, { x: box.x, y: box.y, width, height: box.height });
      place(second, { x: box.x + width, y: box.y, width: box.width - width, height: box.height });
    } else {
      const height = box.height * ratio;
      place(first, { x: box.x, y: box.y, width: box.width, height });
      place(second, { x: box.x, y: box.y + height, width: box.width, height: box.height - height });
    }
  };
  place([...items].sort((a, b) => b.weight - a.weight), bounds);
  return output;
}

const MORPH_MS = 1400;
// Building a grid is the slow part, so the drift builds one per step and
// blends toward it on every frame in between.
const DRIFT_STEP_MS = 600;
const DRIFT_FRAME_MS = 32;
const DRIFT_SPEED = 1 / 9000;
const GROUP_CACHE_MS = 60_000;
// Dark text reads on every color of the gradient; white disappears on the yellow.
const HEAT_INK = "#0b0b0d";

function HeatCanvas({ stocks, rectangles, width, height }: {
  stocks: HeatmapStock[];
  rectangles: Map<string, Rectangle>;
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const shownRef = useRef<HeatGrid | null>(null);
  const phaseRef = useRef(3);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !width || !height) return;
    const sources = stocks.flatMap((stock) => {
      const rect = rectangles.get(stock.symbol);
      return rect ? [{ ...rect, heat: heatForChange(stock.changePercent) }] : [];
    });
    if (!sources.length) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const previous = shownRef.current;
    let target = buildHeatGrid(sources, width, height, phaseRef.current);
    const show = (grid: HeatGrid) => {
      shownRef.current = grid;
      paintHeatGrid(canvas, grid);
    };
    if (still) { show(target); return; }

    // Changing group melts the image on screen into the new one. A resized or
    // first image has nothing to melt from, so it starts by drifting.
    let morphing = !!previous && previous.columns === target.columns && previous.rows === target.rows;
    let from = morphing && previous ? previous : target;
    let start = performance.now();
    let lastPaint = -Infinity;
    let frame = 0;
    if (!morphing) show(target);

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!morphing && now - lastPaint < DRIFT_FRAME_MS) return;
      lastPaint = now;
      const progress = Math.max(0, Math.min(1, (now - start) / (morphing ? MORPH_MS : DRIFT_STEP_MS)));
      show(blendHeatGrids(from, target, morphing ? (1 - Math.cos(Math.PI * progress)) / 2 : progress));
      if (progress < 1) return;
      morphing = false;
      from = target;
      phaseRef.current += DRIFT_STEP_MS * DRIFT_SPEED;
      target = buildHeatGrid(sources, width, height, phaseRef.current);
      start = now;
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [height, rectangles, stocks, width]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

function StockLabels({ stocks, rectangles, large, leaving = false, onOpen }: {
  stocks: HeatmapStock[];
  rectangles: Map<string, Rectangle>;
  large: boolean;
  leaving?: boolean;
  onOpen: (event: MouseEvent, symbol: string) => void;
}) {
  return (
    <div className={cn("absolute inset-0", leaving ? "market-heat-leave pointer-events-none" : "market-heat-enter")} aria-hidden={leaving || undefined} inert={leaving}>
      {stocks.map((stock) => {
        const rect = rectangles.get(stock.symbol);
        if (!rect) return null;
        const fontSize = large
          ? Math.max(18, Math.min(54, rect.width / 6, rect.height / 5))
          : Math.max(12, Math.min(30, rect.width / 4.6, rect.height / 3.6));
        return (
          <Link
            key={stock.symbol}
            href={`/stock/${encodeURIComponent(stock.symbol)}`}
            onClick={(event) => onOpen(event, stock.symbol)}
            className="market-heat-stock absolute flex flex-col items-center justify-center text-center font-semibold leading-[1.12] tracking-tight"
            style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, color: HEAT_INK, fontSize }}
            aria-label={`${stock.name} (${stock.symbol}), ${formatPercent(stock.changePercent)}`}
          >
            <span>{stock.symbol}</span>
            <span className="font-medium tabular-nums tracking-normal" style={{ fontSize: Math.max(rect.width < 64 ? 11 : 14, fontSize * 0.56) }}>{formatPercent(stock.changePercent)}</span>
          </Link>
        );
      })}
    </div>
  );
}

function temperatureWord(change: number) {
  if (change > 0.8) return "Hot";
  if (change > 0.3) return "Warm";
  if (change > -0.1) return "Mild";
  if (change > -0.7) return "Cool";
  return "Cold";
}

function HeatScale({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 text-[13px] tabular-nums", className)} aria-hidden="true">
      <span>-2%</span>
      <span className="h-2 w-20 rounded-full lg:w-28" style={{ background: HEAT_SCALE_GRADIENT }} />
      <span>+2%</span>
    </div>
  );
}

// Kept between visits so coming back shows the map at once instead of loading again.
const groupCache = new Map<string, { stocks: HeatmapStock[]; at: number }>();
let lastSectorChanges: Record<string, number | null> = {};

export function MarketHeatmap({ desktopLayout = false }: { desktopLayout?: boolean }) {
  const [activeGroup, setActiveGroup] = useState(MARKET_HEATMAP_GROUPS[0].id);
  // The group on screen and the one it replaced, whose names fade out.
  const [view, setView] = useState<{ id: number; stocks: HeatmapStock[]; leaving: HeatmapStock[] }>(() => ({ id: 0, stocks: groupCache.get(MARKET_HEATMAP_GROUPS[0].id)?.stocks ?? [], leaving: [] }));
  const { stocks, leaving: leavingStocks } = view;
  const [loading, setLoading] = useState(true);
  const [sectorChanges, setSectorChanges] = useState(lastSectorChanges);
  const [error, setError] = useState<string | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const detailColumnRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = areaRef.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  // The heatmap unmounts while a stock is open, so measure it again on return.
  }, [selectedSymbol]);

  useEffect(() => {
    const controller = new AbortController();
    const show = (next: HeatmapStock[]) => {
      setView((current) => current.stocks === next ? current : { id: current.id + 1, stocks: next, leaving: current.stocks });
      setLoading(false);
    };
    setError(null);
    const cached = groupCache.get(activeGroup);
    if (cached && Date.now() - cached.at < GROUP_CACHE_MS) {
      show(cached.stocks);
      return;
    }
    // The old group stays on screen until the new one is ready to blend in.
    setLoading(true);
    fetch(`/api/market-heatmap?group=${encodeURIComponent(activeGroup)}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { stocks?: HeatmapStock[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Unable to load heatmap.");
        const next = payload.stocks ?? [];
        if (next.length) groupCache.set(activeGroup, { stocks: next, at: Date.now() });
        show(next);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Unable to load heatmap.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [activeGroup]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/market-heatmap/sectors", { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ changes?: Record<string, number | null> }> : null)
      .then((payload) => { if (payload?.changes) { lastSectorChanges = payload.changes; setSectorChanges(payload.changes); } })
      // The heatmap still works without sector temperatures.
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function handleMarketPreview(event: Event) {
      const symbol = (event as CustomEvent<string>).detail?.trim().toUpperCase();
      if (symbol) setSelectedSymbol(symbol);
    }
    window.addEventListener("market-preview-symbol", handleMarketPreview);
    return () => window.removeEventListener("market-preview-symbol", handleMarketPreview);
  }, []);

  useEffect(() => {
    if (!selectedSymbol) return;
    // Otherwise the old names would flash again when the heatmap comes back.
    setView((current) => ({ ...current, leaving: [] }));
    const symbol = selectedSymbol;
    const controller = new AbortController();
    async function loadDetail() {
      setDetailLoading(true);
      setDetailError(null);
      detailColumnRef.current?.scrollTo({ top: 0 });
      try {
        const response = await fetch(`/api/stock-detail?symbol=${encodeURIComponent(symbol)}&refresh=1`, { signal: controller.signal, cache: "no-store" });
        const payload = await response.json() as DetailPayload & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? `Unable to load ${symbol}.`);
        setDetail(payload);
      } catch (reason) {
        if (!controller.signal.aborted) setDetailError(reason instanceof Error ? reason.message : `Unable to load ${symbol}.`);
      } finally {
        if (!controller.signal.aborted) setDetailLoading(false);
      }
    }
    loadDetail();
    return () => controller.abort();
  }, [selectedSymbol]);

  const selected = MARKET_HEATMAP_GROUPS.find((group) => group.id === activeGroup) ?? MARKET_HEATMAP_GROUPS[0];
  const rectangles = useMemo(() => makeTreemap(stocks, { x: 0, y: 0, width: size.width, height: size.height }), [size, stocks]);
  const leavingRectangles = useMemo(() => makeTreemap(leavingStocks, { x: 0, y: 0, width: size.width, height: size.height }), [leavingStocks, size]);
  const selectedChange = sectorChanges[selected.id] ?? null;

  function openStock(event: MouseEvent, symbol: string) {
    if (!desktopLayout) return;
    event.preventDefault();
    setSelectedSymbol(symbol);
  }

  // Links take their color inline: the global `a` rule overrides text classes.
  const heading = (
    <div key={selected.id} className="market-heat-title">
      <h1 id="market-heatmap-title" className={cn("truncate text-4xl font-bold", desktopLayout ? "text-[#0b0b0d]" : "text-text-primary")}>{selected.label}</h1>
      <div className={cn("mt-1 flex items-center gap-x-5", !desktopLayout && "justify-between")}>
        <Link
          href={`/stock/${encodeURIComponent(selected.sectorFund.symbol)}`}
          onClick={(event) => openStock(event, selected.sectorFund.symbol)}
          className="pointer-events-auto whitespace-nowrap text-base font-medium underline-offset-4 hover:underline"
          style={{ color: desktopLayout ? HEAT_INK : "var(--color-text-muted)" }}
          aria-label={`${selected.sectorFund.name}, ${formatPercent(selectedChange)}`}
        >
          {selectedChange === null ? selected.sectorFund.symbol : `${temperatureWord(selectedChange)}, ${selected.sectorFund.symbol} ${formatPercent(selectedChange)}`}
        </Link>
        <HeatScale className={cn("shrink-0", desktopLayout ? "text-[#0b0b0d]" : "text-text-muted")} />
      </div>
    </div>
  );

  return (
    <section
      className={cn("market-heat-page flex min-h-0 flex-col overflow-hidden bg-black", desktopLayout ? "h-[calc(100dvh-var(--header-height,0px))]" : "h-[100dvh]")}
      style={desktopLayout ? undefined : { paddingBottom: "calc(max(env(safe-area-inset-bottom) - 1rem, 0px) + 4.35rem)" }}
      aria-labelledby={selectedSymbol && desktopLayout ? undefined : "market-heatmap-title"}
    >
      {!desktopLayout && (
        <div className="shrink-0 px-4 pb-3" style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
          {heading}
        </div>
      )}

      {selectedSymbol && desktopLayout ? (
        <div ref={detailColumnRef} className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto">
          {detailLoading ? <div className="flex h-full items-center justify-center text-sm text-text-muted">Loading {selectedSymbol}…</div>
            : detailError ? <div className="p-8"><ErrorState title={`Unable to load ${selectedSymbol}`} message={detailError} /></div>
            : detail ? <div className="px-6 py-8"><DesktopStockDetail stock={detail.stock} currentPrice={detail.currentPrice} sentiment={detail.sentiment} metrics={detail.metrics} chartHeightClassName="h-[384px]" earningsCalendarContainerRef={detailColumnRef} hideCursorDateTooltip />
              {/* No pill here; it opens from "Ask Warrent" in the metric bubbles. */}
              <StockAIChat stock={detail.stock} currentPrice={detail.currentPrice} sentiment={detail.sentiment} metrics={detail.metrics} hideTrigger /></div>
            : null}
        </div>
      ) : (
        <div ref={areaRef} className="relative min-h-0 flex-1 overflow-hidden" role="tabpanel" aria-live="polite" aria-busy={loading}>
          {!stocks.length && !error && <div className="market-heat-loading absolute inset-0" style={{ background: HEAT_SCALE_GRADIENT }} />}
          {!!stocks.length && !error && <HeatCanvas stocks={stocks} rectangles={rectangles} width={size.width} height={size.height} />}
          {!error && !!leavingStocks.length && <StockLabels key={`leaving-${view.id}`} stocks={leavingStocks} rectangles={leavingRectangles} large={desktopLayout} leaving onOpen={openStock} />}
          {!error && !!stocks.length && <StockLabels key={view.id} stocks={stocks} rectangles={rectangles} large={desktopLayout} onOpen={openStock} />}
          {desktopLayout && (
            <div className="pointer-events-none absolute left-6 top-5">
              {heading}
            </div>
          )}
          {error && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-negative">{error}</div>}
        </div>
      )}

      <div className="no-scrollbar relative z-30 flex shrink-0 overflow-x-auto bg-black" role="tablist" aria-label="Market groups">
        {MARKET_HEATMAP_GROUPS.map((group) => {
          const isActive = !(selectedSymbol && desktopLayout) && group.id === activeGroup;
          const change = sectorChanges[group.id] ?? null;
          return (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={(event) => { setSelectedSymbol(null); setDetail(null); setDetailError(null); setActiveGroup(group.id); event.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); }}
              className={cn("relative flex-auto whitespace-nowrap px-3 pb-2.5 pt-4 text-left text-sm font-semibold lg:px-2 lg:text-[13px] leading-tight transition-colors duration-500", isActive ? "bg-accent text-on-accent" : "text-text-primary hover:bg-panel-muted")}
            >
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5" style={{ background: change === null ? "var(--color-border-subtle)" : heatColor(heatForChange(change)) }} />
              {group.label}
              <span className={cn("mt-0.5 block font-medium tabular-nums", isActive ? "opacity-70" : "text-text-muted")}>{change === null ? "\u2013" : formatPercent(change)}</span>
            </button>
          );
        })}
      </div>
      <style>{`@keyframes market-heat-fade { from { opacity: 0; } } .market-heat-enter { animation: market-heat-fade 800ms ease-in-out 350ms backwards; } .market-heat-leave { animation: market-heat-fade 550ms ease-in-out reverse forwards; } .market-heat-title { animation: market-heat-fade 600ms ease-out; } .market-heat-stock > span { transition: transform 200ms ease; } @media (hover: hover) { .market-heat-stock:hover > span { transform: scale(1.06); } } .market-heat-stock:focus-visible { outline: 2px solid #0b0b0d; outline-offset: -6px; border-radius: 1rem; } @keyframes market-heat-loading { 50% { opacity: .55; } } .market-heat-loading { filter: blur(40px); transform: scale(1.2); animation: market-heat-loading 1.8s ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { .market-heat-stock > span { transition: none; } .market-heat-enter, .market-heat-title { animation: none; } .market-heat-leave { display: none; } .market-heat-loading { animation: none; } }`}</style>
    </section>
  );
}
