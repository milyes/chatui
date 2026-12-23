import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAgentUrl,
  canSendMessage,
  filterConversations,
  filterLogs,
  deriveConversationTitle,
  formatLatencyMs,
  exportConversationMarkdown,
  computePermissionsSummary,
} from './chatLogic';
import type { AgentConfig, Conversation, FlowLogEntry, GlobalPermissions } from '../types';

const sampleAgent: AgentConfig = {
  id: 'agent-1',
  name: 'Assistant Test',
  roleFr: 'Test',
  roleEn: 'Test',
  descriptionFr: 'Desc',
  descriptionEn: 'Desc',
  protocol: 'fastapi',
  model: 'custom',
  endpointUrl: 'https://api.example.com/chat',
  systemInstruction: 'Be helpful.',
  builtIn: false,
  permissions: {
    allowSend: true,
    allowStreaming: true,
    allowLogging: true,
    allowExternalProxy: true,
    maxPromptChars: 100,
    maxHistoryTurns: 10,
  },
};

const defaultGlobal: GlobalPermissions = {
  allowExternalAgents: true,
  recordEventLogs: true,
  enforcePromptLimit: true,
  globalMaxPromptChars: 50,
  allowedProtocols: {
    builtin: true,
    fastapi: true,
    langchain: true,
    openai: true,
  },
};

test('validateAgentUrl accepts public https and rejects loopback/private/invalid URLs', () => {
  assert.equal(validateAgentUrl('https://api.example.com/v1/chat').valid, true);
  assert.equal(validateAgentUrl('http://agent.acme.org/invoke').valid, true);
  assert.equal(validateAgentUrl('').valid, false);
  assert.equal(validateAgentUrl('ftp://api.example.com').valid, false);
  assert.equal(validateAgentUrl('http://127.0.0.1:8000/chat').valid, false);
  assert.equal(validateAgentUrl('http://localhost:8000/chat').valid, false);
  assert.equal(validateAgentUrl('http://192.168.1.50/chat').valid, false);
  assert.equal(validateAgentUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateAgentUrl('http://10.0.0.5/chat').valid, false);
  assert.equal(validateAgentUrl('http://172.16.0.1/chat').valid, false);
  assert.equal(validateAgentUrl('https://user:pass@api.example.com/chat').valid, false);
});

test('canSendMessage enforces global and agent-level permissions', () => {
  assert.equal(canSendMessage('Bonjour', sampleAgent, defaultGlobal).allowed, true);
  assert.equal(canSendMessage('   ', sampleAgent, defaultGlobal).allowed, false);

  // Exceeds global limit (50 chars)
  assert.equal(canSendMessage('a'.repeat(55), sampleAgent, defaultGlobal).allowed, false);

  // Disable external agents globally
  assert.equal(
    canSendMessage('Bonjour', sampleAgent, { ...defaultGlobal, allowExternalAgents: false }).allowed,
    false
  );

  // Disable protocol globally
  assert.equal(
    canSendMessage('Bonjour', sampleAgent, {
      ...defaultGlobal,
      allowedProtocols: { ...defaultGlobal.allowedProtocols, fastapi: false },
    }).allowed,
    false
  );

  // Disable agent allowSend
  assert.equal(
    canSendMessage('Bonjour', { ...sampleAgent, permissions: { ...sampleAgent.permissions, allowSend: false } }, defaultGlobal)
      .allowed,
    false
  );
});

test('filterConversations matches title and message body', () => {
  const convs: Conversation[] = [
    {
      id: 'c1',
      title: 'Audit API FastAPI',
      agentId: 'a1',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Vérifie les en-têtes CORS',
          timestamp: '2026-01-01T10:00:00Z',
          agentId: 'a1',
          agentName: 'Sec',
          model: 'gemini-helium',
          charCount: 24,
        },
      ],
    },
    {
      id: 'c2',
      title: 'Docker Compose',
      agentId: 'a2',
      createdAt: '2026-01-01T11:00:00Z',
      updatedAt: '2026-01-01T11:00:00Z',
      messages: [],
    },
  ];
  assert.equal(filterConversations(convs, '').length, 2);
  assert.equal(filterConversations(convs, 'cors').length, 1);
  assert.equal(filterConversations(convs, 'docker').length, 1);
  assert.equal(filterConversations(convs, 'inexistant').length, 0);
});

test('filterLogs filters by category and search query', () => {
  const logs: FlowLogEntry[] = [
    {
      id: 'l1',
      timestamp: '2026-01-01T10:00:00Z',
      category: 'chat',
      event: 'stream_completed',
      agentName: 'Assistant',
      status: 'ok',
      summary: 'Réponse reçue en 450 ms',
    },
    {
      id: 'l2',
      timestamp: '2026-01-01T10:01:00Z',
      category: 'permission',
      event: 'send_blocked',
      agentName: 'FastAPI',
      status: 'warning',
      summary: 'Limite de caractères dépassée',
    },
  ];
  assert.equal(filterLogs(logs, 'all', '').length, 2);
  assert.equal(filterLogs(logs, 'permission', '').length, 1);
  assert.equal(filterLogs(logs, 'all', '450 ms').length, 1);
});

test('deriveConversationTitle, formatLatencyMs, exportConversationMarkdown, computePermissionsSummary', () => {
  assert.equal(deriveConversationTitle('Bonjour comment ça va ?'), 'Bonjour comment ça va ?');
  assert.ok(deriveConversationTitle('x'.repeat(80)).endsWith('…'));
  assert.equal(formatLatencyMs(420), '420 ms');
  assert.equal(formatLatencyMs(1550), '1.55 s');
  assert.equal(formatLatencyMs(undefined), '—');

  const md = exportConversationMarkdown(
    {
      id: 'c1',
      title: 'Test Export',
      agentId: 'a1',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-01T10:00:00Z',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Salut',
          timestamp: '2026-01-01T10:00:00Z',
          agentId: 'a1',
          agentName: 'Agent',
          model: 'gemini-helium',
          charCount: 5,
        },
      ],
    },
    'Assistant'
  );
  assert.ok(md.includes('# Test Export'));
  assert.ok(md.includes('Salut'));
  assert.ok(md.includes('https://orcid.org/0009-0007-7571-3178'));

  const summary = computePermissionsSummary([sampleAgent], { ...defaultGlobal, allowExternalAgents: false });
  assert.equal(summary.activeAgents, 0);
  assert.equal(summary.blockedAgents, 1);
});

import {
  classifyUploadFile,
  formatFileSize,
  sanitizeFilename,
  buildPromptWithTextAttachments,
  parseImportedConversations,
  MAX_UPLOAD_BYTES,
} from './chatLogic';

test('classifyUploadFile accepts supported text/image/pdf and rejects empty, oversized, or executable files', () => {
  assert.deepEqual(classifyUploadFile('notes.md', 'text/markdown', 120), { valid: true, kind: 'text' });
  assert.deepEqual(classifyUploadFile('script.py', 'text/x-python', 250), { valid: true, kind: 'text' });
  assert.deepEqual(classifyUploadFile('screen.png', 'image/png', 1024), { valid: true, kind: 'image' });
  assert.deepEqual(classifyUploadFile('doc.pdf', 'application/pdf', 2048), { valid: true, kind: 'pdf' });
  assert.equal(classifyUploadFile('empty.txt', 'text/plain', 0).valid, false);
  assert.equal(classifyUploadFile('huge.pdf', 'application/pdf', MAX_UPLOAD_BYTES + 1).valid, false);
  assert.equal(classifyUploadFile('malware.exe', 'application/octet-stream', 100).valid, false);
});

test('formatFileSize and sanitizeFilename format cleanly', () => {
  assert.equal(formatFileSize(500), '500 o');
  assert.equal(formatFileSize(2048), '2.0 Ko');
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 Mo');
  assert.equal(sanitizeFilename('Mon Audit API / Résumé!!'), 'mon-audit-api-resume');
});

test('buildPromptWithTextAttachments appends labeled file content', () => {
  const result = buildPromptWithTextAttachments('Analyse ce fichier', [
    { name: 'app.py', content: 'print("ok")' },
  ]);
  assert.ok(result.includes('Analyse ce fichier'));
  assert.ok(result.includes('app.py'));
  assert.ok(result.includes('print("ok")'));
});

test('parseImportedConversations validates structure and avoids overwriting existing IDs', () => {
  const existing = new Set(['conv-1']);
  const imported = parseImportedConversations(
    {
      conversations: [
        {
          id: 'conv-1',
          title: 'Import Test',
          messages: [{ role: 'user', content: 'Bonjour importé' }],
        },
      ],
    },
    existing,
    'builtin-general'
  );
  assert.equal(imported.conversations.length, 1);
  assert.notEqual(imported.conversations[0].id, 'conv-1');
  assert.equal(imported.conversations[0].title, 'Import Test');
  assert.equal(imported.conversations[0].messages[0].content, 'Bonjour importé');

  assert.equal(parseImportedConversations({ invalid: true }, new Set(), 'a1').conversations.length, 0);
});

import { normalizeExternalUrl } from './chatLogic';

test('normalizeExternalUrl upgrades http to https and blocks unsafe schemes', () => {
  assert.equal(normalizeExternalUrl('http://Github.com/milyes'), 'https://github.com/milyes');
  assert.equal(normalizeExternalUrl('http://x.com/MZoubirou'), 'https://x.com/MZoubirou');
  assert.equal(normalizeExternalUrl('https://orcid.org/0009-0007-7571-3178'), 'https://orcid.org/0009-0007-7571-3178');
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(normalizeExternalUrl('data:text/html,hi'), null);
  assert.equal(normalizeExternalUrl('not-a-url'), null);
  assert.equal(normalizeExternalUrl(null), null);
});

