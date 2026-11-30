import { buildBrief } from './lib/brief.js';
import { classifyDecision } from './lib/flags.js';
import { decorateQueueItem, sortQueue, summarizeQueue } from './lib/queue.js';
import {
  getIssue, getApprovals, getMyself, searchJql, issueSearchToModel,
  answerApproval, addPublicComment, searchUsers, normalizeIssue,
} from './lib/jsm.js';
import { findPolicyPages } from './lib/policy.js';
import { saveDelegation, getDelegation, listActiveIncoming, isActive, applyToPending } from './lib/delegate.js';
import { kvs } from '@forge/kvs';

function payloadOf(input) {
  if (!input) return {};
  if (input.payload) return { ...input.payload, context: input.context || input.payload.context };
  return input;
}

function issueKeyOf(input, fallback) {
  const p = payloadOf(input);
  return (p.issueKey || p.issue_key || fallback || p.context?.jira?.issueKey || p.context?.issueKey || '').trim();
}

function approverNamesFrom(approvals) {
  const names = [];
  for (const a of approvals || []) {
    for (const row of a.approvers || []) {
      const u = row.approver || row;
      if (u.displayName) names.push(u.displayName);
      if (u.name) names.push(u.name);
    }
  }
  return names;
}

async function withDecisions(items) {
  return Promise.all((items || []).map(async (item) => {
    const approvals = await getApprovals(item.key).catch(() => []);
    return { ...item, approvals, decision: classifyDecision({ ...item, approvals }) };
  }));
}

export async function buildIssueBrief(issueKey) {
  if (!issueKey) throw new Error('issueKey is required');
  const [raw, approvals] = await Promise.all([getIssue(issueKey), getApprovals(issueKey).catch(() => [])]);
  const issue = normalizeIssue({ ...raw, approverNames: approverNamesFrom(approvals) });
  const reporterId = issue.requester?.accountId;
  const projectKey = raw.fields?.project?.key;
  let requesterHistory = [];
  if (reporterId) {
    const found = await searchJql('reporter = "' + reporterId + '" AND key != ' + issueKey + ' AND status != "Waiting for approval" ORDER BY updated DESC', 15);
    const withDec = await withDecisions(found.map(issueSearchToModel));
    requesterHistory = withDec.filter((h) => h.decision === 'approved' || h.decision === 'declined');
  }
  const similarJql = projectKey
    ? 'project = ' + projectKey + ' AND key != ' + issueKey + ' AND status != "Waiting for approval" ORDER BY updated DESC'
    : 'key != ' + issueKey + ' AND status != "Waiting for approval" ORDER BY updated DESC';
  const similarRaw = await searchJql(similarJql, 20).catch(() => []);
  const similar = await withDecisions(similarRaw.map(issueSearchToModel));
  const policyPages = await findPolicyPages(issue);
  const pendingSince = issue.created;
  return buildBrief({
    issue: { ...issue, pendingSince },
    approvals,
    requesterHistory,
    similar,
    policyPages,
  });
}

export async function listPendingForUser() {
  const me = await getMyself();
  const mine = await searchJql('approver = currentUser() AND approval = pending() ORDER BY created ASC', 30);
  const incoming = await listActiveIncoming(me.accountId);
  const extraKeys = new Set();
  const extraIssues = [];
  for (const rec of incoming) {
    const found = await searchJql(`approver = "${rec.fromAccountId}" AND approval = pending() ORDER BY created ASC`, 20).catch(() => []);
    for (const issue of found) {
      if (extraKeys.has(issue.key)) continue;
      extraKeys.add(issue.key);
      extraIssues.push(issue);
    }
  }
  const mineKeys = new Set(mine.map((issue) => issue.key));
  const items = [];
  const seen = new Set();
  for (const issue of [...mine, ...extraIssues]) {
    if (seen.has(issue.key)) continue;
    seen.add(issue.key);
    const delegated = extraKeys.has(issue.key) && !mineKeys.has(issue.key);
    try {
      const brief = await buildIssueBrief(issue.key);
      items.push({
        key: brief.key,
        summary: brief.summary,
        amount: brief.amount,
        requestType: brief.requestType,
        requester: brief.requester,
        flags: brief.flags,
        recommendation: brief.recommendation,
        pendingApprovals: brief.pendingApprovals,
        pendingSince: brief.pendingSince || brief.created || issue.fields?.created || issue.created || null,
        created: brief.created || issue.fields?.created || issue.created || null,
        delegated,
      });
    } catch (e) {
      items.push({
        key: issue.key,
        summary: issue.fields?.summary,
        error: e.message,
        pendingSince: issue.fields?.created || issue.created || null,
        created: issue.fields?.created || issue.created || null,
        delegated,
      });
    }
  }
  const decorated = sortQueue(items.map((item) => decorateQueueItem(item)));
  return {
    accountId: me.accountId,
    displayName: me.displayName,
    count: decorated.length,
    items: decorated,
    counts: summarizeQueue(decorated),
  };
}

async function pickApproval(issueKey, approvalId) {
  const approvals = await getApprovals(issueKey);
  if (approvalId) {
    const hit = approvals.find((a) => String(a.id) === String(approvalId));
    if (!hit) throw new Error(`Approval ${approvalId} was not found on ${issueKey}`);
    return hit;
  }
  const pending = approvals.find((a) => /pending/i.test(a.finalDecision || 'pending') && a.canAnswerApproval)
    || approvals.find((a) => /pending/i.test(a.finalDecision || 'pending'));
  if (!pending) throw new Error(`No pending approval on ${issueKey} that this user can answer`);
  return pending;
}

export async function approveRequest(input) {
  const p = payloadOf(input);
  const issueKey = issueKeyOf(input);
  const approval = await pickApproval(issueKey, p.approvalId);
  const result = await answerApproval(issueKey, approval.id, 'approve');
  if (p.comment) await addPublicComment(issueKey, p.comment);
  return { ok: true, issueKey, approvalId: approval.id, result };
}

export async function declineRequest(input) {
  const p = payloadOf(input);
  const issueKey = issueKeyOf(input);
  const reason = (p.reason || '').trim();
  if (reason.length < 3) throw new Error('A reason is required to decline a request');
  const approval = await pickApproval(issueKey, p.approvalId);
  const result = await answerApproval(issueKey, approval.id, 'decline');
  await addPublicComment(issueKey, `Declined: ${reason}`);
  return { ok: true, issueKey, approvalId: approval.id, result };
}

export async function delegateApprovals(input) {
  const p = payloadOf(input);
  const me = await getMyself();
  const q = (p.delegateTo || p.to || '').trim();
  if (!q) throw new Error('delegateTo is required');
  const users = await searchUsers(q);
  if (!users.length) throw new Error(`Could not find a user matching "${q}"`);
  const to = users[0];
  const record = await saveDelegation({
    fromAccountId: me.accountId,
    toAccountId: to.accountId,
    toName: to.displayName,
    until: p.until,
    note: p.note,
  });
  const applied = await applyToPending(me.accountId, record);
  return { ok: true, delegation: record, applied };
}

export async function askRequester(input) {
  const p = payloadOf(input);
  const issueKey = issueKeyOf(input);
  const question = (p.question || '').trim();
  if (question.length < 3) throw new Error('question is required');
  const comment = await addPublicComment(issueKey, question);
  return { ok: true, issueKey, commentId: comment?.id || null };
}

export async function onStaleNudge() {
  const pending = await searchJql('approval = pending() ORDER BY created ASC', 50).catch(() => []);
  const nudged = [];
  for (const issue of pending) {
    const key = issue.key;
    const created = issue.fields?.created;
    const age = created ? (Date.now() - new Date(created).getTime()) / 86400000 : 0;
    if (age < 2) continue;
    const stampKey = `nudge:${key}`;
    let last = null;
    try { last = await kvs.get(stampKey); } catch { /* ignore */ }
    if (last && Date.now() - new Date(last.at).getTime() < 2 * 86400000) continue;
    try {
      const brief = await buildIssueBrief(key);
      const flagText = brief.flags.map((f) => f.message).join(' ');
      await addPublicComment(
        key,
        `ApprovalPilot reminder: this request has been pending for ${age.toFixed(1)} days. Recommendation: ${brief.recommendation}. ${flagText}`,
      );
      try { await kvs.set(stampKey, { at: new Date().toISOString() }); } catch { /* ignore */ }
      nudged.push(key);
    } catch (e) {
      nudged.push(`${key}: ${e.message}`);
    }
  }
  // Also apply any still-active delegations onto newly pending requests
  return { checked: pending.length, nudged };
}

export { issueKeyOf, payloadOf, getDelegation, isActive };
