import { Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { EntryType, LedgerEntry } from "../types/ledger.ts";

interface LedgerFeedProps {
  entries: LedgerEntry[];
  onDeleteEntry: (id: string) => void;
  onSelectCustomer: (customerName: string) => void;
}

const TYPE_META: Record<
  EntryType,
  { label: string; amountPrefix: string; colorClass: string }
> = {
  credit: {
    label: "Credit",
    amountPrefix: "+",
    colorClass: "text-[#B91C1C]",
  },
  payment: {
    label: "Payment",
    amountPrefix: "-",
    colorClass: "text-[#0F6B46]",
  },
  cash: {
    label: "Cash Sale",
    amountPrefix: "",
    colorClass: "text-[#37413D]",
  },
};

const LANG_NAMES: Record<string, string> = {
  hi: "Hindi",
  mr: "Marathi",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  en: "English",
};

function formatEntryTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });

  if (isToday) return `Today, ${timeStr}`;
  return `${date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })}, ${timeStr}`;
}

export function LedgerFeed({
  entries,
  onDeleteEntry,
  onSelectCustomer,
}: LedgerFeedProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<EntryType | "all">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (typeFilter !== "all" && entry.type !== typeFilter) return false;
      if (!q) return true;
      return (
        entry.customerName.toLowerCase().includes(q) ||
        entry.itemsNote.toLowerCase().includes(q) ||
        entry.spokenTranscript.toLowerCase().includes(q)
      );
    });
  }, [entries, search, typeFilter]);

  return (
    <section
      aria-label="Recent Ledger Entries"
      className="bg-white border border-[#E4E6E1] rounded-2xl overflow-hidden"
    >
      <div className="p-4 sm:p-5 border-b border-[#E4E6E1] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#141816]">
            Khata Entries
          </h2>
          <div
            role="group"
            aria-label="Filter by entry type"
            className="flex items-center gap-1 p-1 bg-[#F2F4F0] rounded-lg"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "credit", label: "Credit" },
                { id: "payment", label: "Payment" },
                { id: "cash", label: "Cash" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab.id
                    ? "bg-white text-[#141816] shadow-xs"
                    : "text-[#5C635E] hover:text-[#141816]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#7D847F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, item, or spoken note..."
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-sm bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg text-[#141816] placeholder:text-[#7D847F] focus:outline-none focus:bg-white focus:border-[#0F6B46]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#5C635E]">
          {entries.length === 0
            ? "No ledger entries yet. Tap the mic to record your first sale."
            : "No matching entries found."}
        </div>
      ) : (
        <ul className="divide-y divide-[#E4E6E1]">
          {filtered.map((entry) => {
            const meta = TYPE_META[entry.type];
            return (
              <li
                key={entry.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-[#FAFBF9] transition-colors flex items-start justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectCustomer(entry.customerName)}
                      className="text-sm font-semibold text-[#141816] hover:text-[#0F6B46] hover:underline underline-offset-2 text-left"
                    >
                      {entry.customerName}
                    </button>
                    <span aria-hidden="true" className="text-[#A1A7A3] text-xs">
                      ·
                    </span>
                    <span className={`text-xs font-semibold ${meta.colorClass}`}>
                      {meta.label}
                    </span>
                    <span aria-hidden="true" className="text-[#A1A7A3] text-xs">
                      ·
                    </span>
                    <span className="text-xs text-[#5C635E]">
                      {LANG_NAMES[entry.language] || "English"}
                    </span>
                  </div>

                  {(entry.itemsNote || entry.spokenTranscript) && (
                    <p className="text-xs text-[#5C635E] truncate">
                      {entry.itemsNote
                        ? entry.itemsNote
                        : `"${entry.spokenTranscript}"`}
                    </p>
                  )}

                  <div className="flex items-center gap-2 text-[11px] text-[#7D847F]">
                    <span>{formatEntryTime(entry.createdAt)}</span>
                    {entry.durationMs && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Saved in {(entry.durationMs / 1000).toFixed(1)}s
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div
                    className={`font-mono text-base font-semibold tabular-nums ${meta.colorClass}`}
                  >
                    {meta.amountPrefix}₹{entry.amount.toLocaleString("en-IN")}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label={`Delete entry for ${entry.customerName}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg text-[#7D847F] hover:text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
