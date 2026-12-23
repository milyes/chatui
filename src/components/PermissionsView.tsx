import type { AgentConfig, AgentProtocol, GlobalPermissions, Language } from '../types';
import { computePermissionsSummary } from '../utils/chatLogic';

interface PermissionsViewProps {
  agents: AgentConfig[];
  globalPermissions: GlobalPermissions;
  onUpdateGlobal: (next: GlobalPermissions) => void;
  onUpdateAgentPermissions: (agentId: string, patch: Partial<AgentConfig['permissions']>) => void;
  lang: Language;
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161B22] ${
        checked ? 'bg-teal-700 dark:bg-teal-500' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function PermissionsView({
  agents,
  globalPermissions,
  onUpdateGlobal,
  onUpdateAgentPermissions,
  lang,
}: PermissionsViewProps) {
  const summary = computePermissionsSummary(agents, globalPermissions);
  const protocols: Array<{ id: AgentProtocol; label: string }> = [
    { id: 'builtin', label: lang === 'fr' ? 'Agents intégrés' : 'Built-in agents' },
    { id: 'fastapi', label: 'FastAPI REST' },
    { id: 'langchain', label: 'LangChain /invoke' },
    { id: 'openai', label: 'OpenAI-compatible' },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-[#262C36]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Contrôle des permissions' : 'Permission controls'}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Chaque règle définie ici est appliquée immédiatement avant tout envoi vers un agent et tracée dans Flux & Logs.'
                : 'Every rule defined here is enforced immediately before dispatching any request and logged in Flows & Logs.'}
            </p>
          </div>
          <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-white">
              {summary.activeAgents}
            </span>{' '}
            {lang === 'fr' ? 'actifs' : 'active'}
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {summary.blockedAgents}
            </span>{' '}
            {lang === 'fr' ? 'bloqués' : 'blocked'}
          </div>
        </div>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Règles globales' : 'Global rules'}
          </h2>
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white dark:divide-[#262C36] dark:border-[#262C36] dark:bg-[#161B22]">
            <div className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {lang === 'fr'
                    ? 'Autoriser les appels vers des agents externes'
                    : 'Allow requests to external agents'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Active ou suspend la passerelle serveur vers les endpoints FastAPI/LangChain/REST.'
                    : 'Enables or suspends the server gateway to FastAPI/LangChain/REST endpoints.'}
                </p>
              </div>
              <Toggle
                checked={globalPermissions.allowExternalAgents}
                onChange={(v) => onUpdateGlobal({ ...globalPermissions, allowExternalAgents: v })}
                label="Autoriser les agents externes"
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Journalisation des événements' : 'Event logging'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Enregistre les requêtes, latences, erreurs et blocages dans Flux & Logs.'
                    : 'Records requests, latencies, errors, and blocks inside Flows & Logs.'}
                </p>
              </div>
              <Toggle
                checked={globalPermissions.recordEventLogs}
                onChange={(v) => onUpdateGlobal({ ...globalPermissions, recordEventLogs: v })}
                label="Journalisation des événements"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {lang === 'fr'
                    ? 'Limite globale de caractères par prompt'
                    : 'Global prompt character limit'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Bloque tout message dépassant ce plafond avant l’envoi.'
                    : 'Blocks any message exceeding this cap prior to dispatch.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={20}
                  max={32000}
                  step={20}
                  aria-label="Valeur limite globale de caractères"
                  value={globalPermissions.globalMaxPromptChars}
                  onChange={(e) => {
                    const num = Math.max(20, Math.min(32000, Number(e.target.value) || 20));
                    onUpdateGlobal({ ...globalPermissions, globalMaxPromptChars: num });
                  }}
                  className="w-24 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                />
                <Toggle
                  checked={globalPermissions.enforcePromptLimit}
                  onChange={(v) => onUpdateGlobal({ ...globalPermissions, enforcePromptLimit: v })}
                  label="Appliquer la limite globale de caractères"
                />
              </div>
            </div>

            <div className="p-4">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Protocoles autorisés' : 'Allowed protocols'}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {protocols.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-700 dark:border-[#262C36] dark:text-slate-300"
                  >
                    <span>{p.label}</span>
                    <Toggle
                      checked={globalPermissions.allowedProtocols[p.id]}
                      onChange={(v) =>
                        onUpdateGlobal({
                          ...globalPermissions,
                          allowedProtocols: { ...globalPermissions.allowedProtocols, [p.id]: v },
                        })
                      }
                      label={`Protocole ${p.label}`}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Permissions par agent' : 'Per-agent permissions'}
          </h2>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-[#262C36] dark:bg-[#161B22]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Agent</th>
                  <th className="px-4 py-2.5 font-medium">{lang === 'fr' ? 'Envoi' : 'Send'}</th>
                  <th className="px-4 py-2.5 font-medium">Streaming</th>
                  <th className="px-4 py-2.5 font-medium">{lang === 'fr' ? 'Logs' : 'Logs'}</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    {lang === 'fr' ? 'Tours max' : 'Max turns'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#262C36]">
                {agents.map((agent) => (
                  <tr key={agent.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{agent.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{agent.protocol}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={agent.permissions.allowSend}
                        onChange={(v) => onUpdateAgentPermissions(agent.id, { allowSend: v })}
                        label={`Autoriser l'envoi vers ${agent.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={agent.permissions.allowStreaming}
                        onChange={(v) => onUpdateAgentPermissions(agent.id, { allowStreaming: v })}
                        label={`Autoriser le streaming pour ${agent.name}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={agent.permissions.allowLogging}
                        onChange={(v) => onUpdateAgentPermissions(agent.id, { allowLogging: v })}
                        label={`Autoriser les logs pour ${agent.name}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        aria-label={`Tours maximum pour ${agent.name}`}
                        value={agent.permissions.maxHistoryTurns}
                        onChange={(e) => {
                          const num = Math.max(1, Math.min(40, Number(e.target.value) || 1));
                          onUpdateAgentPermissions(agent.id, { maxHistoryTurns: num });
                        }}
                        className="w-16 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
