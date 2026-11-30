import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import {
  generateWhatsAppReminderMessage,
  interpretShopkeeperInput,
  synthesizeReadbackAudio,
} from "./server/geminiService.ts";
import {
  addLedgerEntry,
  computeDraftWarnings,
  deleteLedgerEntry,
  getCustomerRecentEntries,
  getLedgerState,
  resetLedgerToDemo,
  updateCustomerProfile,
  updateShopName,
} from "./server/ledgerStore.ts";
import type {
  EntryType,
  LanguageCode,
  PendingDraft,
  VoiceInterpretResponse,
} from "./src/types/ledger.ts";

const app = express();
app.use(express.json({ limit: "15mb" }));

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Unexpected server error.";
}

function findMatchingCustomer(
  customers: ReturnType<typeof getLedgerState>["customers"],
  queryName?: string
) {
  if (!queryName) return null;
  const q = queryName.trim().toLowerCase();
  if (!q) return null;
  return (
    customers.find((c) => c.name.toLowerCase() === q) ??
    customers.find(
      (c) =>
        c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase())
    ) ??
    null
  );
}

app.get("/api/ledger", (_req, res) => {
  try {
    res.json(getLedgerState());
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.post("/api/entries", (req, res) => {
  try {
    const {
      customerName,
      amount,
      type,
      itemsNote,
      spokenTranscript,
      language,
      durationMs,
    } = req.body as {
      customerName?: string;
      amount?: number;
      type?: EntryType;
      itemsNote?: string;
      spokenTranscript?: string;
      language?: Exclude<LanguageCode, "auto">;
      durationMs?: number;
    };

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      res.status(400).json({ error: "Amount must be a positive number." });
      return;
    }
    if (type !== "credit" && type !== "payment" && type !== "cash") {
      res.status(400).json({ error: "Invalid transaction type." });
      return;
    }

    const entry = addLedgerEntry({
      customerName: customerName || "Walk-in Customer",
      amount: numericAmount,
      type,
      itemsNote,
      spokenTranscript,
      language,
      durationMs,
    });

    res.status(201).json({ entry, ledger: getLedgerState() });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.delete("/api/entries/:id", (req, res) => {
  try {
    const removed = deleteLedgerEntry(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Entry not found." });
      return;
    }
    res.json({ ledger: getLedgerState() });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.patch("/api/customers/:name", (req, res) => {
  try {
    const { phone, preferredLanguage } = req.body as {
      phone?: string;
      preferredLanguage?: Exclude<LanguageCode, "auto">;
    };
    const customer = updateCustomerProfile(req.params.name, {
      phone,
      preferredLanguage,
    });
    res.json({ customer, ledger: getLedgerState() });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.patch("/api/shop", (req, res) => {
  try {
    const { shopName } = req.body as { shopName?: string };
    if (!shopName || !shopName.trim()) {
      res.status(400).json({ error: "Shop name cannot be empty." });
      return;
    }
    const updated = updateShopName(shopName);
    res.json({ shopName: updated, ledger: getLedgerState() });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.post("/api/ledger/reset", (_req, res) => {
  try {
    const ledger = resetLedgerToDemo();
    res.json({ ledger });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.post("/api/voice/interpret", async (req, res) => {
  try {
    const {
      audioBase64,
      mimeType,
      transcript: directTranscript,
      preferredLanguage = "auto",
      pendingDraft = null,
      startedAt,
    } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      transcript?: string;
      preferredLanguage?: LanguageCode;
      pendingDraft?: PendingDraft | null;
      startedAt?: number;
    };

    const hasText = Boolean(directTranscript && directTranscript.trim());
    const hasAudio = Boolean(audioBase64 && mimeType);

    if (!hasText && !hasAudio) {
      res
        .status(400)
        .json({ error: "Please provide speech audio or a voice command." });
      return;
    }

    const ledgerState = getLedgerState();
    const interpreted = await interpretShopkeeperInput({
      audioBase64,
      mimeType,
      transcript: directTranscript,
      preferredLanguage,
      pendingDraft,
      customers: ledgerState.customers,
      todaySummary: ledgerState.todaySummary,
    });

    const transcript =
      (interpreted.transcript || directTranscript || "").trim() ||
      "(voice clip)";
    const detectedLang = interpreted.language || "en";

    if (interpreted.intent === "confirm_draft" && pendingDraft) {
      const durationMs =
        pendingDraft.startedAt > 0
          ? Math.max(800, Date.now() - pendingDraft.startedAt)
          : undefined;
      const savedEntry = addLedgerEntry({
        customerName: pendingDraft.customerName,
        amount: pendingDraft.amount,
        type: pendingDraft.type,
        itemsNote: pendingDraft.itemsNote,
        spokenTranscript: pendingDraft.spokenTranscript,
        language: pendingDraft.language,
        durationMs,
      });

      const payload: VoiceInterpretResponse & { ledger: typeof ledgerState } = {
        intent: "confirm_draft",
        transcript,
        language: detectedLang,
        savedEntry,
        readbackText: interpreted.readbackText,
        ledger: getLedgerState(),
      };
      res.json(payload);
      return;
    }

    if (
      (interpreted.intent === "new_entry" ||
        interpreted.intent === "correct_draft") &&
      interpreted.amount &&
      interpreted.amount > 0
    ) {
      const entryType: EntryType =
        interpreted.entryType || pendingDraft?.type || "credit";
      const rawName =
        interpreted.customerName?.trim() ||
        pendingDraft?.customerName ||
        (entryType === "cash" ? "Walk-in Customer" : "Customer");
      const matched = findMatchingCustomer(ledgerState.customers, rawName);
      const customerName = matched ? matched.name : rawName;
      const amount = Math.round(interpreted.amount);
      const itemsNote =
        interpreted.itemsNote !== undefined
          ? interpreted.itemsNote
          : pendingDraft?.itemsNote || "";

      const warnings = computeDraftWarnings(customerName, amount, entryType);

      const draft: PendingDraft = {
        customerName,
        amount,
        type: entryType,
        itemsNote,
        spokenTranscript:
          interpreted.intent === "correct_draft" && pendingDraft
            ? `${pendingDraft.spokenTranscript} → "${transcript}"`
            : transcript,
        language: detectedLang,
        readbackText: interpreted.readbackText,
        warnings,
        startedAt: pendingDraft?.startedAt || startedAt || Date.now(),
      };

      const payload: VoiceInterpretResponse = {
        intent: interpreted.intent,
        transcript,
        language: detectedLang,
        draft,
        readbackText: interpreted.readbackText,
      };
      res.json(payload);
      return;
    }

    if (interpreted.intent === "cancel_draft") {
      const payload: VoiceInterpretResponse = {
        intent: "cancel_draft",
        transcript,
        language: detectedLang,
        readbackText: interpreted.readbackText,
      };
      res.json(payload);
      return;
    }

    if (interpreted.intent === "query_customer") {
      const matched = findMatchingCustomer(
        ledgerState.customers,
        interpreted.customerName
      );
      const payload: VoiceInterpretResponse = {
        intent: "query_customer",
        transcript,
        language: detectedLang,
        queriedCustomer: matched,
        answerText: interpreted.answerText || interpreted.readbackText,
        readbackText: interpreted.readbackText,
      };
      res.json(payload);
      return;
    }

    if (interpreted.intent === "query_summary") {
      const payload: VoiceInterpretResponse = {
        intent: "query_summary",
        transcript,
        language: detectedLang,
        answerText: interpreted.answerText || interpreted.readbackText,
        readbackText: interpreted.readbackText,
      };
      res.json(payload);
      return;
    }

    if (interpreted.intent === "whatsapp_reminder") {
      const targetName =
        interpreted.reminderTargetName || interpreted.customerName;
      const matched = findMatchingCustomer(ledgerState.customers, targetName);
      if (!matched) {
        const payload: VoiceInterpretResponse = {
          intent: "unclear",
          transcript,
          language: detectedLang,
          answerText: `Could not find a customer named "${targetName || ""}" in the ledger.`,
          readbackText: `Could not find ${targetName || "that customer"} in the ledger.`,
        };
        res.json(payload);
        return;
      }

      const recentEntries = getCustomerRecentEntries(matched.name);
      const reminderLang =
        preferredLanguage !== "auto"
          ? preferredLanguage
          : detectedLang || matched.preferredLanguage;
      const message = await generateWhatsAppReminderMessage({
        customerName: matched.name,
        balanceOwed: matched.balanceOwed,
        shopName: ledgerState.shopName,
        language: reminderLang,
        recentEntries,
      });

      const payload: VoiceInterpretResponse = {
        intent: "whatsapp_reminder",
        transcript,
        language: detectedLang,
        queriedCustomer: matched,
        whatsappDraft: {
          customerName: matched.name,
          phone: matched.phone,
          balanceOwed: matched.balanceOwed,
          message,
          language: reminderLang,
        },
        readbackText: interpreted.readbackText,
      };
      res.json(payload);
      return;
    }

    const payload: VoiceInterpretResponse = {
      intent: "unclear",
      transcript,
      language: detectedLang,
      answerText:
        interpreted.answerText ||
        interpreted.readbackText ||
        "Could not understand that entry. Please say the customer name, amount, and whether it is credit or payment.",
      readbackText: interpreted.readbackText,
    };
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.post("/api/voice/speak", async (req, res) => {
  try {
    const { text, language = "en" } = req.body as {
      text?: string;
      language?: Exclude<LanguageCode, "auto">;
    };
    if (!text || !text.trim()) {
      res.status(400).json({ error: "Text is required for speech readback." });
      return;
    }
    const audioBase64 = await synthesizeReadbackAudio(text.trim(), language);
    res.json({ audioBase64, mimeType: "audio/wav" });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

app.post("/api/reminders/whatsapp", async (req, res) => {
  try {
    const { customerName, language } = req.body as {
      customerName?: string;
      language?: Exclude<LanguageCode, "auto">;
    };

    if (!customerName || !customerName.trim()) {
      res.status(400).json({ error: "Customer name is required." });
      return;
    }

    const ledgerState = getLedgerState();
    const matched = findMatchingCustomer(ledgerState.customers, customerName);
    if (!matched) {
      res.status(404).json({ error: "Customer not found in ledger." });
      return;
    }

    const targetLang = language || matched.preferredLanguage || "hi";
    const recentEntries = getCustomerRecentEntries(matched.name);
    const message = await generateWhatsAppReminderMessage({
      customerName: matched.name,
      balanceOwed: matched.balanceOwed,
      shopName: ledgerState.shopName,
      language: targetLang,
      recentEntries,
    });

    res.json({
      customerName: matched.name,
      phone: matched.phone,
      balanceOwed: matched.balanceOwed,
      language: targetLang,
      message,
    });
  } catch (err) {
    res.status(500).json({ error: formatErrorMessage(err) });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Application build not found.");
      }
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`SpeakBook server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
