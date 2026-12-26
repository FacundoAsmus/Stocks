"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Reorder, useDragControls } from "framer-motion";

import { SECTOR_ETFS } from "@/components/market/EtfList";
import { StockLogo } from "@/components/StockLogo";
import { formatPercent } from "@/lib/format";
import { DEFAULT_WATCHLIST } from "@/lib/constants";
import { subscribeToMarketRefresh } from "@/lib/marketRefresh";
import { shortCompanyName } from "@/lib/shortCompanyName";
import { WheelPrice } from "@/components/PriceChart";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { isUsEquityMarketOpen } from "@/lib/usMarketHours";
import type { StockSummary } from "@/types/stock";

const STORAGE_KEY = "market-lens-watchlist";

function MarketStatus() {
  // null until mounted: the server's clock must not decide what the phone shows.
  const [marketOpen, setMarketOpen] = useState<boolean | null>(null);
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    const update = () => {
      const isOpen = isUsEquityMarketOpen();
      setMarketOpen(isOpen);
      if (isOpen) setBeat(value => value + 1);
    };
    update();
    const timer = window.setInterval(update, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <p role="status" className="mt-1.5 flex h-6 items-center justify-center gap-2 text-base font-semibold text-text-primary">
      {marketOpen !== null && (
        <>
          <span aria-hidden="true" className="relative flex h-2 w-2">
            {marketOpen && <span key={beat} className="market-open-beat absolute inset-0 rounded-full" />}
            <span className="relative h-2 w-2 rounded-full" style={{ backgroundColor: marketOpen ? "var(--color-positive)" : "var(--color-text-muted)" }} />
          </span>
          {marketOpen ? "Market open" : "Market closed"}
        </>
      )}
    </p>
  );
}

// The photo is a CSS background so desktop, where this is hidden, never downloads it.
function WatchlistCover() {
  return (
    <div className="phone-watchlist-cover">
      <div aria-hidden="true" className="phone-watchlist-cover-photo" />
      <h1 className="text-4xl font-bold text-text-primary">Your Stocks</h1>
      <MarketStatus />
    </div>
  );
}

function companyLabel(stock: StockSummary) {
  const etf = SECTOR_ETFS.find((e) => e.symbol === stock.symbol);
  if (etf) return etf.name;
  const short = shortCompanyName(stock.symbol, stock.name);
  // Some short names are just the ticker (AMD), which would print it twice.
  return short === stock.symbol ? stock.name : short;
}

function readWatchlist(): string[] {
  if (typeof window === "undefined") return DEFAULT_WATCHLIST;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_WATCHLIST));
    return DEFAULT_WATCHLIST;
  }
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

function writeWatchlist(symbols: string[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols));
  window.dispatchEvent(new Event("watchlist-updated"));
  window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
}

function RowContent({ stock }: { stock: StockSummary }) {
  const isPos = (stock.changePercent ?? 0) >= 0;
  const isEtf = SECTOR_ETFS.some((e) => e.symbol === stock.symbol);
  const hasStockLogo = !!stock.logo && !isEtf;
  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-3xl pointer-events-none">
          <StockLogo logo={hasStockLogo ? stock.logo : undefined} size={48}
            sizeClassName="h-10 w-10 shrink-0"
            imageClassName="h-10 w-10 rounded-3xl bg-white/5 object-contain shrink-0 pointer-events-none"
            fallbackClassName="h-10 w-10 shrink-0 rounded-3xl object-contain pointer-events-none" />
          <span aria-hidden="true" className="watchlist-lower-outline" />
        </div>
        <span className="min-w-0 pointer-events-none">
          <span className="block truncate text-[17px] font-semibold leading-snug text-text-primary">{stock.symbol}</span>
          <span className="block truncate text-sm leading-snug text-text-muted">{companyLabel(stock)}</span>
        </span>
      </div>
      <span className="shrink-0 text-[17px] font-semibold pointer-events-none">
        <WheelPrice value={formatPercent(stock.changePercent)} size="badge" colorClass={isPos ? "text-positive" : "text-negative"} compact />
      </span>
    </>
  );
}

const REVEAL_WIDTH = 76;
const OVERDRAG_MAX = 28;

function withResistance(raw: number) {
  if (raw >= -REVEAL_WIDTH) return raw;
  const excess = -REVEAL_WIDTH - raw;
  const damped = OVERDRAG_MAX * (1 - Math.exp(-excess / OVERDRAG_MAX));
  return -REVEAL_WIDTH - damped;
}

const SETTLE_TRANSITION = "transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)";

function WatchlistRowsSkeleton() {
  return (
    <div role="status" aria-label="Loading your watchlist">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="phone-watchlist-row flex h-16 items-center gap-3 px-5">
          <div className="h-10 w-10 shrink-0 rounded-full bg-panel-muted" />
          <div className="h-4 w-24 rounded-full bg-panel-muted" />
          <div className="ml-auto h-4 w-14 rounded-full bg-panel-muted" />
        </div>
      ))}
    </div>
  );
}

function WatchlistRow({
  stock,
  onRemove,
  isRemoving,
}: {
  stock: StockSummary;
  onRemove: (s: string) => void;
  isRemoving: boolean;
}) {
  const router = useRouter();
  const innerRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  const dragXRef = useRef(0);
  const revealedRef = useRef(false);
  const startRef = useRef<{ x: number; y: number; startDragX: number; decided: boolean } | null>(null);

  // Long press refs & state
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const pointerStartPos = useRef<{ x: number; y: number } | null>(null);
  const activePointerEvent = useRef<PointerEvent | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);

  function applyX(x: number, animate: boolean) {
    const el = innerRef.current;
    if (!el) return;
    el.style.transition = animate ? SETTLE_TRANSITION : "none";
    el.style.transform = `translateX(${x}px)`;
  }

  function close() {
    dragXRef.current = 0;
    revealedRef.current = false;
    applyX(0, true);
  }

  // Non-passive Touch listener to intercept scroll when reorder activates
  useEffect(() => {
    function preventTouchScroll(e: TouchEvent) {
      if (isDraggingRef.current) {
        if (e.cancelable) e.preventDefault();
      }
    }

    window.addEventListener("touchmove", preventTouchScroll, { passive: false });
    return () => {
      window.removeEventListener("touchmove", preventTouchScroll);
    };
  }, []);

  // Handle horizontal swipe-to-delete & long-press reorder
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    function clearTimer() {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    }

    function onPointerDown(e: PointerEvent) {
      if (e.pointerType === "mouse" && e.button !== 0) return;

      startRef.current = { x: e.clientX, y: e.clientY, startDragX: dragXRef.current, decided: false };
      pointerStartPos.current = { x: e.clientX, y: e.clientY };
      activePointerEvent.current = e;

      clearTimer();

      // Trigger drag reorder after holding for 250ms
      longPressTimer.current = setTimeout(() => {
        if (navigator.vibrate) {
          try {
            navigator.vibrate(20);
          } catch {
            /* ignore */
          }
        }

        isDraggingRef.current = true;
        setIsDragging(true);

        if (activePointerEvent.current) {
          dragControls.start(activePointerEvent.current, { snapToCursor: false });
        }
      }, 250);
    }

    function onPointerMove(e: PointerEvent) {
      activePointerEvent.current = e;

      if (isDraggingRef.current) {
        if (e.cancelable) e.preventDefault();
        return;
      }

      // If finger moves > 6px before 250ms, cancel long press
      if (pointerStartPos.current) {
        const dx = Math.abs(e.clientX - pointerStartPos.current.x);
        const dy = Math.abs(e.clientY - pointerStartPos.current.y);
        if (dx > 6 || dy > 6) {
          clearTimer();
        }
      }

      // Horizontal swipe reveal handling
      const start = startRef.current;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;

      if (!start.decided) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        start.decided = true;
        if (Math.abs(dx) <= Math.abs(dy) * 1.15) {
          startRef.current = null;
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      const raw = start.startDragX + dx;
      const next = raw > 0 ? 0 : withResistance(raw);
      dragXRef.current = next;
      applyX(next, false);
    }

    function onPointerEnd() {
      clearTimer();
      activePointerEvent.current = null;

      if (!startRef.current) return;
      const shouldReveal = dragXRef.current < -REVEAL_WIDTH / 2;
      const target = shouldReveal ? -REVEAL_WIDTH : 0;
      dragXRef.current = target;
      revealedRef.current = shouldReveal;
      applyX(target, true);
      startRef.current = null;
    }

    el.addEventListener("pointerdown", onPointerDown, { passive: true });
    el.addEventListener("pointermove", onPointerMove, { passive: false });
    el.addEventListener("pointerup", onPointerEnd, { passive: true });
    el.addEventListener("pointercancel", onPointerEnd, { passive: true });

    return () => {
      clearTimer();
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerEnd);
      el.removeEventListener("pointercancel", onPointerEnd);
    };
  }, [dragControls]);

  useEffect(() => {
    function onScroll() {
      if (revealedRef.current) close();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDragEnd = () => {
    isDraggingRef.current = false;
    setIsDragging(false);
  };

  return (
    <Reorder.Item
      value={stock.symbol}
      as="div"
      dragListener={false}
      dragControls={dragControls}
      layout="position"
      initial={false}
      animate={isRemoving ? { height: 0, opacity: 0, scale: 0.96, marginTop: 0, marginBottom: 0 } : { height: "auto", opacity: 1, scale: 1 }}
      className="phone-watchlist-row relative overflow-hidden bg-black select-none"
      whileDrag={{
        scale: 1.03,
        boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
        zIndex: 50,
      }}
      transition={isRemoving ? { duration: 0.48, ease: [0.22, 1, 0.36, 1] } : { type: "spring", stiffness: 500, damping: 40 }}
      onDragEnd={handleDragEnd}
      style={{
        touchAction: isDragging ? "none" : "pan-y",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      <div className="relative">
        <div
          className="absolute inset-y-0 right-0 flex items-center justify-center"
          style={{ width: REVEAL_WIDTH }}
        >
          <button
            onClick={() => onRemove(stock.symbol)}
            aria-label={`Remove ${stock.symbol}`}
            className="flex items-center justify-center text-accent active:scale-90 transition-transform"
          >
            <OptionalSvgIcon name="star" selected fallbackToBaseWhenSelected className="h-5 w-5" />
          </button>
        </div>

        <div
          ref={innerRef}
          className="flex h-16 items-center bg-black px-5"
          style={{
            transform: "translateX(0px)",
            willChange: "transform",
            WebkitTouchCallout: "none",
            WebkitUserSelect: "none",
            userSelect: "none",
          }}
          suppressHydrationWarning
        >
          <div
            className="flex h-full items-center gap-3 flex-1 min-w-0 cursor-grab active:cursor-grabbing"
            onClick={() => {
              if (isDragging) return;
              if (revealedRef.current) {
                close();
                return;
              }
              window.dispatchEvent(new Event("stock-sheet-capture-page"));
              router.push(`/stock/${stock.symbol}`);
            }}
          >
            <RowContent stock={stock} />
          </div>
        </div>
      </div>
    </Reorder.Item>
  );
}

export function MobileWatchlist() {
  const [symbols, setSymbols] = useState<string[]>([]);
  const [stocks, setStocks] = useState<Map<string, StockSummary>>(new Map());
  const [loading, setLoading] = useState(true);
  const [watchlistInitialized, setWatchlistInitialized] = useState(false);
  const [titleBarVisible, setTitleBarVisible] = useState(false);
  const titleBarRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const [removingSymbols, setRemovingSymbols] = useState<Set<string>>(() => new Set());
  const removalTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const symbolQuery = [...symbols].sort().join(",");

  useEffect(() => () => {
    removalTimersRef.current.forEach(timer => clearTimeout(timer));
    removalTimersRef.current.clear();
  }, []);

  useEffect(() => {
    // Show the small title once the cover's own title has scrolled under it.
    const updateTitleBar = () => {
      const title = coverRef.current?.querySelector("h1");
      const bar = titleBarRef.current;
      if (title && bar) setTitleBarVisible(title.getBoundingClientRect().bottom < bar.offsetHeight);
    };
    updateTitleBar();
    window.addEventListener("scroll", updateTitleBar, { passive: true });
    return () => window.removeEventListener("scroll", updateTitleBar);
  }, []);

  useEffect(() => {
    function sync() {
      setSymbols(readWatchlist());
      setWatchlistInitialized(true);
    }
    sync();
    window.addEventListener("watchlist-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("watchlist-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!symbolQuery) {
      if (watchlistInitialized) setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    fetch(`/api/stocks?symbols=${encodeURIComponent(symbolQuery)}&refresh=1`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => r.json() as Promise<{ stocks?: StockSummary[] }>)
      .then((d) => {
        const fetched = d.stocks ?? [];
        setStocks((prev) => {
          const next = new Map(prev);
          fetched.forEach((s) => next.set(s.symbol, s));
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [symbolQuery, watchlistInitialized]);

  useEffect(() => {
    if (!symbolQuery) return;
    let controller: AbortController | null = null;
    const refresh = () => {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      fetch(`/api/stocks?symbols=${encodeURIComponent(symbolQuery)}&refresh=1`, { signal: requestController.signal, cache: "no-store" })
        .then((response) => response.ok ? response.json() as Promise<{ stocks?: StockSummary[] }> : null)
        .then((data) => {
          if (!data?.stocks || requestController.signal.aborted) return;
          setStocks((previous) => {
            const next = new Map(previous);
            data.stocks?.forEach((stock) => next.set(stock.symbol, stock));
            return next;
          });
        })
        .catch(() => undefined);
    };
    const unsubscribe = subscribeToMarketRefresh(refresh);
    return () => { unsubscribe(); controller?.abort(); };
  }, [symbolQuery]);

  function handleRemove(symbol: string) {
    if (removalTimersRef.current.has(symbol)) return;
    setRemovingSymbols(current => new Set(current).add(symbol));
    const timer = setTimeout(() => {
      removalTimersRef.current.delete(symbol);
      const updated = readWatchlist().filter((s) => s !== symbol);
      setSymbols(updated);
      writeWatchlist(updated);
      setRemovingSymbols(current => {
        const next = new Set(current);
        next.delete(symbol);
        return next;
      });
    }, 500);
    removalTimersRef.current.set(symbol, timer);
  }

  function handleReorder(newOrder: string[]) {
    if (newOrder.length !== symbols.length) return;
    setSymbols(newOrder);
    writeWatchlist(newOrder);
  }

  const orderedStocks = symbols.map((s) => stocks.get(s)).filter(Boolean) as StockSummary[];

  const showSkeleton = !watchlistInitialized || (loading && !orderedStocks.length);

  return (
    <div className="min-h-screen bg-black pb-24">
      <div
        ref={titleBarRef}
        aria-hidden="true"
        className="phone-watchlist-title-bar pointer-events-none fixed inset-x-0 top-0 z-30 text-center text-[17px] font-semibold text-text-primary"
        data-stock-sheet-pinned-header
        style={{ opacity: titleBarVisible ? 1 : 0 }}
      >
        Your Stocks
      </div>
      <div ref={coverRef}>
        <WatchlistCover />
      </div>

      {showSkeleton ? (
        <WatchlistRowsSkeleton />
      ) : orderedStocks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <p className="text-lg font-semibold text-text-primary">Your watchlist is empty</p>
          <p className="text-sm text-text-muted">Search for stocks to add them.</p>
        </div>
      ) : (
        <Reorder.Group
          as="div"
          axis="y"
          values={orderedStocks.map((s) => s.symbol)}
          onReorder={handleReorder}
          className="flex flex-col bg-black"
        >
          {orderedStocks.map((stock) => (
            <WatchlistRow key={stock.symbol} stock={stock} onRemove={handleRemove} isRemoving={removingSymbols.has(stock.symbol)} />
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}
