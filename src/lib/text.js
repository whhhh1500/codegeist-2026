const STOP = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'were',
  'have', 'has', 'had', 'but', 'not', 'you', 'your', 'our', 'their', 'please',
  'request', 'approval', 'approve', 'access', 'need', 'needed', 'would', 'like',
  'into', 'about', 'after', 'before', 'than', 'then', 'just', 'also', 'via',
]);

export function tokenize(text) {
  return [...new Set(String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9$]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w)))];
}

export function jaccard(a, b) {
  const sa = new Set(a);
  const sb = new Set(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter += 1;
  return inter / new Set([...sa, ...sb]).size;
}

/**
 * Extract dollar-like amounts from free text. Understands $5,000, USD 5k, 5000 USD, 5,000.00.
 * Returns every amount found; callers usually take the largest as the request total.
 */
export function extractAmounts(text) {
  const src = String(text || '');
  const found = [];
  const patterns = [
    /(?:usd|us\$|\$)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*([kmb])?/gi,
    /\b([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*([kmb])?\s*(?:usd|us\$|dollars?)\b/gi,
    /\$\s*([0-9]+(?:\.[0-9]+)?)\s*([kmb])\b/gi,
  ];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(src))) {
      const n = parseFloat(m[1].replace(/,/g, ''));
      if (!Number.isFinite(n)) continue;
      const mul = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1;
      found.push(n * mul);
    }
  }
  return found;
}

export function primaryAmount(text) {
  const amounts = extractAmounts(text);
  if (!amounts.length) return null;
  return Math.max(...amounts);
}

export function daysBetween(iso, now = Date.now()) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return (now - t) / 86400000;
}

export function median(nums) {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

export function parseUntil(until) {
  if (!until) return null;
  const s = String(until).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(`${s}T23:59:59.000Z`).toISOString();
  }
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}
