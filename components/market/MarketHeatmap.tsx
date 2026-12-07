"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CSSProperties } from "react";

import { MARKET_HEATMAP_GROUPS } from "@/lib/marketHeatmap";
import { cn } from "@/lib/utils";
import { formatPercent } from "@/lib/format";
import { DesktopStockDetail } from "@/components/DesktopStockDetail";
import { ErrorState } from "@/components/ErrorState";
import { MarketIcon } from "@/components/MarketIcon";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { ThemeSiteLogo } from "@/components/ThemeSiteLogo";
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

function colorForChange(change: number | null): [number, number, number] {
  const value = change ?? 0;
  const red: [number, number, number] = [238, 42, 21];
  const redOrange: [number, number, number] = [225, 80, 20];
  const orange: [number, number, number] = [235, 137, 18];
  const yellow: [number, number, number] = [215, 186, 22];
  const yellowGreen: [number, number, number] = [113, 188, 26];
  const green: [number, number, number] = [4, 202, 45];
  const blend = (from: [number, number, number], to: [number, number, number], progress: number): [number, number, number] => [
    Math.round(from[0] + (to[0] - from[0]) * progress),
    Math.round(from[1] + (to[1] - from[1]) * progress),
    Math.round(from[2] + (to[2] - from[2]) * progress),
  ];

  if (value <= -2) return red;
  if (value < -0.2) return blend(red, redOrange, (value + 2) / 1.8);
  if (value < 0) return orange;
  if (value <= 0.2) return yellow;
  if (value < 2) return blend(yellowGreen, green, (value - 0.2) / 1.8);
  return green;
}

function drawGlow(
  context: CanvasRenderingContext2D,
  rect: Rectangle,
  color: [number, number, number],
) {
  const radius = Math.max(rect.width, rect.height) * 0.92;
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  const [r, g, b] = color;
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.85)`);
  gradient.addColorStop(0.48, `rgba(${r}, ${g}, ${b}, 0.42)`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  context.fillStyle = gradient;
  context.fillRect(rect.x - radius, rect.y - radius, rect.width + radius * 2, rect.height + radius * 2);
}

function HeatCanvas({
  stocks,
  rectangles,
  width,
  height,
  className,
}: {
  stocks: HeatmapStock[];
  rectangles: Map<string, Rectangle>;
  width: number;
  height: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    for (const stock of stocks) {
      const rect = rectangles.get(stock.symbol);
      if (rect) drawGlow(context, rect, colorForChange(stock.changePercent));
    }
    context.globalCompositeOperation = "source-over";
  }, [height, rectangles, stocks, width]);
  return <canvas ref={ref} className={cn("absolute inset-0 h-full w-full", className)} aria-hidden="true" />;
}

function HeatmapDotGrid({
  containerRef,
  width,
  height,
}: {
  containerRef: { current: HTMLDivElement | null };
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const container = containerRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !container || !context || !width || !height) return;

    // Keep the canvas close to CSS resolution and use a sparse grid. The
    // background is painted once; a short RAF burst runs only after pointer
    // movement, never as a permanent animation loop.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const spacing = width < 640 ? 32 : 28;
    const dotRadius = 0.9;
    const waveRadius = 150;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pointer: { x: number; y: number } | null = null;
    let waveUntil = 0;
    let frameId: number | null = null;
    let lastDraw = 0;

    const draw = (time: number, waveActive: boolean) => {
      context.clearRect(0, 0, width, height);
      context.fillStyle = "rgba(0, 0, 0, 0.58)";
      for (let y = spacing / 2; y < height; y += spacing) {
        for (let x = spacing / 2; x < width; x += spacing) {
          let dotX = x;
          let dotY = y;
          if (waveActive && pointer) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance > 0 && distance < waveRadius) {
              const strength = (1 - distance / waveRadius) ** 2;
              const offset = Math.sin(distance * 0.045 - time * 0.003) * 1.25 * strength;
              dotX += (dx / distance) * offset;
              dotY += (dy / distance) * offset;
            }
          }
          context.beginPath();
          context.arc(dotX, dotY, dotRadius, 0, Math.PI * 2);
          context.fill();
        }
      }
    };

    const animateBriefWave = (time: number) => {
      if (time - lastDraw >= 32) {
        draw(time, time < waveUntil);
        lastDraw = time;
      }
      if (time < waveUntil) {
        frameId = requestAnimationFrame(animateBriefWave);
      } else {
        frameId = null;
        pointer = null;
        draw(time, false);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const bounds = container.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      waveUntil = performance.now() + 360;
      if (frameId === null) frameId = requestAnimationFrame(animateBriefWave);
    };
    const handlePointerLeave = () => {
      waveUntil = 0;
      if (frameId !== null) cancelAnimationFrame(frameId);
      frameId = null;
      pointer = null;
      draw(performance.now(), false);
    };

    draw(0, false);
    container.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    return () => {
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [containerRef, height, width]);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}

function LoadingHeatCanvas({ group, width, height }: { group: string; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const seed = [...group].reduce((total, char) => total + char.charCodeAt(0), 0);
    let frame = 0;
    const paint = (now: number) => {
      const time = now / 1000;
      context.fillStyle = "#342606";
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";
      for (let index = 0; index < 9; index += 1) {
        const angle = time * (0.34 + (index % 3) * 0.05) + index * 1.7 + seed * 0.01;
        const x = width * (0.5 + Math.cos(angle) * (0.22 + (index % 2) * 0.08));
        const y = height * (0.5 + Math.sin(angle * 1.21) * (0.25 + (index % 3) * 0.05));
        const radius = Math.max(width, height) * (0.27 + (index % 3) * 0.035);
        const green = (index + seed) % 2 === 0;
        const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, green ? "rgba(173, 250, 27, 0.5)" : "rgba(255, 48, 3, 0.48)");
        gradient.addColorStop(0.55, green ? "rgba(0, 200, 5, 0.18)" : "rgba(255, 48, 3, 0.17)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        context.fillStyle = gradient;
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      context.globalCompositeOperation = "source-over";
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [group, height, width]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

export function MarketHeatmap({ desktopLayout = false }: { desktopLayout?: boolean }) {
  const [activeGroup, setActiveGroup] = useState(MARKET_HEATMAP_GROUPS[0].id);
  const [stocks, setStocks] = useState<HeatmapStock[]>([]);
  const [loading, setLoading] = useState(true);
  const [previousStocks, setPreviousStocks] = useState<HeatmapStock[] | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [tilesVisible, setTilesVisible] = useState(false);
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
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let revealTimer: number | undefined;
    let transitionTimer: number | undefined;
    setLoading(true);
    setTilesVisible(false);
    setError(null);
    fetch(`/api/market-heatmap?group=${encodeURIComponent(activeGroup)}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json() as { stocks?: HeatmapStock[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Unable to load heatmap.");
        setPreviousStocks(stocks.length ? stocks : null);
        setStocks(payload.stocks ?? []);
        setLoading(false);
        setIsTransitioning(stocks.length > 0);
        revealTimer = window.setTimeout(() => setTilesVisible(true), 180);
        transitionTimer = window.setTimeout(() => {
          setPreviousStocks(null);
          setIsTransitioning(false);
        }, 1200);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load heatmap.");
      })
      .finally(() => { if (!controller.signal.aborted && !revealTimer) setLoading(false); });
    return () => {
      controller.abort();
      if (revealTimer) window.clearTimeout(revealTimer);
      if (transitionTimer) window.clearTimeout(transitionTimer);
    };
  // `stocks` deliberately is not a dependency: it is the exact visual state
  // held in place while the next section is being requested.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroup]);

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
  const previousRectangles = useMemo(() => previousStocks ? makeTreemap(previousStocks, { x: 0, y: 0, width: size.width, height: size.height }) : null, [previousStocks, size]);

  return (
    <section
      className={cn("overflow-hidden bg-black", desktopLayout ? "flex h-[calc(100dvh-var(--header-height,0px))] min-h-0" : "flex h-[100dvh] min-h-0 flex-col")}
      aria-labelledby="market-heatmap-title"
    >
      {/* Desktop uses a watchlist-style selector rail; mobile gets a compact
          title bar followed by a horizontally swipeable group selector. */}
      {desktopLayout ? (
        <aside className="desktop-alert-glass desktop-list-holder m-3 flex w-1/6 shrink-0 flex-col overflow-hidden rounded-3xl border border-white/15">
          <div className="shrink-0 px-6 pb-4 pt-6">
            <p className="mt-2 text-3xl font-semibold tracking-normal text-text-primary">Heatmaps</p>
            <h2 id="market-heatmap-title" className="text-sm font-medium uppercase tracking-[0.18em] text-accent">Market</h2>
          </div>
          <div className="no-scrollbar flex-1 overflow-y-auto px-2 pb-2" role="tablist" aria-label="Market groups" aria-orientation="vertical">
            {MARKET_HEATMAP_GROUPS.map((group) => {
              const isActive = !selectedSymbol && group.id === activeGroup;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => { setSelectedSymbol(null); setDetail(null); setDetailError(null); setActiveGroup(group.id); }}
                  className={cn("desktop-alert-glass desktop-alert-glass-list-item market-heatmap-list-item mx-0.5 my-0.5 flex w-[calc(100%-0.25rem)] items-center gap-3 rounded-3xl border-2 px-4 py-3.5 text-left transition-[filter,border-color,transform,box-shadow] select-none hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0", isActive && "is-selected")}
                >
                  <OptionalSvgIcon name={group.id} selected={isActive} fallbackToBaseWhenSelected className={group.id === "semiconductors" ? "h-6 w-6" : "h-8 w-8"} colorClassName="text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-text-primary">{group.label}</span>
                    <span className="mt-0.5 block text-xs text-text-muted">{group.symbols.length} stocks</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      ) : (
      <>
        <div className="sticky top-0 z-30 shrink-0 px-4 pb-4" style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 -z-10"
            style={{
              height: "calc(100% - 0.75rem)",
              backdropFilter: "blur(var(--phone-list-header-blur))",
              WebkitBackdropFilter: "blur(var(--phone-list-header-blur))",
              backgroundColor: "var(--color-background)",
            }}
          />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 id="market-heatmap-title" className="text-4xl font-bold text-text-primary">Heatmaps</h1>
              <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-accent">Market</p>
            </div>
            <ThemeSiteLogo />
          </div>
        </div>
        <div className="relative z-20 shrink-0 border-b border-white/10 bg-black">
          <div className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-3" role="tablist" aria-label="Market groups">
            {MARKET_HEATMAP_GROUPS.map((group) => (
              <button key={group.id} type="button" role="tab" aria-selected={group.id === activeGroup} onClick={() => setActiveGroup(group.id)} className={cn("inline-flex shrink-0 snap-start items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors", group.id === activeGroup ? "border-accent bg-accent text-on-accent" : "border-border-subtle text-text-muted hover:border-accent/50 hover:text-text-primary")}>
                <OptionalSvgIcon name={group.id} selected={group.id === activeGroup} fallbackToBaseWhenSelected className={group.id === "semiconductors" ? "h-3 w-3" : "h-4 w-4"} colorClassName="text-accent" />
                {group.label}
              </button>
            ))}
          </div>
        </div>
      </>
      )}

      <div className={desktopLayout ? "flex min-h-0 min-w-0 flex-1 flex-col" : "contents"}>
      {selectedSymbol && desktopLayout ? (
        <div ref={detailColumnRef} className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto">
          {detailLoading ? <div className="flex h-full items-center justify-center text-sm text-text-muted">Loading {selectedSymbol}…</div>
            : detailError ? <div className="p-8"><ErrorState title={`Unable to load ${selectedSymbol}`} message={detailError} /></div>
            : detail ? <div className="px-6 py-8"><DesktopStockDetail stock={detail.stock} currentPrice={detail.currentPrice} sentiment={detail.sentiment} metrics={detail.metrics} chartHeightClassName="h-[384px]" earningsCalendarContainerRef={detailColumnRef} hideCursorDateTooltip /></div>
            : null}
        </div>
      ) : <>
      <div ref={areaRef} className={cn("relative flex-1 overflow-hidden border border-white/10 bg-[#342606]", desktopLayout ? "mx-3 mt-3 min-h-0 rounded-3xl" : "min-h-0 rounded-none border-x-0 border-b-0")} role="tabpanel" aria-live="polite">
        {loading && !stocks.length && <LoadingHeatCanvas group={activeGroup} width={size.width} height={size.height} />}
        {!!previousStocks?.length && isTransitioning && previousRectangles && <HeatCanvas stocks={previousStocks} rectangles={previousRectangles} width={size.width} height={size.height} className="heatmap-fade-out" />}
        {!!stocks.length && !error && <HeatCanvas key={activeGroup} stocks={stocks} rectangles={rectangles} width={size.width} height={size.height} className={isTransitioning ? "heatmap-fade-in" : undefined} />}
        {!!stocks.length && !error && <HeatmapDotGrid containerRef={areaRef} width={size.width} height={size.height} />}
        {!loading && !error && <div className="absolute inset-0">
          {stocks.map((stock) => {
            const rect = rectangles.get(stock.symbol);
            if (!rect) return null;
            const gap = 5;
            const compact = rect.width < 130 || rect.height < 94;
            const tileStyle: CSSProperties = {
              left: rect.x + gap,
              top: rect.y + gap,
              width: Math.max(0, rect.width - gap * 2),
              height: Math.max(0, rect.height - gap * 2),
              opacity: tilesVisible ? 1 : 0,
            };
            return (
              <Link key={stock.symbol} href={`/stock/${encodeURIComponent(stock.symbol)}`} onClick={(event) => { if (desktopLayout) { event.preventDefault(); setSelectedSymbol(stock.symbol); } }} className={cn("heatmap-tile absolute flex flex-col overflow-hidden border border-white/10 bg-black/15 p-3 text-left transition-opacity duration-200 hover:z-10 hover:bg-black/30 hover:ring-1 hover:ring-white/50", desktopLayout ? "rounded-3xl" : "rounded-lg")} style={tileStyle} aria-label={`${stock.name} (${stock.symbol}), ${formatPercent(stock.changePercent)}`}>
                <span className={cn("font-bold tracking-tight text-white", compact ? "text-base" : "text-2xl")}>{stock.symbol}</span>
                <span className={cn("mt-1 truncate text-white/70", compact ? "text-xs" : "text-sm")}>{stock.name}</span>
                <span className={cn("mt-auto font-semibold", compact ? "text-sm" : "text-lg", (stock.changePercent ?? 0) >= 0 ? "text-[#adfa1b]" : "text-[#ff7560]")}>{formatPercent(stock.changePercent)}</span>
              </Link>
            );
          })}
        </div>}
        {error && <div className="absolute inset-0 flex items-center justify-center text-sm text-negative">{error}</div>}
      </div>
      <div className={cn("shrink-0", desktopLayout ? "mx-3 mb-3 pt-3" : "hidden")} aria-label="Sector fund">
        {selected.sectorFund && (
          <Link
            href={`/stock/${encodeURIComponent(selected.sectorFund.symbol)}`}
            onClick={(event) => { if (desktopLayout) { event.preventDefault(); setSelectedSymbol(selected.sectorFund!.symbol); } }}
            className="flex min-h-16 w-full items-center justify-between rounded-2xl border border-white/10 bg-panel-muted/70 px-5 text-left transition-colors hover:border-accent/50 hover:bg-panel-muted"
          >
            <span>
              <span className="block text-xs font-medium uppercase tracking-[0.14em] text-text-muted">Sector fund</span>
              <span className="mt-1 block text-sm text-text-primary">{selected.sectorFund.name}</span>
            </span>
            <span className="text-lg font-bold text-accent">{selected.sectorFund.symbol}</span>
          </Link>
        )}
      </div>
      </>}
      </div>
      <style>{`@keyframes heatmap-fade-out { 0% { opacity: 1; } 30% { opacity: .95; } 60% { opacity: .75; } 80% { opacity: .3; } 100% { opacity: 0; } } @keyframes heatmap-fade-in { 0% { opacity: 0; } 30% { opacity: .5; } 60% { opacity: .8; } 80% { opacity: .95; } 100% { opacity: 1; } } .heatmap-fade-out, .heatmap-fade-in { animation: 1200ms cubic-bezier(.4, 0, .2, 1) both; } .heatmap-fade-out { animation-name: heatmap-fade-out; } .heatmap-fade-in { animation-name: heatmap-fade-in; } @media (prefers-reduced-motion: reduce) { .heatmap-tile, .heatmap-fade-out, .heatmap-fade-in { animation: none !important; transition: none !important; } }`}</style>
    </section>
  );
}
