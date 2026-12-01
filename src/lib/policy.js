import api, { route } from '@forge/api';
import { tokenize } from './text.js';
import { policyPagesFromSearch } from './policyLinks.js';

export async function findPolicyPages({ requestType, summary, description } = {}) {
  const tokens = tokenize([requestType, summary].filter(Boolean).join(' ')).slice(0, 4);
  const clauses = ['type=page', '(title~policy OR title~approval OR text~"approval policy")'];
  if (tokens.length) clauses.push(`text~"${tokens.join(' ')}"`);
  const cql = clauses.join(' AND ');
  try {
    const res = await api.asUser().requestConfluence(
      route`/wiki/rest/api/content/search?cql=${cql}&limit=5&expand=body.view,excerpt`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return [];
    const data = await res.json();
    return policyPagesFromSearch(data);
  } catch {
    return [];
  }
}
