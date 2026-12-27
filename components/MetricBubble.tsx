"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { GlossyCloseIcon, GlossyIconButton } from "@/components/GlossyIconButton";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";

const METRIC_DESCRIPTIONS: Record<string, string> = {
  "Market Cap": "The market value of the company's outstanding shares. It gives a rough sense of the company's overall size.",
  Beta: "A measure of how much the stock has moved relative to the broader market. Values above 1 have historically moved more than the market; below 1, less.",
  "P/E Ratio": "The share price compared with the company's earnings per share. Investors often use it to compare valuation with earnings and peers.",
  "Forward P/E": "The share price compared with forecast earnings per share. It reflects expectations and can change as estimates are updated.",
  PEG: "The P/E ratio adjusted for expected earnings growth. It combines valuation and growth estimates, so it depends on forecast quality.",
  EPS: "Earnings per share: the company's profit allocated to each outstanding share over the reported period.",
  "Average Volume": "The average number of shares traded per day. Higher volume generally means more trading activity.",
  "Dividend Yield": "Annual dividends as a percentage of the share price. The yield can change when the price or dividend changes.",
  "52W Low": "The lowest share price recorded over the past 52 weeks.",
  "52W High": "The highest share price recorded over the past 52 weeks.",
  Revenue: "All the money the company brought in from sales during the year, before any costs are taken out.",
  "Net margin": "The share of revenue left as profit after all costs, interest and taxes. A 20% margin means 20 cents of profit per dollar of sales.",
  "Debt to equity": "The company's debt compared with its shareholders' equity. A higher ratio means it relies more on borrowed money. Normal levels vary a lot by industry.",
  Debt: "The money the company has borrowed and still has to repay. It matters most next to the cash the company generates and its equity.",
  CapEx: "Capital expenditures: money spent on long-term assets such as buildings, equipment and data centers. It can support growth, but it uses cash today.",
  "R&D": "Research and development: money spent on creating and improving products. High spending can support future growth but lowers profit now.",
  "Free cash flow": "The cash left from running the business after capital expenditures. It can pay for dividends, buybacks, debt repayment or new investment.",
};

/** Opens the page's Warrent chat with a question about one metric. */
export function askWarrentAboutMetric({ label, value, symbol, name }: { label: string; value: string; symbol: string; name: string }) {
  const company = name || symbol || "this stock";
  const prompt = `What has been happening lately with ${label} for ${company}${symbol ? ` (${symbol})` : ""}? The current reading is ${value}. Explain what this indicator is showing, recent relevant changes and likely drivers, and how it relates to the stock's recent performance. Keep it concise.`;
  window.dispatchEvent(new CustomEvent("warrent-ask-indicator", { detail: { symbol, prompt } }));
}

/** Explanation bubble for a metric: description, its value or graph, and Ask Warrent. */
export function MetricBubble({ label, onClose, onAsk, children }: {
  label: string;
  onClose: () => void;
  onAsk: () => void;
  /** The metric's value or graph, shown under the description. */
  children: ReactNode;
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  return createPortal(
    <div
      className="smoked-glass-backdrop fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.16)", backdropFilter: "blur(12px) brightness(0.97)", WebkitBackdropFilter: "blur(12px) brightness(0.97)" }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="indicator-detail-panel smoked-glass-surface max-h-full w-full max-w-sm overflow-y-auto rounded-3xl border border-white/15 p-5 shadow-2xl"
        style={{ background: "linear-gradient(145deg, rgba(8,20,20,0.48), rgba(5,15,15,0.62) 56%, rgba(3,10,10,0.54))", backdropFilter: "blur(24px) saturate(180%)", WebkitBackdropFilter: "blur(24px) saturate(180%)", boxShadow: "0 24px 70px rgba(0,0,0,0.28), 0 6px 22px rgba(0,0,0,0.14), inset 0 0 18px rgba(0,0,0,0.18)" }}
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <OptionalSvgIcon name="info" className="h-6 w-6" colorClassName="text-text-primary" />
            <h2 className="text-3xl font-semibold tracking-normal text-text-primary">{label}</h2>
          </div>
          <GlossyIconButton aria-label="Close indicator details" onClick={onClose}><GlossyCloseIcon /></GlossyIconButton>
        </div>
        <p className="mb-5 text-sm leading-6 text-text-primary">{METRIC_DESCRIPTIONS[label] ?? `${label} is a financial measure used to understand the company's performance or valuation.`}</p>
        <div className="mb-6">{children}</div>
        {/* Same rim as the floating Ask Warrent pill, on the solid accent fill. */}
        <button
          type="button"
          onClick={onAsk}
          className="ai-aberration h-12 w-full cursor-pointer overflow-hidden rounded-full border border-white/15 bg-accent text-sm font-semibold text-on-accent"
        >
          <span className="inline-flex items-center justify-center gap-2 text-on-accent">
            <OptionalSvgIcon name="ai" className="h-5 w-5" colorClassName="text-on-accent" />
            Ask Warrent
          </span>
        </button>
      </div>
    </div>,
    document.body
  );
}
