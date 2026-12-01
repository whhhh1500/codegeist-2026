import { kvs } from '@forge/kvs';
import { parseUntil } from './text.js';
import { addApproverToIssue, addPublicComment, getApprovals, searchJql, issueSearchToModel } from './jsm.js';

const prefix = 'delegate:';

export async function saveDelegation({ fromAccountId, toAccountId, toName, until, note }) {
  const untilIso = parseUntil(until);
  if (!untilIso) throw new Error(`Could not parse the until date: ${until}`);
  const record = {
    fromAccountId,
    toAccountId,
    toName: toName || toAccountId,
    until: untilIso,
    note: note || '',
    createdAt: new Date().toISOString(),
  };
  await kvs.set(`${prefix}${fromAccountId}`, record);
  return record;
}

export async function getDelegation(fromAccountId) {
  try {
    return (await kvs.get(`${prefix}${fromAccountId}`)) || null;
  } catch {
    return null;
  }
}

export async function listActiveIncoming(toAccountId, now = Date.now()) {
  // kvs.query may not be available on all runtimes; fall back to empty if it fails.
  if (typeof kvs.query !== 'function') return [];
  try {
    const out = [];
    let cursor;
    do {
      const page = await kvs.query().where('key', 'beginsWith', prefix).limit(20).cursor(cursor).getMany();
      for (const row of page.results || []) {
        const r = row.value;
        if (!r || r.toAccountId !== toAccountId) continue;
        if (new Date(r.until).getTime() < now) continue;
        out.push(r);
      }
      cursor = page.nextCursor;
    } while (cursor);
    return out;
  } catch {
    return [];
  }
}

export function isActive(record, now = Date.now()) {
  return !!(record && record.until && new Date(record.until).getTime() >= now);
}

export async function applyDelegationToIssue(issueKey, record) {
  const added = await addApproverToIssue(issueKey, record.toAccountId);
  if (added?.already) return added;
  const untilDay = record.until.slice(0, 10);
  await addPublicComment(
    issueKey,
    `ApprovalPilot: ${record.toName} is covering approvals for this request until ${untilDay}.${record.note ? ' Reason: ' + record.note : ''}`,
  );
  return added;
}

export async function applyToPending(fromAccountId, record) {
  const issues = await searchJql(`approver = "${fromAccountId}" AND approval = pending()`, 50);
  const results = [];
  for (const issue of issues) {
    try {
      const approvals = await getApprovals(issue.key);
      const pending = approvals.some((a) => /pending/i.test(a.finalDecision || 'pending'));
      if (!pending) continue;
      results.push({ key: issue.key, apply: await applyDelegationToIssue(issue.key, record), model: issueSearchToModel(issue) });
    } catch (e) {
      results.push({ key: issue.key, error: e.message });
    }
  }
  return results;
}
