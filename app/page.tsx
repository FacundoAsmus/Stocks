import { DesktopOnly, MobileOnly } from "@/components/ResponsiveOnly";
import { NeonHome } from "@/components/desktop/NeonHome";
import { MobileMarket } from "@/components/mobile/MobileMarket";

export default function HomePage() {
  return (
    <>
      {/* Desktop */}
      <DesktopOnly>
        <NeonHome />
      </DesktopOnly>

      {/* Mobile */}
      <MobileOnly>
        <MobileMarket />
      </MobileOnly>
    </>
  );
}
