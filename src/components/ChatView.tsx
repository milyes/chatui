import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Copy,
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  PanelRight,
  RotateCcw,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { COPY, STARTER_PROMPTS } from '../data/defaults';
import type {
  AgentConfig,
  Conversation,
  FlowLogEntry,
  GlobalPermissions,
  Language,
  UploadedAttachment,
} from '../types';
import {
  canSendMessage,
  classifyUploadFile,
  formatFileSize,
  formatLatencyMs,
  formatShortTime,
  MAX_ATTACHMENTS_PER_MESSAGE,
  sanitizeFilename,
} from '../utils/chatLogic';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatViewProps {
  conversation: Conversation | null;
  agents: AgentConfig[];
  activeAgent: AgentConfig;
  globalPermissions: GlobalPermissions;
  isStreaming: boolean;
  permissionNotice: string | null;
  onDismissNotice: () => void;
  onSend: (text: string, overrideAgentId?: string, attachments?: UploadedAttachment[]) => void;
  onStop: () => void;
  onRetry: () => void;
  onSelectAgent: (id: string) => void;
  recentLogs: FlowLogEntry[];
  lang: Language;
}

export function ChatView({
  conversation,
  agents,
  activeAgent,
  globalPermissions,
  isStreaming,
  permissionNotice,
  onDismissNotice,
  onSend,
  onStop,
  onRetry,
  onSelectAgent,
  recentLogs,
  lang,
}: ChatViewProps) {
  const t = COPY[lang];
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [showInspector, setShowInspector] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const effectiveLimit = globalPermissions.enforcePromptLimit
    ? Math.min(activeAgent.permissions.maxPromptChars, globalPermissions.globalMaxPromptChars)
    : activeAgent.permissions.maxPromptChars;

  const permissionCheck = canSendMessage(draft || ' ', activeAgent, globalPermissions);
  const sendBlockedByConfig =
    !activeAgent.permissions.allowSend ||
    !globalPermissions.allowedProtocols[activeAgent.protocol] ||
    (!activeAgent.builtIn && !globalPermissions.allowExternalAgents);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation?.messages.length, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
      reader.readAsDataURL(file);
    });

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    setAttachError(null);
    const remaining = MAX_ATTACHMENTS_PER_MESSAGE - attachments.length;
    if (remaining <= 0) {
      setAttachError(
        lang === 'fr'
          ? `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} fichiers joints par message.`
          : `Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} files attached per message.`
      );
      return;
    }

    const nextItems: UploadedAttachment[] = [];
    for (const file of files.slice(0, remaining)) {
      const check = classifyUploadFile(file.name, file.type, file.size);
      if (!check.valid || !check.kind) {
        setAttachError(lang === 'fr' ? (check.errorFr ?? 'Fichier refusé.') : (check.errorEn ?? 'File rejected.'));
        continue;
      }

      if (check.kind === 'image' || check.kind === 'pdf') {
        if (!activeAgent.builtIn) {
          setAttachError(
            lang === 'fr'
              ? `Les pièces jointes image/PDF nécessitent un agent intégré (les endpoints externes acceptent les fichiers texte/code).`
              : `Image/PDF attachments require a built-in agent (external endpoints accept text/code files).`
          );
          continue;
        }
        try {
          const base64Data = await readFileAsBase64(file);
          nextItems.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType:
              file.type ||
              (check.kind === 'pdf'
                ? 'application/pdf'
                : file.name.toLowerCase().endsWith('.png')
                  ? 'image/png'
                  : file.name.toLowerCase().endsWith('.webp')
                    ? 'image/webp'
                    : 'image/jpeg'),
            sizeBytes: file.size,
            kind: check.kind,
            base64Data,
          });
        } catch {
          setAttachError(lang === 'fr' ? `Impossible de lire « ${file.name} ».` : `Failed to read "${file.name}".`);
        }
      } else {
        try {
          const textContent = await file.text();
          nextItems.push({
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: file.type || 'text/plain',
            sizeBytes: file.size,
            kind: 'text',
            textContent,
          });
        } catch {
          setAttachError(lang === 'fr' ? `Impossible de lire « ${file.name} ».` : `Failed to read "${file.name}".`);
        }
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems].slice(0, MAX_ATTACHMENTS_PER_MESSAGE));
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setAttachError(null);
  };

  const handleDownloadMessage = (id: string, agentName: string, content: string) => {
    const filename = `${sanitizeFilename(agentName)}-${id.slice(-6)}.md`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isStreaming) return;
    const rawText = draft.trim();
    const fallbackPrompt =
      attachments.length > 0
        ? lang === 'fr'
          ? 'Analyse les fichiers joints.'
          : 'Analyze the attached files.'
        : '';
    const text = rawText || fallbackPrompt;
    if (!text) return;
    const check = canSendMessage(text, activeAgent, globalPermissions);
    onSend(text, undefined, attachments.length > 0 ? attachments : undefined);
    if (check.allowed) {
      setDraft('');
      setAttachments([]);
      setAttachError(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const messages = conversation?.messages ?? [];
  const starters = STARTER_PROMPTS[lang];

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto max-w-3xl">
            {messages.length === 0 ? (
              <div className="pt-8 md:pt-14">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {activeAgent.name} · {lang === 'fr' ? activeAgent.roleFr : activeAgent.roleEn}
                </p>
                <h1 className="mt-2 max-w-xl text-balance text-2xl font-semibold leading-[1.15] tracking-[-0.015em] text-slate-900 md:text-3xl dark:text-white">
                  {t.emptyTitle}
                </h1>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {t.emptySubtitle}
                </p>

                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  {starters.map((starter) => {
                    const targetAgent = agents.find((a) => a.id === starter.agentId);
                    return (
                      <button
                        key={starter.title}
                        type="button"
                        onClick={() => {
                          if (targetAgent) {
                            onSelectAgent(targetAgent.id);
                          }
                          onSend(starter.prompt, targetAgent?.id);
                        }}
                        className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-teal-600/60 hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-[#262C36] dark:bg-[#161B22] dark:hover:border-teal-500/60 dark:hover:bg-slate-800/60"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {starter.title}
                          </p>
                          <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            {starter.prompt}
                          </p>
                        </div>
                        <span className="mt-3 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                          {targetAgent?.name ?? activeAgent.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-6" data-testid="message-list">
                {messages.map((msg, index) => {
                  const isUser = msg.role === 'user';
                  const isLast = index === messages.length - 1;
                  return (
                    <article
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {isUser ? (lang === 'fr' ? 'Vous' : 'You') : msg.agentName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatShortTime(msg.timestamp, lang)}</span>
                        {!isUser && msg.latencyMs !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatLatencyMs(msg.latencyMs)}
                            </span>
                          </>
                        )}
                      </div>

                      {isUser ? (
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-3 text-[15px] leading-relaxed text-white dark:bg-teal-700">
                          {msg.attachments && msg.attachments.length > 0 && (
                            <ul className="mb-2 flex flex-wrap gap-2 text-xs text-slate-200">
                              {msg.attachments.map((att) => (
                                <li
                                  key={att.id}
                                  className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-white/10 px-2 py-1 font-mono text-[11px]"
                                >
                                  {att.kind === 'image' ? (
                                    <ImageIcon className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <FileText className="h-3 w-3 shrink-0" />
                                  )}
                                  <span className="max-w-[180px] truncate">{att.name}</span>
                                  <span className="opacity-75">{formatFileSize(att.sizeBytes)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      ) : msg.error ? (
                        <div className="w-full rounded-lg border border-red-200 bg-red-50/80 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium">
                                {lang === 'fr'
                                  ? 'Erreur lors de la réponse de l’agent'
                                  : 'Agent response error'}
                              </p>
                              <p className="mt-1 text-red-800 dark:text-red-300">{msg.content}</p>
                              {isLast && (
                                <button
                                  type="button"
                                  onClick={onRetry}
                                  className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  {t.retry}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3.5 text-slate-800 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-100">
                          {msg.content ? (
                            <MarkdownRenderer content={msg.content} />
                          ) : msg.streaming ? (
                            <p className="text-sm text-slate-400 dark:text-slate-500">
                              {lang === 'fr' ? 'Réponse en cours…' : 'Generating response…'}
                            </p>
                          ) : (
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {lang === 'fr' ? 'Aucune réponse reçue.' : 'No response received.'}
                            </p>
                          )}
                          {!msg.streaming && msg.content && (
                            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400 dark:border-[#262C36] dark:text-slate-500">
                              <span className="font-mono">
                                {msg.model} · {msg.content.length} car.
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadMessage(msg.id, msg.agentName, msg.content)}
                                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  aria-label={`${t.downloadMsg} la réponse (${msg.agentName})`}
                                >
                                  <Download className="h-3 w-3" />
                                  <span>{t.downloadMsg}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyMessage(msg.id, msg.content)}
                                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                  aria-label="Copier la réponse"
                                >
                                  {copiedId === msg.id ? (
                                    <Check className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedId === msg.id ? t.copied : t.copy}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
                <div ref={endRef} />
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 bg-white px-4 py-3 md:px-8 dark:border-[#262C36] dark:bg-[#161B22]">
          <div className="mx-auto max-w-3xl">
            {(permissionNotice || sendBlockedByConfig) && (
              <div
                role="alert"
                className="mb-2.5 flex items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {permissionNotice ||
                      (lang === 'fr' ? permissionCheck.reasonFr : permissionCheck.reasonEn)}
                  </span>
                </span>
                {permissionNotice && (
                  <button
                    type="button"
                    onClick={onDismissNotice}
                    className="text-xs font-medium underline underline-offset-2"
                  >
                    OK
                  </button>
                )}
              </div>
            )}

            {attachError && (
              <div
                role="alert"
                className="mb-2.5 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{attachError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAttachError(null)}
                  className="text-xs font-medium underline underline-offset-2"
                >
                  OK
                </button>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 focus-within:border-teal-600 focus-within:bg-white focus-within:ring-1 focus-within:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:focus-within:border-teal-500"
            >
              {attachments.length > 0 && (
                <ul className="flex flex-wrap gap-2 px-1 pt-0.5" data-testid="composer-attachments">
                  {attachments.map((att) => (
                    <li
                      key={att.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-200"
                    >
                      {att.kind === 'image' ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                      )}
                      <span className="max-w-[180px] truncate font-medium">{att.name}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatFileSize(att.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        aria-label={`Retirer ${att.name}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (permissionNotice) onDismissNotice();
                }}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder={t.placeholder}
                aria-label={t.placeholder}
                className="max-h-44 w-full resize-none bg-transparent px-1.5 py-1 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-[#262C36]">
                <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.markdown,.json,.csv,.log,.py,.ts,.tsx,.js,.jsx,.mjs,.css,.html,.xml,.yaml,.yml,.sh,.sql,.toml,.ini,.pdf,.png,.jpg,.jpeg,.webp,text/*,application/json,application/pdf,image/png,image/jpeg,image/webp"
                    onChange={handleAttachFiles}
                    className="hidden"
                    data-testid="composer-upload-input"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title={t.attachFile}
                    aria-label={t.attachFile}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t.upload}</span>
                  </button>
                  <span className="hidden truncate font-medium text-slate-700 sm:inline dark:text-slate-300">
                    {activeAgent.name}
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span
                    className={`font-mono tabular-nums ${
                      draft.length > effectiveLimit
                        ? 'font-semibold text-red-600 dark:text-red-400'
                        : ''
                    }`}
                  >
                    {draft.length} / {effectiveLimit}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInspector((v) => !v)}
                    aria-pressed={showInspector}
                    className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors sm:inline-flex ${
                      showInspector
                        ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-300'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <PanelRight className="h-3.5 w-3.5" />
                    <span>{t.flowInspector}</span>
                  </button>

                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={onStop}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>{t.stop}</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!draft.trim() && attachments.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span>{t.send}</span>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {showInspector && (
        <aside className="hidden w-80 shrink-0 flex-col border-l border-slate-200 bg-white xl:flex dark:border-[#262C36] dark:bg-[#161B22]">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-[#262C36]">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
              {t.flowInspector}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {activeAgent.protocol} · {activeAgent.model}
            </p>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="space-y-3 text-xs">
              <div className="border-b border-slate-100 pb-3 dark:border-[#262C36]">
                <p className="font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Permissions actives' : 'Active permissions'}
                </p>
                <dl className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-400">
                  <div className="flex justify-between">
                    <dt>{lang === 'fr' ? 'Envoi' : 'Send'}</dt>
                    <dd className="font-mono">
                      {activeAgent.permissions.allowSend && !sendBlockedByConfig ? 'OK' : 'BLOQUÉ'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Streaming SSE</dt>
                    <dd className="font-mono">
                      {activeAgent.permissions.allowStreaming ? 'ON' : 'OFF'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{lang === 'fr' ? 'Limite caractères' : 'Char limit'}</dt>
                    <dd className="font-mono tabular-nums">{effectiveLimit}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{lang === 'fr' ? 'Contexte max' : 'Max history'}</dt>
                    <dd className="font-mono tabular-nums">
                      {activeAgent.permissions.maxHistoryTurns}
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <p className="mb-2 font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Derniers événements' : 'Recent events'}
                </p>
                {recentLogs.length === 0 ? (
                  <p className="text-slate-400 dark:text-slate-500">{t.noLogsYet}</p>
                ) : (
                  <ul className="space-y-2">
                    {recentLogs.slice(0, 8).map((log) => (
                      <li
                        key={log.id}
                        className="rounded-md border border-slate-100 bg-slate-50 p-2.5 dark:border-[#262C36] dark:bg-[#0D1117]"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                            {log.event}
                          </span>
                          <span className="tabular-nums text-slate-400">
                            {formatShortTime(log.timestamp, lang)}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-400">{log.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
