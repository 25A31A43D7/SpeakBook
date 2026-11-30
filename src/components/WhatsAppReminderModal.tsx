import { Check, Copy, ExternalLink, Loader2, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { LanguageCode } from "../types/ledger.ts";

interface WhatsAppReminderModalProps {
  isOpen: boolean;
  customerName: string;
  initialPhone: string;
  balanceOwed: number;
  initialLanguage: Exclude<LanguageCode, "auto">;
  initialMessage: string;
  isGenerating: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onRegenerate: (
    customerName: string,
    language: Exclude<LanguageCode, "auto">
  ) => Promise<void>;
  onSavePhone: (customerName: string, phone: string) => Promise<void>;
}

const LANGUAGES: { code: Exclude<LanguageCode, "auto">; label: string }[] = [
  { code: "hi", label: "Hindi / Hinglish" },
  { code: "mr", label: "Marathi" },
  { code: "bn", label: "Bengali" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "en", label: "English" },
];

export function WhatsAppReminderModal({
  isOpen,
  customerName,
  initialPhone,
  balanceOwed,
  initialLanguage,
  initialMessage,
  isGenerating,
  errorMessage,
  onClose,
  onRegenerate,
  onSavePhone,
}: WhatsAppReminderModalProps) {
  const [language, setLanguage] =
    useState<Exclude<LanguageCode, "auto">>(initialLanguage);
  const [message, setMessage] = useState(initialMessage);
  const [phone, setPhone] = useState(initialPhone);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLanguage(initialLanguage);
    setMessage(initialMessage);
    setPhone(initialPhone);
    setCopied(false);
  }, [initialLanguage, initialMessage, initialPhone, isOpen]);

  if (!isOpen) return null;

  const digits = phone.replace(/\D/g, "");
  const whatsappNumber =
    digits.length === 10 ? `91${digits}` : digits.length > 10 ? digits : "";
  const waHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleLanguageSwitch = async (
    nextLang: Exclude<LanguageCode, "auto">
  ) => {
    setLanguage(nextLang);
    await onRegenerate(customerName, nextLang);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`WhatsApp reminder for ${customerName}`}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E4E6E1] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#141816]">
              WhatsApp Reminder · {customerName}
            </h2>
            <p className="text-xs text-[#5C635E] font-mono tabular-nums">
              Pending balance: ₹{balanceOwed.toLocaleString("en-IN")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder modal"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E4E6E1] flex items-center justify-center text-[#5C635E] hover:text-[#141816]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-xs text-[#92400E]"
          >
            {errorMessage} You can still type and send a message manually below.
          </div>
        )}

        {/* Language Picker */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#5C635E]">
            Message Language
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                disabled={isGenerating}
                onClick={() => handleLanguageSwitch(lang.code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  language === lang.code
                    ? "bg-[#141816] text-white border-[#141816]"
                    : "bg-[#F7F8F6] text-[#5C635E] border-[#E4E6E1] hover:text-[#141816]"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Editable Phone */}
        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#5C635E]">
            Customer WhatsApp Number
          </span>
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => {
                if (phone.trim() !== initialPhone) {
                  void onSavePhone(customerName, phone.trim());
                }
              }}
              placeholder="e.g. 9876543210"
              className="flex-1 min-h-[42px] px-3 py-2 text-sm font-mono bg-[#F7F8F6] border border-[#E4E6E1] rounded-lg focus:outline-none focus:border-[#0F6B46]"
            />
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onRegenerate(customerName, language)}
              className="min-h-[42px] px-3 rounded-lg border border-[#E4E6E1] bg-white hover:bg-[#F7F8F6] text-xs font-medium text-[#141816] inline-flex items-center gap-1.5"
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Redraft</span>
            </button>
          </div>
        </label>

        {/* Draft Message */}
        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#5C635E]">
            Polite Reminder Message
          </span>
          <textarea
            rows={4}
            value={isGenerating ? "Drafting polite reminder..." : message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={isGenerating}
            placeholder="Write a polite payment reminder..."
            className="w-full p-3 text-sm bg-[#F7F8F6] border border-[#E4E6E1] rounded-xl text-[#141816] leading-relaxed focus:outline-none focus:bg-white focus:border-[#0F6B46]"
          />
        </label>

        {/* Actions */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={isGenerating || !message.trim()}
            className="min-h-[48px] px-4 rounded-xl border border-[#E4E6E1] bg-white hover:bg-[#F7F8F6] text-sm font-semibold text-[#141816] inline-flex items-center justify-center gap-2"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#0F6B46]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </>
            )}
          </button>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0F6B46] hover:bg-[#0D5C3D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <span>Send on WhatsApp</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}
