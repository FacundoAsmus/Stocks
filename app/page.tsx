import { NeonHome } from "@/components/desktop/NeonHome";
import { MobileMarket } from "@/components/mobile/MobileMarket";

export default function HomePage() {
  return (
    <>
      {/* Desktop */}
      <div className="hidden lg:block">
        <NeonHome />
      </div>

      {/* Mobile */}
      <div className="lg:hidden">
        <MobileMarket />
      </div>
    </>
  );
}
