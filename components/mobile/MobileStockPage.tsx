"use client";

import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import { useRouter } from "next/navigation";

import { AddToWatchlistButton } from "@/components/AddToWatchlistButton";
import { FundamentalsSection } from "@/components/FundamentalsSection";
import { PriceStats } from "@/components/PriceStats";
import { WallStreetSection } from "@/components/WallStreetSection";
import { SectionJumpBar } from "@/components/mobile/SectionJumpBar";
import { MarketSentiment } from "@/components/MarketSentiment";
import { PriceChart, PriceHistoryLoadingAnimation } from "@/components/PriceChart";
import { CompanyDescription } from "@/components/CompanyDescription";
import { NewsSummary } from "@/components/NewsSummary";
import { NewsCard } from "@/components/NewsCard";
import { AIUnavailableNotice } from "@/components/AIUnavailableNotice";
import { StockLogo } from "@/components/StockLogo";
import { EarningsCalendarButton } from "@/components/mobile/EarningsCalendarButton";
import { SECTOR_ETFS } from "@/components/market/EtfList";
import { StockAIChat } from "@/components/mobile/StockAIChat";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { StockPriceAlertButton } from "@/components/StockPriceAlertButton";
import { MobileCompareSearch } from "@/components/mobile/MobileCompareSearch";
import { StockComparisonView, type ComparisonDetailPayload } from "@/components/desktop/StockComparisonView";
import { MobileSettingsPanel } from "@/components/MobileNav";
import { isUsEquityMarketOpen } from "@/lib/usMarketHours";
import { shortCompanyName } from "@/lib/shortCompanyName";
import { subscribeToMarketRefresh } from "@/lib/marketRefresh";
import type { StockDetail } from "@/types/stock";

// Jumping to a section leaves room for the sticky section bar above it.
const SECTION_SCROLL_MARGIN = "scroll-mt-[calc(env(safe-area-inset-top)+4rem)]";

interface MobileStockPageProps {
  stock: StockDetail;
  currentPrice: number;
  sentiment: { score: number; drivers: string[] };
  metrics: Record<string, number | string | null> | undefined;
}

export function MobileStockPage(props: MobileStockPageProps) {
  const [liveData, setLiveData] = useState(props);
  const { stock, currentPrice, sentiment, metrics } = liveData;
  const router = useRouter();
  const [fromSearch,       setFromSearch]       = useState(false);
  const [searchOrigin,     setSearchOrigin]     = useState<string>("/");
  const [compareSearchOpen, setCompareSearchOpen] = useState(false);
  const [comparisonSymbol, setComparisonSymbol] = useState<string | null>(null);
  const [comparisonDetail, setComparisonDetail] = useState<ComparisonDetailPayload | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [settingsPhase, setSettingsPhase] = useState<"closed" | "open" | "closing">("closed");
  const [settingsOrigin, setSettingsOrigin] = useState({ x: 0, y: 0 });
  // ETFs don't file earnings reports the way individual companies do, so an
  // earnings calendar doesn't apply to them.
  const isEtf = SECTOR_ETFS.some(e => e.symbol === stock.symbol);
  useEffect(() => {
    window.dispatchEvent(new Event("stock-page-ready"));
  }, [stock.symbol]);

  useEffect(() => {
    const flag = sessionStorage.getItem("nav-from-search");
    if (flag) {
      setFromSearch(true);
      sessionStorage.removeItem("nav-from-search");
      setSearchOrigin(sessionStorage.getItem("search-origin") ?? "/");
    }
  }, []);

  // Reset scroll to the top whenever the viewed stock changes — not just on
  // first mount. Next.js reuses this same page component instance (rather
  // than remounting it) when navigating directly from one stock page to
  // another, so a mount-only effect misses that case and the page opens
  // wherever the previous stock happened to be scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stock.symbol]);

  useEffect(() => {
    setLiveData({ stock: props.stock, currentPrice: props.currentPrice, sentiment: props.sentiment, metrics: props.metrics });
  }, [props.stock, props.currentPrice, props.sentiment, props.metrics]);

  useEffect(() => {
    if (!comparisonSymbol || comparisonSymbol.toUpperCase() === stock.symbol.toUpperCase()) return;
    const controller = new AbortController();
    setComparisonLoading(true);
    setComparisonError(null);
    setComparisonDetail(null);
    fetch(`/api/stock-detail?symbol=${encodeURIComponent(comparisonSymbol)}&refresh=1`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as ComparisonDetailPayload & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? `Unable to load ${comparisonSymbol}.`);
        if (!controller.signal.aborted) setComparisonDetail(payload);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setComparisonError(error instanceof Error ? error.message : `Unable to load ${comparisonSymbol}.`);
      })
      .finally(() => { if (!controller.signal.aborted) setComparisonLoading(false); });
    return () => controller.abort();
  }, [comparisonSymbol, stock.symbol]);

  useEffect(() => {
    if (comparisonSymbol) window.scrollTo(0, 0);
  }, [comparisonSymbol]);

  useEffect(() => {
    let inFlight = false;
    let controller: AbortController | null = null;
    const refresh = () => {
      if (inFlight || !isUsEquityMarketOpen()) return;
      inFlight = true;
      controller = new AbortController();
      fetch(`/api/stock-detail?symbol=${encodeURIComponent(props.stock.symbol)}&refresh=1`, { cache: "no-store", signal: controller.signal })
        .then(async response => {
          const payload = await response.json() as MobileStockPageProps & { error?: string };
          if (!response.ok) throw new Error(payload.error ?? "Unable to refresh stock data.");
          setLiveData(payload);
          window.dispatchEvent(new CustomEvent("stock-data-refreshed", { detail: { symbol: props.stock.symbol } }));
        })
        .catch(() => undefined)
        .finally(() => { inFlight = false; });
    };
    refresh();
    const unsubscribe = subscribeToMarketRefresh(refresh);
    return () => { unsubscribe(); controller?.abort(); };
  }, [props.stock.symbol]);

  function handleBack() {
    window.dispatchEvent(new Event("stock-sheet-capture-page"));
    if (fromSearch) router.push(searchOrigin as "/" | "/watchlist");
    else router.back();
  }

  function closeSettings() {
    if (settingsPhase !== "open") return;
    setSettingsPhase("closing");
    window.setTimeout(() => setSettingsPhase("closed"), 300);
  }

  function openSettings(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setSettingsOrigin({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    setCompareSearchOpen(false);
    setSettingsPhase("open");
  }

  return (
    <>
      {/* AI Chat — self-contained floating pill + overlay, mounted always */}
      <StockAIChat
        stock={stock}
        currentPrice={currentPrice}
        sentiment={sentiment}
        metrics={metrics}
        comparisonStock={comparisonDetail ?? undefined}
        hideTrigger={settingsPhase !== "closed"}
      />
      {settingsPhase !== "closed" && <MobileSettingsPanel closing={settingsPhase === "closing"} onClose={closeSettings} origin={settingsOrigin} />}
      <MobileCompareSearch
        primarySymbol={stock.symbol}
        open={compareSearchOpen}
        onOpenChange={setCompareSearchOpen}
        onSelect={(symbol) => {
          if (symbol.toUpperCase() === stock.symbol.toUpperCase()) return;
          setComparisonLoading(true);
          setComparisonError(null);
          setComparisonSymbol(symbol);
          setComparisonDetail(null);
        }}
      />

      <div className="lg:hidden" style={{ height: "calc(2.5rem + env(safe-area-inset-top))", paddingTop: "env(safe-area-inset-top)", boxSizing: "border-box" }}>
        {settingsPhase === "closed" && !compareSearchOpen && <div className="flex h-10 items-center justify-between px-4">
            <button
              onClick={handleBack}
              aria-label="Back"
              className="smoked-glass-surface phone-stock-control-glass flex h-10 w-10 items-center justify-center rounded-full text-accent"
            >
              <OptionalSvgIcon name="back" className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className={`smoked-glass-surface phone-stock-control-glass flex h-10 shrink-0 items-center rounded-full ${isEtf ? "w-10" : "w-20"}`}>
                {!isEtf && <EarningsCalendarButton earnings={stock.earnings} inPill />}
                <StockPriceAlertButton symbol={stock.symbol} name={stock.profile.name ?? stock.symbol} currentPrice={currentPrice} mobile mobileHeader mobileHeaderPill />
              </div>
              <button type="button" aria-label="Settings" title="Settings" onClick={openSettings}
                className="smoked-glass-surface phone-stock-control-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent">
                <OptionalSvgIcon name="settings" className="h-6 w-6" />
              </button>
            </div>
        </div>}
      </div>

      <div className="pb-36" style={{ opacity: 1 }} data-stock-page="">
        {comparisonSymbol ? (
          comparisonLoading ? (
            <div className="h-[260px] px-3"><PriceHistoryLoadingAnimation /></div>
          ) : comparisonError ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm text-text-muted">Unable to compare {comparisonSymbol}: {comparisonError}</p>
              <button type="button" className="mt-4 text-sm text-accent underline" onClick={() => { setComparisonSymbol(null); setComparisonDetail(null); }}>
                Return to {stock.symbol}
              </button>
            </div>
          ) : comparisonDetail ? (
            <StockComparisonView
              primary={{ stock, currentPrice, sentiment, metrics }}
              secondary={comparisonDetail}
              mobile
              onRemovePrimary={() => {
                const next = comparisonDetail;
                setLiveData(next);
                setComparisonSymbol(null);
                setComparisonDetail(null);
                router.push(`/stock/${next.stock.symbol}`);
              }}
              onRemoveSecondary={() => { setComparisonSymbol(null); setComparisonDetail(null); }}
            />
          ) : null
        ) : <>
        <div className="flex items-center gap-3 px-2 pt-5 pb-3">
          <div className="relative h-[53px] w-[53px] shrink-0 overflow-hidden rounded-full">
            <StockLogo logo={!isEtf ? stock.profile.logo : undefined} size={53}
              sizeClassName="h-[53px] w-[53px] shrink-0"
              imageClassName="h-[53px] w-[53px] rounded-full bg-white/5 object-contain shrink-0"
              fallbackClassName="h-[53px] w-[53px] shrink-0 rounded-full object-contain" />
            <span aria-hidden="true" className="watchlist-lower-outline" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-text-primary leading-tight truncate">{shortCompanyName(stock.symbol, stock.profile.name)}</h1>
          </div>
          <AddToWatchlistButton symbol={stock.symbol} name={stock.profile.name ?? stock.symbol} compact />
        </div>

        <div className="mobile-individual-stock-chart px-2">
          <PriceChart
            symbol={stock.symbol}
            currentPrice={currentPrice}
            currentChangePercent={stock.quote.dp ?? 0}
            previousClose={stock.quote.pc ?? undefined}
            heightClassName="h-[336px]"
            hideCursorDateTooltip
            hideMovingAverageControls
            holdPriceUntilChartReady
            changePercentScale={0.85}
            centerPriceHeaderReadouts
          />
        </div>

        {/* The sticky bar lives in the same container as the sections, so it
            stays pinned all the way down the page. */}
        <div className="flex flex-col gap-4 px-2 mt-4">
          <SectionJumpBar sections={[
            { id: "stock-overview", label: "Overview" },
            ...((stock.news.length > 0 || stock.newsUnavailable) ? [{ id: "stock-news", label: "News" }] : []),
            ...(!isEtf ? [{ id: "stock-wall-street", label: "Wall Street" }] : []),
            { id: "stock-fundamentals", label: "Fundamentals" },
            { id: "stock-description", label: "Description" },
          ]} />
          <div id="stock-overview" className={SECTION_SCROLL_MARGIN}>
            <MarketSentiment score={sentiment.score} drivers={sentiment.drivers} compact />
            <div className="mt-4">
              <PriceStats quote={stock.quote} metrics={metrics} currentPrice={currentPrice} />
            </div>
          </div>

          {(stock.news.length > 0 || stock.newsUnavailable) && (
            <section id="stock-news" className={`px-3 ${SECTION_SCROLL_MARGIN}`}>
              <h2 className="-ml-3 mb-1 inline-flex items-center gap-2 text-xl font-semibold text-text-primary"><OptionalSvgIcon name="news" className="h-6 w-6 text-accent" />News</h2>
              {stock.newsUnavailable ? <AIUnavailableNotice /> : <>
                <NewsSummary symbol={stock.symbol} companyName={stock.profile.name ?? stock.symbol} articles={stock.news} />
                <div className="no-scrollbar -mx-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-2 pb-2">
                  {stock.news.slice(0, 8).map(article => (
                    <div key={article.id} className="w-[38vw] max-w-[140px] shrink-0 snap-start">
                      <NewsCard article={article} showSummary={false} compactTitle />
                    </div>
                  ))}
                </div>
              </>}
            </section>
          )}

          {!isEtf && (
            <div id="stock-wall-street" className={SECTION_SCROLL_MARGIN}>
              <WallStreetSection
                recommendations={stock.recommendations}
                priceTarget={stock.priceTarget}
                currentPrice={currentPrice}
                earnings={stock.earnings}
              />
            </div>
          )}

          <div id="stock-fundamentals" className={SECTION_SCROLL_MARGIN}>
            <FundamentalsSection
              symbol={stock.symbol}
              name={stock.profile.name ?? stock.symbol}
              metrics={metrics}
              marketCap={stock.profile.marketCapitalization}
              currentPrice={currentPrice}
              isEtf={isEtf}
              compact
              hide52WeekRows
              excludeLabels={["Average Volume", "Beta"]}
            />
          </div>

          <div id="stock-description" className={SECTION_SCROLL_MARGIN}>
            <CompanyDescription symbol={stock.symbol} className="px-3" />
          </div>
        </div>
        </>}
      </div>
    </>
  );
}
