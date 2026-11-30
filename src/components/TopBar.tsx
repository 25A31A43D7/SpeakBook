import { Plus } from "lucide-react";

export type ActiveTab = "counter" | "customers" | "summary";

interface TopBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenManualEntry: () => void;
}

export function TopBar({
  activeTab,
  onTabChange,
  onOpenManualEntry,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-[#F7F8F6]/90 backdrop-blur-md border-b border-[#E4E6E1]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onTabChange("counter")}
          className="font-display text-xl font-bold tracking-tight text-[#141816] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] rounded-md px-1"
        >
          SpeakBook
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => onTabChange("counter")}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] ${
              activeTab === "counter"
                ? "text-[#141816] border-[#0F6B46]"
                : "text-[#5C635E] border-transparent hover:text-[#141816]"
            }`}
          >
            Counter
          </button>
          <button
            type="button"
            onClick={() => onTabChange("customers")}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] ${
              activeTab === "customers"
                ? "text-[#141816] border-[#0F6B46]"
                : "text-[#5C635E] border-transparent hover:text-[#141816]"
            }`}
          >
            Customers
          </button>
          <button
            type="button"
            onClick={() => onTabChange("summary")}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] ${
              activeTab === "summary"
                ? "text-[#141816] border-[#0F6B46]"
                : "text-[#5C635E] border-transparent hover:text-[#141816]"
            }`}
          >
            Summary
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenManualEntry}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#141816] text-white text-xs font-semibold hover:bg-[#272D2A] active:scale-[0.98] transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Manual Entry</span>
          </button>
        </div>
      </div>
    </header>
  );
}
