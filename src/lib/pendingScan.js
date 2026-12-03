/**
 * Pure helpers for finding pending JSM approvals without relying on approval JQL functions.
 *
 * Why: on some sites `approval = pending()` / `approval = myPending()` return nothing even while
 * requests sit in "Waiting for approval" (seen on the live demo site), which left the queue, the
 * stale nudge and delegation silently empty. We fall back to open issues and read each request's
 * approvals from the JSM API, which is the source of truth the issue panel already uses.
 */

export const OPEN_ISSUES_JQL = 'resolution is EMPTY AND statusCategory != Done ORDER BY created ASC';

export function approvalJql(accountId) {
  if (accountId === undefined) return 'approval = pending() ORDER BY created ASC';
  if (accountId === null) return 'approval = myPending() ORDER BY created ASC';
  return `approver = "${String(accountId).replace(/"/g, '')}" AND approval = pending() ORDER BY created ASC`;
}

/** True when any approval is still pending; with accountId, only when that user still has to answer it. */
export function isPendingFor(approvals = [], accountId) {
  return (approvals || []).some((a) => {
    if (String(a?.finalDecision || '').toLowerCase() !== 'pending') return false;
    if (!accountId) return true;
    return (a.approvers || []).some((x) => {
      const id = x?.approver?.accountId || x?.accountId;
      const decision = String(x?.approverDecision || 'pending').toLowerCase();
      return id === accountId && decision === 'pending';
    });
  });
}

/** Order fallback candidates so likely approval statuses are checked first, capped to limit API calls. */
export function rankCandidates(issues = [], cap = 30) {
  const status = (i) => String(i?.fields?.status?.name || i?.status || '');
  const likely = issues.filter((i) => /approv/i.test(status(i)));
  const rest = issues.filter((i) => !/approv/i.test(status(i)) && !/cancel/i.test(status(i)));
  return [...likely, ...rest].slice(0, cap);
}
