import type {
  AgentConfig,
  AgentProtocol,
  Conversation,
  FlowLogEntry,
  GlobalPermissions,
  LogCategory,
} from '../types';

export function validateAgentUrl(rawUrl: string): { valid: boolean; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'URL requise.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format d’URL invalide (ex: https://api.exemple.com/chat).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Seuls les protocoles http:// et https:// sont autorisés.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Ne placez pas d’identifiants dans l’URL.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return {
      valid: false,
      error: 'Les adresses locales ou IP privées (localhost, 127.x, 10.x, 192.168.x) sont bloquées.',
    };
  }

  return { valid: true };
}

export function canSendMessage(
  prompt: string,
  agent: AgentConfig,
  globalPermissions: GlobalPermissions
): { allowed: boolean; reasonFr?: string; reasonEn?: string } {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return {
      allowed: false,
      reasonFr: 'Le message ne peut pas être vide.',
      reasonEn: 'Message cannot be empty.',
    };
  }

  if (!globalPermissions.allowedProtocols[agent.protocol]) {
    return {
      allowed: false,
      reasonFr: `Le protocole « ${agent.protocol} » est désactivé dans les permissions globales.`,
      reasonEn: `Protocol "${agent.protocol}" is disabled in global permissions.`,
    };
  }

  if (!agent.builtIn && !globalPermissions.allowExternalAgents) {
    return {
      allowed: false,
      reasonFr: 'Les appels vers les agents externes sont désactivés dans les permissions.',
      reasonEn: 'Requests to external agents are disabled in permissions.',
    };
  }

  if (!agent.permissions.allowSend) {
    return {
      allowed: false,
      reasonFr: `L’envoi vers « ${agent.name} » est bloqué par ses permissions.`,
      reasonEn: `Sending to "${agent.name}" is blocked by its permissions.`,
    };
  }

  const effectiveLimit = globalPermissions.enforcePromptLimit
    ? Math.min(agent.permissions.maxPromptChars, globalPermissions.globalMaxPromptChars)
    : agent.permissions.maxPromptChars;

  if (trimmed.length > effectiveLimit) {
    return {
      allowed: false,
      reasonFr: `Message trop long (${trimmed.length} / ${effectiveLimit} caractères autorisés).`,
      reasonEn: `Message too long (${trimmed.length} / ${effectiveLimit} characters allowed).`,
    };
  }

  return { allowed: true };
}

export function filterConversations(conversations: Conversation[], query: string): Conversation[] {
  const q = query.trim().toLowerCase();
  if (!q) return conversations;
  return conversations.filter((conv) => {
    if (conv.title.toLowerCase().includes(q)) return true;
    return conv.messages.some((m) => m.content.toLowerCase().includes(q));
  });
}

export function filterLogs(
  logs: FlowLogEntry[],
  category: LogCategory | 'all',
  query: string
): FlowLogEntry[] {
  const q = query.trim().toLowerCase();
  return logs.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    if (!q) return true;
    return (
      entry.summary.toLowerCase().includes(q) ||
      entry.event.toLowerCase().includes(q) ||
      (entry.agentName?.toLowerCase().includes(q) ?? false)
    );
  });
}

export function deriveConversationTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, ' ');
  if (!clean) return 'Nouvelle conversation';
  return clean.length > 44 ? `${clean.slice(0, 44).trimEnd()}…` : clean;
}

export function formatLatencyMs(ms?: number): string {
  if (typeof ms !== 'number' || Number.isNaN(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatShortTime(iso: string, locale: 'fr' | 'en' = 'fr'): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString(locale === 'fr' ? 'fr-FR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function buildCurlSnippet(agent: AgentConfig): string {
  const target = agent.builtIn
    ? 'http://localhost:3000/api/chat'
    : agent.endpointUrl || 'https://api.exemple.com/chat';

  if (agent.protocol === 'openai') {
    return `curl -X POST "${target}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "messages": [
      { "role": "user", "content": "Bonjour, peux-tu analyser ce flux ?" }
    ]
  }'`;
  }

  if (agent.protocol === 'langchain') {
    return `curl -X POST "${target}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "input": {
      "input": "Résume ce document technique."
    }
  }'`;
  }

  if (agent.builtIn) {
    return `curl -X POST "${target}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${agent.model}",
    "streaming": false,
    "messages": [
      { "role": "user", "content": "Présente ton rôle en deux phrases." }
    ]
  }'`;
  }

  return `curl -X POST "${target}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "prompt": "Bonjour agent FastAPI",
    "system_instruction": "${agent.systemInstruction.replace(/"/g, '\\"').slice(0, 120)}"
  }'`;
}

export function buildFastApiSnippet(agent: AgentConfig): string {
  return `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="${agent.name.replace(/"/g, '\\"')}")

class ChatRequest(BaseModel):
    prompt: str
    messages: list[dict] = []
    system_instruction: str | None = None

@app.post("/chat")
async def chat(req: ChatRequest):
    # Connectez ici votre chaîne LangChain, Ollama ou agent Python
    reply = f"Reçu par ${agent.name.replace(/"/g, '\\"')}: {req.prompt}"
    return {"response": reply}

# Lancement : uvicorn main:app --host 0.0.0.0 --port 8000`;
}

export function exportConversationMarkdown(
  conversation: Conversation,
  agentName?: string,
  orcidUrl = 'https://orcid.org/0009-0007-7571-3178'
): string {
  const header = [
    `# ${conversation.title}`,
    '',
    `- Agent : ${agentName ?? conversation.agentId}`,
    `- Créée le : ${conversation.createdAt}`,
    `- Messages : ${conversation.messages.length}`,
    ...(orcidUrl ? [`- ORCID : ${orcidUrl}`] : []),
    '',
    '---',
    '',
  ].join('\n');

  const body = conversation.messages
    .map((m) => {
      const label = m.role === 'user' ? 'Utilisateur' : m.agentName || 'Agent';
      const meta = m.latencyMs ? ` (${formatLatencyMs(m.latencyMs)})` : '';
      return `### ${label}${meta}\n\n${m.content}\n`;
    })
    .join('\n');

  return header + body;
}

export function computePermissionsSummary(
  agents: AgentConfig[],
  globalPermissions: GlobalPermissions
): {
  activeAgents: number;
  blockedAgents: number;
  enabledProtocols: AgentProtocol[];
} {
  const enabledProtocols = (Object.keys(globalPermissions.allowedProtocols) as AgentProtocol[]).filter(
    (p) => globalPermissions.allowedProtocols[p]
  );

  let activeAgents = 0;
  let blockedAgents = 0;
  for (const agent of agents) {
    const allowedByProtocol = globalPermissions.allowedProtocols[agent.protocol];
    const allowedExternal = agent.builtIn || globalPermissions.allowExternalAgents;
    if (agent.permissions.allowSend && allowedByProtocol && allowedExternal) {
      activeAgents += 1;
    } else {
      blockedAgents += 1;
    }
  }
  return { activeAgents, blockedAgents, enabledProtocols };
}

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'log',
  'py',
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'css',
  'html',
  'xml',
  'yaml',
  'yml',
  'sh',
  'sql',
  'toml',
  'ini',
]);

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function classifyUploadFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; kind?: 'text' | 'image' | 'pdf'; errorFr?: string; errorEn?: string } {
  if (sizeBytes <= 0) {
    return {
      valid: false,
      errorFr: `Le fichier « ${fileName} » est vide.`,
      errorEn: `File "${fileName}" is empty.`,
    };
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      errorFr: `« ${fileName} » dépasse la limite de 4 Mo (${formatFileSize(sizeBytes)}).`,
      errorEn: `"${fileName}" exceeds the 4 MB limit (${formatFileSize(sizeBytes)}).`,
    };
  }

  const normalizedMime = mimeType.toLowerCase();
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';

  if (IMAGE_MIMES.has(normalizedMime) || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return { valid: true, kind: 'image' };
  }
  if (normalizedMime === 'application/pdf' || ext === 'pdf') {
    return { valid: true, kind: 'pdf' };
  }
  if (normalizedMime.startsWith('text/') || normalizedMime === 'application/json' || TEXT_EXTENSIONS.has(ext)) {
    return { valid: true, kind: 'text' };
  }

  return {
    valid: false,
    errorFr: `Format non pris en charge pour « ${fileName} ». Formats acceptés : texte, code, JSON, CSV, MD, PDF, PNG, JPG, WEBP.`,
    errorEn: `Unsupported file type for "${fileName}". Allowed: text, code, JSON, CSV, MD, PDF, PNG, JPG, WEBP.`,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 o';
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function sanitizeFilename(raw: string, fallback = 'universal-chat-ui'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function buildPromptWithTextAttachments(
  prompt: string,
  textFiles: Array<{ name: string; content: string }>
): string {
  if (!textFiles.length) return prompt;
  const blocks = textFiles.map(
    (f) => `--- Fichier joint: ${f.name} ---\n${f.content.slice(0, 20000)}\n--- Fin du fichier ---`
  );
  return `${prompt.trim()}\n\n${blocks.join('\n\n')}`.trim();
}

export function parseImportedConversations(
  rawJson: unknown,
  existingIds: Set<string>,
  fallbackAgentId: string
): { conversations: Conversation[]; errorFr?: string; errorEn?: string } {
  if (!rawJson || typeof rawJson !== 'object') {
    return {
      conversations: [],
      errorFr: 'Fichier JSON invalide.',
      errorEn: 'Invalid JSON file.',
    };
  }

  let rawList: unknown[] = [];
  const obj = rawJson as Record<string, unknown>;

  if (Array.isArray(rawJson)) {
    rawList = rawJson;
  } else if (Array.isArray(obj.conversations)) {
    rawList = obj.conversations;
  } else if (Array.isArray(obj.messages)) {
    rawList = [obj];
  } else if (obj.conversation && typeof obj.conversation === 'object') {
    rawList = [obj.conversation];
  } else {
    return {
      conversations: [],
      errorFr: 'Aucune conversation reconnue dans ce fichier JSON.',
      errorEn: 'No recognized conversation found in this JSON file.',
    };
  }

  const now = new Date().toISOString();
  const imported: Conversation[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object' || !Array.isArray(item.messages)) continue;

    const validMessages = item.messages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m, idx) => {
        const role = m.role === 'assistant' ? ('assistant' as const) : ('user' as const);
        const content = typeof m.content === 'string' ? m.content : '';
        return {
          id: typeof m.id === 'string' && m.id ? m.id : `imp-msg-${Date.now()}-${i}-${idx}`,
          role,
          content,
          timestamp: typeof m.timestamp === 'string' ? m.timestamp : now,
          agentId: typeof m.agentId === 'string' ? m.agentId : fallbackAgentId,
          agentName: typeof m.agentName === 'string' ? m.agentName : 'Assistant',
          model: typeof m.model === 'string' ? m.model : 'imported',
          latencyMs: typeof m.latencyMs === 'number' ? m.latencyMs : undefined,
          error: Boolean(m.error),
          charCount: content.length,
        };
      })
      .filter((m) => m.content.trim().length > 0);

    if (!validMessages.length) continue;

    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `imp-${Date.now()}-${i}`;
    const safeId = existingIds.has(rawId) ? `${rawId}-imp-${Date.now()}-${i}` : rawId;
    existingIds.add(safeId);

    imported.push({
      id: safeId,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : deriveConversationTitle(validMessages[0].content),
      agentId: typeof item.agentId === 'string' ? item.agentId : fallbackAgentId,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
      messages: validMessages,
    });
  }

  if (!imported.length) {
    return {
      conversations: [],
      errorFr: 'Aucun message valide trouvé dans ce fichier.',
      errorEn: 'No valid messages found in this file.',
    };
  }

  return { conversations: imported };
}

export function normalizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

