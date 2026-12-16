import { DesktopOnly, MobileOnly } from "@/components/ResponsiveOnly";
import { WatchlistSplitView } from "@/components/desktop/WatchlistSplitView";
import { MobileWatchlist } from "@/components/mobile/MobileWatchlist";

export default function WatchlistPage() {
  return (
    <>
      {/* Desktop — merged watchlist + individual stock page (split view) */}
      <DesktopOnly>
        <WatchlistDesktop />
      </DesktopOnly>

      {/* Mobile — unchanged */}
      <MobileOnly>
        <MobileWatchlist />
      </MobileOnly>
    </>
  );
}

function WatchlistDesktop() {
  // Full-bleed: no outer max-width/padding box. The split view fills the
  // remaining viewport height below the sticky header edge-to-edge.
  return <WatchlistSplitView />;
}
