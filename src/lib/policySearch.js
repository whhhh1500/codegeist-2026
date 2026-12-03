/**
 * Pure helpers for finding the right Confluence policy page (no Forge imports, unit-testable).
 *
 * Why: a strict CQL search that also requires the request's own words (e.g. "laptop") misses a
 * generic "Purchase approval policy" page on a fresh judge site, so the brief silently loses its
 * policy checks. We search strict first, fall back to a broad policy search, then rank results so
 * pages with machine-readable thresholds win and unrelated "approval" pages do not pollute rules.
 */
import { tokenize } from './text.js';
import { parsePolicyRules } from './flags.js';

const BASE_CLAUSES = ['type=page', '(title~policy OR title~approval OR text~"approval policy")'];

// Tokens are already [a-z0-9$] only (see tokenize), so they are safe inside a quoted CQL string.
export function requestTokens({ requestType, summary } = {}, max = 4) {
  return tokenize([requestType, summary].filter(Boolean).join(' '))
    .filter((t) => !/^\$?[0-9]+$/.test(t))
    .slice(0, max);
}

export function buildPolicyCqls(issue = {}) {
  const tokens = requestTokens(issue);
  const broad = BASE_CLAUSES.join(' AND ');
  if (!tokens.length) return [broad];
  const strict = [...BASE_CLAUSES, `text~"${tokens.join(' ')}"`].join(' AND ');
  return [strict, broad];
}

export function scorePolicyPage(page = {}, tokens = []) {
  const title = String(page.title || '').toLowerCase();
  const text = `${title} ${String(page.excerpt || '').toLowerCase()}`;
  const rules = parsePolicyRules(`${page.title || ''}\n${page.excerpt || ''}`);
  let score = 0;
  if (rules.length) score += 10;
  if (/\bpolic(y|ies)\b/.test(title)) score += 2;
  if (/\bapprov/.test(title)) score += 1;
  // Relevance to the request outweighs generic title words among threshold pages.
  for (const t of tokens) if (text.includes(t)) score += 3;
  return { score, ruleCount: rules.length };
}

/**
 * Merge pages from several searches (dedupe by id, keep first-seen order as a tiebreak), rank them,
 * and keep at most `limit`. If any page has parseable thresholds, pages without thresholds are
 * dropped so they cannot dilute the excerpt shown to the approver.
 */
export function rankPolicyPages(pageLists = [], tokens = [], limit = 2) {
  const seen = new Map();
  let order = 0;
  for (const list of pageLists) {
    for (const p of list || []) {
      const key = p.id || p.url || p.title;
      if (!key || seen.has(key)) continue;
      seen.set(key, { page: p, order: order++, ...scorePolicyPage(p, tokens) });
    }
  }
  let ranked = [...seen.values()].sort((a, b) => b.score - a.score || a.order - b.order);
  if (ranked.some((r) => r.ruleCount > 0)) ranked = ranked.filter((r) => r.ruleCount > 0);
  return ranked.slice(0, limit).map((r) => r.page);
}

/** True when the strict search gave no page with machine-readable thresholds. */
export function needsBroadSearch(pages = []) {
  return !pages.some((p) => parsePolicyRules(`${p.title || ''}\n${p.excerpt || ''}`).length > 0);
}
