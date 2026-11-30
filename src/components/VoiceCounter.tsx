import {
  AlertTriangle,
  Check,
  Edit3,
  Loader2,
  MessageSquare,
  Mic,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  CustomerSummary,
  EntryType,
  LanguageCode,
  PendingDraft,
} from "../types/ledger.ts";

export interface VoiceAnswerState {
  transcript: string;
  answerText: string;
  language: Exclude<LanguageCode, "auto">;
  queriedCustomer?: CustomerSummary | null;
}

interface VoiceCounterProps {
  preferredLanguage: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  audioReadbackEnabled: boolean;
  onToggleAudioReadback: () => void;
  isRecording: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  recordingSeconds: number;
  audioLevels: number[];
  onToggleRecording: () => void;
  onStopSpeaking: () => void;
  onSubmitTextCommand: (text: string) => void;
  pendingDraft: PendingDraft | null;
  onConfirmDraft: () => void;
  onUpdateDraft: (updated: PendingDraft) => void;
  onDiscardDraft: () => void;
  onReplayReadback: (text: string, lang: Exclude<LanguageCode, "auto">) => void;
  voiceAnswer: VoiceAnswerState | null;
  onDismissAnswer: () => void;
  onOpenReminder: (customerName: string) => void;
  lastError: string | null;
  onClearError: () => void;
}

const LANGUAGE_OPTIONS: { code: LanguageCode; label: string }[] = [
  { code: "auto", label: "Auto" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
  { code: "bn", label: "বাংলা" },
  { code: "ta", label: "தமிழ்" },
  { code: "te", label: "తెలుగు" },
  { code: "en", label: "English" },
];

const SAMPLE_COUNTER_PHRASES: {
  label: string;
  langTag: string;
  phrase: string;
}[] = [
  {
    label: "Hinglish Credit",
    langTag: "HI",
    phrase: "Ramesh ne do sau pachaas ka saman liya, baaki baad mein dega",
  },
  {
    label: "Marathi Credit",
    langTag: "MR",
    phrase: "Ramesh ne donshe pannas cha saman ghetla",
  },
  {
    label: "Bengali Credit",
    langTag: "BN",
    phrase: "Ramesh dui sho pochash takar jinish dhare nilo",
  },
  {
    label: "Tamil Credit",
    langTag: "TA",
    phrase: "Ramesh-ku 250 rupaa kadan",
  },
  {
    label: "Telugu Credit",
    langTag: "TE",
    phrase: "Ramesh ki 250 rupayalu appu",
  },
  {
    label: "Balance Check",
    langTag: "EN",
    phrase: "How much does Ramesh owe?",
  },
  {
    label: "Today's Summary",
    langTag: "EN",
    phrase: "Today's summary",
  },
  {
    label: "High Amount Alert",
    langTag: "HI",
    phrase: "Ramesh ne pachis sau ka saman udhar liya",
  },
];

const TYPE_DISPLAY: Record<
  EntryType,
  { label: string; colorClass: string; prefix: string }
> = {
  credit: {
    label: "Credit / Udhar",
    colorClass: "text-[#B91C1C]",
    prefix: "↗",
  },
  payment: {
    label: "Payment / Jama",
    colorClass: "text-[#0F6B46]",
    prefix: "↙",
  },
  cash: {
    label: "Cash Sale",
    colorClass: "text-[#37413D]",
    prefix: "•",
  },
};

export function VoiceCounter({
  preferredLanguage,
  onLanguageChange,
  audioReadbackEnabled,
  onToggleAudioReadback,
  isRecording,
  isProcessing,
  isSpeaking,
  recordingSeconds,
  audioLevels,
  onToggleRecording,
  onStopSpeaking,
  onSubmitTextCommand,
  pendingDraft,
  onConfirmDraft,
  onUpdateDraft,
  onDiscardDraft,
  onReplayReadback,
  voiceAnswer,
  onDismissAnswer,
  onOpenReminder,
  lastError,
  onClearError,
}: VoiceCounterProps) {
  const [commandText, setCommandText] = useState("");
  const [isEditingDraft, setIsEditingDraft] = useState(false);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editType, setEditType] = useState<EntryType>("credit");
  const [editNote, setEditNote] = useState("");
  const [showSamplePhrases, setShowSamplePhrases] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingDraft) {
      setIsEditingDraft(false);
      setEditName(pendingDraft.customerName);
      setEditAmount(String(pendingDraft.amount));
      setEditType(pendingDraft.type);
      setEditNote(pendingDraft.itemsNote);
    }
  }, [pendingDraft]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandText.trim();
    if (!trimmed || isProcessing) return;
    onSubmitTextCommand(trimmed);
    setCommandText("");
  };

  const handleSaveManualEdits = () => {
    if (!pendingDraft) return;
    const parsedAmount = Math.max(1, Math.round(Number(editAmount) || 0));
    onUpdateDraft({
      ...pendingDraft,
      customerName: editName.trim() || pendingDraft.customerName,
      amount: parsedAmount,
      type: editType,
      itemsNote: editNote.trim(),
    });
    setIsEditingDraft(false);
  };

  return (
    <section
      aria-label="Voice Counter"
      className="bg-white border border-[#E4E6E1] rounded-2xl p-4 sm:p-6 space-y-5"
    >
      {/* Workspace Language & Audio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Shop language"
          className="flex items-center gap-1 p-1 bg-[#F2F4F0] rounded-lg overflow-x-auto max-w-full"
        >
          {LANGUAGE_OPTIONS.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => onLanguageChange(lang.code)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] ${
                preferredLanguage === lang.code
                  ? "bg-white text-[#141816] shadow-xs"
                  : "text-[#5C635E] hover:text-[#141816]"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleAudioReadback}
          aria-pressed={audioReadbackEnabled}
          className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46] ${
            audioReadbackEnabled
              ? "border-[#0F6B46]/30 bg-[#0F6B46]/5 text-[#0F6B46]"
              : "border-[#E4E6E1] bg-white text-[#5C635E]"
          }`}
        >
          {audioReadbackEnabled ? (
            <Volume2 className="w-3.5 h-3.5" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          )}
          <span>{audioReadbackEnabled ? "Readback On" : "Muted"}</span>
        </button>
      </div>

      {/* Dominant Mic Focal Anchor */}
      <div className="rounded-xl bg-[#F7F8F6] border border-[#E4E6E1] p-5 sm:p-6 flex flex-col items-center text-center">
        <button
          type="button"
          onClick={onToggleRecording}
          disabled={isProcessing}
          aria-label={
            isRecording
              ? "Stop recording"
              : pendingDraft
                ? "Speak yes to confirm or state correction"
                : "Tap to speak ledger entry"
          }
          className={`relative w-24 h-24 rounded-full flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0F6B46]/30 disabled:opacity-60 ${
            isRecording
              ? "bg-[#B91C1C] text-white shadow-lg shadow-[#B91C1C]/25"
              : "bg-[#0F6B46] text-white shadow-md shadow-[#0F6B46]/20 hover:bg-[#0D5C3D]"
          }`}
        >
          {isRecording && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-2 border-[#B91C1C] animate-ping opacity-40"
            />
          )}
          {isProcessing ? (
            <Loader2 className="w-9 h-9 animate-spin" />
          ) : isRecording ? (
            <Square className="w-8 h-8 fill-current" />
          ) : (
            <Mic className="w-9 h-9" />
          )}
        </button>

        {/* Live Waveform Bars during Recording */}
        {isRecording ? (
          <div className="mt-4 flex items-center justify-center gap-1 h-7">
            {audioLevels.map((lvl, idx) => (
              <span
                key={idx}
                style={{
                  transform: `scaleY(${Math.max(0.2, Math.min(1, lvl))})`,
                }}
                className="w-1 h-6 bg-[#B91C1C] rounded-full transition-transform duration-75 origin-center"
              />
            ))}
            <span className="ml-2 font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
              0:{String(recordingSeconds).padStart(2, "0")}
            </span>
          </div>
        ) : (
          <div className="mt-4 space-y-1">
            <p className="text-base font-semibold text-[#141816]">
              {isProcessing
                ? "Understanding speech..."
                : pendingDraft
                  ? 'Tap mic & say "Yes" to save, or "No, 300" to fix'
                  : "Tap once and speak in your language"}
            </p>
            <p className="text-xs text-[#5C635E]">
              {isSpeaking ? (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="text-[#0F6B46] font-medium underline underline-offset-2"
                >
                  Reading back aloud · Stop audio
                </button>
              ) : (
                "Credit, payment, cash sale, balance check, or WhatsApp reminder"
              )}
            </p>
          </div>
        )}

        {/* Quick Voice-Command Text Input (Hands-free / No-Mic fallback) */}
        <form
          onSubmit={handleFormSubmit}
          className="mt-5 w-full flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={commandText}
            onChange={(e) => setCommandText(e.target.value)}
            placeholder={
              pendingDraft
                ? 'Type "yes", "no, 300", or "payment hai"...'
                : 'Or type a phrase: "Ramesh ne 250 ka saman liya"...'
            }
            className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#E4E6E1] rounded-lg text-[#141816] placeholder:text-[#7D847F] focus:outline-none focus:border-[#0F6B46]"
          />
          <button
            type="submit"
            disabled={!commandText.trim() || isProcessing}
            aria-label="Run voice command"
            className="min-h-[44px] min-w-[44px] px-3.5 rounded-lg bg-[#141816] text-white hover:bg-[#272D2A] disabled:opacity-40 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46]"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-3 w-full flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowSamplePhrases((prev) => !prev)}
            className="text-xs font-medium text-[#0F6B46] hover:underline underline-offset-2 py-1"
          >
            {showSamplePhrases
              ? "Hide counter phrase examples"
              : "Try counter phrases in 6 languages"}
          </button>
          <span className="text-[11px] text-[#5C635E]">
            Confirm-before-save active
          </span>
        </div>

        {showSamplePhrases && (
          <div className="mt-3 w-full pt-3 border-t border-[#E4E6E1] grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
            {SAMPLE_COUNTER_PHRASES.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={isProcessing}
                onClick={() => onSubmitTextCommand(item.phrase)}
                className="p-2.5 rounded-lg bg-white border border-[#E4E6E1] hover:border-[#0F6B46] text-left transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46]"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#5C635E]">
                  <span>{item.label}</span>
                  <span>{item.langTag}</span>
                </div>
                <div className="mt-0.5 text-xs text-[#141816] line-clamp-2">
                  "{item.phrase}"
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error Notice */}
      {lastError && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-[#991B1B]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lastError}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Dismiss error"
            className="text-[#991B1B] hover:text-[#7F1D1D] p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Entry Readback & Confirmation Card */}
      {pendingDraft && (
        <div
          aria-live="polite"
          className="rounded-xl bg-[#FAFBF9] border border-[#0F6B46]/35 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#0F6B46]">
                Confirm Spoken Entry
              </div>
              <p className="text-base font-semibold text-[#141816]">
                "{pendingDraft.readbackText}"
              </p>
              <p className="text-xs text-[#5C635E] italic">
                Heard: "{pendingDraft.spokenTranscript}"
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onReplayReadback(
                  pendingDraft.readbackText,
                  pendingDraft.language
                )
              }
              aria-label="Replay readback aloud"
              className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E4E6E1] bg-white hover:bg-[#F2F4F0] flex items-center justify-center text-[#141816] shrink-0"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          {/* Risk Safeguards: Large Amount & Duplicate Warnings */}
          {(pendingDraft.warnings.isLargeAmount ||
            pendingDraft.warnings.isPossibleDuplicate) && (
            <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-3 space-y-1.5">
              {pendingDraft.warnings.isLargeAmount && (
                <div className="flex items-start gap-2 text-xs font-medium text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <span>{pendingDraft.warnings.largeAmountReason}</span>
                </div>
              )}
              {pendingDraft.warnings.isPossibleDuplicate && (
                <div className="flex items-start gap-2 text-xs font-medium text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <span>{pendingDraft.warnings.duplicateReason}</span>
                </div>
              )}
            </div>
          )}

          {/* Extracted Fields or Inline Edit Mode */}
          {isEditingDraft ? (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#5C635E]">
                    Customer
                  </span>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-[#E4E6E1] rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#5C635E]">
                    Amount (₹)
                  </span>
                  <input
                    type="number"
                    min="1"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white border border-[#E4E6E1] rounded-lg"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["credit", "payment", "cash"] as EntryType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEditType(t)}
                    className={`min-h-[40px] px-2 text-xs font-semibold rounded-lg border transition-colors ${
                      editType === t
                        ? "bg-[#141816] text-white border-[#141816]"
                        : "bg-white text-[#5C635E] border-[#E4E6E1]"
                    }`}
                  >
                    {TYPE_DISPLAY[t].label}
                  </button>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#5C635E]">
                  Items / Note (optional)
                </span>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-[#E4E6E1] rounded-lg"
                />
              </label>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveManualEdits}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141816] text-white text-xs font-semibold"
                >
                  Apply Changes
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingDraft(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-[#E4E6E1] bg-white text-xs font-medium text-[#5C635E]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 py-2 border-y border-[#E4E6E1]">
              <div>
                <div className="text-base font-bold text-[#141816]">
                  {pendingDraft.customerName}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs">
                  <span
                    className={`font-semibold ${TYPE_DISPLAY[pendingDraft.type].colorClass}`}
                  >
                    {TYPE_DISPLAY[pendingDraft.type].prefix}{" "}
                    {TYPE_DISPLAY[pendingDraft.type].label}
                  </span>
                  {pendingDraft.itemsNote && (
                    <>
                      <span aria-hidden="true" className="text-[#A1A7A3]">
                        ·
                      </span>
                      <span className="text-[#5C635E] truncate max-w-[180px]">
                        {pendingDraft.itemsNote}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="font-mono text-2xl font-semibold text-[#141816] tabular-nums">
                ₹{pendingDraft.amount.toLocaleString("en-IN")}
              </div>
            </div>
          )}

          {/* Thumb-Friendly Confirm / Edit / Discard Row */}
          {!isEditingDraft && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onConfirmDraft}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F6B46] text-white text-sm font-semibold hover:bg-[#0D5C3D] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B46]"
              >
                <Check className="w-4 h-4" />
                <span>Confirm & Save</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditingDraft(true)}
                aria-label="Edit draft details"
                className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#E4E6E1] bg-white text-[#141816] text-sm font-medium hover:bg-[#F2F4F0] inline-flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={onDiscardDraft}
                aria-label="Discard draft"
                className="min-h-[48px] min-w-[48px] rounded-xl border border-[#E4E6E1] bg-white text-[#5C635E] hover:text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Voice Query Answer Card (e.g. "How much does Ramesh owe?" / "Today's summary") */}
      {voiceAnswer && !pendingDraft && (
        <div
          aria-live="polite"
          className="rounded-xl bg-[#FAFBF9] border border-[#E4E6E1] p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs text-[#5C635E]">
                Asked: "{voiceAnswer.transcript}"
              </div>
              <p className="text-sm font-medium text-[#141816] leading-relaxed">
                {voiceAnswer.answerText}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onReplayReadback(
                    voiceAnswer.answerText,
                    voiceAnswer.language
                  )
                }
                aria-label="Speak answer aloud"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#E4E6E1] bg-white flex items-center justify-center text-[#141816]"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onDismissAnswer}
                aria-label="Close answer"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#E4E6E1] bg-white flex items-center justify-center text-[#5C635E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {voiceAnswer.queriedCustomer && (
            <div className="pt-3 border-t border-[#E4E6E1] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#5C635E]">
                  {voiceAnswer.queriedCustomer.name} balance
                </div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums ${
                    voiceAnswer.queriedCustomer.balanceOwed > 0
                      ? "text-[#B91C1C]"
                      : "text-[#0F6B46]"
                  }`}
                >
                  {voiceAnswer.queriedCustomer.balanceOwed > 0
                    ? `Owes ₹${voiceAnswer.queriedCustomer.balanceOwed.toLocaleString("en-IN")}`
                    : "Settled"}
                </div>
              </div>
              {voiceAnswer.queriedCustomer.balanceOwed > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenReminder(voiceAnswer.queriedCustomer!.name)
                  }
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0F6B46] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#0D5C3D]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp Reminder</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
