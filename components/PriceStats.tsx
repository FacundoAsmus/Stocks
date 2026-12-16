import { FiftyTwoWeekRange } from "@/components/FundamentalsGrid";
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
          <FiftyTwoWeekRange low52={low52} high52={high52} currentPrice={currentPrice} title="52W High / Low" />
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
