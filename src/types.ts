export type Language = 'fr' | 'en';
export type ThemeMode = 'light' | 'dark';
export type ViewId = 'chat' | 'agents' | 'logs' | 'permissions' | 'distribution';
export type AgentProtocol = 'builtin' | 'fastapi' | 'langchain' | 'openai';
export type LogCategory = 'chat' | 'system' | 'error' | 'permission';

export interface AgentPermissions {
  allowSend: boolean;
  allowStreaming: boolean;
  allowLogging: boolean;
  allowExternalProxy: boolean;
  maxPromptChars: number;
  maxHistoryTurns: number;
}

export interface AgentConfig {
  id: string;
  name: string;
  roleFr: string;
  roleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  protocol: AgentProtocol;
  model: string;
  endpointUrl: string;
  systemInstruction: string;
  builtIn: boolean;
  permissions: AgentPermissions;
  lastTestStatus?: 'ok' | 'error';
  lastTestLatencyMs?: number;
  lastTestAt?: string;
}

export type AttachmentKind = 'text' | 'image' | 'pdf';

export interface AttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
}

export interface UploadedAttachment extends AttachmentMeta {
  /** UTF-8 text content for text/code files */
  textContent?: string;
  /** Raw base64 data (without data: prefix) for image/pdf files */
  base64Data?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  model: string;
  latencyMs?: number;
  streaming?: boolean;
  error?: boolean;
  charCount: number;
  attachments?: AttachmentMeta[];
}

export interface Conversation {
  id: string;
  title: string;
  agentId: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface FlowLogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  event: string;
  agentId?: string;
  agentName?: string;
  conversationId?: string;
  latencyMs?: number;
  status: 'ok' | 'warning' | 'error';
  summary: string;
  payload?: Record<string, unknown>;
}

export interface GlobalPermissions {
  allowExternalAgents: boolean;
  recordEventLogs: boolean;
  enforcePromptLimit: boolean;
  globalMaxPromptChars: number;
  allowedProtocols: Record<AgentProtocol, boolean>;
}

export interface OrcidLink {
  label: string;
  url: string;
}

export interface OrcidWork {
  id: string;
  title: string;
  subtitle: string | null;
  year: string | null;
  journal: string | null;
  type: string;
  url: string | null;
}

export interface OrcidProfile {
  orcid: string;
  url: string;
  name: string;
  biography: string;
  email: string | null;
  emailVerified: boolean;
  links: OrcidLink[];
  works: OrcidWork[];
  fetchedAt: string;
}
