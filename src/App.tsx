import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Menu, Trash2, Upload, X } from 'lucide-react';
import { AgentsView } from './components/AgentsView';
import { ChatView } from './components/ChatView';
import { DistributionView } from './components/DistributionView';
import { LogsView } from './components/LogsView';
import { PermissionsView } from './components/PermissionsView';
import { Sidebar } from './components/Sidebar';
import {
  AUTHOR_NAME,
  AUTHOR_ORCID_URL,
  COPY,
  DEFAULT_AGENTS,
  DEFAULT_GLOBAL_PERMISSIONS,
} from './data/defaults';
import type {
  AgentConfig,
  AttachmentMeta,
  ChatMessage,
  Conversation,
  FlowLogEntry,
  GlobalPermissions,
  Language,
  LogCategory,
  ThemeMode,
  UploadedAttachment,
  ViewId,
} from './types';
import {
  buildPromptWithTextAttachments,
  canSendMessage,
  deriveConversationTitle,
  exportConversationMarkdown,
  parseImportedConversations,
  sanitizeFilename,
} from './utils/chatLogic';

const STORAGE_KEYS = {
  conversations: 'ucui_conversations_v1',
  agents: 'ucui_agents_v1',
  logs: 'ucui_logs_v1',
  permissions: 'ucui_permissions_v1',
  lang: 'ucui_lang_v1',
  theme: 'ucui_theme_v1',
  activeAgent: 'ucui_active_agent_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => loadJson<Language>(STORAGE_KEYS.lang, 'fr'));
  const [theme, setTheme] = useState<ThemeMode>(() => loadJson<ThemeMode>(STORAGE_KEYS.theme, 'light'));
  const [activeView, setActiveView] = useState<ViewId>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [agents, setAgents] = useState<AgentConfig[]>(() => {
    const stored = loadJson<AgentConfig[]>(STORAGE_KEYS.agents, []);
    if (!stored.length) return DEFAULT_AGENTS;
    const custom = stored.filter((a) => !a.builtIn);
    const mergedBuiltIn = DEFAULT_AGENTS.map((def) => {
      const saved = stored.find((a) => a.id === def.id);
      return saved ? { ...def, ...saved, builtIn: true, protocol: 'builtin' as const } : def;
    });
    return [...mergedBuiltIn, ...custom];
  });

  const [activeAgentId, setActiveAgentId] = useState<string>(() =>
    loadJson<string>(STORAGE_KEYS.activeAgent, DEFAULT_AGENTS[0].id)
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadJson<Conversation[]>(STORAGE_KEYS.conversations, [])
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    const convs = loadJson<Conversation[]>(STORAGE_KEYS.conversations, []);
    return convs[0]?.id ?? null;
  });
  const [logs, setLogs] = useState<FlowLogEntry[]>(() =>
    loadJson<FlowLogEntry[]>(STORAGE_KEYS.logs, [])
  );
  const [globalPermissions, setGlobalPermissions] = useState<GlobalPermissions>(() =>
    loadJson<GlobalPermissions>(STORAGE_KEYS.permissions, DEFAULT_GLOBAL_PERMISSIONS)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [transferNotice, setTransferNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const headerImportRef = useRef<HTMLInputElement>(null);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDownloadMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [downloadMenuOpen]);

  const t = COPY[lang];
  const activeAgent = agents.find((a) => a.id === activeAgentId) ?? agents[0] ?? DEFAULT_AGENTS[0];
  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = lang;
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
  }, [theme, lang]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.agents, JSON.stringify(agents));
  }, [agents]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.activeAgent, JSON.stringify(activeAgentId));
  }, [activeAgentId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
  }, [conversations]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs.slice(0, 200)));
  }, [logs]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.permissions, JSON.stringify(globalPermissions));
  }, [globalPermissions]);

  const appendLog = (
    category: LogCategory,
    event: string,
    summary: string,
    status: 'ok' | 'warning' | 'error',
    extra?: Partial<FlowLogEntry>
  ) => {
    if (!globalPermissions.recordEventLogs) return;
    if (extra?.agentId) {
      const target = agents.find((a) => a.id === extra.agentId);
      if (target && !target.permissions.allowLogging) return;
    }
    const entry: FlowLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      category,
      event,
      status,
      summary,
      ...extra,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 200));
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setPermissionNotice(null);
    setActiveView('chat');
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
    }
    appendLog('system', 'conversation_deleted', `Conversation ${id} supprimée`, 'ok', {
      conversationId: id,
    });
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportActiveConversation = () => {
    if (!activeConversation) return;
    const md = exportConversationMarkdown(activeConversation, activeAgent.name, AUTHOR_ORCID_URL);
    triggerDownload(`${sanitizeFilename(activeConversation.title, 'chat')}.md`, md, 'text/markdown;charset=utf-8');
    setDownloadMenuOpen(false);
    setTransferNotice({
      kind: 'ok',
      text: lang === 'fr' ? 'Conversation téléchargée (.md).' : 'Conversation downloaded (.md).',
    });
    appendLog('system', 'conversation_exported', `Export Markdown de « ${activeConversation.title} »`, 'ok', {
      conversationId: activeConversation.id,
    });
  };

  const handleExportActiveConversationJson = () => {
    if (!activeConversation) return;
    triggerDownload(
      `${sanitizeFilename(activeConversation.title, 'chat')}.json`,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          author: AUTHOR_NAME,
          orcid: AUTHOR_ORCID_URL,
          conversation: activeConversation,
        },
        null,
        2
      ),
      'application/json'
    );
    setDownloadMenuOpen(false);
    setTransferNotice({
      kind: 'ok',
      text: lang === 'fr' ? 'Conversation téléchargée (.json).' : 'Conversation downloaded (.json).',
    });
    appendLog('system', 'conversation_exported', `Export JSON de « ${activeConversation.title} »`, 'ok', {
      conversationId: activeConversation.id,
    });
  };

  const handleExportAllHistoryJson = () => {
    triggerDownload(
      `universal-chat-ui-historique-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          author: AUTHOR_NAME,
          orcid: AUTHOR_ORCID_URL,
          conversations,
        },
        null,
        2
      ),
      'application/json'
    );
    setDownloadMenuOpen(false);
    setTransferNotice({
      kind: 'ok',
      text:
        lang === 'fr'
          ? `${conversations.length} conversation(s) téléchargée(s) (.json).`
          : `${conversations.length} conversation(s) downloaded (.json).`,
    });
    appendLog('system', 'history_exported', `Export JSON de ${conversations.length} conversation(s)`, 'ok');
  };

  const handleExportFullConfigJson = () => {
    triggerDownload(
      `universal-chat-ui-config-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          author: AUTHOR_NAME,
          orcid: AUTHOR_ORCID_URL,
          globalPermissions,
          agents,
        },
        null,
        2
      ),
      'application/json'
    );
    setDownloadMenuOpen(false);
    setTransferNotice({
      kind: 'ok',
      text: lang === 'fr' ? 'Configuration téléchargée (.json).' : 'Configuration downloaded (.json).',
    });
    appendLog('system', 'config_exported', 'Export JSON de la configuration', 'ok');
  };

  const handleHeaderUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setTransferNotice({
        kind: 'error',
        text: lang === 'fr' ? 'Fichier trop volumineux (max 8 Mo).' : 'File too large (max 8 MB).',
      });
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const existingIds = new Set(conversations.map((c) => c.id));
      const result = parseImportedConversations(parsed, existingIds, activeAgent.id);

      if (result.conversations.length > 0) {
        setConversations((prev) => [...result.conversations, ...prev]);
        setActiveConversationId(result.conversations[0].id);
        setActiveView('chat');
        const msg =
          lang === 'fr'
            ? `${result.conversations.length} conversation(s) importée(s).`
            : `${result.conversations.length} conversation(s) imported.`;
        setTransferNotice({ kind: 'ok', text: msg });
        appendLog('system', 'conversation_imported', msg, 'ok', {
          payload: { count: result.conversations.length, file: file.name },
        });
        return;
      }

      setTransferNotice({
        kind: 'error',
        text: lang === 'fr' ? (result.errorFr ?? 'Import refusé.') : (result.errorEn ?? 'Import rejected.'),
      });
      appendLog('error', 'conversation_import_failed', `Échec d'import : ${file.name}`, 'error');
    } catch {
      const msg =
        lang === 'fr'
          ? 'Fichier invalide. Utilisez un export JSON Universal Chat UI.'
          : 'Invalid file. Use a Universal Chat UI JSON export.';
      setTransferNotice({ kind: 'error', text: msg });
      appendLog('error', 'conversation_import_failed', msg, 'error');
    }
  };

  const dispatchAgentRequest = async (
    convId: string,
    historyForApi: Array<{ role: 'user' | 'assistant'; content: string }>,
    assistantMsgId: string,
    agent: AgentConfig,
    binaryAttachments?: Array<{ name: string; mimeType: string; base64Data: string }>
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    const startedAt = Date.now();

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id !== convId
            ? c
            : {
                ...c,
                updatedAt: new Date().toISOString(),
                messages: c.messages.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m)),
              }
        )
      );
    };

    try {
      if (agent.builtIn) {
        const useStreaming = agent.permissions.allowStreaming;
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: historyForApi,
            attachments: binaryAttachments?.length ? binaryAttachments : undefined,
            systemInstruction: agent.systemInstruction,
            model: agent.model,
            streaming: useStreaming,
            maxHistoryTurns: agent.permissions.maxHistoryTurns,
          }),
        });

        if (!useStreaming) {
          const data = (await response.json()) as { text?: string; error?: string; latencyMs?: number };
          if (!response.ok || data.error) {
            throw new Error(data.error || `HTTP ${response.status}`);
          }
          const finalText = data.text ?? '';
          const latencyMs = data.latencyMs ?? Date.now() - startedAt;
          patchAssistant({ content: finalText, streaming: false, latencyMs, charCount: finalText.length });
          appendLog('chat', 'response_completed', `Réponse reçue de ${agent.name}`, 'ok', {
            agentId: agent.id,
            agentName: agent.name,
            conversationId: convId,
            latencyMs,
          });
          return;
        }

        if (!response.ok || !response.body) {
          let errMsg = `HTTP ${response.status}`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson.error) errMsg = errJson.error;
          } catch {
            // Keep default HTTP message
          }
          throw new Error(errMsg);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let finalLatency = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const rawJson = line.slice(5).trim();
            if (!rawJson) continue;
            const evt = JSON.parse(rawJson) as {
              type: 'delta' | 'done' | 'error';
              text?: string;
              error?: string;
              latencyMs?: number;
            };
            if (evt.type === 'delta' && evt.text) {
              accumulated += evt.text;
              patchAssistant({ content: accumulated, charCount: accumulated.length });
            } else if (evt.type === 'error') {
              throw new Error(evt.error || 'Erreur streaming');
            } else if (evt.type === 'done') {
              finalLatency = evt.latencyMs ?? Date.now() - startedAt;
            }
          }
        }

        const latencyMs = finalLatency || Date.now() - startedAt;
        patchAssistant({
          content: accumulated,
          streaming: false,
          latencyMs,
          charCount: accumulated.length,
        });
        appendLog('chat', 'stream_completed', `Flux terminé avec ${agent.name}`, 'ok', {
          agentId: agent.id,
          agentName: agent.name,
          conversationId: convId,
          latencyMs,
          payload: { chars: accumulated.length },
        });
      } else {
        const response = await fetch('/api/proxy/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            url: agent.endpointUrl,
            protocol: agent.protocol,
            messages: historyForApi,
            systemInstruction: agent.systemInstruction,
            maxHistoryTurns: agent.permissions.maxHistoryTurns,
          }),
        });
        const data = (await response.json()) as {
          text?: string;
          error?: string;
          latencyMs?: number;
          status?: number;
        };
        if (!response.ok || data.error) {
          throw new Error(data.error || `HTTP ${response.status}`);
        }
        const text = data.text ?? '';
        const latencyMs = data.latencyMs ?? Date.now() - startedAt;
        patchAssistant({ content: text, streaming: false, latencyMs, charCount: text.length });
        appendLog('chat', 'proxy_completed', `Réponse externe reçue (${agent.protocol})`, 'ok', {
          agentId: agent.id,
          agentName: agent.name,
          conversationId: convId,
          latencyMs,
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        patchAssistant({ streaming: false, latencyMs: Date.now() - startedAt });
        appendLog('system', 'stream_aborted', `Réponse interrompue (${agent.name})`, 'warning', {
          agentId: agent.id,
          agentName: agent.name,
          conversationId: convId,
        });
      } else {
        const message = err instanceof Error ? err.message : 'Erreur inconnue.';
        patchAssistant({
          content: message,
          streaming: false,
          error: true,
          latencyMs: Date.now() - startedAt,
        });
        appendLog('error', 'agent_error', message, 'error', {
          agentId: agent.id,
          agentName: agent.name,
          conversationId: convId,
          latencyMs: Date.now() - startedAt,
        });
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleSend = (
    text: string,
    overrideAgentId?: string,
    attachments?: UploadedAttachment[]
  ) => {
    const agent = overrideAgentId
      ? (agents.find((a) => a.id === overrideAgentId) ?? activeAgent)
      : activeAgent;

    const check = canSendMessage(text, agent, globalPermissions);
    if (!check.allowed) {
      const reason = (lang === 'fr' ? check.reasonFr : check.reasonEn) ?? 'Action bloquée.';
      setPermissionNotice(reason);
      appendLog('permission', 'send_blocked', reason, 'warning', {
        agentId: agent.id,
        agentName: agent.name,
        payload: { length: text.length, protocol: agent.protocol },
      });
      return;
    }

    setPermissionNotice(null);
    const textAttachments = (attachments ?? [])
      .filter((a) => a.kind === 'text' && typeof a.textContent === 'string')
      .map((a) => ({ name: a.name, content: a.textContent! }));
    const binaryAttachments = (attachments ?? [])
      .filter((a) => (a.kind === 'image' || a.kind === 'pdf') && typeof a.base64Data === 'string')
      .map((a) => ({ name: a.name, mimeType: a.mimeType, base64Data: a.base64Data! }));
    const attachmentsMeta: AttachmentMeta[] | undefined = attachments?.length
      ? attachments.map(({ id, name, mimeType, sizeBytes, kind }) => ({
          id,
          name,
          mimeType,
          sizeBytes,
          kind,
        }))
      : undefined;

    const promptForApi = buildPromptWithTextAttachments(text, textAttachments);

    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: now,
      agentId: agent.id,
      agentName: agent.name,
      model: agent.model,
      charCount: text.length,
      attachments: attachmentsMeta,
    };
    const assistantMsgId = `msg-a-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: now,
      agentId: agent.id,
      agentName: agent.name,
      model: agent.model,
      streaming: true,
      charCount: 0,
    };

    let convId = activeConversationId;
    let historyForApi: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    if (!convId || !conversations.some((c) => c.id === convId)) {
      convId = `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: convId,
        title: deriveConversationTitle(text),
        agentId: agent.id,
        createdAt: now,
        updatedAt: now,
        messages: [userMsg, assistantPlaceholder],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(convId);
      historyForApi = [{ role: 'user', content: promptForApi }];
    } else {
      const existing = conversations.find((c) => c.id === convId)!;
      historyForApi = [
        ...existing.messages.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: promptForApi },
      ];
      setConversations((prev) =>
        prev.map((c) =>
          c.id !== convId
            ? c
            : {
                ...c,
                agentId: agent.id,
                updatedAt: now,
                messages: [...c.messages, userMsg, assistantPlaceholder],
              }
        )
      );
    }

    appendLog('chat', 'message_sent', `Message envoyé à ${agent.name} (${text.length} car.${attachmentsMeta?.length ? `, ${attachmentsMeta.length} fichier(s)` : ''})`, 'ok', {
      agentId: agent.id,
      agentName: agent.name,
      conversationId: convId,
      payload: {
        length: text.length,
        streaming: agent.permissions.allowStreaming,
        attachments: attachmentsMeta?.map((a) => a.name),
      },
    });

    void dispatchAgentRequest(convId, historyForApi, assistantMsgId, agent, binaryAttachments);
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  const handleRetry = () => {
    if (!activeConversation) return;
    const lastUser = [...activeConversation.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const cleanMessages = activeConversation.messages.slice(0, -1);
    const assistantMsgId = `msg-a-${Date.now()}`;
    const placeholder: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      agentId: activeAgent.id,
      agentName: activeAgent.name,
      model: activeAgent.model,
      streaming: true,
      charCount: 0,
    };
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== activeConversation.id
          ? c
          : { ...c, updatedAt: new Date().toISOString(), messages: [...cleanMessages, placeholder] }
      )
    );
    const history = cleanMessages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, content: m.content }));
    void dispatchAgentRequest(activeConversation.id, history, assistantMsgId, activeAgent);
  };

  const handleSaveAgent = (saved: AgentConfig) => {
    setAgents((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      return exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [...prev, saved];
    });
    appendLog('system', 'agent_saved', `Agent « ${saved.name} » enregistré`, 'ok', {
      agentId: saved.id,
      agentName: saved.name,
      payload: { protocol: saved.protocol },
    });
  };

  const handleDeleteAgent = (id: string) => {
    const target = agents.find((a) => a.id === id);
    if (!target || target.builtIn) return;
    setAgents((prev) => prev.filter((a) => a.id !== id));
    if (activeAgentId === id) {
      setActiveAgentId(DEFAULT_AGENTS[0].id);
    }
    appendLog('system', 'agent_deleted', `Agent « ${target.name} » supprimé`, 'ok', {
      agentId: id,
      agentName: target.name,
    });
  };

  const handleImportAgents = (incoming: AgentConfig[]) => {
    setAgents((prev) => {
      const ids = new Set(prev.map((a) => a.id));
      const fresh = incoming.filter((a) => !ids.has(a.id));
      return [...prev, ...fresh];
    });
    appendLog('system', 'agents_imported', `${incoming.length} agent(s) importé(s)`, 'ok');
  };

  const handleTestAgent = async (agent: AgentConfig) => {
    try {
      const res = await fetch('/api/proxy/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: agent.endpointUrl, protocol: agent.protocol }),
      });
      const data = (await res.json()) as {
        reachable: boolean;
        latencyMs?: number;
        status?: number;
        error?: string;
      };
      appendLog(
        data.reachable ? 'system' : 'error',
        'endpoint_test',
        data.reachable
          ? `Test OK sur ${agent.name} (HTTP ${data.status ?? 200})`
          : `Test échoué sur ${agent.name}: ${data.error ?? 'inaccessible'}`,
        data.reachable ? 'ok' : 'error',
        { agentId: agent.id, agentName: agent.name, latencyMs: data.latencyMs }
      );
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau';
      appendLog('error', 'endpoint_test', msg, 'error', { agentId: agent.id, agentName: agent.name });
      return { reachable: false, error: msg };
    }
  };

  const handleUpdateAgentPermissions = (
    agentId: string,
    patch: Partial<AgentConfig['permissions']>
  ) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === agentId ? { ...a, permissions: { ...a.permissions, ...patch } } : a))
    );
    const target = agents.find((a) => a.id === agentId);
    appendLog(
      'permission',
      'agent_permission_updated',
      `Permissions mises à jour pour ${target?.name ?? agentId}`,
      'ok',
      { agentId, agentName: target?.name, payload: patch }
    );
  };

  const breadcrumbLabel =
    activeView === 'chat'
      ? activeConversation?.title || activeAgent.name
      : t.nav[activeView];

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F8F9FB] text-slate-900 dark:bg-[#0D1117] dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={setActiveConversationId}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'fr' ? 'en' : 'fr'))}
        theme={theme}
        onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
        logCount={logs.length}
        agentCount={agents.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="no-print flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-6 dark:border-[#262C36] dark:bg-[#161B22]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden whitespace-nowrap font-medium text-slate-500 sm:inline dark:text-slate-400">
                {t.brand}
              </span>
              <span className="hidden text-slate-300 sm:inline dark:text-slate-600">/</span>
              <span className="truncate font-semibold text-slate-900 dark:text-white">
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          {activeView === 'chat' && (
            <div className="flex shrink-0 items-center gap-2">
              <label htmlFor="active-agent-select" className="sr-only">
                {t.activeAgent}
              </label>
              <div className="relative hidden sm:block">
                <select
                  id="active-agent-select"
                  value={activeAgent.id}
                  onChange={(e) => setActiveAgentId(e.target.value)}
                  className="max-w-[200px] appearance-none truncate rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              </div>

              <input
                ref={headerImportRef}
                type="file"
                accept="application/json,.json"
                onChange={handleHeaderUploadFile}
                className="hidden"
                data-testid="header-upload-input"
              />
              <button
                type="button"
                onClick={() => headerImportRef.current?.click()}
                title={t.importChat}
                aria-label={t.importChat}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.upload}</span>
              </button>

              <div className="relative" ref={downloadMenuRef}>
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((v) => !v)}
                  aria-expanded={downloadMenuOpen}
                  aria-haspopup="menu"
                  aria-label={t.download}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.download}</span>
                  <ChevronDown className="h-3 w-3 opacity-80" />
                </button>

                {downloadMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-30 mt-1.5 w-60 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-[#262C36] dark:bg-[#161B22]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!activeConversation}
                      onClick={handleExportActiveConversation}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.downloadConvMd}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!activeConversation}
                      onClick={handleExportActiveConversationJson}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.downloadConvJson}</span>
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-[#262C36]" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled={conversations.length === 0}
                      onClick={handleExportAllHistoryJson}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.downloadAllJson}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportFullConfigJson}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.downloadConfigJson}</span>
                    </button>
                  </div>
                )}
              </div>

              {activeConversation && (
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(activeConversation.id)}
                  aria-label={t.deleteChat}
                  title={t.deleteChat}
                  className="hidden rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-600 md:inline-flex dark:border-[#262C36] dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </header>

        {transferNotice && (
          <div
            role={transferNotice.kind === 'error' ? 'alert' : 'status'}
            className={`no-print flex items-center justify-between gap-3 border-b px-4 py-2 text-xs md:px-6 ${
              transferNotice.kind === 'ok'
                ? 'border-teal-200 bg-teal-50 text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
            }`}
          >
            <span>{transferNotice.text}</span>
            <button
              type="button"
              onClick={() => setTransferNotice(null)}
              aria-label={t.close}
              className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="min-h-0 flex-1 overflow-hidden">
          {activeView === 'chat' && (
            <ChatView
              conversation={activeConversation}
              agents={agents}
              activeAgent={activeAgent}
              globalPermissions={globalPermissions}
              isStreaming={isStreaming}
              permissionNotice={permissionNotice}
              onDismissNotice={() => setPermissionNotice(null)}
              onSend={handleSend}
              onStop={handleStop}
              onRetry={handleRetry}
              onSelectAgent={setActiveAgentId}
              recentLogs={logs}
              lang={lang}
            />
          )}
          {activeView === 'agents' && (
            <AgentsView
              agents={agents}
              activeAgentId={activeAgent.id}
              onSelectActiveAgent={(id) => {
                setActiveAgentId(id);
                setActiveView('chat');
              }}
              onSaveAgent={handleSaveAgent}
              onDeleteAgent={handleDeleteAgent}
              onImportAgents={handleImportAgents}
              onTestAgent={handleTestAgent}
              lang={lang}
            />
          )}
          {activeView === 'logs' && (
            <LogsView
              logs={logs}
              onClearLogs={() => setLogs([])}
              lang={lang}
            />
          )}
          {activeView === 'permissions' && (
            <PermissionsView
              agents={agents}
              globalPermissions={globalPermissions}
              onUpdateGlobal={(next) => {
                setGlobalPermissions(next);
                appendLog('permission', 'global_permissions_updated', 'Permissions globales modifiées', 'ok');
              }}
              onUpdateAgentPermissions={handleUpdateAgentPermissions}
              lang={lang}
            />
          )}
          {activeView === 'distribution' && (
            <DistributionView
              agents={agents}
              globalPermissions={globalPermissions}
              lang={lang}
            />
          )}
        </main>
      </div>
    </div>
  );
}
