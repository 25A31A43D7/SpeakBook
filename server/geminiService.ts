import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  CustomerSummary,
  EntryType,
  LanguageCode,
  LedgerEntry,
  PendingDraft,
  TodaySummary,
  VoiceIntent,
} from "../src/types/ledger.ts";

let cachedClient: GoogleGenAI | null = null;
let cachedBetaClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "Gemini API key is not set (GEMINI_API_KEY). Add it to your environment to use voice AI and smart reminders."
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedClient;
}

function getBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "Gemini API key is not set (GEMINI_API_KEY). Add it to your environment to use voice readback."
    );
  }
  if (!cachedBetaClient) {
    cachedBetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedBetaClient;
}

const LANGUAGE_LABELS: Record<Exclude<LanguageCode, "auto">, string> = {
  hi: "Hindi / Hinglish",
  mr: "Marathi",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  en: "English",
};

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("ECONNRESET") ||
    msg.includes("fetch failed")
  );
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientError(err)) {
        const delayMs = 450 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export interface InterpretedVoiceResult {
  transcript: string;
  intent: VoiceIntent;
  language: Exclude<LanguageCode, "auto">;
  customerName?: string;
  amount?: number;
  entryType?: EntryType;
  itemsNote?: string;
  readbackText: string;
  answerText?: string;
  reminderTargetName?: string;
}

function buildVoiceSystemInstruction(params: {
  preferredLanguage: LanguageCode;
  pendingDraft: PendingDraft | null;
  customers: CustomerSummary[];
  todaySummary: TodaySummary;
}): string {
  const knownCustomersContext = params.customers
    .map(
      (c) =>
        `${c.name} (owes ₹${c.balanceOwed}, totalCredit ₹${c.totalCredit}, totalPaid ₹${c.totalPaid}, entries ${c.entryCount})`
    )
    .join("; ");

  const pendingContext = params.pendingDraft
    ? JSON.stringify({
        customerName: params.pendingDraft.customerName,
        amount: params.pendingDraft.amount,
        type: params.pendingDraft.type,
        itemsNote: params.pendingDraft.itemsNote,
        language: params.pendingDraft.language,
      })
    : "NONE";

  return `You are SpeakBook, a fast, accurate voice bookkeeping assistant for small Indian shopkeepers (kirana stores, tailors, tea stalls, chemists, vegetable sellers).
You understand Hindi, Hinglish, Marathi, Bengali, Tamil, Telugu, Tanglish, and English seamlessly, including noisy market speech.

Current Shop Ledger State:
- Known customers: ${knownCustomersContext || "None yet"}
- Today's summary (${params.todaySummary.dateLabel}): Credit given today ₹${params.todaySummary.creditGivenToday}, Payments received today ₹${params.todaySummary.paymentsReceivedToday}, Cash sales today ₹${params.todaySummary.cashSalesToday}, Total entries today ${params.todaySummary.entriesCountToday}, Total pending credit across all customers ₹${params.todaySummary.totalPendingCredit}.
- Pending Draft awaiting confirmation: ${pendingContext}
- Preferred UI language hint: ${params.preferredLanguage}

Tasks:
1. If audio is provided, transcribe the shopkeeper's spoken words accurately into "transcript". If the audio is silent, noise-only, or unintelligible, set "transcript" to "" and "intent" to "unclear" (never hallucinate a customer or amount). If text was provided, copy it to "transcript".
2. Classify the utterance into one of these intents:
   - "confirm_draft": ONLY when Pending Draft is NOT NONE and the shopkeeper confirms ("yes", "haan", "ji", "sahi hai", "theek hai", "ok", "save", "ho", "barobar", "hya", "aam", "aama", "avunu", "correct").
   - "correct_draft": ONLY when Pending Draft is NOT NONE and the shopkeeper corrects any detail ("no, 300", "nahi 300", "payment tha", "cash hai", "naam Suresh hai", "change amount to 450"). Return the UPDATED customerName, amount, entryType, and itemsNote by preserving unchanged fields from Pending Draft and updating corrected fields.
   - "cancel_draft": ONLY when Pending Draft is NOT NONE and the shopkeeper cancels ("cancel", "no", "nahi", "mat save karo", "discard", "chhodo").
   - "query_customer": Asking how much a customer owes or their balance ("How much does Ramesh owe?", "Ramesh ka kitna baaki hai?", "Ramesh cha hisab"). Set customerName and write a clear, spoken-friendly answerText in the same language.
   - "query_summary": Asking for today's summary / total sales / collections ("today's summary", "aaj ka hisab", "aaj kitna hua"). Set answerText summarizing today's real numbers in the same language.
   - "whatsapp_reminder": Asking to draft/send a polite WhatsApp reminder for a customer ("WhatsApp reminder for Ramesh", "Ramesh ko reminder bhejo"). Set reminderTargetName / customerName.
   - "new_entry": Recording a new credit ("udhar"/"baaki"/"kadan"/"appu"/"dhare"/"credit"), payment ("jama"/"paid"/"diye"/"kodutha"/"payment"), or cash sale ("cash"/"nagad"/"rokda").
     * Match customerName to an existing known customer if close in spelling/phonetics (e.g. "Ramesh ji" -> "Ramesh"). For anonymous cash sales with no customer named, use "Walk-in Customer".
     * Convert spoken number words accurately into integers (e.g. "do sau pachaas" -> 250, "donshe pannas" -> 250, "dui sho pochash" -> 250, "pachis sau" -> 2500, "dedh sau" -> 150, "sawa do sau" -> 225).
     * Extract brief itemsNote if items were mentioned, otherwise empty string.
   - "unclear": If silent or cannot be mapped to a shop action.

CRITICAL READBACK RULE:
Always generate "readbackText" in the SAME language as the shopkeeper spoke:
- For "new_entry" or "correct_draft": Read back customer, amount, and type clearly, asking for confirmation. Examples:
  - en: "Ramesh, 250 rupees on credit. Is that right?"
  - hi: "Ramesh, 250 rupaye udhar. Kya yeh sahi hai?"
  - mr: "Ramesh, 250 rupaye udhari. He barobar ahe ka?"
  - bn: "Ramesh, 250 taka baki. Eta ki thik achhe?"
  - ta: "Ramesh, 250 roopai kadan. Idhu sariya?"
  - te: "Ramesh, 250 rupayalu appu. Idi sariyena?"
- For "confirm_draft": Short confirmation ("Saved!", "Save ho gaya.", etc.)
- For "query_customer" / "query_summary": Set readbackText equal to answerText.`;
}

const VOICE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description:
        "Exact verbatim transcription of the spoken audio or input command. Empty string if silent/noise.",
    },
    intent: {
      type: Type.STRING,
      enum: [
        "new_entry",
        "confirm_draft",
        "correct_draft",
        "cancel_draft",
        "query_customer",
        "query_summary",
        "whatsapp_reminder",
        "unclear",
      ],
    },
    language: {
      type: Type.STRING,
      enum: ["hi", "mr", "bn", "ta", "te", "en"],
      description: "Detected spoken language code.",
    },
    customerName: {
      type: Type.STRING,
      description: "Customer name for entry or query.",
    },
    amount: {
      type: Type.NUMBER,
      description: "Numeric rupee amount.",
    },
    entryType: {
      type: Type.STRING,
      enum: ["credit", "payment", "cash"],
      description: "Transaction type.",
    },
    itemsNote: {
      type: Type.STRING,
      description: "Optional short description of goods or payment method.",
    },
    readbackText: {
      type: Type.STRING,
      description:
        "Short natural spoken readback in the exact same language to confirm or answer.",
    },
    answerText: {
      type: Type.STRING,
      description: "Detailed spoken/display answer for queries.",
    },
    reminderTargetName: {
      type: Type.STRING,
      description: "Customer name when requesting a WhatsApp reminder.",
    },
  },
  required: ["transcript", "intent", "language", "readbackText"],
};

async function runStructuredVoiceModel(
  contents: unknown,
  systemInstruction: string
): Promise<InterpretedVoiceResult> {
  const ai = getAiClient();

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: contents as string,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: VOICE_RESPONSE_SCHEMA,
        },
      })
    );
    const raw = (response.text ?? "{}").trim();
    return JSON.parse(raw) as InterpretedVoiceResult;
  } catch (err) {
    if (!isTransientError(err)) {
      throw err;
    }
    // Fallback to gemini-3.1-flash-lite if gemini-4-hydrogen is temporarily overloaded
    const fallbackResponse = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: contents as string,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: VOICE_RESPONSE_SCHEMA,
        },
      })
    );
    const raw = (fallbackResponse.text ?? "{}").trim();
    return JSON.parse(raw) as InterpretedVoiceResult;
  }
}

export async function interpretShopkeeperInput(params: {
  audioBase64?: string;
  mimeType?: string;
  transcript?: string;
  preferredLanguage: LanguageCode;
  pendingDraft: PendingDraft | null;
  customers: CustomerSummary[];
  todaySummary: TodaySummary;
}): Promise<InterpretedVoiceResult> {
  const systemInstruction = buildVoiceSystemInstruction(params);

  if (params.audioBase64 && params.mimeType) {
    const langHint =
      params.preferredLanguage !== "auto"
        ? `Expected language hint: ${LANGUAGE_LABELS[params.preferredLanguage]} (or mixed with English).`
        : "Language may be Hindi, Hinglish, Marathi, Bengali, Tamil, Telugu, English, or mixed.";

    const contents = {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.audioBase64,
          },
        },
        {
          text: `Listen to this shopkeeper voice recording, transcribe it verbatim into "transcript", and extract the ledger intent and fields. ${langHint}`,
        },
      ],
    };

    return runStructuredVoiceModel(contents, systemInstruction);
  }

  const cleanText = (params.transcript ?? "").trim();
  return runStructuredVoiceModel(
    `Shopkeeper utterance: "${cleanText}"`,
    systemInstruction
  );
}

export async function generateWhatsAppReminderMessage(params: {
  customerName: string;
  balanceOwed: number;
  shopName: string;
  language: Exclude<LanguageCode, "auto">;
  recentEntries: LedgerEntry[];
}): Promise<string> {
  const ai = getAiClient();
  const langLabel = LANGUAGE_LABELS[params.language] || "Hindi / Hinglish";
  const recentText = params.recentEntries
    .slice(0, 3)
    .map(
      (e) =>
        `${e.type === "credit" ? "Credit" : "Payment"} ₹${e.amount}${e.itemsNote ? ` (${e.itemsNote})` : ""}`
    )
    .join(", ");

  const prompt = `Write a short, warm, polite WhatsApp payment reminder message from a neighborhood Indian shopkeeper to a regular customer.
Shop name: ${params.shopName}
Customer name: ${params.customerName}
Pending balance owed: ₹${params.balanceOwed.toLocaleString("en-IN")}
Recent context: ${recentText || "Regular store credit"}
Target language: ${langLabel}

Guidelines:
- Respectful, neighborly Indian tone (e.g. "Namaste Ramesh ji" in Hindi/Hinglish, respectful greetings in Marathi/Bengali/Tamil/Telugu/English).
- Clearly mention the pending amount ₹${params.balanceOwed.toLocaleString("en-IN")} and shop name.
- Keep it concise (2-4 short lines, ready to send on WhatsApp).
- No awkward pressure or harsh language.
- Output ONLY the message text ready to copy/send.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (response.text ?? "").trim();
}

export async function synthesizeReadbackAudio(
  text: string,
  _language: Exclude<LanguageCode, "auto">
): Promise<string> {
  const ai = getBetaClient();

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text,
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
      },
    })
  );

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error("No audio generated by TTS.");
  }
  return base64Audio;
}
