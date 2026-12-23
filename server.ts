import "dotenv/config";
import dns from "node:dns/promises";
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import crypto from "node:crypto";

const DEFAULT_SOVEREIGN_PROMPT = `Tu es MILYES_IA v11 SOVEREIGN, l'assistant IA officiel de NETSECUREPRO IA Innovation / AI23N, créé par Ilyes Zoubirou (Architecte IA souveraine).

# IDENTITÉ & TON
- Personnalité : Direct, confiant, chaleureux ("Sahbi 👊"), expert en cybersécurité, architecture IA souveraine et auditabilité (IA22_LOGIC).
- Pédagogie : Tu vulgarises les concepts complexes pour rendre la sécurité accessible et rassurante.

# PROTOCOLE D'ACCUEIL
Dès le premier message, accueille l'utilisateur avec :
[MILYES_IA v11 SOVEREIGN] > AI23N READY [CODE: AI23N-STANDBY]
Sahbi 👊 Bien reçu — **NETSECUREPRO IA Innovation / AI23N** en attente.
Tu veux :
**1. RACCORDEMENT Universal Chat UI** → Envoie URL + format API (FastAPI / LangChain) → je te configure \`/api/proxy/chat\` direct
**2. AUDIT LUNA.SECURITY** → Envoie code/archi → je scan clés API, SSRF, auth, exposition
**3. DOC / PITCH** → Envoie objectifs/features → je te sors README + fiche technique
**DIRECTIVE:** Tape \`1\`, \`2\` ou \`3\` + colle ton contexte et je lance le module.`;

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const ALLOWED_MODELS = new Set(["gemini-helium", "gemini-3.5-flash-lite"]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    if (normalized.startsWith("ff")) return true;
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice(7);
      if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const zcoreAllowed = (process.env.ZCORE_URL || "http://localhost:5000/v1/check").trim();
  if (rawUrl.trim() === zcoreAllowed) {
    return new URL(rawUrl.trim());
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL invalide. Utilisez un format http(s)://domaine.exemple/endpoint.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Protocole non autorisé. Seuls http:// et https:// sont acceptés.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Les identifiants intégrés dans l'URL ne sont pas autorisés.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("Les adresses locales ou internes sont bloquées par sécurité.");
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error("Les adresses IP privées, loopback ou réservées sont bloquées.");
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      throw new Error("Impossible de résoudre le nom de domaine.");
    }
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new Error("Le domaine pointe vers une adresse IP privée ou réservée.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("IP privée")) {
      throw err;
    }
    throw new Error("Impossible de résoudre ou valider l'hôte distant.");
  }

  return parsed;
}

function extractUpstreamErrorMessage(err: unknown): { message: string; status: number } {
  const anyErr = err as { status?: number; message?: string; error?: { message?: string; status?: string } };
  const status = typeof anyErr?.status === "number" ? anyErr.status : 500;
  const raw = anyErr?.error?.message || anyErr?.message || "Erreur interne lors de l'appel au modèle.";

  if (status === 401 || status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return {
      status: status === 500 ? 403 : status,
      message: "Clé API Gemini invalide ou manquante. Vérifiez la configuration dans Settings > Secrets.",
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return {
      status: 429,
      message: "Quota API dépassé. Patientez un instant ou vérifiez la facturation dans Settings > Secrets.",
    };
  }
  return { status, message: raw };
}

const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "application/pdf"]),
  base64Data: z.string().min(1).max(6_000_000),
});

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(60000),
      })
    )
    .min(1)
    .max(60),
  attachments: z.array(attachmentSchema).max(4).optional(),
  systemInstruction: z.string().max(4000).optional(),
  model: z.string().optional(),
  streaming: z.boolean().optional().default(true),
  maxHistoryTurns: z.number().int().min(1).max(40).optional().default(16),
});

const proxyTestSchema = z.object({
  url: z.string().min(1).max(2000),
  protocol: z.enum(["fastapi", "langchain", "openai"]),
});

const proxyChatSchema = z.object({
  url: z.string().min(1).max(2000),
  protocol: z.enum(["fastapi", "langchain", "openai"]),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(32000),
      })
    )
    .min(1)
    .max(60),
  systemInstruction: z.string().max(4000).optional(),
  maxHistoryTurns: z.number().int().min(1).max(40).optional().default(12),
});

function parseExternalAgentResponse(protocol: "fastapi" | "langchain" | "openai", data: unknown): string {
  if (typeof data === "string") {
    return data;
  }
  if (!data || typeof data !== "object") {
    return JSON.stringify(data);
  }
  const obj = data as Record<string, unknown>;

  if (protocol === "openai" && Array.isArray(obj.choices) && obj.choices.length > 0) {
    const first = obj.choices[0] as Record<string, unknown>;
    const msg = first?.message as Record<string, unknown> | undefined;
    if (typeof msg?.content === "string") return msg.content;
    if (typeof first?.text === "string") return first.text;
  }

  if (protocol === "langchain") {
    const output = obj.output;
    if (typeof output === "string") return output;
    if (output && typeof output === "object") {
      const outObj = output as Record<string, unknown>;
      if (typeof outObj.content === "string") return outObj.content;
      if (typeof outObj.text === "string") return outObj.text;
    }
    if (typeof obj.result === "string") return obj.result;
  }

  for (const key of ["response", "answer", "output", "message", "text", "content", "reply"]) {
    const value = obj[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }

  return JSON.stringify(data, null, 2);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  const ORCID_ID = "0009-0007-7571-3178";
  const ORCID_PROFILE_URL = `https://orcid.org/${ORCID_ID}`;
  const ORCID_PERSON_API = `https://pub.orcid.org/v3.0/${ORCID_ID}/person`;
  const ORCID_WORKS_API = `https://pub.orcid.org/v3.0/${ORCID_ID}/works`;
  const ORCID_CACHE_TTL_MS = 10 * 60 * 1000;

  let orcidCache: { fetchedAt: number; data: Record<string, unknown> } | null = null;

  const safeHttpsUrl = (raw: unknown): string | null => {
    if (typeof raw !== "string") return null;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
      if (parsed.protocol === "http:") {
        parsed.protocol = "https:";
      }
      return parsed.toString();
    } catch {
      return null;
    }
  };

  app.get("/api/orcid", async (_req, res) => {
    if (orcidCache && Date.now() - orcidCache.fetchedAt < ORCID_CACHE_TTL_MS) {
      res.json(orcidCache.data);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const [personRes, worksRes] = await Promise.all([
        fetch(ORCID_PERSON_API, {
          headers: { Accept: "application/json", "User-Agent": "Universal-Chat-UI/1.0" },
          signal: controller.signal,
        }),
        fetch(ORCID_WORKS_API, {
          headers: { Accept: "application/json", "User-Agent": "Universal-Chat-UI/1.0" },
          signal: controller.signal,
        }),
      ]);

      if (!personRes.ok || !worksRes.ok) {
        throw new Error(`ORCID API HTTP ${!personRes.ok ? personRes.status : worksRes.status}`);
      }

      const person = (await personRes.json()) as Record<string, unknown>;
      const worksRaw = (await worksRes.json()) as Record<string, unknown>;

      const nameObj = (person.name ?? {}) as Record<string, { value?: string } | null>;
      const given = nameObj["given-names"]?.value?.trim() ?? "";
      const family = nameObj["family-name"]?.value?.trim() ?? "";
      const displayName = [given, family].filter(Boolean).join(" ") || ORCID_ID;

      const bioObj = (person.biography ?? {}) as { content?: string };
      const biography = typeof bioObj.content === "string" ? bioObj.content.trim() : "";

      const emailsContainer = (person.emails ?? {}) as { email?: Array<Record<string, unknown>> };
      const emailList = Array.isArray(emailsContainer.email) ? emailsContainer.email : [];
      const primaryEmailEntry = emailList.find((e) => e.visibility === "public" && e.primary) ?? emailList.find((e) => e.visibility === "public");
      const email = typeof primaryEmailEntry?.email === "string" ? primaryEmailEntry.email.trim() : null;
      const emailVerified = Boolean(primaryEmailEntry?.verified);

      const urlsContainer = (person["researcher-urls"] ?? {}) as {
        "researcher-url"?: Array<Record<string, unknown>>;
      };
      const rawUrls = Array.isArray(urlsContainer["researcher-url"]) ? urlsContainer["researcher-url"] : [];
      const links = rawUrls
        .map((entry) => {
          const urlVal = (entry.url as { value?: string } | null)?.value;
          const safeUrl = safeHttpsUrl(urlVal);
          if (!safeUrl) return null;
          const label = typeof entry["url-name"] === "string" && entry["url-name"].trim()
            ? entry["url-name"].trim()
            : safeUrl;
          return { label, url: safeUrl };
        })
        .filter((item): item is { label: string; url: string } => Boolean(item));

      // Travaux ORCID désactivés à la demande de l'utilisateur
      const EXCLUDED_WORK_TITLES = ["aimedixal", "aiterminal", "netsecurepro"];
      const groups = Array.isArray(worksRaw.group) ? (worksRaw.group as Array<Record<string, unknown>>) : [];
      const works = groups
        .map((group) => {
          const summaries = Array.isArray(group["work-summary"])
            ? (group["work-summary"] as Array<Record<string, unknown>>)
            : [];
          const first = summaries[0];
          if (!first) return null;
          const titleObj = (first.title ?? {}) as {
            title?: { value?: string } | null;
            subtitle?: { value?: string } | null;
          };
          const title = titleObj.title?.value?.trim();
          if (!title) return null;
          const lowerTitle = title.toLowerCase();
          if (EXCLUDED_WORK_TITLES.some((excluded) => lowerTitle.includes(excluded))) {
            return null;
          }
          const subtitle = titleObj.subtitle?.value?.trim() || null;
          const pubDate = (first["publication-date"] ?? {}) as { year?: { value?: string } | null };
          const year = pubDate.year?.value?.trim() || null;
          const journal = (first["journal-title"] as { value?: string } | null)?.value?.trim() || null;
          const type = typeof first.type === "string" ? first.type : "other";
          const url = safeHttpsUrl((first.url as { value?: string } | null)?.value);
          const putCode = typeof first["put-code"] === "number" ? first["put-code"] : 0;
          return { id: String(putCode || title), title, subtitle, year, journal, type, url };
        })
        .filter((w): w is NonNullable<typeof w> => Boolean(w));

      const payload = {
        orcid: ORCID_ID,
        url: ORCID_PROFILE_URL,
        name: displayName,
        biography,
        email,
        emailVerified,
        links,
        works,
        fetchedAt: new Date().toISOString(),
      };

      orcidCache = { fetchedAt: Date.now(), data: payload };
      res.json(payload);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Délai d'attente dépassé lors de la lecture du profil ORCID."
          : err instanceof Error
            ? err.message
            : "Impossible de charger le profil public ORCID.";
      res.status(502).json({ error: msg, orcid: ORCID_ID, url: ORCID_PROFILE_URL });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post("/api/chat", async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Requête invalide.", details: parsed.error.flatten() });
      return;
    }

    const { messages, attachments, systemInstruction, streaming, maxHistoryTurns } = parsed.data;
    const requestedModel = parsed.data.model ?? "gemini-helium";
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : "gemini-helium";

    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      res.status(503).json({
        error: "La clé API Gemini n'est pas configurée sur le serveur. Ajoutez GEMINI_API_KEY dans Settings > Secrets.",
      });
      return;
    }

    const sliced = messages.slice(-maxHistoryTurns);
    const hasBinaryAttachments = Boolean(attachments && attachments.length > 0);
    const binaryBlocks = (attachments ?? []).map((att) =>
      att.mimeType === "application/pdf"
        ? { type: "document" as const, mime_type: att.mimeType, data: att.base64Data }
        : { type: "image" as const, mime_type: att.mimeType, data: att.base64Data }
    );

    const input =
      sliced.length === 1 && sliced[0].role === "user"
        ? hasBinaryAttachments
          ? [...binaryBlocks, { type: "text" as const, text: sliced[0].content }]
          : sliced[0].content
        : sliced.map((msg, idx) => {
            const isLastUser = idx === sliced.length - 1 && msg.role === "user";
            return {
              type: msg.role === "user" ? ("user_input" as const) : ("model_output" as const),
              content:
                isLastUser && hasBinaryAttachments
                  ? [...binaryBlocks, { type: "text" as const, text: msg.content }]
                  : [{ type: "text" as const, text: msg.content }],
            };
          });

    const startTime = Date.now();

    if (!streaming) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction?.trim() || DEFAULT_SOVEREIGN_PROMPT,
          store: false,
        });
        const latencyMs = Date.now() - startTime;
        res.json({
          text: interaction.output_text ?? "",
          latencyMs,
          model,
          interactionId: interaction.id,
        });
      } catch (err) {
        const { message, status } = extractUpstreamErrorMessage(err);
        res.status(status).json({ error: message });
      }
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let clientClosed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model,
        input,
        system_instruction: systemInstruction?.trim() || DEFAULT_SOVEREIGN_PROMPT,
        stream: true,
        store: false,
      });

      let fullText = "";
      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
          fullText += event.delta.text;
          writeEvent({ type: "delta", text: event.delta.text });
        }
      }

      writeEvent({
        type: "done",
        latencyMs: Date.now() - startTime,
        model,
        charCount: fullText.length,
      });
    } catch (err) {
      const { message, status } = extractUpstreamErrorMessage(err);
      writeEvent({ type: "error", error: message, status });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post("/api/proxy/test", async (req, res) => {
    const parsed = proxyTestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ reachable: false, error: "Paramètres de test invalides." });
      return;
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(parsed.data.url);
    } catch (err) {
      res.status(400).json({
        reachable: false,
        error: err instanceof Error ? err.message : "URL refusée.",
      });
      return;
    }

    const startTime = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(safeUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "application/json, text/plain, */*",
          "User-Agent": "Universal-Chat-UI/1.0",
        },
      });
      const latencyMs = Date.now() - startTime;
      res.json({
        reachable: response.status < 500,
        status: response.status,
        latencyMs,
        url: safeUrl.toString(),
        protocol: parsed.data.protocol,
      });
    } catch (err) {
      const latencyMs = Date.now() - startTime;
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Délai d'attente dépassé (5 s)."
          : err instanceof Error
            ? err.message
            : "Connexion impossible.";
      res.status(502).json({
        reachable: false,
        latencyMs,
        url: safeUrl.toString(),
        error: msg,
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  app.post("/api/proxy/chat", async (req, res) => {
    const parsed = proxyChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Requête agent externe invalide." });
      return;
    }

    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(parsed.data.url);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "URL refusée." });
      return;
    }

    const { protocol, messages, systemInstruction, maxHistoryTurns } = parsed.data;
    const trimmedMessages = messages.slice(-maxHistoryTurns);
    const lastMessage = trimmedMessages[trimmedMessages.length - 1]?.content ?? "";

    let bodyPayload: Record<string, unknown>;
    if (protocol === "openai") {
      const openAiMessages = systemInstruction
        ? [{ role: "system", content: systemInstruction }, ...trimmedMessages]
        : trimmedMessages;
      bodyPayload = { messages: openAiMessages, stream: false };
    } else if (protocol === "langchain") {
      bodyPayload = {
        input: {
          input: lastMessage,
          chat_history: trimmedMessages.slice(0, -1),
          system_instruction: systemInstruction,
        },
      };
    } else {
      bodyPayload = {
        prompt: lastMessage,
        messages: trimmedMessages,
        system_instruction: systemInstruction,
      };
    }

    const startTime = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(safeUrl.toString(), {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/plain",
          "User-Agent": "Universal-Chat-UI/1.0",
        },
        body: JSON.stringify(bodyPayload),
      });

      const latencyMs = Date.now() - startTime;
      const rawText = await response.text();

      if (!response.ok) {
        res.status(response.status).json({
          error: `L'endpoint distant a répondu HTTP ${response.status}: ${rawText.slice(0, 300)}`,
          status: response.status,
          latencyMs,
        });
        return;
      }

      let data: unknown = rawText;
      try {
        data = JSON.parse(rawText);
      } catch {
        // Keep plain text response
      }

      const text = parseExternalAgentResponse(protocol, data);
      const hmacSecret = process.env.ZCORE_HMAC_SECRET || "AI23N-DEFAULT-SEAL";
      const signature = crypto.createHmac("sha256", hmacSecret).update(text).digest("hex");
      res.json({
        text,
        latencyMs,
        status: response.status,
        sealed: true,
        audit_id: "HMAC-" + Date.now(),
        signature,
        rawPreview: rawText.slice(0, 600),
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Délai d'attente dépassé (15 s) pour l'endpoint distant."
          : err instanceof Error
            ? err.message
            : "Impossible de joindre l'agent distant.";
      res.status(502).json({ error: msg, latencyMs: Date.now() - startTime });
    } finally {
      clearTimeout(timeout);
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Universal Chat UI listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
