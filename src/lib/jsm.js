import api, { route, assumeTrustedRoute } from '@forge/api';
import { normalizeIssue, adfToText, requestTypeFrom } from './brief.js';
import { primaryAmount } from './text.js';
import { approvalJql, isPendingFor, rankCandidates, OPEN_ISSUES_JQL } from './pendingScan.js';

const jsonHeaders = { Accept: 'application/json', 'Content-Type': 'application/json' };

function pathRoute(path) {
  return typeof assumeTrustedRoute === 'function' ? assumeTrustedRoute(path) : path;
}

async function readBody(res) {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

function fail(res, body) {
  const msg = (body && (body.message || body.errorMessages || body.errorMessage)) || res.status;
  const err = new Error(`Jira ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  err.status = res.status;
  err.body = body;
  throw err;
}

async function jiraRoute(rt, opts = {}, asApp = false) {
  const client = asApp ? api.asApp() : api.asUser();
  const res = await client.requestJira(rt, { headers: jsonHeaders, ...opts });
  const body = await readBody(res);
  if (!res.ok) fail(res, body);
  return body;
}

export async function getMyself() {
  return jiraRoute(route`/rest/api/3/myself`);
}

export async function getIssue(issueKey) {
  return jiraRoute(route`/rest/api/3/issue/${issueKey}?expand=names,renderedFields`);
}

export async function getApprovals(issueKey) {
  const data = await jiraRoute(route`/rest/servicedeskapi/request/${issueKey}/approval`);
  return data.values || data.approvals || [];
}

export async function answerApproval(issueKey, approvalId, decision) {
  return jiraRoute(route`/rest/servicedeskapi/request/${issueKey}/approval/${approvalId}`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export async function addPublicComment(issueKey, body) {
  try {
    return await jiraRoute(route`/rest/servicedeskapi/request/${issueKey}/comment`, {
      method: 'POST',
      body: JSON.stringify({ body, public: true }),
    });
  } catch (e) {
    return jiraRoute(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      body: JSON.stringify({
        body: {
          type: 'doc',
          version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }],
        },
      }),
    });
  }
}


export async function addInternalComment(issueKey, body) {
  try {
    return await jiraRoute(route`/rest/servicedeskapi/request/${issueKey}/comment`, {
      method: 'POST',
      body: JSON.stringify({ body, public: false }),
    });
  } catch (e) {
    return addPublicComment(issueKey, body);
  }
}


export async function searchJql(jql, maxResults = 20) {
  try {
    const data = await jiraRoute(route`/rest/api/3/search/jql`, {
      method: 'POST',
      body: JSON.stringify({
        jql,
        maxResults,
        fields: ['summary', 'description', 'status', 'resolution', 'reporter', 'created', 'issuetype', 'customfield_10010'],
      }),
    });
    return data.issues || data.values || [];
  } catch (e) {
    if (e.status !== 404 && e.status !== 410) throw e;
    const data = await jiraRoute(pathRoute(`/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=${maxResults}`));
    return data.issues || [];
  }
}

export async function searchUsers(query) {
  if (!query) return [];
  if (query.startsWith('qm:') || query.includes(':') && query.length > 20) {
    return [{ accountId: query, displayName: query }];
  }
  const data = await jiraRoute(pathRoute(`/rest/api/3/user/search?query=${encodeURIComponent(query)}&maxResults=5`));
  return Array.isArray(data) ? data : [];
}

export async function findApproverField(issue) {
  const names = issue.names || {};
  for (const [id, name] of Object.entries(names)) {
    if (/^approver/i.test(name)) return { id, name };
  }
  return null;
}

export async function addApproverToIssue(issueKey, accountId) {
  const issue = await getIssue(issueKey);
  const field = await findApproverField(issue);
  if (!field) return { ok: false, reason: 'no_approver_field' };
  const current = issue.fields[field.id];
  const arr = Array.isArray(current) ? current.slice() : current ? [current] : [];
  if (arr.some((u) => u.accountId === accountId)) return { ok: true, already: true, field: field.id };
  arr.push({ accountId });
  await jiraRoute(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    body: JSON.stringify({ fields: { [field.id]: arr } }),
  });
  return { ok: true, field: field.id };
}

export function issueSearchToModel(issue) {
  const fv = issue.fields || {};
  const description = adfToText(fv.description);
  const summary = fv.summary || '';
  return {
    key: issue.key,
    summary,
    description,
    status: fv.status?.name || null,
    resolution: fv.resolution?.name || null,
    requestType: requestTypeFrom(fv, issue),
    amount: primaryAmount(`${summary}\n${description}`),
    requester: fv.reporter ? { accountId: fv.reporter.accountId, displayName: fv.reporter.displayName } : null,
    created: fv.created || null,
  };
}

export { normalizeIssue };

/**
 * Issues with a pending approval (for accountId when given). Tries approval JQL first, then falls
 * back to open issues checked against the JSM approval API (see pendingScan.js for why).
 */
export async function findPendingIssues(accountId, maxResults = 30) {
  const viaJql = await searchJql(approvalJql(accountId), maxResults).catch(() => []);
  if (viaJql.length) return viaJql;
  const open = await searchJql(OPEN_ISSUES_JQL, 50).catch(() => []);
  const hits = [];
  for (const issue of rankCandidates(open, maxResults)) {
    const approvals = await getApprovals(issue.key).catch(() => null);
    if (approvals && isPendingFor(approvals, accountId)) hits.push(issue);
  }
  return hits;
}
