"use client";

import { useEffect, useState } from "react";

import { FilingIndicators, type FilingCategory, type FilingIndicator } from "@/components/FilingIndicators";
import { FundamentalsGrid } from "@/components/FundamentalsGrid";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";

type Tab = "valuation" | FilingCategory;

const TABS: { id: Tab; label: string }[] = [
  { id: "valuation", label: "Valuation" },
  { id: "growth", label: "Growth" },
  { id: "financial-health", label: "Health" },
  { id: "cash-flows", label: "Cash flow" },
];

/** One home for the old "Indicators" list and the SEC filing charts. */
export function FundamentalsSection({
  symbol,
  name,
  metrics,
  marketCap,
  currentPrice,
  isEtf,
  compact = false,
  wide = false,
  hide52WeekRows = false,
  excludeLabels,
  id,
}: {
  symbol: string;
  name: string;
  metrics: Record<string, number | string | null> | undefined;
  marketCap?: number;
  currentPrice: number;
  isEtf: boolean;
  /** Phone: shorter charts and a smaller tab bar. */
  compact?: boolean;
  /** PC: Valuation tab in two columns. */
  wide?: boolean;
  /** Phone shows the 52W range with the price stats instead. */
  hide52WeekRows?: boolean;
  excludeLabels?: string[];
  id?: string;
}) {
  const [tab, setTab] = useState<Tab>("valuation");
  const [filings, setFilings] = useState<FilingIndicator[] | null>(isEtf ? [] : null);
  const debtEquityRatio = metrics?.debtEquityRatio ?? metrics?.debtToEquityRatio ?? metrics?.totalDebtToEquity;

  useEffect(() => {
    setTab("valuation");
    if (isEtf) { setFilings([]); return; }
    setFilings(null);
    const controller = new AbortController();
    fetch(`/api/filing-indicators?symbol=${encodeURIComponent(symbol)}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ indicators?: FilingIndicator[] }> : { indicators: [] })
      .then((payload) => { if (!controller.signal.aborted) setFilings(payload.indicators ?? []); })
      .catch(() => { if (!controller.signal.aborted) setFilings([]); });
    return () => controller.abort();
  }, [symbol, isEtf]);

  const has = (pick: (row: FilingIndicator) => unknown) => (filings ?? []).some((row) => pick(row) !== null);
  const hasDebtEquity = debtEquityRatio != null && Number.isFinite(Number(debtEquityRatio)) && Number(debtEquityRatio) >= 0;
  const available: Record<Tab, boolean> = {
    valuation: true,
    // While filings are still loading, keep the tabs so the bar doesn't jump.
    growth: filings === null || has((r) => r.revenue) || has((r) => r.netMargin),
    "financial-health": filings === null || has((r) => r.debt) || hasDebtEquity,
    "cash-flows": filings === null || has((r) => r.capex) || has((r) => r.researchAndDevelopment) || has((r) => r.freeCashFlow),
  };
  const tabs = isEtf ? [] : TABS.filter((t) => available[t.id]);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === tab));
  const width = tabs.length ? 100 / tabs.length : 100;

  return (
    <section id={id} className="rounded-xl bg-black p-5">
      <div className="mb-5 flex items-end justify-between gap-2">
        <h2 className="-ml-5 inline-flex items-center gap-2 text-xl font-semibold text-text-primary">
          <OptionalSvgIcon name="indicators" className="h-6 w-6 text-accent" />Fundamentals
        </h2>
        {tab !== "valuation" && <p className="text-sm text-text-muted">Yearly, from SEC filings</p>}
      </div>

      {tabs.length > 1 && (
        <div
          className={`filing-category-selector chart-period-selector-glass relative mb-8 flex max-w-full items-center rounded-full p-1 ${compact ? "filing-category-selector--compact mx-auto" : ""}`}
          style={{ width: compact ? "100%" : "min(100%, 560px)" }}
        >
          <span
            className="filing-category-indicator"
            aria-hidden="true"
            style={{ left: `calc(${activeIndex * width}% + 4px)`, width: `calc(${width}% - 8px)`, transform: "none" }}
          />
          {tabs.map((t) => {
            const selected = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setTab(t.id)}
                className={`relative z-10 flex min-w-0 flex-1 items-center justify-center rounded-full px-1 py-1.5 font-semibold transition-colors ${compact ? "text-base" : "text-xl"} ${selected ? "text-on-accent" : "text-accent"}`}
              >
                <span className="whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {tab === "valuation" ? (
        <FundamentalsGrid
          metrics={metrics}
          marketCap={marketCap}
          currentPrice={currentPrice}
          stockSymbol={symbol}
          stockName={name}
          isEtf={isEtf}
          show52WeekRange={hide52WeekRows}
          embedded
          wide={wide}
          excludeLabels={excludeLabels}
        />
      ) : (
        <FilingIndicators
          key={tab}
          symbol={symbol}
          compact={compact}
          data={filings}
          category={tab}
          bare
          sideBySide={wide}
          debtEquityRatio={debtEquityRatio}
        />
      )}
    </section>
  );
}
