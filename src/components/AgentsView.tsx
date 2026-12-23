import { useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Pencil,
  Plug,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COPY } from '../data/defaults';
import type { AgentConfig, AgentProtocol, Language } from '../types';
import {
  buildCurlSnippet,
  buildFastApiSnippet,
  formatLatencyMs,
  validateAgentUrl,
} from '../utils/chatLogic';

interface AgentsViewProps {
  agents: AgentConfig[];
  activeAgentId: string;
  onSelectActiveAgent: (id: string) => void;
  onSaveAgent: (agent: AgentConfig) => void;
  onDeleteAgent: (id: string) => void;
  onImportAgents: (agents: AgentConfig[]) => void;
  onTestAgent: (agent: AgentConfig) => Promise<{ reachable: boolean; latencyMs?: number; status?: number; error?: string }>;
  lang: Language;
}

interface AgentFormState {
  id?: string;
  name: string;
  role: string;
  description: string;
  protocol: AgentProtocol;
  model: string;
  endpointUrl: string;
  systemInstruction: string;
}

const EMPTY_FORM: AgentFormState = {
  name: '',
  role: 'Agent externe REST',
  description: '',
  protocol: 'fastapi',
  model: 'custom-endpoint',
  endpointUrl: '',
  systemInstruction: 'Tu es un agent connecté à Universal Chat UI.',
};

export function AgentsView({
  agents,
  activeAgentId,
  onSelectActiveAgent,
  onSaveAgent,
  onDeleteAgent,
  onImportAgents,
  onTestAgent,
  lang,
}: AgentsViewProps) {
  const t = COPY[lang];
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AgentFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingBuiltIn, setEditingBuiltIn] = useState(false);
  const [snippetAgent, setSnippetAgent] = useState<AgentConfig | null>(null);
  const [snippetTab, setSnippetTab] = useState<'curl' | 'python'>('curl');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testFeedback, setTestFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditingBuiltIn(false);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (agent: AgentConfig) => {
    setForm({
      id: agent.id,
      name: agent.name,
      role: lang === 'fr' ? agent.roleFr : agent.roleEn,
      description: lang === 'fr' ? agent.descriptionFr : agent.descriptionEn,
      protocol: agent.protocol,
      model: agent.model,
      endpointUrl: agent.endpointUrl,
      systemInstruction: agent.systemInstruction,
    });
    setEditingBuiltIn(agent.builtIn);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setFormError(lang === 'fr' ? 'Le nom de l’agent est requis.' : 'Agent name is required.');
      return;
    }

    if (!editingBuiltIn) {
      const urlCheck = validateAgentUrl(form.endpointUrl);
      if (!urlCheck.valid) {
        setFormError(urlCheck.error ?? 'URL invalide.');
        return;
      }
    }

    const existing = form.id ? agents.find((a) => a.id === form.id) : undefined;
    const saved: AgentConfig = {
      id: existing?.id ?? `custom-${Date.now()}`,
      name,
      roleFr: form.role.trim() || (existing?.roleFr ?? 'Agent externe'),
      roleEn: form.role.trim() || (existing?.roleEn ?? 'External agent'),
      descriptionFr: form.description.trim() || (existing?.descriptionFr ?? ''),
      descriptionEn: form.description.trim() || (existing?.descriptionEn ?? ''),
      protocol: editingBuiltIn ? 'builtin' : form.protocol,
      model: form.model.trim() || (editingBuiltIn ? 'gemini-helium' : 'custom'),
      endpointUrl: editingBuiltIn ? '' : form.endpointUrl.trim(),
      systemInstruction: form.systemInstruction.trim(),
      builtIn: editingBuiltIn,
      permissions: existing?.permissions ?? {
        allowSend: true,
        allowStreaming: false,
        allowLogging: true,
        allowExternalProxy: true,
        maxPromptChars: 4000,
        maxHistoryTurns: 12,
      },
    };
    onSaveAgent(saved);
    setFormOpen(false);
    setFormError(null);
  };

  const handleTest = async (agent: AgentConfig) => {
    setTestingId(agent.id);
    const result = await onTestAgent(agent);
    setTestingId(null);
    setTestFeedback((prev) => ({
      ...prev,
      [agent.id]: {
        ok: result.reachable,
        text: result.reachable
          ? `HTTP ${result.status ?? 200} · ${formatLatencyMs(result.latencyMs)}`
          : result.error || (lang === 'fr' ? 'Inaccessible' : 'Unreachable'),
      },
    }));
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(agents, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'universal-chat-ui-agents.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is AgentConfig =>
            item &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            !item.builtIn &&
            typeof item.endpointUrl === 'string' &&
            validateAgentUrl(item.endpointUrl).valid
        );
        if (valid.length > 0) {
          onImportAgents(valid);
        }
      }
    } catch {
      // Ignore malformed import file
    } finally {
      e.target.value = '';
    }
  };

  const copySnippet = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-[#262C36]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Agents connectés' : 'Connected agents'}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Gérez les agents intégrés et raccordez vos propres services FastAPI, LangChain ou REST compatibles.'
                : 'Manage built-in agents and wire your own FastAPI, LangChain, or compatible REST endpoints.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t.importJson}</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.exportJson}</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addAgent}</span>
            </button>
          </div>
        </div>

        <div className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-[#262C36] dark:border-[#262C36] dark:bg-[#161B22]">
          {agents.map((agent) => {
            const isSelected = agent.id === activeAgentId;
            const fb = testFeedback[agent.id];
            return (
              <div
                key={agent.id}
                className="flex flex-col gap-4 p-4 md:flex-row md:items-start md:justify-between md:p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                      {agent.name}
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'fr' ? agent.roleFr : agent.roleEn}
                    </span>
                    <span aria-hidden="true" className="text-xs text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {agent.protocol} / {agent.model}
                    </span>
                  </div>
                  <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                    {lang === 'fr' ? agent.descriptionFr : agent.descriptionEn}
                  </p>
                  {agent.endpointUrl && (
                    <p className="mt-1.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                      {agent.endpointUrl}
                    </p>
                  )}
                  {fb && (
                    <p
                      className={`mt-2 font-mono text-xs ${
                        fb.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {fb.ok ? 'OK — ' : 'Erreur — '}
                      {fb.text}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectActiveAgent(agent.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-teal-700 text-white dark:bg-teal-600'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isSelected
                      ? lang === 'fr'
                        ? 'Actif'
                        : 'Active'
                      : lang === 'fr'
                        ? 'Utiliser'
                        : 'Use'}
                  </button>
                  {!agent.builtIn && (
                    <button
                      type="button"
                      onClick={() => handleTest(agent)}
                      disabled={testingId === agent.id}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Plug className="h-3.5 w-3.5" />
                      <span>{testingId === agent.id ? '…' : t.testConnection}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSnippetAgent(agent);
                      setSnippetTab('curl');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{t.snippets}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(agent)}
                    aria-label={`${t.editAgent} ${agent.name}`}
                    className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {!agent.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeleteAgent(agent.id)}
                      aria-label={`${t.deleteAgent} ${agent.name}`}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agent-form-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#262C36] dark:bg-[#161B22]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#262C36]">
              <h2 id="agent-form-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {form.id ? t.editAgent : t.addAgent}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label={t.close}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label htmlFor="agent-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Nom de l’agent' : 'Agent name'}
                </label>
                <input
                  id="agent-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Mon agent FastAPI"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="agent-role" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'fr' ? 'Rôle court' : 'Short role'}
                  </label>
                  <input
                    id="agent-role"
                    type="text"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                  />
                </div>
                {!editingBuiltIn && (
                  <div>
                    <label htmlFor="agent-protocol" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'fr' ? 'Protocole' : 'Protocol'}
                    </label>
                    <select
                      id="agent-protocol"
                      value={form.protocol}
                      onChange={(e) => setForm({ ...form, protocol: e.target.value as AgentProtocol })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                    >
                      <option value="fastapi">FastAPI REST</option>
                      <option value="langchain">LangChain /invoke</option>
                      <option value="openai">OpenAI-compatible</option>
                    </select>
                  </div>
                )}
              </div>

              {!editingBuiltIn && (
                <div>
                  <label htmlFor="agent-url" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'fr' ? 'URL de l’endpoint public' : 'Public endpoint URL'}
                  </label>
                  <input
                    id="agent-url"
                    type="text"
                    value={form.endpointUrl}
                    onChange={(e) => {
                      setForm({ ...form, endpointUrl: e.target.value });
                      if (formError) setFormError(null);
                    }}
                    placeholder="https://api.example.com/v1/chat"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'fr'
                      ? 'Seules les URL http(s) publiques sont acceptées par la passerelle serveur.'
                      : 'Only public http(s) URLs are allowed by the server gateway.'}
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="agent-desc" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Description' : 'Description'}
                </label>
                <input
                  id="agent-desc"
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="agent-sys" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'fr' ? 'Instruction système' : 'System instruction'}
                </label>
                <textarea
                  id="agent-sys"
                  rows={3}
                  value={form.systemInstruction}
                  onChange={(e) => setForm({ ...form, systemInstruction: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>

              {formError && (
                <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#262C36]">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {snippetAgent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="snippet-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#262C36] dark:bg-[#161B22]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#262C36]">
              <h2 id="snippet-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {t.snippets} — {snippetAgent.name}
              </h2>
              <button
                type="button"
                onClick={() => setSnippetAgent(null)}
                aria-label={t.close}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#0D1117]">
                  <button
                    type="button"
                    onClick={() => setSnippetTab('curl')}
                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                      snippetTab === 'curl'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    cURL
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnippetTab('python')}
                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                      snippetTab === 'python'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Python FastAPI
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    copySnippet(
                      snippetTab === 'curl'
                        ? buildCurlSnippet(snippetAgent)
                        : buildFastApiSnippet(snippetAgent)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copiedSnippet ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSnippet ? t.copied : t.copy}</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-700">
                <code>
                  {snippetTab === 'curl'
                    ? buildCurlSnippet(snippetAgent)
                    : buildFastApiSnippet(snippetAgent)}
                </code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
