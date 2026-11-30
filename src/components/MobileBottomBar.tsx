import { BarChart3, BookOpen, Mic, Square, Users } from "lucide-react";
import type { ActiveTab } from "./TopBar.tsx";

interface MobileBottomBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  isRecording: boolean;
  onSpeakTap: () => void;
}

export function MobileBottomBar({
  activeTab,
  onTabChange,
  isRecording,
  onSpeakTap,
}: MobileBottomBarProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E4E6E1] px-2 grid grid-cols-4 items-center"
    >
      <button
        type="button"
        onClick={() => onTabChange("counter")}
        className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
          activeTab === "counter" ? "text-[#0F6B46]" : "text-[#5C635E]"
        }`}
      >
        <BookOpen className="w-5 h-5" />
        <span>Counter</span>
      </button>

      <button
        type="button"
        onClick={() => onTabChange("customers")}
        className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
          activeTab === "customers" ? "text-[#0F6B46]" : "text-[#5C635E]"
        }`}
      >
        <Users className="w-5 h-5" />
        <span>Customers</span>
      </button>

      <button
        type="button"
        onClick={() => onTabChange("summary")}
        className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
          activeTab === "summary" ? "text-[#0F6B46]" : "text-[#5C635E]"
        }`}
      >
        <BarChart3 className="w-5 h-5" />
        <span>Summary</span>
      </button>

      <button
        type="button"
        onClick={onSpeakTap}
        className={`min-h-[44px] mx-1 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold text-white transition-colors ${
          isRecording ? "bg-[#B91C1C]" : "bg-[#0F6B46]"
        }`}
      >
        {isRecording ? (
          <>
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <Mic className="w-4 h-4" />
            <span>Speak</span>
          </>
        )}
      </button>
    </nav>
  );
}
