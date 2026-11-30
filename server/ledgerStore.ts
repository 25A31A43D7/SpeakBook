import fs from "fs";
import os from "os";
import path from "path";
import type {
  CustomerProfile,
  CustomerSummary,
  DraftWarnings,
  EntryType,
  LanguageCode,
  LedgerEntry,
  LedgerStateResponse,
  TodaySummary,
} from "../src/types/ledger.ts";

interface LedgerDatabase {
  shopName: string;
  customers: Record<string, CustomerProfile>;
  entries: LedgerEntry[];
}

function resolveDataDir(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "speakbook-data");
  }
  return path.resolve(process.cwd(), "data");
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, "ledger.json");

function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
}

function daysAgoIso(daysAgo: number, hourOffset = 10): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hourOffset, 15, 0, 0);
  return date.toISOString();
}

function createInitialDatabase(): LedgerDatabase {
  return {
    shopName: "Annapurna Kirana & General Store",
    customers: {
      ramesh: {
        name: "Ramesh",
        phone: "9876543210",
        preferredLanguage: "hi",
      },
      suresh: {
        name: "Suresh",
        phone: "9820112233",
        preferredLanguage: "mr",
      },
      lakshmi: {
        name: "Lakshmi",
        phone: "9444123456",
        preferredLanguage: "ta",
      },
      ananya: {
        name: "Ananya",
        phone: "9830044556",
        preferredLanguage: "bn",
      },
      venkatesh: {
        name: "Venkatesh",
        phone: "9848099887",
        preferredLanguage: "te",
      },
    },
    entries: [
      {
        id: "ent-101",
        customerName: "Ramesh",
        amount: 420,
        type: "credit",
        itemsNote: "Atta 5kg, Dal, Mustard oil",
        spokenTranscript: "Ramesh ne char sau bees ka saman udhar liya",
        language: "hi",
        createdAt: daysAgoIso(2, 11),
        durationMs: 2400,
      },
      {
        id: "ent-102",
        customerName: "Ramesh",
        amount: 200,
        type: "payment",
        itemsNote: "Cash part payment",
        spokenTranscript: "Ramesh ne do sau rupaye jama kiye",
        language: "hi",
        createdAt: daysAgoIso(1, 18),
        durationMs: 1900,
      },
      {
        id: "ent-103",
        customerName: "Suresh",
        amount: 680,
        type: "credit",
        itemsNote: "Rice 10kg, Sugar, Tea",
        spokenTranscript: "Suresh ne sahashe aynshi rupayanche saman udhari ghetle",
        language: "mr",
        createdAt: daysAgoIso(1, 14),
        durationMs: 2600,
      },
      {
        id: "ent-104",
        customerName: "Lakshmi",
        amount: 340,
        type: "credit",
        itemsNote: "Idli rice, Urad dal, Coffee",
        spokenTranscript: "Lakshmi-ku 340 roopai kadan",
        language: "ta",
        createdAt: hoursAgoIso(4),
        durationMs: 2100,
      },
      {
        id: "ent-105",
        customerName: "Ananya",
        amount: 190,
        type: "payment",
        itemsNote: "UPI received",
        spokenTranscript: "Ananya ek sho nobboi taka dilo",
        language: "bn",
        createdAt: hoursAgoIso(3),
        durationMs: 1800,
      },
      {
        id: "ent-106",
        customerName: "Ananya",
        amount: 510,
        type: "credit",
        itemsNote: "Cooking oil, Spices, Milk",
        spokenTranscript: "Ananya panch sho dosh takar jinish dhare nilo",
        language: "bn",
        createdAt: daysAgoIso(3, 16),
        durationMs: 2300,
      },
      {
        id: "ent-107",
        customerName: "Venkatesh",
        amount: 150,
        type: "cash",
        itemsNote: "Biscuits, Cold drink, Soap",
        spokenTranscript: "Venkatesh 150 rupayalu cash sale",
        language: "te",
        createdAt: hoursAgoIso(1.5),
        durationMs: 1700,
      },
    ],
  };
}

function ensureDatabase(): LedgerDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  return JSON.parse(raw) as LedgerDatabase;
}

function saveDatabase(db: LedgerDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tempPath, DB_PATH);
}

function normalizeCustomerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function isSameLocalDay(isoA: string, dateB: Date): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function buildCustomersSummary(db: LedgerDatabase): CustomerSummary[] {
  const map = new Map<
    string,
    {
      name: string;
      phone: string;
      preferredLanguage: Exclude<LanguageCode, "auto">;
      totalCredit: number;
      totalPaid: number;
      entryCount: number;
      creditCount: number;
      lastActivityAt: string;
    }
  >();

  for (const profile of Object.values(db.customers)) {
    const key = normalizeCustomerKey(profile.name);
    map.set(key, {
      name: profile.name,
      phone: profile.phone,
      preferredLanguage: profile.preferredLanguage,
      totalCredit: 0,
      totalPaid: 0,
      entryCount: 0,
      creditCount: 0,
      lastActivityAt: "",
    });
  }

  for (const entry of db.entries) {
    if (entry.type === "cash" && normalizeCustomerKey(entry.customerName) === "walk-in customer") {
      continue;
    }
    const key = normalizeCustomerKey(entry.customerName);
    let rec = map.get(key);
    if (!rec) {
      const profile = db.customers[key];
      rec = {
        name: profile?.name ?? entry.customerName.trim(),
        phone: profile?.phone ?? "",
        preferredLanguage: profile?.preferredLanguage ?? entry.language,
        totalCredit: 0,
        totalPaid: 0,
        entryCount: 0,
        creditCount: 0,
        lastActivityAt: entry.createdAt,
      };
      map.set(key, rec);
    }

    rec.entryCount += 1;
    if (entry.type === "credit") {
      rec.totalCredit += entry.amount;
      rec.creditCount += 1;
    } else if (entry.type === "payment") {
      rec.totalPaid += entry.amount;
    }

    if (!rec.lastActivityAt || entry.createdAt > rec.lastActivityAt) {
      rec.lastActivityAt = entry.createdAt;
    }
  }

  const list: CustomerSummary[] = [];
  for (const rec of map.values()) {
    if (rec.entryCount === 0 && !db.customers[normalizeCustomerKey(rec.name)]) {
      continue;
    }
    list.push({
      name: rec.name,
      phone: rec.phone,
      preferredLanguage: rec.preferredLanguage,
      balanceOwed: Math.max(0, rec.totalCredit - rec.totalPaid),
      totalCredit: rec.totalCredit,
      totalPaid: rec.totalPaid,
      entryCount: rec.entryCount,
      lastActivityAt: rec.lastActivityAt || new Date().toISOString(),
      averageCreditAmount:
        rec.creditCount > 0 ? Math.round(rec.totalCredit / rec.creditCount) : 0,
    });
  }

  return list.sort((a, b) => {
    if (b.balanceOwed !== a.balanceOwed) {
      return b.balanceOwed - a.balanceOwed;
    }
    return b.lastActivityAt.localeCompare(a.lastActivityAt);
  });
}

export function buildTodaySummary(
  db: LedgerDatabase,
  customers: CustomerSummary[]
): TodaySummary {
  const now = new Date();
  let creditGivenToday = 0;
  let paymentsReceivedToday = 0;
  let cashSalesToday = 0;
  let entriesCountToday = 0;

  for (const entry of db.entries) {
    if (isSameLocalDay(entry.createdAt, now)) {
      entriesCountToday += 1;
      if (entry.type === "credit") creditGivenToday += entry.amount;
      if (entry.type === "payment") paymentsReceivedToday += entry.amount;
      if (entry.type === "cash") cashSalesToday += entry.amount;
    }
  }

  const totalPendingCredit = customers.reduce((sum, c) => sum + c.balanceOwed, 0);
  const customersWithBalanceCount = customers.filter((c) => c.balanceOwed > 0).length;

  return {
    dateLabel: now.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }),
    creditGivenToday,
    paymentsReceivedToday,
    cashSalesToday,
    entriesCountToday,
    totalPendingCredit,
    customersWithBalanceCount,
  };
}

export function getLedgerState(): LedgerStateResponse {
  const db = ensureDatabase();
  const sortedEntries = [...db.entries].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const customers = buildCustomersSummary(db);
  const todaySummary = buildTodaySummary(db, customers);
  return {
    shopName: db.shopName,
    entries: sortedEntries,
    customers,
    todaySummary,
  };
}

export function computeDraftWarnings(
  customerName: string,
  amount: number,
  type: EntryType
): DraftWarnings {
  const db = ensureDatabase();
  const customers = buildCustomersSummary(db);
  const key = normalizeCustomerKey(customerName);
  const customer = customers.find((c) => normalizeCustomerKey(c.name) === key);

  let isLargeAmount = false;
  let largeAmountReason: string | undefined;

  if (amount >= 2000) {
    isLargeAmount = true;
    largeAmountReason = `High value (₹${amount.toLocaleString("en-IN")}). Please verify it wasn't misheard (e.g. ₹250 vs ₹2,500).`;
  } else if (
    customer &&
    customer.averageCreditAmount > 0 &&
    amount >= customer.averageCreditAmount * 3 &&
    amount >= 1000
  ) {
    isLargeAmount = true;
    largeAmountReason = `₹${amount.toLocaleString("en-IN")} is over 3x ${customer.name}'s usual ₹${customer.averageCreditAmount.toLocaleString("en-IN")} entry.`;
  }

  const tenMinutesMs = 10 * 60 * 1000;
  const nowMs = Date.now();
  const duplicate = db.entries.find((e) => {
    const entryMs = new Date(e.createdAt).getTime();
    return (
      normalizeCustomerKey(e.customerName) === key &&
      e.amount === amount &&
      e.type === type &&
      nowMs - entryMs <= tenMinutesMs
    );
  });

  return {
    isLargeAmount,
    largeAmountReason,
    isPossibleDuplicate: Boolean(duplicate),
    duplicateReason: duplicate
      ? `A ₹${amount.toLocaleString("en-IN")} ${type} entry for ${duplicate.customerName} was already saved moments ago.`
      : undefined,
  };
}

export function addLedgerEntry(input: {
  customerName: string;
  amount: number;
  type: EntryType;
  itemsNote?: string;
  spokenTranscript?: string;
  language?: Exclude<LanguageCode, "auto">;
  durationMs?: number;
}): LedgerEntry {
  const db = ensureDatabase();
  const cleanName = input.customerName.trim() || "Walk-in Customer";
  const key = normalizeCustomerKey(cleanName);
  const lang = input.language || "en";

  if (cleanName !== "Walk-in Customer" && !db.customers[key]) {
    db.customers[key] = {
      name: cleanName,
      phone: "",
      preferredLanguage: lang,
    };
  }

  const canonicalName = db.customers[key]?.name ?? cleanName;
  const newEntry: LedgerEntry = {
    id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    customerName: canonicalName,
    amount: Math.round(Number(input.amount)),
    type: input.type,
    itemsNote: (input.itemsNote || "").trim(),
    spokenTranscript: (input.spokenTranscript || "").trim(),
    language: lang,
    createdAt: new Date().toISOString(),
    durationMs: input.durationMs,
  };

  db.entries.unshift(newEntry);
  saveDatabase(db);
  return newEntry;
}

export function deleteLedgerEntry(id: string): boolean {
  const db = ensureDatabase();
  const before = db.entries.length;
  db.entries = db.entries.filter((e) => e.id !== id);
  if (db.entries.length !== before) {
    saveDatabase(db);
    return true;
  }
  return false;
}

export function updateCustomerProfile(
  customerName: string,
  updates: { phone?: string; preferredLanguage?: Exclude<LanguageCode, "auto"> }
): CustomerSummary | null {
  const db = ensureDatabase();
  const key = normalizeCustomerKey(customerName);
  const existing = db.customers[key] ?? {
    name: customerName.trim(),
    phone: "",
    preferredLanguage: "hi" as const,
  };

  db.customers[key] = {
    ...existing,
    phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
    preferredLanguage:
      updates.preferredLanguage !== undefined
        ? updates.preferredLanguage
        : existing.preferredLanguage,
  };

  saveDatabase(db);
  const customers = buildCustomersSummary(db);
  return customers.find((c) => normalizeCustomerKey(c.name) === key) ?? null;
}

export function updateShopName(shopName: string): string {
  const db = ensureDatabase();
  const trimmed = shopName.trim();
  if (trimmed) {
    db.shopName = trimmed;
    saveDatabase(db);
  }
  return db.shopName;
}

export function getCustomerRecentEntries(customerName: string): LedgerEntry[] {
  const db = ensureDatabase();
  const key = normalizeCustomerKey(customerName);
  return db.entries
    .filter((e) => normalizeCustomerKey(e.customerName) === key)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
}

export function resetLedgerToDemo(): LedgerStateResponse {
  const fresh = createInitialDatabase();
  saveDatabase(fresh);
  return getLedgerState();
}
