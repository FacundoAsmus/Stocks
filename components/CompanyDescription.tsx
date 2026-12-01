"use client";

import { useEffect, useState } from "react";
import { TextRevealCaret, useTypingReveal } from "@/components/TextReveal";
import { OptionalSvgIcon } from "@/components/OptionalSvgIcon";
import { AIUnavailableNotice } from "@/components/AIUnavailableNotice";

type DescriptionState =
  | { status: "loading"; text: "" }
  | { status: "ready"; text: string }
  | { status: "error"; text: "" };

export function AISummaryLoader({ lines = 3 }: { lines?: number }) {
  const widths = ["100%", "91%", "76%", "58%"];
  return (
    <div className="min-h-20 space-y-2 py-1" aria-label="Loading text" role="status">
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-3 animate-pulse rounded-full"
          style={{ width: widths[index % widths.length], backgroundColor: "color-mix(in srgb, var(--color-text-muted) 22%, transparent)" }}
        />
      ))}
    </div>
  );
}

export function AISummaryText({ text }: { text: string }) {
  const { visibleLength, complete } = useTypingReveal(text.length, text, 6);

  return (
    <p className="animate-[description-fade_240ms_ease-out_both] text-sm text-text-muted whitespace-pre-line">
      {text.slice(0, visibleLength)}
      {!complete && <TextRevealCaret />}
    </p>
  );
}

export function CompanyDescription({ symbol, className = "" }: { symbol: string; className?: string }) {
  const [state, setState] = useState<DescriptionState>({ status: "loading", text: "" });

  useEffect(() => {
    const controller = new AbortController();
    const startedAt = Date.now();
    const MIN_LOADER_MS = 700;
    setState({ status: "loading", text: "" });

    const finish = (nextState: DescriptionState) => {
      const remaining = Math.max(0, MIN_LOADER_MS - (Date.now() - startedAt));
      window.setTimeout(() => {
        if (!controller.signal.aborted) setState(nextState);
      }, remaining);
    };

    fetch(`/api/company-description?symbol=${encodeURIComponent(symbol)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Description unavailable");
        const body = await response.json() as { description?: string };
        if (!body.description) throw new Error("Description unavailable");
        finish({ status: "ready", text: body.description });
      })
      .catch(() => {
        finish({ status: "error", text: "" });
      });

    return () => controller.abort();
  }, [symbol]);

  return (
    <section className={className}>
      <h2 className="-ml-3 sm:-ml-5 mb-3 inline-flex items-center gap-2 text-xl font-semibold text-text-primary"><OptionalSvgIcon name="description" className="h-6 w-6 text-accent" />Description</h2>
      {state.status === "loading" && <AISummaryLoader lines={4} />}
      {state.status === "ready" && <AISummaryText text={state.text} />}
      {state.status === "error" && <AIUnavailableNotice />}
    </section>
  );
}
