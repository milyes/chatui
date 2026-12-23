import {
  Activity,
  Bot,
  ExternalLink,
  MessageSquare,
  Moon,
  Package,
  Plus,
  Search,
  Shield,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AUTHOR_ORCID_ID, AUTHOR_ORCID_URL, COPY } from '../data/defaults';
import type { Conversation, Language, ThemeMode, ViewId } from '../types';
import { filterConversations, formatShortTime } from '../utils/chatLogic';

interface SidebarProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  lang: Language;
  onToggleLang: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  logCount: number;
  agentCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  searchQuery,
  onSearchChange,
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
  logCount,
  agentCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const t = COPY[lang];
  const filtered = filterConversations(conversations, searchQuery);

  const navItems: Array<{ id: ViewId; label: string; icon: typeof MessageSquare; count?: number }> = [
    { id: 'chat', label: t.nav.chat, icon: MessageSquare },
    { id: 'agents', label: t.nav.agents, icon: Bot, count: agentCount },
    { id: 'logs', label: t.nav.logs, icon: Activity, count: logCount },
    { id: 'permissions', label: t.nav.permissions, icon: Shield },
    { id: 'distribution', label: t.nav.distribution, icon: Package },
  ];

  const handleNav = (id: ViewId) => {
    onSelectView(id);
    onCloseMobile();
  };

  const handleSelectConv = (id: string) => {
    onSelectConversation(id);
    onSelectView('chat');
    onCloseMobile();
  };

  const handleNew = () => {
    onNewConversation();
    onSelectView('chat');
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-white text-slate-800 dark:bg-[#161B22] dark:text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-[#262C36]">
        <button
          type="button"
          onClick={() => handleNav('chat')}
          className="whitespace-nowrap text-left text-[15px] font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-white"
        >
          {t.brand}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          aria-label="Fermer le menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={handleNew}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 dark:bg-teal-600 dark:hover:bg-teal-500 dark:focus-visible:ring-offset-[#161B22]"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span className="truncate">{t.newChat}</span>
        </button>
      </div>

      <nav className="space-y-0.5 px-2.5 pb-3" aria-label="Navigation principale">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                active
                  ? 'bg-slate-100 font-semibold text-teal-800 dark:bg-slate-800/80 dark:text-teal-300'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span className="font-mono text-xs text-slate-400 tabular-nums dark:text-slate-500">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-3 pt-3 dark:border-[#262C36]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchChats}
            aria-label={t.searchChats}
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-600 dark:border-[#262C36] dark:bg-[#0D1117] dark:text-slate-100 dark:focus:border-teal-500"
          />
        </div>
        <p className="mt-3 mb-1.5 px-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          {t.historyLabel}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3">
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-xs text-slate-400 dark:text-slate-500">
            {t.noConversations}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((conv) => {
              const active = conv.id === activeConversationId && activeView === 'chat';
              return (
                <li key={conv.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectConv(conv.id)}
                    className={`flex min-w-0 flex-1 flex-col rounded-md px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      active
                        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="truncate text-[13px] font-medium">{conv.title}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                      {conv.messages.length} msg · {formatShortTime(conv.updatedAt, lang)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteConversation(conv.id)}
                    aria-label={`${t.deleteChat} "${conv.title}"`}
                    className="shrink-0 rounded-md p-1.5 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 group-hover:opacity-100 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t border-slate-200 px-3 py-2.5 dark:border-[#262C36]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-[#262C36] dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Changer la langue"
          >
            {lang === 'fr' ? 'FR / EN' : 'EN / FR'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-[#262C36] dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label="Basculer le thème"
          >
            {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span>{theme === 'light' ? t.darkMode : t.lightMode}</span>
          </button>
        </div>
        <a
          href={AUTHOR_ORCID_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded px-1 py-0.5 font-mono text-[11px] text-slate-400 tabular-nums transition-colors hover:text-teal-700 dark:text-slate-500 dark:hover:text-teal-400"
        >
          <span>ORCID {AUTHOR_ORCID_ID}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[264px] shrink-0 border-r border-slate-200 lg:block dark:border-[#262C36]">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu latéral"
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-[280px] max-w-[85vw] border-r border-slate-200 shadow-xl dark:border-[#262C36]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
