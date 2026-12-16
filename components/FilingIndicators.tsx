"use client";

import { useEffect, useRef, useState } from "react";

import { formatCompact, formatPercent } from "@/lib/format";
import { WheelPrice } from "@/components/PriceChart";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";

export type FilingIndicator = {
  year: number;
  revenue: number | null;
  debt: number | null;
  equity: number | null;
  netMargin: number | null;
  capex: number | null;
  researchAndDevelopment: number | null;
  freeCashFlow: number | null;
};

export type FilingCategory = "growth" | "financial-health" | "cash-flows";
type IndicatorKey = "revenue" | "debt" | "netMargin" | "capex" | "researchAndDevelopment" | "freeCashFlow";

function DebtEquityRange({ indicators, debtEquityRatio }: { indicators: FilingIndicator[]; debtEquityRatio?: number | string | null }) {
  const latest = [...indicators].reverse().find((item) => item.debt !== null && item.equity !== null);
  const ratio = debtEquityRatio == null ? Number.NaN : typeof debtEquityRatio === "number" ? debtEquityRatio : Number(debtEquityRatio);
  const finnhubDebtShare = Number.isFinite(ratio) && ratio >= 0 ? (ratio / (1 + ratio)) * 100 : null;
  const debt = latest?.debt === null || latest?.debt === undefined ? null : Math.max(0, latest.debt);
  const equity = latest?.equity === null || latest?.equity === undefined ? null : Math.max(0, latest.equity);
  const total = debt !== null && equity !== null ? debt + equity : 0;
  const debtShare = finnhubDebtShare ?? (total > 0 && debt !== null ? (debt / total) * 100 : null);
  if (debtShare === null) return null;
  const equityShare = 100 - debtShare;
  const debtColor = "var(--color-negative)";
  const equityColor = "var(--color-positive)";

  return (
    <div className="mb-7 w-full">
      <p className="-ml-5 mb-3 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-accent">
        <OptionalSvgIcon name="capex" className="h-5 w-5" colorClassName="text-accent" />Debt to equity
      </p>
      <div className="mb-5 text-text-primary">
        <WheelPrice value={`${debtShare.toFixed(1)}%`} size="xs" compact />
      </div>
      <div className="relative h-2 w-full rounded-full bg-panel-muted">
        <div
          className="absolute inset-y-0 left-0 rounded-l-full"
          style={{
            width: `${debtShare}%`,
            backgroundColor: debtColor,
            boxShadow: "0 0 10px color-mix(in srgb, var(--color-negative) 55%, transparent)",
          }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-r-full"
          style={{
            width: `${equityShare}%`,
            backgroundColor: equityColor,
            boxShadow: "0 0 10px color-mix(in srgb, var(--color-positive) 55%, transparent)",
          }}
        />
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: `${debtShare}%`, backgroundColor: "var(--color-range-marker)" }}
          aria-label={`Debt ${debtShare.toFixed(1)}%, equity ${(100 - debtShare).toFixed(1)}%`}
        />
      </div>
      <div className="mt-2 flex justify-between gap-2 text-xs font-bold uppercase tracking-[0.12em]" style={{ color: "var(--color-range-marker)" }}>
        <span>Debt</span>
        <span>Equity</span>
      </div>
    </div>
  );
}

// Matches the red → orange → yellow → lime → emerald progression used by
// Stock Sentiment. The percentage is a bar's relative height within its row.
function sentimentColorForHeight(percentage: number) {
  const stops: [number, [number, number, number]][] = [
    [0, [220, 38, 38]], [25, [249, 115, 22]], [50, [250, 204, 21]],
    [75, [163, 230, 53]], [100, [52, 211, 153]]
  ];
  let low = stops[0];
  let high = stops[stops.length - 1];
  for (let index = 0; index < stops.length - 1; index += 1) {
    if (percentage >= stops[index][0] && percentage <= stops[index + 1][0]) {
      low = stops[index];
      high = stops[index + 1];
      break;
    }
  }
  const progress = (percentage - low[0]) / (high[0] - low[0] || 1);
  const red = Math.round(low[1][0] + (high[1][0] - low[1][0]) * progress);
  const green = Math.round(low[1][1] + (high[1][1] - low[1][1]) * progress);
  const blue = Math.round(low[1][2] + (high[1][2] - low[1][2]) * progress);
  return `rgb(${red}, ${green}, ${blue})`;
}

function AnnualIndicatorChart({
  title,
  icon,
  field,
  indicators,
  started,
  compact = false,
  valueFormat = "currency",
  sideBySide = false
}: {
  title: string;
  icon?: string;
  field: IndicatorKey;
  indicators: FilingIndicator[];
  started: boolean;
  /** Phone stock pages use a shorter chart while retaining all interactions. */
  compact?: boolean;
  valueFormat?: "currency" | "percent";
  /** PC Fundamentals: charts sit next to each other, so no wide bleed. */
  sideBySide?: boolean;
}) {
  const [animated, setAnimated] = useState(false);
  const [hoveredValue, setHoveredValue] = useState<number | null>(null);
  const values = indicators.map((indicator) => indicator[field]);
  const latestValue = [...values].reverse().find((value): value is number => value !== null) ?? null;
  const displayedValue = hoveredValue ?? latestValue;
  const formatValue = (value: number) => valueFormat === "percent" ? formatPercent(value) : `$${formatCompact(value)}`;
  const maxMagnitude = Math.max(...values.filter((value): value is number => value !== null).map((value) => Math.abs(value)), 1);
  const maxPositive = Math.max(...values.filter((value): value is number => value !== null && value >= 0), 1);
  const maxNegative = Math.max(...values.filter((value): value is number => value !== null && value < 0).map((value) => Math.abs(value)), 1);
  const hasNegativeValues = values.some((value) => (value ?? 0) < 0);
  const baseline = hasNegativeValues ? "45%" : "14%";

  useEffect(() => {
    if (!started) {
      setAnimated(false);
      return;
    }
    const frame = requestAnimationFrame(() => setAnimated(true));
    return () => cancelAnimationFrame(frame);
  }, [started]);

  return (
    <section>
      <p className="-ml-5 mb-3 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-accent">
        {icon && <OptionalSvgIcon name={icon} className="h-5 w-5" colorClassName="text-accent" />}{title}
      </p>
      <div className="mb-5 text-text-primary">
        <WheelPrice value={displayedValue === null ? "N/A" : formatValue(displayedValue)} size="xs" compact />
      </div>
      <div className={`relative w-full ${compact ? "h-52" : sideBySide ? "h-64" : "h-[19.2rem]"} border-y border-border-subtle ${sideBySide ? "" : "lg:-mx-5 lg:w-[calc(100%+2.5rem)]"}`}>
        <div
          className="absolute inset-x-0 border-t border-border-subtle"
          style={hasNegativeValues ? { top: baseline } : { bottom: baseline }}
          aria-hidden
        />
        <div className={`mx-auto h-full w-full ${sideBySide ? "" : "lg:w-3/5"}`}>
          <div className="grid h-full grid-flow-col auto-cols-fr">
            {indicators.map((indicator) => {
            const value = indicator[field];
            const percentage = value === null ? 0 : (Math.abs(value) / maxMagnitude) * 100;
            // Only charts containing a negative value reserve a lower half.
            // Positive-only metrics can therefore use almost the full height.
            const height = value === null ? 0 : Math.max(percentage * (hasNegativeValues ? 0.4 : 0.78), 3);
            const negative = (value ?? 0) < 0;
            // Shift the sentiment scale around zero: negative values run
            // red→orange, zero is yellow, and positive values run lime→green.
            const sentimentPosition = value === null
              ? 50
              : field === "debt" && value >= 0
                ? 50 - (value / maxPositive) * 50
              : value < 0
                ? 50 - (Math.abs(value) / maxNegative) * 50
                : 50 + (value / maxPositive) * 50;
            const color = sentimentColorForHeight(sentimentPosition);
            return (
              <div
                key={indicator.year}
                className="relative border-l border-border-subtle first:border-l-0"
                onMouseEnter={() => { if (value !== null) setHoveredValue(value); }}
                onMouseLeave={() => setHoveredValue(null)}
              >
                <div
                  className="absolute left-1/2 w-[37.5%] max-w-[30px] -translate-x-1/2 rounded-sm lg:w-[56.25%] lg:max-w-[45px]"
                  style={{
                    ...(negative ? { top: baseline } : { bottom: hasNegativeValues ? "55%" : baseline }),
                    height: animated ? `${height}%` : "0%",
                    backgroundColor: color,
                    boxShadow: `0 0 10px ${color.replace("rgb(", "rgba(").replace(")", ", 0.42)")}`,
                    transition: "height 1.657s cubic-bezier(0.22, 1, 0.36, 1)"
                  }}
                  aria-label={value === null ? `${indicator.year}: unavailable` : `${indicator.year}: ${formatValue(value)}`}
                />
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs font-semibold text-accent">{indicator.year}</span>
              </div>
            );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FilingIndicators({ symbol, compact = false, includeExtendedMetrics: includeExtendedMetricsProp = false, debtEquityRatio, data, category, bare = false, sideBySide = false }: {
  symbol: string;
  compact?: boolean;
  includeExtendedMetrics?: boolean;
  debtEquityRatio?: number | string | null;
  /** Already-fetched filing data (the Fundamentals section loads it once for all tabs). */
  data?: FilingIndicator[] | null;
  /** Controlled tab from the Fundamentals section; hides this component's own selector. */
  category?: FilingCategory;
  /** Drop the card background/padding when nested in another section. */
  bare?: boolean;
  /** PC: lay this tab's charts out next to each other. */
  sideBySide?: boolean;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [started, setStarted] = useState(false);
  const [fetchedIndicators, setIndicators] = useState<FilingIndicator[] | null>(null);
  const [ownCategory, setActiveCategory] = useState<FilingCategory>("growth");
  const indicators = data !== undefined ? data : fetchedIndicators;
  const activeCategory = category ?? ownCategory;
  const includeExtendedMetrics = includeExtendedMetricsProp || category !== undefined;

  useEffect(() => {
    if (data !== undefined) return;
    const controller = new AbortController();
    fetch(`/api/filing-indicators?symbol=${encodeURIComponent(symbol)}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ indicators?: FilingIndicator[] }> : { indicators: [] })
      .then((payload) => { if (!controller.signal.aborted) setIndicators(payload.indicators ?? []); })
      .catch(() => { if (!controller.signal.aborted) setIndicators([]); });
    return () => controller.abort();
  }, [symbol, data]);

  useEffect(() => {
    const element = sectionRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setStarted(true);
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hasAnyChart = indicators?.some((indicator) =>
    (includeExtendedMetrics && (indicator.revenue !== null || indicator.debt !== null || indicator.netMargin !== null)) ||
    indicator.capex !== null || indicator.researchAndDevelopment !== null || indicator.freeCashFlow !== null
  );
  const chartCategories = [
    { id: "growth" as const, label: "Growth" },
    { id: "financial-health" as const, label: "Health" },
    { id: "cash-flows" as const, label: "Cash flow" },
  ];
  const hasFinnhubDebtEquityRatio = debtEquityRatio != null && Number.isFinite(Number(debtEquityRatio)) && Number(debtEquityRatio) >= 0;
  if (indicators !== null && !hasAnyChart) return null;

  return (
    <section ref={sectionRef} className={bare ? "" : "mt-6 rounded-xl bg-black p-5"} aria-label="SEC filing indicators">
      {indicators === null ? (
        <p className="py-10 text-center text-sm text-text-muted">Loading SEC filing data…</p>
      ) : (
        <div className="space-y-8">
          {includeExtendedMetrics && category === undefined && (
      <div className={`filing-category-selector chart-period-selector-glass relative mx-auto flex max-w-full items-center rounded-full p-1 ${compact ? "filing-category-selector--compact" : ""}`}>
              <span
                className="filing-category-indicator"
                aria-hidden="true"
                style={activeCategory === "growth"
                  ? { left: "5px", width: "calc(33.3333% - 3.333px)", transform: "none" }
                  : activeCategory === "financial-health"
                    ? { left: "calc(33.3333% + 1.667px)", width: "calc(33.3333% - 3.333px)", transform: "none" }
                    : { left: "calc(66.6667% - 1.667px)", width: "calc(33.3333% - 3.333px)", transform: "none" }}
              />
              {chartCategories.map((category) => {
                const selected = activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveCategory(category.id)}
                    style={{ flex: 1 }}
                    className={`relative z-10 flex min-w-0 flex-1 items-center justify-center rounded-full px-1 py-1.5 text-xl font-semibold transition-colors ${selected ? "text-on-accent" : "text-accent"}`}
                  >
                    <span className="whitespace-nowrap">{category.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className={sideBySide ? `grid items-start gap-10 ${activeCategory === "cash-flows" ? "grid-cols-3" : "grid-cols-2"}` : "space-y-8"}>
            {(!includeExtendedMetrics || activeCategory === "growth") && (
              <>
                {includeExtendedMetrics && indicators.some((indicator) => indicator.revenue !== null) && (
                  <AnnualIndicatorChart title="Revenue" icon="capex" field="revenue" valueFormat="currency" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
                )}
                {includeExtendedMetrics && indicators.some((indicator) => indicator.netMargin !== null) && (
                  <AnnualIndicatorChart title="Net margin" icon="capex" field="netMargin" valueFormat="percent" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
                )}
              </>
            )}
            {includeExtendedMetrics && activeCategory === "financial-health" && (hasFinnhubDebtEquityRatio || indicators.some((indicator) => indicator.debt !== null)) && (
              <>
              <DebtEquityRange indicators={indicators} debtEquityRatio={debtEquityRatio} />
              {indicators.some((indicator) => indicator.debt !== null) && (
                <AnnualIndicatorChart title="Debt" icon="capex" field="debt" valueFormat="currency" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
              )}
              </>
            )}
            {(!includeExtendedMetrics || activeCategory === "cash-flows") && (
              <>
                {indicators.some((indicator) => indicator.capex !== null) && (
                  <AnnualIndicatorChart title="CapEx" icon="capex" field="capex" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
                )}
                {indicators.some((indicator) => indicator.researchAndDevelopment !== null) && (
                  <AnnualIndicatorChart title="R&D" icon="capex" field="researchAndDevelopment" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
                )}
                {indicators.some((indicator) => indicator.freeCashFlow !== null) && (
                  <AnnualIndicatorChart title="Free cash flow" icon="capex" field="freeCashFlow" indicators={indicators} started={started} compact={compact} sideBySide={sideBySide} />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
