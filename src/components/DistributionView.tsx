import { useEffect, useState } from 'react';
import { BookOpen, Download, ExternalLink, Mail, Printer, Terminal } from 'lucide-react';
import QRCode from 'qrcode';
import {
  AUTHOR_NAME,
  AUTHOR_ORCID_ID,
  AUTHOR_ORCID_URL,
  BANNER_IMAGE_URL,
  DOCKER_COMPOSE_TEMPLATE,
  LAUNCHER_SCRIPT_ORIGINAL,
  REPO_URL,
} from '../data/defaults';
import type { AgentConfig, GlobalPermissions, Language, OrcidProfile } from '../types';
import { normalizeExternalUrl } from '../utils/chatLogic';

interface DistributionViewProps {
  agents: AgentConfig[];
  globalPermissions: GlobalPermissions;
  lang: Language;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DistributionView({ agents, globalPermissions, lang }: DistributionViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [bannerError, setBannerError] = useState(false);
  const [orcidProfile, setOrcidProfile] = useState<OrcidProfile | null>(null);
  const [orcidLoading, setOrcidLoading] = useState(true);
  const [orcidError, setOrcidError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(REPO_URL, {
      margin: 1,
      width: 220,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // Leave empty fallback
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch('/api/orcid', { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as OrcidProfile & { error?: string };
        if (!res.ok || data.error) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (active) {
          setOrcidProfile(data);
          setOrcidError(null);
        }
      })
      .catch((err) => {
        if (!active || (err instanceof Error && err.name === 'AbortError')) return;
        setOrcidError(err instanceof Error ? err.message : 'ORCID indisponible.');
      })
      .finally(() => {
        if (active) setOrcidLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleDownloadConfig = () => {
    downloadTextFile(
      'universal-chat-ui-config.json',
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          repository: REPO_URL,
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
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-6 md:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#262C36] dark:bg-[#161B22]">
          <div className="relative h-52 w-full overflow-hidden bg-slate-900 sm:h-56">
            {!bannerError ? (
              <img
                src={BANNER_IMAGE_URL}
                alt="Universal Chat UI architectural header"
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 via-teal-900 to-slate-900 text-teal-100">
                <Terminal className="h-10 w-10 opacity-60" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-slate-950/10" />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
              <p className="text-xs font-medium text-teal-200">
                <span>{AUTHOR_NAME}</span>{' · '}
                <span className="whitespace-nowrap font-mono tabular-nums">
                  ORCID {AUTHOR_ORCID_ID}
                </span>
              </p>
              <h1 className="mt-1 text-2xl font-semibold leading-snug tracking-tight text-white md:text-3xl">
                Universal Chat UI — All-in-One Access
              </h1>
            </div>
          </div>

          <div className="grid gap-6 p-6 md:grid-cols-3">
            <div className="md:col-span-2 space-y-4">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {lang === 'fr'
                  ? 'Interface front-end légère et extensible permettant de connecter plusieurs agents intelligents (LangChain, FastAPI, REST) avec contrôle des flux, logs et permissions. Pensée pour les développeurs, chercheurs et passionnés de cybersécurité.'
                  : 'Lightweight, extensible front-end interface for connecting multiple intelligent agents (LangChain, FastAPI, REST) with flow monitoring, logging, and permission controls. Built for developers, researchers, and cybersecurity practitioners.'}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <span>{lang === 'fr' ? 'Voir sur GitHub' : 'View on GitHub'}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={AUTHOR_ORCID_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>ORCID {AUTHOR_ORCID_ID}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center border-t border-slate-200 pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0 dark:border-[#262C36]">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR code vers github.com/milyes/universal-chat-ui"
                  className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-1.5"
                />
              ) : (
                <div className="flex h-36 w-36 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                  QR Code
                </div>
              )}
              <p className="mt-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                milyes/universal-chat-ui
              </p>
            </div>
          </div>
        </div>

        <section
          aria-labelledby="orcid-section-heading"
          className="rounded-xl border border-slate-200 bg-white dark:border-[#262C36] dark:bg-[#161B22]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-[#262C36]">
            <div>
              <h2
                id="orcid-section-heading"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                {lang === 'fr' ? 'Identité auteur (ORCID public)' : 'Author identity (public ORCID)'}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {AUTHOR_ORCID_URL}
              </p>
            </div>
            <a
              href={AUTHOR_ORCID_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>{lang === 'fr' ? 'Ouvrir le dossier ORCID' : 'Open ORCID record'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="p-6">
            {orcidLoading && (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Chargement du profil public ORCID…'
                  : 'Loading public ORCID profile…'}
              </p>
            )}

            {!orcidLoading && orcidError && (
              <div className="space-y-2 text-sm">
                <p className="text-amber-700 dark:text-amber-300">
                  {lang === 'fr'
                    ? `Impossible de charger les données en direct depuis l’API ORCID (${orcidError}).`
                    : `Unable to load live data from the ORCID API (${orcidError}).`}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {AUTHOR_NAME} —{' '}
                  <a
                    href={AUTHOR_ORCID_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {AUTHOR_ORCID_URL}
                  </a>
                </p>
              </div>
            )}

            {!orcidLoading && orcidProfile && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {orcidProfile.name}
                    </h3>
                    <span className="font-mono text-xs text-teal-700 tabular-nums dark:text-teal-400">
                      ORCID {orcidProfile.orcid}
                    </span>
                  </div>

                  {orcidProfile.biography && (
                    <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {orcidProfile.biography}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs">
                    {orcidProfile.email && (
                      <a
                        href={`mailto:${orcidProfile.email}`}
                        className="inline-flex items-center gap-1.5 text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>{orcidProfile.email}</span>
                        {orcidProfile.emailVerified && (
                          <span className="text-slate-400 dark:text-slate-500">
                            ({lang === 'fr' ? 'vérifié' : 'verified'})
                          </span>
                        )}
                      </a>
                    )}
                    {orcidProfile.links.map((link) => {
                      const safeUrl = normalizeExternalUrl(link.url);
                      if (!safeUrl) return null;
                      return (
                        <a
                          key={safeUrl}
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-400"
                        >
                          <span>{link.label}</span>
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </a>
                      );
                    })}
                  </div>
                </div>

                {orcidProfile.works.length > 0 && (
                  <div className="border-t border-slate-200 pt-5 dark:border-[#262C36]">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <BookOpen className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      <span>
                        {lang === 'fr'
                          ? `Travaux publics (${orcidProfile.works.length})`
                          : `Public works (${orcidProfile.works.length})`}
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-200 dark:divide-[#262C36]">
                      {orcidProfile.works.map((work) => {
                        const safeWorkUrl = normalizeExternalUrl(work.url);
                        return (
                          <li
                            key={work.id}
                            className="flex flex-col justify-between gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-4"
                          >
                            <div className="min-w-0 space-y-0.5">
                              {safeWorkUrl ? (
                                <a
                                  href={safeWorkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-sm font-medium text-slate-900 hover:text-teal-700 dark:text-white dark:hover:text-teal-400"
                                >
                                  <span>{work.title}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                                </a>
                              ) : (
                                <p className="text-sm font-medium text-slate-900 dark:text-white">
                                  {work.title}
                                </p>
                              )}
                              {work.subtitle && (
                                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                  {work.subtitle}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              {work.journal && <span>{work.journal}</span>}
                              {work.journal && work.year && <span>·</span>}
                              {work.year && <span>{work.year}</span>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Ressources & téléchargements réels' : 'Resources & downloads'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-[#262C36] dark:bg-[#161B22]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Configuration active (JSON)' : 'Active configuration (JSON)'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Exporte vos agents configurés et vos règles de permissions.'
                    : 'Exports your configured agents and permission rules.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadConfig}
                className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>universal-chat-ui-config.json</span>
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-[#262C36] dark:bg-[#161B22]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  docker-compose.yml
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Déploiement conteneurisé prêt à l’emploi sur le port 3000.'
                    : 'Ready-to-run containerized deployment on port 3000.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('docker-compose.yml', DOCKER_COMPOSE_TEMPLATE, 'text/yaml')
                }
                className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>docker-compose.yml</span>
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-[#262C36] dark:bg-[#161B22]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  IA_L0GIC_universel.multiclass.sh
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Script lanceur issu du dépôt (Flask, FastAPI ou CLI Termux).'
                    : 'Original launcher script from the repository (Flask, FastAPI, or Termux CLI).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'IA_L0GIC_universel.multiclass.sh',
                    LAUNCHER_SCRIPT_ORIGINAL,
                    'text/x-shellscript'
                  )
                }
                className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>IA_L0GIC_universel.multiclass.sh</span>
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 dark:border-[#262C36] dark:bg-[#161B22]">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Fiche officielle (PDF / Impression)' : 'Official Datasheet (Print / PDF)'}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Imprimez ou enregistrez en PDF la fiche de présentation du projet.'
                    : 'Print or save this project datasheet as PDF from your browser.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print mt-4 inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-[#262C36] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{lang === 'fr' ? 'Imprimer / PDF' : 'Print / PDF'}</span>
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-[#262C36] dark:bg-[#161B22]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Installation rapide (dépôt source)' : 'Quick installation (source repo)'}
          </h2>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{`git clone ${REPO_URL}.git
cd universal-chat-ui
docker-compose up --build`}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
