import { daysBetween, median, tokenize, jaccard } from './text.js';

/**
 * Pull threshold rules out of a policy page. Examples this understands:
 *  - "Purchases over $5,000 need CFO approval"
 *  - "Requests above USD 1000 require Legal"
 *  - "Anything greater than $10k must be approved by Finance"
 */
export function parsePolicyRules(policyText) {
  const src = String(policyText || '');
  const rules = [];
  const re = /(?:over|above|greater than|more than|exceed(?:s|ing)?|>)\s*(usd|us\$|\$)?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*([kmb])?\s*(?:usd|us\$|dollars?)?[^.\n]{0,80}?(?:need(?:s)?|require(?:s)?|must be approved by|approved by)\s+([A-Z][A-Za-z0-9/& -]{1,40})/gi;
  let m;
  while ((m = re.exec(src))) {
    const n = parseFloat(m[2].replace(/,/g, ''));
    const mul = { k: 1e3, m: 1e6, b: 1e9 }[(m[3] || '').toLowerCase()] || 1;
    const role = m[4].replace(/\s+approval\b/i, '').trim();
    if (Number.isFinite(n) && role) {
      rules.push({ threshold: n * mul, role, raw: m[0].trim() });
    }
  }
  return rules;
}

export function similarScore(current, past) {
  let score = 0;
  if (current.requestType && past.requestType && current.requestType === past.requestType) {
    score += 0.4;
  }
  score += 0.5 * jaccard(
    tokenize([current.summary, current.description].filter(Boolean).join(' ')),
    tokenize([past.summary, past.description].filter(Boolean).join(' ')),
  );
  if (current.amount != null && past.amount != null && current.amount > 0 && past.amount > 0) {
    const ratio = Math.min(current.amount, past.amount) / Math.max(current.amount, past.amount);
    score += 0.1 * ratio;
  }
  return Math.min(1, score);
}

export function buildFlags({
  issue,
  similar = [],
  policyRules = [],
  requesterHistory = [],
  staleAfterDays = 2,
  now = Date.now(),
} = {}) {
  const flags = [];
  const amount = issue?.amount ?? null;
  const text = [issue?.summary, issue?.description, ...(issue?.fields || []).map((f) => `${f.name} ${f.value}`)].join(' ');
  const looksPurchase = /purchase|procure|invoice|vendor|budget|renewal|subscription|license/i.test(
    `${issue?.requestType || ''} ${text}`,
  );

  if (amount == null && looksPurchase) {
    flags.push({
      level: 'warn',
      code: 'missing_amount',
      message: 'This looks like a purchase but no dollar amount was found in the request.',
    });
  }
  const desc = (issue?.description || '').trim();
  if (desc.length < 20) {
    flags.push({
      level: 'warn',
      code: 'missing_info',
      message: 'The request description is empty or too short to judge.',
    });
  }

  const pendingSince = issue?.pendingSince || issue?.created;
  const staleDays = daysBetween(pendingSince, now);
  if (staleDays != null && staleDays >= staleAfterDays) {
    flags.push({
      level: 'info',
      code: 'stale',
      message: `Pending for ${staleDays.toFixed(1)} days (threshold ${staleAfterDays}d).`,
      days: staleDays,
    });
  }

  if (amount != null && policyRules.length) {
    const hits = policyRules.filter((r) => amount > r.threshold);
    if (hits.length) {
      const top = hits.sort((a, b) => b.threshold - a.threshold)[0];
      const approverBlob = (issue?.approverNames || []).join(' ').toLowerCase();
      const roleTokens = tokenize(top.role);
      const covered = roleTokens.some((t) => approverBlob.includes(t.toLowerCase()));
      flags.push({
        level: covered ? 'info' : 'alert',
        code: covered ? 'policy_threshold' : 'policy_mismatch',
        message: covered
          ? `Amount $${amount.toLocaleString()} exceeds the $${top.threshold.toLocaleString()} policy threshold; required approver (${top.role}) appears to be assigned.`
          : `Amount $${amount.toLocaleString()} exceeds the $${top.threshold.toLocaleString()} policy threshold that requires ${top.role}, who does not appear among the current approvers.`,
        threshold: top.threshold,
        role: top.role,
        raw: top.raw,
      });
    }
  }

  const pastAmounts = similar.map((s) => s.amount).filter((n) => Number.isFinite(n) && n > 0);
  const med = median(pastAmounts);
  if (amount != null && med != null && pastAmounts.length >= 3 && amount > 2 * med) {
    flags.push({
      level: 'alert',
      code: 'unusual_amount',
      message: `Amount $${amount.toLocaleString()} is more than twice the median of similar past requests ($${med.toLocaleString()}).`,
      median: med,
    });
  }

  if (!requesterHistory.length) {
    flags.push({
      level: 'info',
      code: 'first_time_requester',
      message: 'No earlier resolved requests were found for this requester.',
    });
  }

  const closeDeclines = similar.filter((s) => /decline|denied|rejected/i.test(`${s.resolution || ''} ${s.status || ''}`) && similarScore(issue, s) >= 0.55);
  if (closeDeclines.length) {
    flags.push({
      level: 'alert',
      code: 'similar_declined',
      message: `${closeDeclines.length} similar past request(s) were declined, including ${closeDeclines[0].key}.`,
      keys: closeDeclines.slice(0, 3).map((s) => s.key),
    });
  }

  return flags;
}

export function recommend(flags = []) {
  const codes = new Set(flags.map((f) => f.code));
  if (codes.has('missing_amount') || codes.has('missing_info')) return 'ask_requester';
  if (codes.has('policy_mismatch') || codes.has('unusual_amount') || codes.has('similar_declined')) return 'review';
  if (flags.every((f) => f.level !== 'alert')) return 'approve_under_policy';
  return 'review';
}
