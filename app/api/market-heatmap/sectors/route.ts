import { NextResponse } from "next/server";

import { getQuote } from "@/lib/finnhub";
import { MARKET_HEATMAP_GROUPS } from "@/lib/marketHeatmap";

// Reads one fund per group instead of every company in it, which would be
// more requests than Finnhub's free plan allows in a minute.
export async function GET() {
  const settled = await Promise.allSettled(
    MARKET_HEATMAP_GROUPS.map(async (group) => {
      const quote = await getQuote(group.sectorFund.symbol);
      return [group.id, quote.c ? quote.dp ?? null : null] as const;
    }),
  );
  const changes = Object.fromEntries(settled.flatMap((result) => result.status === "fulfilled" ? [result.value] : []));
  return NextResponse.json({ changes }, { headers: { "Cache-Control": "no-store" } });
}
