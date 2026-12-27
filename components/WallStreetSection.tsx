"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { WheelPrice } from "@/components/PriceChart";
import { OPEN_EARNINGS_QUARTER_EVENT, todayStr } from "@/lib/earnings";
import { formatCurrency } from "@/lib/format";
import type { AnalystRecommendation, EarningsEvent, PriceTarget } from "@/types/stock";

// One color rule for this section: green = good for a holder, red = bad,
// everything else stays white/grey.
const RATINGS = [
  { key: "strongBuy", label: "Strong Buy", color: "var(--color-positive)" },
  { key: "buy", label: "Buy", color: "#6fdc72" },
  { key: "hold", label: "Hold", color: "#facc15" },
  { key: "sell", label: "Sell", color: "color-mix(in srgb, var(--color-negative) 60%, transparent)" },
  { key: "strongSell", label: "Strong Sell", color: "var(--color-negative)" },
] as const;

function consensusLabel(rec: AnalystRecommendation) {
  const total = rec.strongBuy + rec.buy + rec.hold + rec.sell + rec.strongSell;
  if (!total) return null;
  const score = (rec.strongBuy * 5 + rec.buy * 4 + rec.hold * 3 + rec.sell * 2 + rec.strongSell) / total;
  if (score >= 4.3) return { label: "Strong Buy", tone: "text-positive" };
  if (score >= 3.6) return { label: "Buy", tone: "text-positive" };
  if (score >= 2.6) return { label: "Hold", tone: "text-text-primary" };
  if (score >= 1.8) return { label: "Sell", tone: "text-negative" };
  return { label: "Strong Sell", tone: "text-negative" };
}

function formatReportDate(date: string) {
  // Date-only strings parse as UTC; read them back in UTC so the day doesn't shift.
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function daysUntil(date: string) {
  const ms = new Date(`${date}T00:00:00Z`).getTime() - new Date(`${todayStr()}T00:00:00Z`).getTime();
  return Math.round(ms / 86_400_000);
}

function hourLabel(hour?: string | null) {
  if (hour === "bmo") return "before open";
  if (hour === "amc") return "after close";
  return null;
}

function SubLabel({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-accent">{children}</p>;
}

function Analysts({ recommendations, priceTarget, currentPrice }: { recommendations: AnalystRecommendation[]; priceTarget: PriceTarget; currentPrice: number }) {
  const latest = recommendations[0];
  const total = latest ? latest.strongBuy + latest.buy + latest.hold + latest.sell + latest.strongSell : 0;
  const consensus = latest ? consensusLabel(latest) : null;

  const low = priceTarget.targetLow;
  const high = priceTarget.targetHigh;
  const mean = priceTarget.targetMean ?? priceTarget.targetMedian;
  const hasTarget = typeof mean === "number" && mean > 0;
  const rangeLow = Math.min(low ?? mean ?? 0, currentPrice);
  const rangeHigh = Math.max(high ?? mean ?? 0, currentPrice);
  const position = (value: number) => rangeHigh === rangeLow ? 50 : ((value - rangeLow) / (rangeHigh - rangeLow)) * 100;
  const upside = hasTarget && currentPrice ? ((mean - currentPrice) / currentPrice) * 100 : null;

  return (
    <div>
      <SubLabel>Analysts</SubLabel>
      {latest && total > 0 && consensus ? (
        <>
          <div className="flex items-baseline gap-3">
            <span className={`text-4xl font-semibold leading-none ${consensus.tone}`}>{consensus.label}</span>
            <span className="text-sm text-text-muted">{total} analysts</span>
          </div>
          <div className="mt-5 mb-3 flex h-3 gap-[3px] overflow-hidden rounded-full" aria-label="Analyst ratings">
            {RATINGS.map((rating) => {
              const count = latest[rating.key];
              if (!count) return null;
              return <span key={rating.key} className="h-full" style={{ width: `${(count / total) * 100}%`, backgroundColor: rating.color }} />;
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
            {RATINGS.map((rating) => (
              <span key={rating.key} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: rating.color }} />
                {rating.label} <span className="font-semibold text-text-primary">{latest[rating.key]}</span>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm leading-6 text-text-muted">Finnhub does not currently provide analyst recommendations for this symbol.</p>
      )}

      {hasTarget && (
        <div className="mt-7">
          <SubLabel>Price target</SubLabel>
          <div className="mb-2 flex items-baseline justify-between gap-2 text-sm text-text-muted">
            {typeof low === "number" ? <span>Low <b className="font-semibold text-text-primary">{formatCurrency(low)}</b></span> : <span />}
            <span>
              Average <b className="font-semibold text-text-primary">{formatCurrency(mean)}</b>
              {upside !== null && <span className={`ml-1.5 font-semibold ${upside >= 0 ? "text-positive" : "text-negative"}`}>{upside >= 0 ? "+" : ""}{upside.toFixed(1)}%</span>}
            </span>
            {typeof high === "number" ? <span>High <b className="font-semibold text-text-primary">{formatCurrency(high)}</b></span> : <span />}
          </div>
          <div className="relative h-2 w-full rounded-full bg-panel-muted">
            <span className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${position(currentPrice)}%`, backgroundColor: "var(--color-range-marker)" }} title={`Today ${formatCurrency(currentPrice)}`} />
            <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-accent bg-background" style={{ left: `${position(mean)}%` }} title={`Average target ${formatCurrency(mean)}`} />
          </div>
          <p className="mt-2 text-xs text-text-muted">Line: today {formatCurrency(currentPrice)} · Circle: average target</p>
        </div>
      )}
    </div>
  );
}

function Earnings({ earnings, calendarButton, hideLabel = false }: { earnings: EarningsEvent[]; calendarButton?: ReactNode; hideLabel?: boolean }) {
  const today = todayStr();
  const next = earnings.find((event) => event.date >= today) ?? null;
  const reported = earnings
    .filter((event) => event.date < today && event.epsActual !== null && event.epsEstimate !== null)
    .slice(-4);
  if (!next && reported.length === 0) return null;
  const days = next ? daysUntil(next.date) : null;
  // Opens the same quarter detail card as the earnings calendar.
  const openQuarter = (date: string) => window.dispatchEvent(new CustomEvent(OPEN_EARNINGS_QUARTER_EVENT, { detail: { date } }));
  const when = next ? hourLabel(next.hour) : null;

  return (
    <div>
      {!hideLabel && (
        <div className="flex items-start justify-between gap-3">
          <SubLabel>{next ? "Next report" : "Earnings"}</SubLabel>
          {calendarButton && <div className="-mt-1">{calendarButton}</div>}
        </div>
      )}
      {hideLabel && next && <SubLabel>Next report</SubLabel>}
      {next && (
        <button type="button" onClick={() => openQuarter(next.date)} className="glow-card flex w-full items-center gap-3 px-5 py-3.5 text-left">
          <OptionalSvgIcon name="calendar" className="h-6 w-6 shrink-0 text-accent" />
          <div className="min-w-0">
            <p className="text-lg font-semibold text-text-primary">
              {formatReportDate(next.date)}{when ? `, ${when}` : ""}
            </p>
            <p className="text-sm text-text-muted">
              Q{next.quarter} {next.year}
              {days !== null && days >= 0 ? ` · ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}` : ""}
              {next.epsEstimate !== null ? ` · EPS estimate ${formatCurrency(next.epsEstimate)}` : ""}
            </p>
          </div>
          <span aria-hidden="true" className="watchlist-lower-outline" />
        </button>
      )}
      {reported.length > 0 && (
        <>
          <p className="mt-4 mb-2 text-sm text-text-muted">Last {reported.length} reports, EPS vs estimate</p>
          <div className="grid grid-cols-4 gap-2">
            {reported.map((event) => {
              const actual = event.epsActual as number;
              const estimate = event.epsEstimate as number;
              const beat = actual >= estimate;
              const surprise = estimate !== 0 ? ((actual - estimate) / Math.abs(estimate)) * 100 : null;
              return (
                <button
                  key={event.date}
                  type="button"
                  onClick={() => openQuarter(event.date)}
                  aria-label={`Q${event.quarter} ${event.year}: ${beat ? "beat" : "missed"} the EPS estimate. Open quarter`}
                  className="glow-card px-1 py-3 text-center"
                >
                  <p className="text-xs text-text-muted">Q{event.quarter} {String(event.year).slice(-2)}</p>
                  <p className={`text-base font-semibold ${beat ? "text-positive" : "text-negative"}`}>{beat ? "Beat" : "Miss"}</p>
                  {surprise !== null && <p className="text-[11px] text-text-muted">{surprise >= 0 ? "+" : ""}{surprise.toFixed(1)}%</p>}
                  <span aria-hidden="true" className="watchlist-lower-outline" />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function WallStreetSection({
  recommendations,
  priceTarget,
  currentPrice,
  earnings,
  calendarButton,
  twoColumns = false,
  includeEarnings = true,
  id,
}: {
  recommendations: AnalystRecommendation[];
  priceTarget: PriceTarget;
  currentPrice: number;
  earnings: EarningsEvent[];
  /** PC: the existing earnings calendar button, shown next to the Earnings label. */
  calendarButton?: ReactNode;
  /** PC: Analysts and Earnings side by side. Phone: stacked. */
  twoColumns?: boolean;
  /** PC shows Earnings as its own section, so Wall Street is analysts only. */
  includeEarnings?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className="rounded-xl bg-black p-5">
      <div className="mb-5 flex items-end justify-between gap-2">
        <h2 className="-ml-5 inline-flex items-center gap-2 text-xl font-semibold text-text-primary">
          <OptionalSvgIcon name="analyst" className="h-6 w-6 text-accent" />Wall Street
        </h2>
        {priceTarget.lastUpdated ? <p className="text-sm text-text-muted">Updated {priceTarget.lastUpdated}</p> : null}
      </div>
      {includeEarnings ? (
        <div className={twoColumns ? "grid gap-8 xl:grid-cols-2 xl:gap-12" : "space-y-8"}>
          <Analysts recommendations={recommendations} priceTarget={priceTarget} currentPrice={currentPrice} />
          <Earnings earnings={earnings} calendarButton={calendarButton} />
          <EpsChart earnings={earnings} />
        </div>
      ) : (
        <Analysts recommendations={recommendations} priceTarget={priceTarget} currentPrice={currentPrice} />
      )}
    </section>
  );
}

/** EPS per quarter against what analysts expected, plus the next estimate. */
function EpsChart({ earnings }: { earnings: EarningsEvent[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const today = todayStr();
  const reported = earnings.filter((e) => e.date < today && e.epsActual !== null).slice(-8);
  const next = earnings.find((e) => e.date >= today && e.epsEstimate !== null) ?? null;
  if (reported.length < 2) return null;

  const points = [
    ...reported.map((e) => ({ event: e, value: e.epsActual as number, estimate: false })),
    ...(next ? [{ event: next, value: next.epsEstimate as number, estimate: true }] : []),
  ];
  const height = 190;
  const padX = 22;
  const top = 18;
  const bottom = 30;
  const values = points.flatMap((p) => p.event.epsEstimate === null ? [p.value] : [p.value, p.event.epsEstimate]);
  // Zoom to the data instead of starting at $0, or a typical beat is only a pixel or two.
  const spread = Math.max(...values) - Math.min(...values) || Math.abs(values[0]) || 1;
  const min = Math.min(...values) - spread * 0.15;
  const span = Math.max(...values) - min;
  const x = (i: number) => padX + (i * (width - padX * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => top + (1 - (v - min) / span) * (height - top - bottom);

  const actualCount = reported.length;
  const shownIndex = hovered ?? actualCount - 1;
  const shown = points[shownIndex];
  const prev = shownIndex > 0 ? points[shownIndex - 1] : null;
  const change = prev && prev.value !== 0 ? ((shown.value - prev.value) / Math.abs(prev.value)) * 100 : null;
  const isBeat = (event: EarningsEvent) => event.epsEstimate === null || (event.epsActual ?? 0) >= event.epsEstimate;
  const tone = (event: EarningsEvent) => isBeat(event) ? "var(--color-positive)" : "var(--color-negative)";
  // The line takes the latest result's color; each dot keeps its own.
  const color = tone(reported[actualCount - 1]);
  const expectedLine = points
    .map((p, i) => ({ x: x(i), estimate: p.event.epsEstimate }))
    .filter((p) => p.estimate !== null)
    .map((p, i) => `${i ? "L" : "M"}${p.x} ${y(p.estimate as number)}`).join(" ");
  const shownEstimate = shown.estimate ? null : shown.event.epsEstimate;
  const surprise = shownEstimate === null ? null : shown.value - shownEstimate;
  const surprisePercent = surprise === null || !shownEstimate ? null : Math.abs(surprise / shownEstimate) * 100;
  const line = points.slice(0, actualCount).map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join(" ");
  const area = `${line} L${x(actualCount - 1)} ${height - bottom} L${x(0)} ${height - bottom}Z`;

  return (
    <div>
      <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-accent">EPS by quarter</p>
      <div className="mb-1 flex items-baseline gap-2">
        {/* Same rolling digits as the other chart readouts; xs × 2 keeps the 24px semibold size. */}
        <WheelPrice value={formatCurrency(shown.value)} size="xs" compact scale={2} />
        <span className="text-sm text-text-muted">
          Q{shown.event.quarter} {shown.event.year}{shown.estimate ? " · estimate" : ""}
        </span>
        {change !== null && (
          <span className={`text-sm font-semibold ${change >= 0 ? "text-positive" : "text-negative"}`}>
            {change >= 0 ? "+" : ""}{change.toFixed(1)}%
            {prev && <span className="ml-1 font-normal text-text-muted">vs Q{prev.event.quarter}</span>}
          </span>
        )}
      </div>
      <p className="mb-3 min-h-5 text-sm text-text-muted">
        {surprise !== null && (
          <>
            Expected {formatCurrency(shownEstimate)} ·{" "}
            <span className={`font-semibold ${surprise >= 0 ? "text-positive" : "text-negative"}`}>
              {surprise === 0 ? "Met" : `${surprise > 0 ? "Beat" : "Missed"} by ${formatCurrency(Math.abs(surprise))}`}
              {surprise !== 0 && surprisePercent !== null ? ` (${surprisePercent.toFixed(1)}%)` : ""}
            </span>
          </>
        )}
      </p>
      <div ref={ref} className="relative w-full" style={{ height }} onMouseLeave={() => setHovered(null)}>
        {width > 0 && (
          <svg width={width} height={height} className="block" aria-label="EPS by quarter">
            <defs>
              <linearGradient id="eps-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity="0.25" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1={0} x2={width} y1={height - bottom} y2={height - bottom} className="stroke-border-subtle" />
            <path d={area} fill="url(#eps-area)" />
            <path d={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
            {/* Expected: grey dashes, running on to the next report. */}
            <path d={expectedLine} fill="none" className="stroke-text-muted" strokeWidth={1.75} strokeDasharray="4 5" strokeLinejoin="round" />
            {points.map((p, i) => (
              <g key={p.event.date}>
                {p.event.epsEstimate !== null && (
                  <>
                    {/* The gap between expected and reported is the beat or miss. */}
                    {!p.estimate && <line x1={x(i)} x2={x(i)} y1={y(p.event.epsEstimate)} y2={y(p.value)} stroke={tone(p.event)} strokeWidth={6} strokeOpacity={0.45} />}
                    <circle cx={x(i)} cy={y(p.event.epsEstimate)} r={p.estimate && i === shownIndex ? 5.5 : 3.5} fill="var(--color-background)" className="stroke-text-muted" strokeWidth={2} />
                  </>
                )}
                {!p.estimate && <circle cx={x(i)} cy={y(p.value)} r={i === shownIndex ? 5.5 : 4} fill={tone(p.event)} />}
                <text x={x(i)} y={height - 10} textAnchor="middle" className="fill-text-muted" fontSize="11" fontWeight="600">
                  Q{p.event.quarter} {String(p.event.year).slice(-2)}
                </text>
                <rect
                  x={x(i) - (width - padX * 2) / Math.max(1, points.length - 1) / 2}
                  y={0}
                  width={(width - padX * 2) / Math.max(1, points.length - 1)}
                  height={height}
                  fill="transparent"
                  onMouseEnter={() => setHovered(i)}
                  onClick={() => setHovered(i)}
                />
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-positive" />Beat</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-negative" />Missed</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full border-[1.5px] border-text-muted" />Expected</span>
      </div>
    </div>
  );
}

/** PC: Earnings as its own section — next report and beat/miss on the left, EPS chart on the right. */
export function EarningsSection({ earnings, calendarButton }: { earnings: EarningsEvent[]; calendarButton?: ReactNode }) {
  const today = todayStr();
  const hasAny = earnings.some((e) => e.date >= today) || earnings.some((e) => e.date < today && e.epsActual !== null);
  if (!hasAny) return null;
  return (
    <section className="rounded-xl bg-black p-5">
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 className="-ml-5 inline-flex items-center gap-2 text-xl font-semibold text-text-primary">
          <OptionalSvgIcon name="calendar" className="h-6 w-6 text-accent" />Earnings
        </h2>
        {calendarButton}
      </div>
      <div className="grid gap-8 xl:grid-cols-2 xl:gap-12">
        <Earnings earnings={earnings} hideLabel />
        <EpsChart earnings={earnings} />
      </div>
    </section>
  );
}
