"use client";

import { useState } from "react";

import { formatCompact, formatCurrency, formatPercent } from "@/lib/format";
import { WheelPrice } from "@/components/PriceChart";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { MetricBubble, askWarrentAboutMetric } from "@/components/MetricBubble";

const RANGE_LABEL = "52W High / Low";

type MetricValue = number | string | null;

type FundamentalItem = {
  label: string;
  value: string;
  tone: "positive" | "neutral" | "negative";
  note: string;
  /** Numeric reading and its rule-of-thumb "typical" band, for the range bar. */
  num?: number | null;
  range?: [number, number];
};

function toNumber(value: MetricValue | undefined) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function formatRatio(value: number | null) {
  if (value === null) return "N/A";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function ratioTone(value: number | null, low: number, high: number, lowerIsBetter = true) {
  if (value === null) return { tone: "neutral" as const, note: "Data unavailable" };

  if (lowerIsBetter) {
    if (value <= low) return { tone: "positive" as const, note: "Below Average" };
    if (value >= high) return { tone: "negative" as const, note: "Above Average" };
  } else {
    if (value >= high) return { tone: "positive" as const, note: "Above Average" };
    if (value <= low) return { tone: "negative" as const, note: "Below Average" };
  }

  return { tone: "neutral" as const, note: "In Range" };
}

function dividendTone(value: number | null) {
  if (value === null) return { tone: "neutral" as const, note: "Data unavailable" };
  if (value >= 3) return { tone: "positive" as const, note: "Above Average" };
  if (value <= 0.5) return { tone: "neutral" as const, note: "Low Yield" };
  return { tone: "positive" as const, note: "Shareholder Return" };
}

function invertedSentimentColor(position: number) {
  const stops: [number, [number, number, number]][] = [
    [0, [52, 211, 153]], [25, [163, 230, 53]], [50, [250, 204, 21]],
    [75, [249, 115, 22]], [100, [220, 38, 38]],
  ];
  const clamped = Math.max(0, Math.min(100, position));
  let low = stops[0];
  let high = stops[stops.length - 1];
  for (let index = 0; index < stops.length - 1; index += 1) {
    if (clamped >= stops[index][0] && clamped <= stops[index + 1][0]) {
      low = stops[index];
      high = stops[index + 1];
      break;
    }
  }
  const progress = (clamped - low[0]) / (high[0] - low[0] || 1);
  return `rgb(${low[1].map((channel, index) => Math.round(channel + (high[1][index] - channel) * progress)).join(", ")})`;
}

export function FundamentalsGrid({
  metrics,
  marketCap,
  currentPrice,
  stockSymbol = "",
  stockName = "",
  isEtf = false,
  embedded = false,
  wide = false
}: {
  metrics?: Record<string, MetricValue>;
  marketCap?: number;
  currentPrice: number;
  stockSymbol?: string;
  stockName?: string;
  isEtf?: boolean;
  /** Inside the Fundamentals section's Valuation tab: no own heading. */
  embedded?: boolean;
  /** PC: Valuation on the left, size/trading/52W on the right. */
  wide?: boolean;
}) {
  const pe = toNumber(metrics?.peTTM ?? metrics?.peNormalizedAnnual);
  const forwardPe = toNumber(metrics?.forwardPE ?? null);        // ✅ correct Finnhub field
  const peg = (() => {
    const raw = toNumber(metrics?.pegRatio);
    if (raw) return raw;
    if (!pe || pe <= 0) return null;
    const growth = toNumber(metrics?.epsGrowth5Y)
      ?? toNumber(metrics?.epsGrowth3Y)
      ?? toNumber(metrics?.revenueGrowth5Y)
      ?? toNumber(metrics?.revenueGrowth3Y);
    if (!growth || growth <= 0) return null;
    return pe / growth;
})();
  const eps = toNumber(metrics?.epsNormalizedAnnual ?? metrics?.epsTTM);
  const dividendYield = toNumber(metrics?.dividendYieldIndicatedAnnual);
  const beta = toNumber(metrics?.beta);
  const high52 = toNumber(metrics?.["52WeekHigh"]);
  const low52 = toNumber(metrics?.["52WeekLow"]);
  const volume = toNumber(metrics?.["10DayAverageTradingVolume"]);
  const [selectedIndicator, setSelectedIndicator] = useState<FundamentalItem | null>(null);
  const items: FundamentalItem[] = [
    {
      label: "Market Cap",
      value: formatCompact((marketCap ?? 0) * 1_000_000),
      tone: "neutral",
      note: "Company Size"
    },
    { label: "Beta", value: formatRatio(beta), ...ratioTone(beta, 0.8, 1.4), num: beta, range: [0.8, 1.4] },
    {
      label: "P/E Ratio",
      value: pe !== null ? formatRatio(pe) : eps !== null && eps < 0 ? "Loss-making" : "N/A",
      ...(pe !== null
        ? ratioTone(pe, 15, 30)
        : eps !== null && eps < 0
        ? { tone: "negative" as const, note: "Negative EPS" }
        : { tone: "neutral" as const, note: "Data unavailable" }),
      num: pe,
      range: [15, 30]
    },
    {
      label: "Forward P/E",
      value: forwardPe !== null ? formatRatio(forwardPe) : eps !== null && eps < 0 ? "Loss-making" : "N/A",
      ...(forwardPe !== null
        ? ratioTone(forwardPe, 15, 28)
        : eps !== null && eps < 0
        ? { tone: "negative" as const, note: "Negative EPS" }
        : { tone: "neutral" as const, note: "Data unavailable" }),
      num: forwardPe,
      range: [15, 28]
    },
    { label: "PEG", value: formatRatio(peg), ...ratioTone(peg, 1, 2), num: peg, range: [1, 2] },
    {
      label: "EPS",
      value: formatCurrency(eps),
      tone: eps && eps > 0 ? "positive" : "negative",
      note: eps && eps > 0 ? "Profitable" : "Watch Earnings"
    },
    { label: "Average Volume", value: formatCompact(volume ? volume * 1_000_000 : null), tone: "neutral", note: "10 Day Avg." },
    { label: "Dividend Yield", value: formatPercent(dividendYield), ...dividendTone(dividendYield) }
  ];

  const ETF_EXCLUDED_LABELS = new Set([
    "Market Cap", "P/E Ratio", "Forward P/E", "PEG", "EPS", "Dividend Yield"
  ]);
  const visibleItems = isEtf ? items.filter(item => !ETF_EXCLUDED_LABELS.has(item.label)) : items;
  const groupItems = (labels: string[]) => labels
    .map((label) => visibleItems.find((item) => item.label === label))
    .filter((item): item is FundamentalItem => item !== undefined);
  const valuationItems = groupItems(["P/E Ratio", "Forward P/E", "PEG", "EPS", "Dividend Yield"]);
  const tradingItems = groupItems(["Market Cap", "Average Volume", "Beta"]);
  const rangeItem: FundamentalItem | null = high52 !== null && low52 !== null && high52 >= low52
    ? { label: RANGE_LABEL, value: `${formatCurrency(low52)} to ${formatCurrency(high52)}, now ${formatCurrency(currentPrice)}`, tone: "neutral", note: "" }
    : null;
  const rangeLine = rangeItem && low52 !== null && high52 !== null
    ? <FiftyTwoWeekRange low52={low52} high52={high52} currentPrice={currentPrice} />
    : null;

  const toneClass = (tone: FundamentalItem["tone"]) =>
    tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-text-muted";
  const pillClass = (tone: FundamentalItem["tone"]) =>
    tone === "positive" ? "bg-positive/15 text-positive" : tone === "negative" ? "bg-negative/15 text-negative" : "bg-panel-muted text-text-muted";

  // Ratios with a typical band get a small bar showing where the value sits.
  const hasRangeBar = (item: FundamentalItem) => embedded && item.range !== undefined && typeof item.num === "number";
  const renderRangeBar = (item: FundamentalItem) => {
    if (!item.range || typeof item.num !== "number") return null;
    const [low, high] = item.range;
    const scaleMax = high * 1.6;
    const at = (v: number) => Math.max(0, Math.min(100, (v / scaleMax) * 100));
    return (
      <>
        <span className="relative mt-1.5 block h-1.5 w-full rounded-full bg-panel-muted">
          <span className="absolute inset-y-0 rounded-full bg-text-muted/30" style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%` }} />
          <span
            className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background ${item.tone === "negative" ? "bg-negative" : item.tone === "positive" ? "bg-positive" : "bg-accent"}`}
            style={{ left: `${at(item.num)}%` }}
          />
        </span>
        <span className="mt-1.5 flex justify-end text-xs">
          <span className={toneClass(item.tone)}>{item.note}</span>
        </span>
      </>
    );
  };
  const renderNotePill = (item: FundamentalItem) => item.note !== "Data unavailable" && (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${pillClass(item.tone)}`}>{item.note}</span>
  );

  // The whole row opens the explanation, not just the value.
  const renderMetricRow = (item: FundamentalItem) => {
    const withBar = hasRangeBar(item);
    return (
      <button
        key={item.label}
        type="button"
        onClick={() => setSelectedIndicator(item)}
        aria-label={`${item.label}: ${item.value}. Open explanation`}
        className={`block w-full cursor-pointer border-b border-border-subtle text-left last:border-b-0 ${withBar ? "py-2.5" : "py-2"}`}
      >
        <span className={`flex items-center justify-between gap-4 ${withBar ? "min-h-9" : "min-h-7"}`}>
          <span className="min-w-0 text-sm text-text-muted">{item.label}</span>
          <span className="flex shrink-0 items-center gap-3">
            {embedded && !withBar && renderNotePill(item)}
            <WheelPrice value={item.value} size="md" compact colorClass="text-text-primary" />
          </span>
        </span>
        {withBar && renderRangeBar(item)}
      </button>
    );
  };

  return (
    <section>
      {!embedded && (
        <h2 className="mb-3 inline-flex items-center gap-2 text-xl font-semibold text-text-primary">
          <OptionalSvgIcon name="indicators" className="h-6 w-6" colorClassName="text-accent" />Indicators
        </h2>
      )}
      <div className={wide ? "grid gap-8 xl:grid-cols-2 xl:gap-x-12" : embedded ? "space-y-8" : "mx-5 mt-2 space-y-8"}>
        {valuationItems.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">Valuation</h3>
            {valuationItems.map(renderMetricRow)}
          </div>
        )}
        {(tradingItems.length > 0 || rangeItem) && (
          <div className="space-y-8">
            {tradingItems.length > 0 && (
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">Size and trading</h3>
                {tradingItems.map(renderMetricRow)}
              </div>
            )}
            {rangeItem && (
              // Between lg and xl the columns stack, so cap the line instead of running edge to edge.
              <button
                type="button"
                onClick={() => setSelectedIndicator(rangeItem)}
                aria-label={`${RANGE_LABEL}: ${rangeItem.value}. Open explanation`}
                className="block w-full cursor-pointer text-left lg:max-xl:max-w-xl"
              >
                <span className="mb-3 block text-xs font-semibold uppercase tracking-[0.12em] text-accent">{RANGE_LABEL}</span>
                {rangeLine}
              </button>
            )}
          </div>
        )}
      </div>
      <MetricBubble
        open={selectedIndicator !== null}
        label={selectedIndicator?.label ?? ""}
        onClose={() => setSelectedIndicator(null)}
        onAsk={() => {
          if (!selectedIndicator) return;
          setSelectedIndicator(null);
          askWarrentAboutMetric({ label: selectedIndicator.label, value: selectedIndicator.value, symbol: stockSymbol, name: stockName });
        }}
      >
        {selectedIndicator?.label === RANGE_LABEL ? rangeLine : selectedIndicator && (
          <>
            <div className="flex items-center justify-between gap-3">
              <WheelPrice value={selectedIndicator.value} size="xs" compact scale={2} colorClass="text-text-primary" />
              {!hasRangeBar(selectedIndicator) && renderNotePill(selectedIndicator)}
            </div>
            {hasRangeBar(selectedIndicator) && <div className="mt-3">{renderRangeBar(selectedIndicator)}</div>}
          </>
        )}
      </MetricBubble>
    </section>
  );
}

/** 52-week range: low and high at the ends, a bar, and today's price under the marker. Fills its container. */
function FiftyTwoWeekRange({ low52, high52, currentPrice }: { low52: number; high52: number; currentPrice: number }) {
  // Low is at the left and high is at the right, like a range scale.
  const position = high52 === low52 ? 50 : ((currentPrice - low52) / (high52 - low52)) * 100;
  const clampedPosition = Math.max(0, Math.min(100, position));
  // One color across the whole bar, inverse: toward red at the 52W high.
  const color = invertedSentimentColor(clampedPosition);
  const glow = color.replace("rgb(", "rgba(").replace(")", ", 0.42)");
  return (
    <span className="block w-full">
      <span className="mb-3 flex items-center justify-between gap-3 text-xl font-semibold text-text-primary">
        <span>{formatCurrency(low52)}</span>
        <span>{formatCurrency(high52)}</span>
      </span>
      <span className="relative block h-2 w-full rounded-full bg-panel-muted">
        <span className="block h-full w-full rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 10px ${glow}` }} />
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: `${clampedPosition}%`, backgroundColor: "var(--color-range-marker)" }}
        />
      </span>
      <span className="relative mt-2 block h-7">
        <span
          className="absolute top-0 whitespace-nowrap text-xl font-semibold text-text-primary"
          style={{
            left: `${clampedPosition}%`,
            transform: clampedPosition <= 12 ? "translateX(0)" : clampedPosition >= 88 ? "translateX(-100%)" : "translateX(-50%)",
          }}
        >
          {formatCurrency(currentPrice)}
        </span>
      </span>
    </span>
  );
}
