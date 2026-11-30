export type EntryType = "credit" | "payment" | "cash";

export type LanguageCode =
  | "auto"
  | "hi"
  | "mr"
  | "bn"
  | "ta"
  | "te"
  | "en";

export interface LedgerEntry {
  id: string;
  customerName: string;
  amount: number;
  type: EntryType;
  itemsNote: string;
  spokenTranscript: string;
  language: Exclude<LanguageCode, "auto">;
  createdAt: string;
  durationMs?: number;
}

export interface CustomerProfile {
  name: string;
  phone: string;
  preferredLanguage: Exclude<LanguageCode, "auto">;
}

export interface CustomerSummary {
  name: string;
  phone: string;
  preferredLanguage: Exclude<LanguageCode, "auto">;
  balanceOwed: number;
  totalCredit: number;
  totalPaid: number;
  entryCount: number;
  lastActivityAt: string;
  averageCreditAmount: number;
}

export interface TodaySummary {
  dateLabel: string;
  creditGivenToday: number;
  paymentsReceivedToday: number;
  cashSalesToday: number;
  entriesCountToday: number;
  totalPendingCredit: number;
  customersWithBalanceCount: number;
}

export interface DraftWarnings {
  isLargeAmount: boolean;
  largeAmountReason?: string;
  isPossibleDuplicate: boolean;
  duplicateReason?: string;
}

export interface PendingDraft {
  customerName: string;
  amount: number;
  type: EntryType;
  itemsNote: string;
  spokenTranscript: string;
  language: Exclude<LanguageCode, "auto">;
  readbackText: string;
  warnings: DraftWarnings;
  startedAt: number;
}

export type VoiceIntent =
  | "new_entry"
  | "confirm_draft"
  | "correct_draft"
  | "cancel_draft"
  | "query_customer"
  | "query_summary"
  | "whatsapp_reminder"
  | "unclear";

export interface VoiceInterpretResponse {
  intent: VoiceIntent;
  transcript: string;
  language: Exclude<LanguageCode, "auto">;
  draft?: PendingDraft;
  savedEntry?: LedgerEntry;
  answerText?: string;
  queriedCustomer?: CustomerSummary | null;
  whatsappDraft?: {
    customerName: string;
    phone: string;
    balanceOwed: number;
    message: string;
    language: Exclude<LanguageCode, "auto">;
  };
  readbackText: string;
}

export interface LedgerStateResponse {
  shopName: string;
  entries: LedgerEntry[];
  customers: CustomerSummary[];
  todaySummary: TodaySummary;
}
