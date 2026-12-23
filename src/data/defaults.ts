import type { AgentConfig, GlobalPermissions, Language } from '../types';

export const REPO_URL = 'https://github.com/milyes/universal-chat-ui';
export const AUTHOR_NAME = 'Zoubirou Mohammed Ilyes';
export const AUTHOR_ORCID_URL = 'https://orcid.org/0009-0007-7571-3178';
export const AUTHOR_ORCID_ID = '0009-0007-7571-3178';
export const BANNER_IMAGE_URL = '/src/assets/images/universal_chat_banner_1797958319471.jpg';

export const DEFAULT_GLOBAL_PERMISSIONS: GlobalPermissions = {
  allowExternalAgents: true,
  recordEventLogs: true,
  enforcePromptLimit: true,
  globalMaxPromptChars: 8000,
  allowedProtocols: {
    builtin: true,
    fastapi: true,
    langchain: true,
    openai: true,
  },
};

export const DEFAULT_AGENTS: AgentConfig[] = [
  {
    id: 'builtin-general',
    name: 'Assistant Universel',
    roleFr: 'Agent polyvalent · Intégré',
    roleEn: 'General agent · Built-in',
    descriptionFr:
      'Dialoguez instantanément avec un agent généraliste rapide pour la synthèse, la rédaction technique et l’exploration d’idées.',
    descriptionEn:
      'Chat immediately with a fast generalist agent for synthesis, technical writing, and idea exploration.',
    protocol: 'builtin',
    model: 'gemini-helium',
    endpointUrl: '',
    systemInstruction:
      'Tu es Assistant Universel dans Universal Chat UI. Réponds de manière claire, structurée et concise dans la langue de l’utilisateur (français par défaut). Utilise des blocs de code Markdown lorsque pertinent.',
    builtIn: true,
    permissions: {
      allowSend: true,
      allowStreaming: true,
      allowLogging: true,
      allowExternalProxy: false,
      maxPromptChars: 8000,
      maxHistoryTurns: 16,
    },
  },
  {
    id: 'builtin-cyber',
    name: 'Analyste Cybersécurité',
    roleFr: 'Audit défensif & logs · Intégré',
    roleEn: 'Defensive audit & logs · Built-in',
    descriptionFr:
      'Spécialisé dans l’analyse de journaux, la revue défensive de configurations, le durcissement API et les bonnes pratiques OWASP.',
    descriptionEn:
      'Focused on log analysis, defensive configuration reviews, API hardening, and OWASP best practices.',
    protocol: 'builtin',
    model: 'gemini-helium',
    endpointUrl: '',
    systemInstruction:
      'Tu es Analyste Cybersécurité défensive dans Universal Chat UI. Aide les développeurs et chercheurs à auditer des configurations, interpréter des logs, renforcer des API FastAPI/REST et appliquer les bonnes pratiques OWASP. Reste strictement défensif et pédagogique, réponds dans la langue de l’utilisateur.',
    builtIn: true,
    permissions: {
      allowSend: true,
      allowStreaming: true,
      allowLogging: true,
      allowExternalProxy: false,
      maxPromptChars: 8000,
      maxHistoryTurns: 16,
    },
  },
  {
    id: 'builtin-fastapi',
    name: 'Architecte FastAPI & LangChain',
    roleFr: 'Workflows Python & Docker · Intégré',
    roleEn: 'Python & Docker workflows · Built-in',
    descriptionFr:
      'Conçoit des endpoints FastAPI asynchrones, des chaînes LangChain, des schémas Pydantic et des déploiements Docker.',
    descriptionEn:
      'Designs async FastAPI endpoints, LangChain pipelines, Pydantic schemas, and Docker deployments.',
    protocol: 'builtin',
    model: 'gemini-helium',
    endpointUrl: '',
    systemInstruction:
      'Tu es Architecte Python spécialisé en FastAPI, LangChain, WebSocket/REST et Docker dans Universal Chat UI. Fournis du code propre, prêt à l’emploi et bien structuré dans la langue de l’utilisateur.',
    builtIn: true,
    permissions: {
      allowSend: true,
      allowStreaming: true,
      allowLogging: true,
      allowExternalProxy: false,
      maxPromptChars: 8000,
      maxHistoryTurns: 16,
    },
  },
];

export const STARTER_PROMPTS: Record<
  Language,
  Array<{ agentId: string; title: string; prompt: string }>
> = {
  fr: [
    {
      agentId: 'builtin-fastapi',
      title: 'Endpoint FastAPI compatible',
      prompt:
        'Écris un endpoint FastAPI asynchrone /chat avec validation Pydantic, CORS sécurisé et streaming SSE prêt à connecter à Universal Chat UI.',
    },
    {
      agentId: 'builtin-cyber',
      title: 'Checklist sécurité API REST',
      prompt:
        'Donne une checklist concise de durcissement défensif pour une passerelle multi-agents REST exposée avec FastAPI.',
    },
    {
      agentId: 'builtin-general',
      title: 'Architecture multi-agents',
      prompt:
        'Explique comment orchestrer un routeur simple qui dirige les requêtes vers un agent LangChain ou un endpoint Python selon l’intention.',
    },
  ],
  en: [
    {
      agentId: 'builtin-fastapi',
      title: 'Compatible FastAPI endpoint',
      prompt:
        'Write an async FastAPI /chat endpoint with Pydantic validation, safe CORS, and SSE streaming ready to connect to Universal Chat UI.',
    },
    {
      agentId: 'builtin-cyber',
      title: 'REST API security checklist',
      prompt:
        'Give a concise defensive hardening checklist for a multi-agent REST gateway exposed via FastAPI.',
    },
    {
      agentId: 'builtin-general',
      title: 'Multi-agent architecture',
      prompt:
        'Explain how to orchestrate a clean router that dispatches queries to a LangChain agent or Python endpoint based on intent.',
    },
  ],
};

export const DOCKER_COMPOSE_TEMPLATE = `services:
  universal-chat-ui:
    image: node:22-alpine
    working_dir: /app
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - GEMINI_API_KEY=\${GEMINI_API_KEY}
    volumes:
      - ./:/app
    command: sh -c "npm install && npm run build && npm run start"
`;

export const LAUNCHER_SCRIPT_ORIGINAL = `#!/bin/bash
echo "Détection du type de projet..."
if [ -f "flask_app/app.py" ]; then
    echo "Démarrage de Flask..."
    cd flask_app
    python3 app.py
elif [ -f "fastapi_app/main.py" ]; then
    echo "Démarrage de FastAPI..."
    cd fastapi_app
    uvicorn main:app --host 0.0.0.0 --port 8000
else
    echo "Mode CLI IA : Terminal IA DZROUGE"
    bash termux_manager.sh || echo "Aucun script CLI trouvé."
fi
`;

export const COPY = {
  fr: {
    brand: 'Universal Chat UI',
    newChat: 'Nouvelle conversation',
    searchChats: 'Rechercher une discussion…',
    noConversations: 'Aucune conversation enregistrée.',
    nav: {
      chat: 'Chat',
      agents: 'Agents',
      logs: 'Flux & Logs',
      permissions: 'Permissions',
      distribution: 'Distribution',
    },
    emptyTitle: 'Connectez et pilotez vos agents intelligents',
    emptySubtitle:
      'Dialoguez en direct avec les agents intégrés ou raccordez vos endpoints FastAPI, LangChain et REST avec suivi des flux et permissions.',
    placeholder: 'Écrivez un message… (Entrée pour envoyer, Maj+Entrée pour nouvelle ligne)',
    send: 'Envoyer',
    stop: 'Arrêter',
    retry: 'Réessayer',
    exportMd: 'Exporter Markdown',
    deleteChat: 'Supprimer la conversation',
    clearLogs: 'Effacer les logs',
    exportJson: 'Exporter JSON',
    importJson: 'Importer JSON',
    addAgent: 'Nouvel agent',
    editAgent: 'Modifier',
    deleteAgent: 'Supprimer',
    testConnection: 'Tester',
    snippets: 'Intégration',
    save: 'Enregistrer',
    cancel: 'Annuler',
    close: 'Fermer',
    copy: 'Copier',
    copied: 'Copié',
    historyLabel: 'Historique',
    lightMode: 'Clair',
    darkMode: 'Sombre',
    activeAgent: 'Agent actif',
    flowInspector: 'Inspecteur de flux',
    upload: 'Upload',
    attachFile: 'Joindre un fichier (texte, code, JSON, PDF, image)',
    importChat: 'Importer une conversation ou sauvegarde (.json)',
    download: 'Télécharger',
    downloadMsg: 'Télécharger',
    downloadConvMd: 'Conversation (.md)',
    downloadConvJson: 'Conversation (.json)',
    downloadAllJson: 'Tout l’historique (.json)',
    downloadConfigJson: 'Configuration complète (.json)',
    noLogsYet: 'Aucun événement enregistré pour cette session.',
    noLogsSubtitle:
      'Les envois de messages, réponses streaming, tests de connexion et blocages de permissions apparaîtront ici en temps réel.',
  },
  en: {
    brand: 'Universal Chat UI',
    newChat: 'New conversation',
    searchChats: 'Search conversations…',
    noConversations: 'No conversations saved yet.',
    nav: {
      chat: 'Chat',
      agents: 'Agents',
      logs: 'Flows & Logs',
      permissions: 'Permissions',
      distribution: 'Distribution',
    },
    emptyTitle: 'Connect and orchestrate your intelligent agents',
    emptySubtitle:
      'Chat live with built-in agents or wire your own FastAPI, LangChain, and REST endpoints with full flow logging and permission controls.',
    placeholder: 'Write a message… (Enter to send, Shift+Enter for newline)',
    send: 'Send',
    stop: 'Stop',
    retry: 'Retry',
    exportMd: 'Export Markdown',
    deleteChat: 'Delete conversation',
    clearLogs: 'Clear logs',
    exportJson: 'Export JSON',
    importJson: 'Import JSON',
    addAgent: 'New agent',
    editAgent: 'Edit',
    deleteAgent: 'Delete',
    testConnection: 'Test',
    snippets: 'Integration',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    historyLabel: 'History',
    lightMode: 'Light',
    darkMode: 'Dark',
    activeAgent: 'Active agent',
    flowInspector: 'Flow inspector',
    upload: 'Upload',
    attachFile: 'Attach file (text, code, JSON, PDF, image)',
    importChat: 'Import conversation or backup (.json)',
    download: 'Download',
    downloadMsg: 'Download',
    downloadConvMd: 'Conversation (.md)',
    downloadConvJson: 'Conversation (.json)',
    downloadAllJson: 'All history (.json)',
    downloadConfigJson: 'Full configuration (.json)',
    noLogsYet: 'No events recorded in this session yet.',
    noLogsSubtitle:
      'Message sends, streaming completions, connection tests, and permission blocks will appear here in real time.',
  },
} as const;
