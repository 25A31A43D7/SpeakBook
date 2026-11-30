import { Check, MessageSquare, RotateCcw, Store } from "lucide-react";
import { useState } from "react";
import type { CustomerSummary, TodaySummary } from "../types/ledger.ts";

interface TodaySummaryViewProps {
  shopName: string;
  summary: TodaySummary;
  customers: CustomerSummary[];
  onUpdateShopName: (name: string) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onOpenReminder: (customerName: string) => void;
}

export function TodaySummaryView({
  shopName,
  summary,
  customers,
  onUpdateShopName,
  onResetDemo,
  onOpenReminder,
}: TodaySummaryViewProps) {
  const [editingShop, setEditingShop] = useState(false);
  const [shopInput, setShopInput] = useState(shopName);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const pendingCustomers = customers.filter((c) => c.balanceOwed > 0);
  const totalTodayTurnover =
    summary.creditGivenToday +
    summary.paymentsReceivedToday +
    summary.cashSalesToday;

  const handleSaveShop = async () => {
    if (!shopInput.trim()) return;
    await onUpdateShopName(shopInput.trim());
    setEditingShop(false);
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-[#E4E6E1] rounded-2xl p-5 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141816]">
              Today's Hisab ({summary.dateLabel})
            </h2>
            <p className="text-xs text-[#5C635E]">
              Live cash, credit, and collection breakdown
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-[#5C635E]">Today's Activity</div>
            <div className="font-mono text-lg font-semibold text-[#141816] tabular-nums">
              ₹{totalTodayTurnover.toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#F7F8F6] border border-[#E4E6E1]">
            <div className="text-xs text-[#5C635E]">Credit Given Today</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#B91C1C] tabular-nums">
              ₹{summary.creditGivenToday.toLocaleString("en-IN")}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F8F6] border border-[#E4E6E1]">
            <div className="text-xs text-[#5C635E]">Payments Collected</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#0F6B46] tabular-nums">
              ₹{summary.paymentsReceivedToday.toLocaleString("en-IN")}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F8F6] border border-[#E4E6E1]">
            <div className="text-xs text-[#5C635E]">Cash Sales Today</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#141816] tabular-nums">
              ₹{summary.cashSalesToday.toLocaleString("en-IN")}
            </div>
          </div>
        </div>

        {pendingCustomers.length > 0 && (
          <div className="pt-2 space-y-3">
            <h3 className="text-sm font-semibold text-[#141816]">
              Top Pending Collections
            </h3>
            <ul className="divide-y divide-[#E4E6E1] border border-[#E4E6E1] rounded-xl overflow-hidden">
              {pendingCustomers.slice(0, 5).map((customer) => (
                <li
                  key={customer.name}
                  className="px-4 py-3 flex items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#141816] truncate">
                      {customer.name}
                    </div>
                    <div className="text-xs text-[#5C635E] font-mono tabular-nums">
                      Owes ₹{customer.balanceOwed.toLocaleString("en-IN")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReminder(customer.name)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E4E6E1] hover:border-[#0F6B46] text-xs font-semibold text-[#0F6B46] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Remind</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Shop Identity & Reset Controls */}
      <section className="bg-white border border-[#E4E6E1] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Store className="w-4 h-4 text-[#5C635E] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs text-[#5C635E]">
                Shop Name (used in WhatsApp reminders)
              </div>
              {!editingShop && (
                <div className="text-sm font-semibold text-[#141816] truncate">
                  {shopName}
                </div>
              )}
            </div>
          </div>

          {!editingShop && (
            <button
              type="button"
              onClick={() => {
                setShopInput(shopName);
                setEditingShop(true);
              }}
              className="min-h-[36px] px-3 rounded-lg border border-[#E4E6E1] text-xs font-medium text-[#141816] hover:bg-[#F7F8F6] shrink-0"
            >
              Change
            </button>
          )}
        </div>

        {editingShop && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={shopInput}
              onChange={(e) => setShopInput(e.target.value)}
              className="flex-1 min-h-[40px] px-3 py-1.5 text-sm bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:border-[#0F6B46]"
            />
            <button
              type="button"
              onClick={handleSaveShop}
              className="min-h-[40px] px-3.5 rounded-lg bg-[#0F6B46] text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingShop(false)}
              className="min-h-[40px] px-3 rounded-lg border border-[#E4E6E1] text-xs font-medium text-[#5C635E]"
            >
              Cancel
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-[#E4E6E1] flex items-center justify-between gap-3">
          <div className="text-xs text-[#5C635E]">
            Restore sample kirana entries
          </div>
          {confirmingReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onResetDemo();
                  setConfirmingReset(false);
                }}
                className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="min-h-[36px] px-3 rounded-lg border border-[#E4E6E1] text-xs text-[#5C635E]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="min-h-[36px] px-3 rounded-lg border border-[#E4E6E1] text-xs font-medium text-[#5C635E] hover:text-[#141816] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Ledger</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
