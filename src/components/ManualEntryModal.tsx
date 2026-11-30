import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { EntryType, LanguageCode } from "../types/ledger.ts";

interface ManualEntryModalProps {
  isOpen: boolean;
  initialCustomer?: string;
  initialAmount?: number;
  initialType?: EntryType;
  preferredLanguage: LanguageCode;
  onClose: () => void;
  onSave: (entry: {
    customerName: string;
    amount: number;
    type: EntryType;
    itemsNote: string;
    language: Exclude<LanguageCode, "auto">;
  }) => Promise<void>;
}

export function ManualEntryModal({
  isOpen,
  initialCustomer = "",
  initialAmount,
  initialType = "credit",
  preferredLanguage,
  onClose,
  onSave,
}: ManualEntryModalProps) {
  const [customerName, setCustomerName] = useState(initialCustomer);
  const [amount, setAmount] = useState(
    initialAmount ? String(initialAmount) : ""
  );
  const [type, setType] = useState<EntryType>(initialType);
  const [itemsNote, setItemsNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCustomerName(initialCustomer);
      setAmount(initialAmount ? String(initialAmount) : "");
      setType(initialType);
      setItemsNote("");
    }
  }, [isOpen, initialCustomer, initialAmount, initialType]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(amount));
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    setSaving(true);
    try {
      await onSave({
        customerName:
          customerName.trim() ||
          (type === "cash" ? "Walk-in Customer" : "Customer"),
        amount: numeric,
        type,
        itemsNote: itemsNote.trim(),
        language: preferredLanguage === "auto" ? "en" : preferredLanguage,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Manual Ledger Entry"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E4E6E1] p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#141816]">
            Manual Entry
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E4E6E1] flex items-center justify-center text-[#5C635E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "credit", label: "Credit / Udhar" },
              { id: "payment", label: "Payment / Jama" },
              { id: "cash", label: "Cash Sale" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={`min-h-[42px] px-2 rounded-lg border text-xs font-semibold transition-colors ${
                type === opt.id
                  ? "bg-[#141816] text-white border-[#141816]"
                  : "bg-[#F7F8F6] text-[#5C635E] border-[#E4E6E1]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#5C635E]">
            Customer Name
          </span>
          <input
            type="text"
            required={type !== "cash"}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={
              type === "cash" ? "Walk-in Customer (optional)" : "e.g. Ramesh"
            }
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#0F6B46]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#5C635E]">
            Amount (₹)
          </span>
          <input
            type="number"
            required
            min="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="250"
            className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#0F6B46]"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#5C635E]">
            Items / Note (optional)
          </span>
          <input
            type="text"
            value={itemsNote}
            onChange={(e) => setItemsNote(e.target.value)}
            placeholder="e.g. Rice 5kg, Tea"
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#0F6B46]"
          />
        </label>

        <button
          type="submit"
          disabled={saving || !amount}
          className="w-full min-h-[48px] rounded-xl bg-[#0F6B46] hover:bg-[#0D5C3D] text-white text-sm font-semibold disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Entry"}
        </button>
      </form>
    </div>
  );
}
