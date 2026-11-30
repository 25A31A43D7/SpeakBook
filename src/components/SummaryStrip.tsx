import type { TodaySummary } from "../types/ledger.ts";

interface SummaryStripProps {
  summary: TodaySummary;
  onSelectCustomers: () => void;
}

export function SummaryStrip({
  summary,
  onSelectCustomers,
}: SummaryStripProps) {
  return (
    <div className="grid grid-cols-3 bg-white border border-[#E4E6E1] rounded-xl divide-x divide-[#E4E6E1] overflow-hidden">
      <button
        type="button"
        onClick={onSelectCustomers}
        className="p-4 text-left hover:bg-[#FAFBF9] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F6B46]"
      >
        <div className="text-xs font-medium text-[#5C635E] truncate">
          Total Pending
        </div>
        <div className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#B91C1C] tabular-nums">
          ₹{summary.totalPendingCredit.toLocaleString("en-IN")}
        </div>
        <div className="mt-0.5 text-[11px] text-[#5C635E] truncate">
          {summary.customersWithBalanceCount} customers owe
        </div>
      </button>

      <div className="p-4">
        <div className="text-xs font-medium text-[#5C635E] truncate">
          Collected Today
        </div>
        <div className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#0F6B46] tabular-nums">
          ₹{summary.paymentsReceivedToday.toLocaleString("en-IN")}
        </div>
        <div className="mt-0.5 text-[11px] text-[#5C635E] truncate">
          Cash ₹{summary.cashSalesToday.toLocaleString("en-IN")}
        </div>
      </div>

      <div className="p-4">
        <div className="text-xs font-medium text-[#5C635E] truncate">
          Credit Today
        </div>
        <div className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#141816] tabular-nums">
          ₹{summary.creditGivenToday.toLocaleString("en-IN")}
        </div>
        <div className="mt-0.5 text-[11px] text-[#5C635E] truncate">
          {summary.entriesCountToday} entries today
        </div>
      </div>
    </div>
  );
}
