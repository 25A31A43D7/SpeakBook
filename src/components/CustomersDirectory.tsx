import { Check, MessageSquare, Phone, PlusCircle } from "lucide-react";
import { useState } from "react";
import type { CustomerSummary } from "../types/ledger.ts";

interface CustomersDirectoryProps {
  customers: CustomerSummary[];
  highlightedCustomer?: string | null;
  onOpenReminder: (customerName: string) => void;
  onQuickRecordPayment: (customerName: string, suggestedAmount: number) => void;
  onSavePhone: (customerName: string, phone: string) => Promise<void>;
}

const LANG_LABEL: Record<string, string> = {
  hi: "Hindi / Hinglish",
  mr: "Marathi",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  en: "English",
};

export function CustomersDirectory({
  customers,
  highlightedCustomer,
  onOpenReminder,
  onQuickRecordPayment,
  onSavePhone,
}: CustomersDirectoryProps) {
  const [editingPhoneFor, setEditingPhoneFor] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);

  const startEditPhone = (customer: CustomerSummary) => {
    setEditingPhoneFor(customer.name);
    setPhoneInput(customer.phone || "");
  };

  const handleSavePhone = async (name: string) => {
    setSavingPhone(true);
    try {
      await onSavePhone(name, phoneInput.trim());
      setEditingPhoneFor(null);
    } finally {
      setSavingPhone(false);
    }
  };

  return (
    <section
      aria-label="Customers and Balances"
      className="bg-white border border-[#E4E6E1] rounded-2xl overflow-hidden"
    >
      <div className="p-4 sm:p-5 border-b border-[#E4E6E1] flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#141816]">
            Customers & Balances
          </h2>
          <p className="text-xs text-[#5C635E]">
            Sorted by pending credit balance
          </p>
        </div>
        <span className="text-xs font-medium text-[#5C635E] tabular-nums">
          {customers.length} customers
        </span>
      </div>

      {customers.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#5C635E]">
          No customers recorded yet. Speak a credit entry to add your first customer.
        </div>
      ) : (
        <ul className="divide-y divide-[#E4E6E1]">
          {customers.map((customer) => {
            const isHighlighted =
              highlightedCustomer &&
              highlightedCustomer.toLowerCase() === customer.name.toLowerCase();
            const isEditingPhone = editingPhoneFor === customer.name;

            return (
              <li
                key={customer.name}
                className={`p-4 sm:p-5 space-y-3 transition-colors ${
                  isHighlighted ? "bg-[#0F6B46]/5" : "hover:bg-[#FAFBF9]"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="text-base font-semibold text-[#141816]">
                      {customer.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C635E]">
                      <span>
                        {LANG_LABEL[customer.preferredLanguage] || "English"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {customer.entryCount} entries
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Total credit ₹
                        {customer.totalCredit.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-lg font-semibold tabular-nums ${
                        customer.balanceOwed > 0
                          ? "text-[#B91C1C]"
                          : "text-[#0F6B46]"
                      }`}
                    >
                      {customer.balanceOwed > 0
                        ? `₹${customer.balanceOwed.toLocaleString("en-IN")}`
                        : "₹0"}
                    </div>
                    <div className="text-[11px] font-medium text-[#5C635E]">
                      {customer.balanceOwed > 0 ? "Pending due" : "Settled"}
                    </div>
                  </div>
                </div>

                {/* Phone editing or display */}
                {isEditingPhone ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="10-digit WhatsApp number"
                      className="flex-1 min-h-[40px] px-3 py-1.5 text-sm font-mono bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:border-[#0F6B46]"
                    />
                    <button
                      type="button"
                      disabled={savingPhone}
                      onClick={() => handleSavePhone(customer.name)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#141816] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPhoneFor(null)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#E4E6E1] text-xs font-medium text-[#5C635E]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => startEditPhone(customer)}
                      className="min-h-[36px] text-xs text-[#5C635E] hover:text-[#141816] inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">
                        {customer.phone || "Add WhatsApp number"}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      {customer.balanceOwed > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onQuickRecordPayment(
                                customer.name,
                                customer.balanceOwed
                              )
                            }
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E4E6E1] bg-white hover:bg-[#F2F4F0] text-xs font-semibold text-[#141816] inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <PlusCircle className="w-3.5 h-3.5 text-[#0F6B46]" />
                            <span>Record Payment</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenReminder(customer.name)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#0F6B46] hover:bg-[#0D5C3D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>WhatsApp Reminder</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
