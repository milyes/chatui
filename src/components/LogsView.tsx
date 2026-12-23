import { useState } from 'react';
import { Download, Search, Trash2, X } from 'lucide-react';
import { COPY } from '../data/defaults';
import type { FlowLogEntry, Language, LogCategory } from '../types';
import { filterLogs, formatLatencyMs, formatShortTime } from '../utils/chatLogic';

interface LogsViewProps {
  logs: FlowLogEntry[];
  onClearLogs: () => void;
  lang: Language;
}

export function LogsView({ logs, onClearLogs, lang }: LogsViewProps) {
  const t = COPY[lang];
  const [category, setCategory] = useState<LogCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState<FlowLogEntry | null>(null);

  const filtered = filterLogs(logs, category, query);

  const categories: Array<{ id: LogCategory | 'all'; labelFr: string; labelEn: string }> = [
    { id: 'all', labelFr: 'Tous', labelEn: 'All' },
    { id: 'chat', labelFr: 'Chat', labelEn: 'Chat' },
    { id: 'system', labelFr: 'Système', labelEn: 'System' },
    { id: 'permission', labelFr: 'Permissions', labelEn: 'Permissions' },
    { id: 'error', labelFr: 'Erreurs', labelEn: 'Errors' },
  ];

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `universal-chat-ui-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden px-4 py-6 md:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col min-h-0">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-[#262C36]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {t.nav.logs}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Journal réel des requêtes, réponses streaming, tests d’endpoints et contrôles de permissions.'
                : 'Real event log of requests, streaming completions, endpoint tests, and permission checks.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.exportJson}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedLog(null);
                onClearLogs();
              }}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-[#262C36] dark:bg-[#161B22] dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.clearLogs}</span>
            </button>
          </div>
        </div>

        <div className="my-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#161B22]">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === cat.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {lang === 'fr' ? cat.labelFr : cat.labelEn}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === 'fr' ? 'Filtrer les événements…' : 'Filter events…'}
              aria-label={lang === 'fr' ? 'Filtrer les événements' : 'Filter events'}
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#161B22] dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-[#262C36] dark:bg-[#161B22]">
          {filtered.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.noLogsYet}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {t.noLogsSubtitle}
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{lang === 'fr' ? 'Heure' : 'Time'}</th>
                  <th className="px-4 py-2.5 font-medium">{lang === 'fr' ? 'Événement' : 'Event'}</th>
                  <th className="px-4 py-2.5 font-medium">Agent</th>
                  <th className="px-4 py-2.5 font-medium">{lang === 'fr' ? 'Détail' : 'Summary'}</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    {lang === 'fr' ? 'Latence' : 'Latency'}
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    {lang === 'fr' ? 'Statut' : 'Status'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#262C36]">
                {filtered.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => setSelectedLog(entry)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatShortTime(entry.timestamp, lang)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-800 dark:text-slate-200">
                      {entry.event}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-slate-300">
                      {entry.agentName || '—'}
                    </td>
                    <td className="max-w-xs truncate px-4 py-2.5 text-slate-600 dark:text-slate-400">
                      {entry.summary}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatLatencyMs(entry.latencyMs)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium">
                      <span
                        className={
                          entry.status === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entry.status === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {entry.status === 'ok'
                          ? 'OK'
                          : entry.status === 'warning'
                            ? lang === 'fr'
                              ? 'Bloqué'
                              : 'Warn'
                            : lang === 'fr'
                              ? 'Erreur'
                              : 'Error'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-detail-title"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#262C36] dark:bg-[#161B22]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#262C36]">
              <h2 id="log-detail-title" className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                {selectedLog.event}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label={t.close}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100 dark:border-slate-700">
                <code>{JSON.stringify(selectedLog, null, 2)}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
