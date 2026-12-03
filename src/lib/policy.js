import api, { route } from '@forge/api';
import { policyPagesFromSearch } from './policyLinks.js';
import { buildPolicyCqls, needsBroadSearch, rankPolicyPages, requestTokens } from './policySearch.js';

async function searchPolicy(cql) {
  try {
    const res = await api.asUser().requestConfluence(
      route`/wiki/rest/api/content/search?cql=${cql}&limit=5&expand=body.view,excerpt`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return [];
    return policyPagesFromSearch(await res.json());
  } catch {
    return [];
  }
}

export async function findPolicyPages(issue = {}) {
  const [first, broad] = buildPolicyCqls(issue);
  const lists = [await searchPolicy(first)];
  // Strict search can miss a generic policy page on a fresh site; retry broad only when needed.
  if (broad && needsBroadSearch(lists[0])) lists.push(await searchPolicy(broad));
  return rankPolicyPages(lists, requestTokens(issue));
}
