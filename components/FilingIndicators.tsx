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

// Rule-of-thumb bands for debt / equity (not industry averages).
const DE_SCALE_MAX = 3;
const DE_BANDS = [
  { label: "Low", upTo: 0.5, color: "var(--color-positive)" },
  { label: "Moderate", upTo: 1.5, color: "#facc15" },
  { label: "High", upTo: DE_SCALE_MAX, color: "var(--color-negative)" },
] as const;

function DebtEquityRange({ indicators, debtEquityRatio }: { indicators: FilingIndicator[]; debtEquityRatio?: number | string | null }) {
  const latest = [...indicators].reverse().find((item) => item.debt !== null && item.equity !== null);
  const finnhubRatio = debtEquityRatio == null ? Number.NaN : Number(debtEquityRatio);
  const debt = latest?.debt == null ? null : Math.max(0, latest.debt);
  const equity = latest?.equity == null ? null : Math.max(0, latest.equity);
  const filingRatio = debt !== null && equity !== null && equity > 0 ? debt / equity : null;
  const ratio = Number.isFinite(finnhubRatio) && finnhubRatio >= 0 ? finnhubRatio : filingRatio;
  if (ratio === null) return null;
  const band = DE_BANDS.find((item) => ratio <= item.upTo) ?? DE_BANDS[DE_BANDS.length - 1];
  const markerLeft = (Math.min(ratio, DE_SCALE_MAX) / DE_SCALE_MAX) * 100;

  return (
    <div className="mb-7 w-full">
      <p className="-ml-5 mb-3 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-accent">
        <OptionalSvgIcon name="capex" className="h-5 w-5" colorClassName="text-accent" />Debt to equity
      </p>
      <div className="mb-1 flex items-center gap-3 text-text-primary">
        <WheelPrice value={`${ratio.toFixed(2)}x`} size="xs" compact scale={2} />
        <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ color: band.color, backgroundColor: `color-mix(in srgb, ${band.color} 14%, transparent)` }}>{band.label}</span>
      </div>
      {debt !== null && equity !== null && (
        <p className="mb-5 text-sm text-text-muted">Debt ${formatCompact(debt)} · Equity ${formatCompact(equity)}</p>
      )}
      <div className="relative">
        <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full">
          {DE_BANDS.map((item, index) => {
            const from = index === 0 ? 0 : DE_BANDS[index - 1].upTo;
            return <span key={item.label} className="h-full opacity-85" style={{ flex: item.upTo - from, backgroundColor: item.color }} />;
          })}
        </div>
        <span
          className="absolute top-1/2 h-5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: `${markerLeft}%`, backgroundColor: "var(--color-range-marker)" }}
          aria-label={`Debt to equity ${ratio.toFixed(2)}x, ${band.label.toLowerCase()}`}
        />
      </div>
      <div className="relative mt-2 h-4 text-xs text-text-muted">
        <span className="absolute left-0">0x</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${(0.5 / DE_SCALE_MAX) * 100}%` }}>0.5x</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${(1.5 / DE_SCALE_MAX) * 100}%` }}>1.5x</span>
        <span className="absolute right-0">3x+</span>
      </div>
      <div className="mt-1 flex justify-between text-xs font-semibold">
        {DE_BANDS.map((item) => <span key={item.label} style={{ color: item.color }}>{item.label}</span>)}
      </div>
    </div>
  );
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
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const values = indicators.map((indicator) => indicator[field]);
  let latestIndex = -1;
  values.forEach((value, index) => { if (value !== null) latestIndex = index; });
  // Hovering a year shows that year's value (and its change); otherwise the latest year.
  const displayedIndex = hoveredIndex ?? latestIndex;
  const displayedValue = displayedIndex >= 0 ? values[displayedIndex] : null;
  let previousValue: number | null = null;
  for (let index = displayedIndex - 1; index >= 0; index -= 1) {
    if (values[index] !== null) { previousValue = values[index]; break; }
  }
  const previousYear = displayedIndex > 0 ? indicators.slice(0, displayedIndex).reverse().find((row) => row[field] !== null)?.year : undefined;
  // Percent metrics change in points; amounts change in percent. Less debt is good.
  const change = displayedValue === null || previousValue === null
    ? null
    : valueFormat === "percent"
      ? displayedValue - previousValue
      : previousValue !== 0 ? ((displayedValue - previousValue) / Math.abs(previousValue)) * 100 : null;
  const changeIsGood = change === null ? true : field === "debt" ? change <= 0 : change >= 0;
  const formatValue = (value: number) => valueFormat === "percent" ? formatPercent(value) : `$${formatCompact(value)}`;
  const maxMagnitude = Math.max(...values.filter((value): value is number => value !== null).map((value) => Math.abs(value)), 1);
  const hasNegativeValues = values.some((value) => (value ?? 0) < 0);
  const baseline = hasNegativeValues ? "45%" : "14%";
  // Bar height in % of the chart (same math as the bars below).
  const barHeight = (value: number | null) => value === null ? 0 : Math.max((Math.abs(value) / maxMagnitude) * 100 * (hasNegativeValues ? 0.4 : 0.78), 3);
  // Line over the bars (EPS-chart style): one point at the end of each bar.
  const linePoints = indicators.flatMap((indicator, index) => {
    const value = indicator[field];
    if (value === null) return [];
    const top = value < 0 ? 45 + barHeight(value) : 100 - (hasNegativeValues ? 55 : 14) - barHeight(value);
    return [{ index, x: ((index + 0.5) / indicators.length) * 100, y: top }];
  });
  // Colour follows the latest year's direction, like the EPS chart.
  let latestPrevious: number | null = null;
  for (let index = latestIndex - 1; index >= 0; index -= 1) {
    if (values[index] !== null) { latestPrevious = values[index]; break; }
  }
  const latestValue = latestIndex >= 0 ? values[latestIndex] : null;
  const trendUp = latestValue === null || latestPrevious === null ? true : latestValue >= latestPrevious;
  const trendGood = field === "debt" ? !trendUp : trendUp;
  const lineColor = trendGood ? "var(--color-positive)" : "var(--color-negative)";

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
      <div className="mb-5 flex items-baseline gap-2 text-text-primary">
        <WheelPrice value={displayedValue === null ? "N/A" : formatValue(displayedValue)} size="xs" compact scale={2} />
        {change !== null && (
          <span className={`text-sm font-semibold ${changeIsGood ? "text-positive" : "text-negative"}`}>
            {change >= 0 ? "+" : ""}{change.toFixed(1)}{valueFormat === "percent" ? " pts" : "%"}
            {previousYear ? <span className="ml-1 font-normal text-text-muted">vs {previousYear}</span> : null}
          </span>
        )}
      </div>
      <div className={`relative w-full ${compact ? "h-52" : sideBySide ? "h-64" : "h-[19.2rem]"} border-y border-border-subtle ${sideBySide ? "" : "lg:-mx-5 lg:w-[calc(100%+2.5rem)]"}`}>
        <div
          className="absolute inset-x-0 border-t border-border-subtle"
          style={hasNegativeValues ? { top: baseline } : { bottom: baseline }}
          aria-hidden
        />
        <div className={`relative mx-auto h-full w-full ${sideBySide ? "" : "lg:w-3/5"}`}>
          <div className="grid h-full grid-flow-col auto-cols-fr">
            {indicators.map((indicator, index) => {
            const value = indicator[field];
            const percentage = value === null ? 0 : (Math.abs(value) / maxMagnitude) * 100;
            // Only charts containing a negative value reserve a lower half.
            // Positive-only metrics can therefore use almost the full height.
            const height = value === null ? 0 : Math.max(percentage * (hasNegativeValues ? 0.4 : 0.78), 3);
            const negative = (value ?? 0) < 0;
            // Neutral bars; the year being shown (latest, or hovered) is lit.
            const highlighted = index === displayedIndex;
            return (
              <div
                key={indicator.year}
                className="relative border-l border-border-subtle first:border-l-0"
                onMouseEnter={() => { if (value !== null) setHoveredIndex(index); }}
                onMouseLeave={() => setHoveredIndex(null)}
              >
                <div
                  className="absolute left-1/2 w-[37.5%] max-w-[30px] -translate-x-1/2 rounded-sm lg:w-[56.25%] lg:max-w-[45px]"
                  style={{
                    ...(negative ? { top: baseline } : { bottom: hasNegativeValues ? "55%" : baseline }),
                    height: animated ? `${height}%` : "0%",
                    backgroundColor: highlighted ? "var(--color-accent)" : "color-mix(in srgb, var(--color-text-muted) 32%, transparent)",
                    transition: "height 1.657s cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms ease"
                  }}
                  aria-label={value === null ? `${indicator.year}: unavailable` : `${indicator.year}: ${formatValue(value)}`}
                />
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-xs font-semibold text-accent">{indicator.year}</span>
              </div>
            );
            })}
          </div>
          {linePoints.length > 1 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                clipPath: animated ? "inset(-8px -8px -8px -8px)" : "inset(-8px 100% -8px -8px)",
                transition: "clip-path 1.2s cubic-bezier(0.22, 1, 0.36, 1) 0.45s",
              }}
              aria-hidden
            >
              <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path
                  d={linePoints.map((point, i) => `${i ? "L" : "M"}${point.x} ${point.y}`).join(" ")}
                  fill="none"
                  stroke={lineColor}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {linePoints.map((point) => {
                const active = point.index === displayedIndex;
                return (
                  <span
                    key={point.index}
                    className="absolute rounded-full"
                    style={{
                      left: `${point.x}%`,
                      top: `${point.y}%`,
                      width: active ? 11 : 7,
                      height: active ? 11 : 7,
                      transform: "translate(-50%, -50%)",
                      backgroundColor: active ? lineColor : "var(--color-background)",
                      border: `2px solid ${lineColor}`,
                      boxSizing: "border-box",
                      transition: "width 160ms ease, height 160ms ease, background-color 160ms ease",
                    }}
                  />
                );
              })}
            </div>
          )}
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
