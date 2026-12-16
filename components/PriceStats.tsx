import { formatCompact, formatCurrency } from "@/lib/format";
import { metricValue } from "@/lib/sentiment";
import type { FinnhubQuote } from "@/types/stock";

/** Phone: 52-week range plus the day's numbers, right under the chart. */
export function PriceStats({
  quote,
  metrics,
  currentPrice,
  id,
}: {
  quote: FinnhubQuote;
  metrics: Record<string, number | string | null> | undefined;
  currentPrice: number;
  id?: string;
}) {
  const high52 = metricValue(metrics, "52WeekHigh");
  const low52 = metricValue(metrics, "52WeekLow");
  const volume = metricValue(metrics, "10DayAverageTradingVolume");
  const beta = metricValue(metrics, "beta");
  const hasRange = high52 !== null && low52 !== null && high52 >= low52;
  const position = hasRange ? Math.max(0, Math.min(100, high52 === low52 ? 50 : ((currentPrice - low52) / (high52 - low52)) * 100)) : 0;

  const stats: [string, string][] = [
    ["Day range", quote.l && quote.h ? `${formatCurrency(quote.l)}–${formatCurrency(quote.h).replace("$", "")}` : "N/A"],
    ["Open", quote.o ? formatCurrency(quote.o) : "N/A"],
    ["Average volume", formatCompact(volume ? volume * 1_000_000 : null)],
    ["Beta", beta !== null ? beta.toFixed(2) : "N/A"],
  ];

  return (
    <section id={id} className="border-y border-border-subtle px-3 py-5">
      {hasRange && (
        <div className="mb-5">
          <div className="mb-2 flex justify-between gap-2 text-sm text-text-muted">
            <span>52W low <b className="font-semibold text-text-primary">{formatCurrency(low52)}</b></span>
            <span>52W high <b className="font-semibold text-text-primary">{formatCurrency(high52)}</b></span>
          </div>
          <div className="relative h-2 w-full rounded-full bg-panel-muted">
            <div className="absolute inset-y-0 left-0 rounded-full bg-text-muted/40" style={{ width: `${position}%` }} />
            <span
              className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${position}%`, backgroundColor: "var(--color-range-marker)" }}
              aria-label={`Current price ${formatCurrency(currentPrice)}, ${Math.round(position)}% of the 52 week range`}
            />
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        {stats.map(([label, value]) => (
          <div key={label}>
            <p className="text-sm text-text-muted">{label}</p>
            <p className="text-lg font-semibold text-text-primary">{value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
