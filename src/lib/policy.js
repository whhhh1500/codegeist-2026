import api, { route } from '@forge/api';
import { tokenize } from './text.js';

function excerptFrom(page) {
  const body = page.body?.storage?.value || page.body?.view?.value || page.excerpt || '';
  return String(body).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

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
    const results = data.results || [];
    return results.map((p) => ({
      id: p.id,
      title: p.title,
      excerpt: excerptFrom(p),
      url: p._links?.webui ? `https://errorr0819dev.atlassian.net/wiki${p._links.webui}` : null,
    }));
  } catch {
    return [];
  }
}
