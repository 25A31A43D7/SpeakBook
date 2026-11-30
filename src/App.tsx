import { CheckCircle2, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CustomersDirectory } from "./components/CustomersDirectory.tsx";
import { LedgerFeed } from "./components/LedgerFeed.tsx";
import { ManualEntryModal } from "./components/ManualEntryModal.tsx";
import { MobileBottomBar } from "./components/MobileBottomBar.tsx";
import { SummaryStrip } from "./components/SummaryStrip.tsx";
import { TodaySummaryView } from "./components/TodaySummaryView.tsx";
import { TopBar, type ActiveTab } from "./components/TopBar.tsx";
import {
  VoiceCounter,
  type VoiceAnswerState,
} from "./components/VoiceCounter.tsx";
import { WhatsAppReminderModal } from "./components/WhatsAppReminderModal.tsx";
import type {
  EntryType,
  LanguageCode,
  LedgerStateResponse,
  PendingDraft,
  VoiceInterpretResponse,
} from "./types/ledger.ts";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = res.indexOf(",");
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

async function parseJsonSafely<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(
      raw && raw.length < 180
        ? raw
        : `Server returned an unexpected response (HTTP ${res.status}).`
    );
  }
}

export default function App() {
  const [ledger, setLedger] = useState<LedgerStateResponse | null>(null);
  const [isLoadingLedger, setIsLoadingLedger] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("counter");
  const [preferredLanguage, setPreferredLanguage] =
    useState<LanguageCode>("auto");
  const [audioReadbackEnabled, setAudioReadbackEnabled] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(
    Array(10).fill(0.25)
  );

  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null);
  const [voiceAnswer, setVoiceAnswer] = useState<VoiceAnswerState | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [highlightedCustomer, setHighlightedCustomer] = useState<string | null>(
    null
  );

  // Manual Entry Modal State
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualDefaults, setManualDefaults] = useState<{
    customer?: string;
    amount?: number;
    type?: EntryType;
  }>({});

  // WhatsApp Reminder Modal State
  const [reminderModal, setReminderModal] = useState<{
    isOpen: boolean;
    customerName: string;
    phone: string;
    balanceOwed: number;
    language: Exclude<LanguageCode, "auto">;
    message: string;
    isGenerating: boolean;
    errorMessage?: string | null;
  }>({
    isOpen: false,
    customerName: "",
    phone: "",
    balanceOwed: 0,
    language: "hi",
    message: "",
    isGenerating: false,
    errorMessage: null,
  });

  // Refs for recording & audio playback
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const fetchLedger = useCallback(async () => {
    try {
      const res = await fetch("/api/ledger");
      const data = await parseJsonSafely<
        LedgerStateResponse & { error?: string }
      >(res);
      if (!res.ok) throw new Error(data.error || "Failed to load ledger.");
      setLedger(data);
    } catch (err) {
      setLastError(
        err instanceof Error ? err.message : "Could not load shop ledger."
      );
    } finally {
      setIsLoadingLedger(false);
    }
  }, []);

  useEffect(() => {
    void fetchLedger();
  }, [fetchLedger]);

  const stopSpeaking = useCallback(() => {
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      playbackAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (text: string, language: Exclude<LanguageCode, "auto">) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setIsSpeaking(false);
        return;
      }
      const localeMap: Record<Exclude<LanguageCode, "auto">, string> = {
        hi: "hi-IN",
        mr: "mr-IN",
        bn: "bn-IN",
        ta: "ta-IN",
        te: "te-IN",
        en: "en-IN",
      };
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = localeMap[language] || "en-IN";
      utterance.rate = 0.98;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const speakReadback = useCallback(
    async (text: string, language: Exclude<LanguageCode, "auto">) => {
      if (!audioReadbackEnabled || !text.trim()) return;
      stopSpeaking();
      try {
        setIsSpeaking(true);
        const res = await fetch("/api/voice/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language }),
        });
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok || !data.audioBase64) {
          speakWithBrowserFallback(text, language);
          return;
        }
        const audio = new Audio(
          `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
        );
        playbackAudioRef.current = audio;
        audio.onended = () => {
          setIsSpeaking(false);
          playbackAudioRef.current = null;
        };
        audio.onerror = () => {
          playbackAudioRef.current = null;
          speakWithBrowserFallback(text, language);
        };
        await audio.play();
      } catch {
        speakWithBrowserFallback(text, language);
      }
    },
    [audioReadbackEnabled, speakWithBrowserFallback, stopSpeaking]
  );

  const handleInterpretResponse = useCallback(
    (
      data: VoiceInterpretResponse & { ledger?: LedgerStateResponse }
    ) => {
      if (data.ledger) {
        setLedger(data.ledger);
      }

      if (data.intent === "new_entry" || data.intent === "correct_draft") {
        if (data.draft) {
          setPendingDraft(data.draft);
          setVoiceAnswer(null);
          void speakReadback(data.draft.readbackText, data.draft.language);
        }
        return;
      }

      if (data.intent === "confirm_draft") {
        setPendingDraft(null);
        setVoiceAnswer(null);
        if (data.savedEntry) {
          showToast(
            `Saved ${data.savedEntry.customerName} · ₹${data.savedEntry.amount.toLocaleString("en-IN")}`
          );
        }
        void speakReadback(data.readbackText, data.language);
        return;
      }

      if (data.intent === "cancel_draft") {
        setPendingDraft(null);
        showToast("Draft discarded");
        void speakReadback(data.readbackText, data.language);
        return;
      }

      if (
        data.intent === "query_customer" ||
        data.intent === "query_summary" ||
        data.intent === "unclear"
      ) {
        setVoiceAnswer({
          transcript: data.transcript,
          answerText: data.answerText || data.readbackText,
          language: data.language,
          queriedCustomer: data.queriedCustomer,
        });
        void speakReadback(
          data.readbackText || data.answerText || "",
          data.language
        );
        return;
      }

      if (data.intent === "whatsapp_reminder" && data.whatsappDraft) {
        setReminderModal({
          isOpen: true,
          customerName: data.whatsappDraft.customerName,
          phone: data.whatsappDraft.phone,
          balanceOwed: data.whatsappDraft.balanceOwed,
          language: data.whatsappDraft.language,
          message: data.whatsappDraft.message,
          isGenerating: false,
        });
        void speakReadback(data.readbackText, data.language);
      }
    },
    [showToast, speakReadback]
  );

  const sendVoicePayload = useCallback(
    async (payload: {
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
      startedAt?: number;
    }) => {
      setIsProcessing(true);
      setLastError(null);
      stopSpeaking();
      try {
        const res = await fetch("/api/voice/interpret", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            preferredLanguage,
            pendingDraft,
          }),
        });
        const data = await parseJsonSafely<
          VoiceInterpretResponse & {
            ledger?: LedgerStateResponse;
            error?: string;
          }
        >(res);
        if (!res.ok) {
          throw new Error(data.error || "Could not process voice command.");
        }
        handleInterpretResponse(data);
      } catch (err) {
        setLastError(
          err instanceof Error ? err.message : "Voice processing failed."
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [handleInterpretResponse, pendingDraft, preferredLanguage, stopSpeaking]
  );

  const cleanupRecordingResources = useCallback(() => {
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setAudioLevels(Array(10).fill(0.25));
    setRecordingSeconds(0);
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        if (recorder.state === "recording") {
          recorder.requestData();
        }
      } catch {
        // requestData not supported in all browsers
      }
      recorder.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    setLastError(null);
    stopSpeaking();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setLastError(
        "Microphone recording is unavailable in this browser. Use the text box or sample phrases below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
            ? "audio/ogg;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/mp4")
              ? "audio/mp4"
              : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();

      // Live audio level meter
      try {
        const ctx = new AudioContext();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const updateLevels = () => {
          analyser.getByteFrequencyData(bins);
          const next = Array.from({ length: 10 }, (_, idx) => {
            const val = bins[idx % bins.length] || 0;
            return Math.max(0.2, val / 200);
          });
          setAudioLevels(next);
          levelRafRef.current = requestAnimationFrame(updateLevels);
        };
        updateLevels();
      } catch {
        // Level meter optional
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const cleanMime = (recorder.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        const startedAt = recordingStartedAtRef.current;
        cleanupRecordingResources();

        if (blob.size < 100) {
          setLastError("No audio captured. Tap Speak, speak clearly, then tap Stop.");
          return;
        }
        const audioBase64 = await blobToBase64(blob);
        await sendVoicePayload({
          audioBase64,
          mimeType: cleanMime,
          startedAt,
        });
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupRecordingResources();
      setIsRecording(false);
      setLastError(
        "Microphone access denied. Allow mic permission or use the command box below."
      );
    }
  }, [cleanupRecordingResources, sendVoicePayload, stopSpeaking]);

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
      stopSpeaking();
    };
  }, [cleanupRecordingResources, stopSpeaking]);

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  const handleConfirmDraft = async () => {
    if (!pendingDraft) return;
    setIsProcessing(true);
    setLastError(null);
    stopSpeaking();
    try {
      const durationMs =
        pendingDraft.startedAt > 0
          ? Math.max(800, Date.now() - pendingDraft.startedAt)
          : undefined;
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: pendingDraft.customerName,
          amount: pendingDraft.amount,
          type: pendingDraft.type,
          itemsNote: pendingDraft.itemsNote,
          spokenTranscript: pendingDraft.spokenTranscript,
          language: pendingDraft.language,
          durationMs,
        }),
      });
      const data = await parseJsonSafely<{
        ledger: LedgerStateResponse;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || "Failed to save entry.");
      setLedger(data.ledger);
      showToast(
        `Saved ${pendingDraft.customerName} · ₹${pendingDraft.amount.toLocaleString("en-IN")}`
      );
      setPendingDraft(null);
    } catch (err) {
      setLastError(err instanceof Error ? err.message : "Could not save entry.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      const res = await fetch(`/api/entries/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await parseJsonSafely<{
        ledger: LedgerStateResponse;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || "Failed to delete entry.");
      setLedger(data.ledger);
      showToast("Entry removed");
    } catch (err) {
      setLastError(
        err instanceof Error ? err.message : "Could not delete entry."
      );
    }
  };

  const handleSaveManualEntry = async (entry: {
    customerName: string;
    amount: number;
    type: EntryType;
    itemsNote: string;
    language: Exclude<LanguageCode, "auto">;
  }) => {
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });
    const data = await parseJsonSafely<{
      ledger: LedgerStateResponse;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(data.error || "Failed to save entry.");
    setLedger(data.ledger);
    showToast(
      `Saved ${entry.customerName} · ₹${entry.amount.toLocaleString("en-IN")}`
    );
  };

  const handleSavePhone = async (customerName: string, phone: string) => {
    const res = await fetch(
      `/api/customers/${encodeURIComponent(customerName)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      }
    );
    const data = await parseJsonSafely<{
      ledger: LedgerStateResponse;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(data.error || "Failed to save phone number.");
    setLedger(data.ledger);
    setReminderModal((prev) =>
      prev.isOpen && prev.customerName === customerName
        ? { ...prev, phone }
        : prev
    );
    showToast(`Updated phone for ${customerName}`);
  };

  const handleOpenReminder = async (
    customerName: string,
    overrideLanguage?: Exclude<LanguageCode, "auto">
  ) => {
    const customer = ledger?.customers.find(
      (c) => c.name.toLowerCase() === customerName.toLowerCase()
    );
    const targetLang =
      overrideLanguage ||
      (preferredLanguage !== "auto"
        ? preferredLanguage
        : customer?.preferredLanguage || "hi");

    setReminderModal({
      isOpen: true,
      customerName: customer?.name || customerName,
      phone: customer?.phone || "",
      balanceOwed: customer?.balanceOwed || 0,
      language: targetLang,
      message: "",
      isGenerating: true,
      errorMessage: null,
    });

    try {
      const res = await fetch("/api/reminders/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customer?.name || customerName,
          language: targetLang,
        }),
      });
      const data = await parseJsonSafely<{
        customerName: string;
        phone?: string;
        balanceOwed: number;
        language: Exclude<LanguageCode, "auto">;
        message: string;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(data.error || "Failed to draft reminder.");
      setReminderModal({
        isOpen: true,
        customerName: data.customerName,
        phone: data.phone || "",
        balanceOwed: data.balanceOwed,
        language: data.language,
        message: data.message,
        isGenerating: false,
        errorMessage: null,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not generate reminder.";
      const fallbackText = `Namaste ${customer?.name || customerName} ji, a gentle reminder from ${ledger?.shopName || "our shop"} regarding your pending balance of ₹${(customer?.balanceOwed || 0).toLocaleString("en-IN")}. Thank you!`;
      setReminderModal((prev) => ({
        ...prev,
        isGenerating: false,
        message: prev.message || fallbackText,
        errorMessage: msg,
      }));
    }
  };

  const handleUpdateShopName = async (shopName: string) => {
    const res = await fetch("/api/shop", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shopName }),
    });
    const data = await parseJsonSafely<{
      ledger: LedgerStateResponse;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(data.error || "Could not update shop name.");
    setLedger(data.ledger);
    showToast("Shop name updated");
  };

  const handleResetDemo = async () => {
    const res = await fetch("/api/ledger/reset", { method: "POST" });
    const data = await parseJsonSafely<{
      ledger: LedgerStateResponse;
      error?: string;
    }>(res);
    if (!res.ok) throw new Error(data.error || "Could not reset ledger.");
    setLedger(data.ledger);
    setPendingDraft(null);
    setVoiceAnswer(null);
    showToast("Demo ledger restored");
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#141816] pb-20 md:pb-10">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenManualEntry={() => {
          setManualDefaults({});
          setManualModalOpen(true);
        }}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-4 z-50 bg-[#141816] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
          <span>{toastMessage}</span>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7">
        {/* Shop Identity Header */}
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#141816]">
              {ledger?.shopName || "SpeakBook Counter"}
            </h1>
            <p className="text-sm text-[#5C635E]">
              Speak an entry in your language · Confirm before saving
            </p>
          </div>
          {ledger && (
            <div className="text-xs font-medium text-[#5C635E]">
              {ledger.todaySummary.dateLabel}
            </div>
          )}
        </div>

        {isLoadingLedger && !ledger ? (
          <div className="py-20 flex items-center justify-center gap-2 text-sm text-[#5C635E]">
            <Loader2 className="w-5 h-5 animate-spin text-[#0F6B46]" />
            <span>Loading shop ledger...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Voice Counter (always visible on desktop; primary on Counter tab on mobile) */}
            <div
              className={`lg:col-span-5 lg:sticky lg:top-20 ${
                activeTab === "counter" ? "block" : "hidden lg:block"
              }`}
            >
              <VoiceCounter
                preferredLanguage={preferredLanguage}
                onLanguageChange={setPreferredLanguage}
                audioReadbackEnabled={audioReadbackEnabled}
                onToggleAudioReadback={() => {
                  if (audioReadbackEnabled) stopSpeaking();
                  setAudioReadbackEnabled((prev) => !prev);
                }}
                isRecording={isRecording}
                isProcessing={isProcessing}
                isSpeaking={isSpeaking}
                recordingSeconds={recordingSeconds}
                audioLevels={audioLevels}
                onToggleRecording={handleToggleRecording}
                onStopSpeaking={stopSpeaking}
                onSubmitTextCommand={(text) =>
                  void sendVoicePayload({
                    transcript: text,
                    startedAt: Date.now(),
                  })
                }
                pendingDraft={pendingDraft}
                onConfirmDraft={() => void handleConfirmDraft()}
                onUpdateDraft={(updated) => setPendingDraft(updated)}
                onDiscardDraft={() => {
                  stopSpeaking();
                  setPendingDraft(null);
                }}
                onReplayReadback={(text, lang) =>
                  void speakReadback(text, lang)
                }
                voiceAnswer={voiceAnswer}
                onDismissAnswer={() => setVoiceAnswer(null)}
                onOpenReminder={(name) => void handleOpenReminder(name)}
                lastError={lastError}
                onClearError={() => setLastError(null)}
              />
            </div>

            {/* Right Column: Live Ledger, Customers, and Summary */}
            <div className="lg:col-span-7 space-y-5">
              {ledger && (
                <SummaryStrip
                  summary={ledger.todaySummary}
                  onSelectCustomers={() => setActiveTab("customers")}
                />
              )}

              {ledger && activeTab === "counter" && (
                <LedgerFeed
                  entries={ledger.entries}
                  onDeleteEntry={(id) => void handleDeleteEntry(id)}
                  onSelectCustomer={(name) => {
                    setHighlightedCustomer(name);
                    setActiveTab("customers");
                  }}
                />
              )}

              {ledger && activeTab === "customers" && (
                <CustomersDirectory
                  customers={ledger.customers}
                  highlightedCustomer={highlightedCustomer}
                  onOpenReminder={(name) => void handleOpenReminder(name)}
                  onQuickRecordPayment={(name, suggestedAmount) => {
                    setManualDefaults({
                      customer: name,
                      amount: suggestedAmount,
                      type: "payment",
                    });
                    setManualModalOpen(true);
                  }}
                  onSavePhone={handleSavePhone}
                />
              )}

              {ledger && activeTab === "summary" && (
                <TodaySummaryView
                  shopName={ledger.shopName}
                  summary={ledger.todaySummary}
                  customers={ledger.customers}
                  onUpdateShopName={handleUpdateShopName}
                  onResetDemo={handleResetDemo}
                  onOpenReminder={(name) => void handleOpenReminder(name)}
                />
              )}
            </div>
          </div>
        )}
      </main>

      <MobileBottomBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isRecording={isRecording}
        onSpeakTap={() => {
          setActiveTab("counter");
          handleToggleRecording();
        }}
      />

      <ManualEntryModal
        isOpen={manualModalOpen}
        initialCustomer={manualDefaults.customer}
        initialAmount={manualDefaults.amount}
        initialType={manualDefaults.type}
        preferredLanguage={preferredLanguage}
        onClose={() => setManualModalOpen(false)}
        onSave={handleSaveManualEntry}
      />

      <WhatsAppReminderModal
        isOpen={reminderModal.isOpen}
        customerName={reminderModal.customerName}
        initialPhone={reminderModal.phone}
        balanceOwed={reminderModal.balanceOwed}
        initialLanguage={reminderModal.language}
        initialMessage={reminderModal.message}
        isGenerating={reminderModal.isGenerating}
        errorMessage={reminderModal.errorMessage}
        onClose={() =>
          setReminderModal((prev) => ({ ...prev, isOpen: false }))
        }
        onRegenerate={async (name, lang) => {
          await handleOpenReminder(name, lang);
        }}
        onSavePhone={handleSavePhone}
      />
    </div>
  );
}
