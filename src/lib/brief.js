import { primaryAmount, tokenize } from './text.js';
import { parsePolicyRules, similarScore, buildFlags, recommend, classifyDecision } from './flags.js';

const INTERESTING_FIELD = /amount|cost|price|vendor|supplier|start|end|department|manager|justification|license|term|quantity|budget|cost center|entity|legal/i;
const SKIP_FIELD = /status|assignee|reporter|created|updated|resolution|priority|description|summary|attachment|comment/i;

export function requestTypeFrom(fv = {}, raw = {}) {
  if (typeof raw.requestType === 'string' && raw.requestType) return raw.requestType;
  if (raw.requestType && raw.requestType.name) return raw.requestType.name;
  if (fv.requestType && fv.requestType.name) return fv.requestType.name;
  const names = raw.names || {};
  for (const [id, value] of Object.entries(fv || {})) {
    if (value && typeof value === 'object' && value.requestType && value.requestType.name) {
      return value.requestType.name;
    }
    const name = names[id] || '';
    if (/^request type$/i.test(name) && value) {
      return value.name || value.value || null;
    }
  }
  return null;
}

export function approverNamesFrom(approvals = []) {
  const names = [];
  for (const a of approvals || []) {
    for (const row of a.approvers || []) {
      const u = row.approver || row;
      const name = u.displayName || u.name || u.emailAddress;
      if (name) names.push(name);
    }
  }
  return names;
}

export function collectFieldText(issue) {
  const parts = [issue?.summary, issue?.description];
  for (const f of issue?.fields || []) parts.push(`${f.name}: ${f.value}`);
  return parts.filter(Boolean).join('\n');
}

export function normalizeIssue(raw) {
  const fields = [];
  const names = raw.names || {};
  const fv = raw.fields || {};
  for (const [id, value] of Object.entries(fv)) {
    const name = names[id] || id;
    if (SKIP_FIELD.test(name)) continue;
    const rendered = renderField(value);
    if (!rendered) continue;
    if (INTERESTING_FIELD.test(name) || INTERESTING_FIELD.test(rendered)) {
      fields.push({ id, name, value: rendered });
    }
  }
  const description = adfToText(fv.description) || raw.description || '';
  const summary = fv.summary || raw.summary || '';
  const requestType = requestTypeFrom(fv, raw);
  const requester = userFrom(fv.reporter) || raw.requester || null;
  const text = [summary, description, ...fields.map((f) => `${f.name} ${f.value}`)].join('\n');
  const amount = raw.amount != null ? raw.amount : primaryAmount(text);
  return {
    key: raw.key,
    summary,
    description,
    requestType,
    requester,
    created: fv.created || raw.created || null,
    status: fv.status?.name || raw.status || null,
    fields,
    amount,
    approverNames: raw.approverNames || [],
    pendingSince: raw.pendingSince || fv.created || raw.created || null,
  };
}

export function renderField(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    const parts = value.map(renderField).filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  }
  if (typeof value === 'object') {
    if (value.displayName) return value.displayName;
    if (value.emailAddress) return value.emailAddress;
    if (value.value) return String(value.value);
    if (value.name) return String(value.name);
    if (value.amount != null) return String(value.amount);
    if (value.content) return adfToText(value);
  }
  return null;
}

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  if (node.type === 'text') return node.text || '';
  if (node.content) {
    const inner = node.content.map(adfToText).join(node.type === 'paragraph' ? '' : ' ');
    return node.type === 'paragraph' ? `${inner}\n` : inner;
  }
  return '';
}

function userFrom(u) {
  if (!u) return null;
  return {
    accountId: u.accountId || u.id || null,
    displayName: u.displayName || u.name || u.emailAddress || 'Unknown',
  };
}

export function compactHistory(items = []) {
  const approved = items.filter((i) => classifyDecision(i) === 'approved').length;
  const declined = items.filter((i) => classifyDecision(i) === 'declined').length;
  return {
    total: items.length,
    approved,
    declined,
    firstTime: items.length === 0,
    recent: items.slice(0, 5).map((i) => ({
      key: i.key,
      summary: i.summary,
      status: i.status,
      resolution: i.resolution || null,
      amount: i.amount ?? null,
      decision: classifyDecision(i),
    })),
  };
}

export function buildBrief({
  issue,
  approvals = [],
  requesterHistory = [],
  similar = [],
  policyPages = [],
  staleAfterDays = 2,
  now = Date.now(),
} = {}) {
  const normalized = issue.key && issue.fields && !Array.isArray(issue.fields)
    ? normalizeIssue(issue)
    : { ...issue, amount: issue.amount ?? primaryAmount(collectFieldText(issue)) };

  const policyText = policyPages.map((p) => `${p.title || ''}\n${p.excerpt || ''}`).join('\n');
  const policyRules = parsePolicyRules(policyText);
  const scoredSimilar = similar
    .map((s) => ({ ...s, score: similarScore(normalized, s) }))
    .filter((s) => s.score >= 0.3)
    .sort((a, b) => {
      const rank = (x) => {
        const d = classifyDecision(x);
        return d === 'canceled' || d === 'pending' ? 1 : 0;
      };
      return rank(a) - rank(b) || b.score - a.score;
    });
  const rankedSimilar = scoredSimilar.slice(0, 5);

  if ((!normalized.approverNames || !normalized.approverNames.length) && approvals) {
    normalized.approverNames = approverNamesFrom(approvals);
  }
  const resolvedHistory = requesterHistory.filter((h) => {
    const d = classifyDecision(h);
    return d === 'approved' || d === 'declined';
  });
  const flags = buildFlags({
    issue: normalized,
    similar: scoredSimilar.length ? scoredSimilar : similar,
    policyRules,
    requesterHistory: resolvedHistory,
    staleAfterDays,
    now,
  });

  const pending = approvals.filter((a) => /pending|current/i.test(a.finalDecision || 'pending') || a.finalDecision == null);

  return {
    key: normalized.key,
    summary: normalized.summary,
    requestType: normalized.requestType,
    requester: normalized.requester,
    amount: normalized.amount,
    created: normalized.created,
    pendingSince: normalized.pendingSince || normalized.created || null,
    status: normalized.status,
    fields: normalized.fields || [],
    pendingApprovals: pending.map((a) => ({
      id: a.id,
      name: a.name,
      canAnswerApproval: !!a.canAnswerApproval,
      approvers: a.approvers || [],
      finalDecision: a.finalDecision || 'pending',
    })),
    history: compactHistory(resolvedHistory),
    similar: rankedSimilar.map((s) => ({
      key: s.key,
      summary: s.summary,
      status: s.status,
      resolution: s.resolution || null,
      amount: s.amount ?? null,
      score: Number(s.score.toFixed(3)),
    })),
    policy: {
      pages: policyPages.map((p) => ({ id: p.id, title: p.title, url: p.url, excerpt: clip(p.excerpt, 400) })),
      rules: policyRules,
    },
    flags,
    recommendation: recommend(flags),
    tokens: tokenize(collectFieldText(normalized)),
  };
}

function clip(s, n) {
  const t = String(s || '').trim();
  if (t.length <= n) return t;
  return `${t.slice(0, n - 1)}…`;
}
