/**
 * Pure helpers for Confluence policy search results (no Forge imports, unit-testable).
 * Links are built from the response's own `_links.base`, so they work on any site the
 * app is installed on. Without a base, fall back to a same-host `/wiki/...` path, which
 * resolves correctly from Jira on the same Atlassian site.
 */
export function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function excerptFrom(page = {}) {
  return stripHtml(page.body?.storage?.value || page.body?.view?.value || page.excerpt || '');
}

export function pageUrl(page = {}, base) {
  const webui = page._links?.webui;
  if (!webui) return null;
  if (/^https?:\/\//i.test(webui)) return webui;
  const path = webui.startsWith('/') ? webui : `/${webui}`;
  const b = String(page._links?.base || base || '').replace(/\/+$/, '');
  if (b) return `${b}${path}`;
  return path.startsWith('/wiki/') ? path : `/wiki${path}`;
}

export function policyPagesFromSearch(data = {}) {
  const base = data._links?.base;
  return (data.results || []).map((p) => ({
    id: p.id,
    title: p.title,
    excerpt: excerptFrom(p),
    url: pageUrl(p, base),
  }));
}
