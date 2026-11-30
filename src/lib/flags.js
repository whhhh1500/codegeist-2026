import { daysBetween, median, tokenize, jaccard } from './text.js';

const GENERIC_ROLE = /^(a |an |the )?(manager|managers|supervisor|supervisors|lead|leads|approver|approvers)$/i;

function parseMoney(n, suffix) {
  const v = parseFloat(String(n).replace(/,/g, ''));
  const mul = { k: 1e3, m: 1e6, b: 1e9 }[(suffix || '').toLowerCase()] || 1;
  return v * mul;
}

/**
 * Pull threshold rules out of a policy page. Examples this understands:
 *  - "Purchases over $5,000 need CFO approval"
 *  - "Requests above USD 1000 require Legal"
 *  - "Anything greater than $10k must be approved by Finance"
 *  - "Purchases over $100 and at or under $5,000 may be approved by a manager" (permissive band)
 */
export function parsePolicyRules(policyText) {
  const src = String(policyText || '');
  const rules = [];
  const money = String.raw`(usd|us\$|\$)?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*(?:([kmb])\b)?\s*(?:usd|us\$|dollars?)?`;
  const re = new RegExp(
    String.raw`(?:over|above|greater than|more than|exceed(?:s|ing)?|>)\s*` +
      money +
      String.raw`(?:\s*(?:and|,)?\s*(?:at or )?(?:under|below|up to|or less than|or under)\s*` + money + String.raw`)?` +
      String.raw`[^\.\n]{0,80}?` +
      String.raw`(need(?:s)?|require(?:s)?|must be approved by|may be approved by|approved by)\s+` +
      String.raw`([A-Z][A-Za-z0-9/& -]{1,40})`,
    'gi',
  );
  let m;
  while ((m = re.exec(src))) {
    const threshold = parseMoney(m[2], m[3]);
    const cap = m[5] ? parseMoney(m[5], m[6]) : null;
    const verb = (m[7] || '').toLowerCase();
    const role = (m[8] || '').replace(/\s+approval\b/i, '').trim();
    const kind = /may be approved by/.test(verb) ? 'permissive' : 'required';
    if (Number.isFinite(threshold) && role) {
      rules.push({ threshold, cap: Number.isFinite(cap) ? cap : null, role, kind, raw: m[0].trim() });
    }
  }
  return rules;
}

export function roleIsCovered(role, approverNames = []) {
  const names = (approverNames || []).map((n) => String(n || '').trim()).filter(Boolean);
  const blob = ' ' + names.join(' ').toLowerCase() + ' ';
  const tokens = tokenize(role).filter((t) => t.length > 2);
  if (tokens.some((t) => blob.includes(' ' + t.toLowerCase() + ' ') || new RegExp('(?:^|[^a-z0-9])' + t + '(?:[^a-z0-9]|$)', 'i').test(names.join(' ')))) {
    return true;
  }
  return GENERIC_ROLE.test(String(role || '').trim()) && names.length > 0;
}

export function classifyDecision(item = {}) {
  const explicit = String(item.decision || item.approvalDecision || item.finalDecision || '').toLowerCase();
  if (explicit) {
    if (/declin|denied|rejected/.test(explicit)) return 'declined';
    if (/cancel/.test(explicit)) return 'canceled';
    if (/pending|current/.test(explicit)) return 'pending';
    if (/approved/.test(explicit)) return 'approved';
  }
  let sawApproved = false;
  for (const a of item.approvals || []) {
    const d = classifyDecision({ finalDecision: a.finalDecision || a.decision });
    if (d === 'declined') return 'declined';
    if (d === 'approved') sawApproved = true;
  }
  if (sawApproved) return 'approved';
  const status = String(item.status || '');
  const resolution = String(item.resolution || '');
  const blob = resolution + ' ' + status;
  if (/cancel/i.test(blob)) return 'canceled';
  if (/decline|denied|rejected/i.test(blob)) return 'declined';
  if (/\bapproved\b/i.test(resolution) || /^approved$/i.test(status)) return 'approved';
  if (/waiting|pending|in progress|to do/i.test(status)) return 'pending';
  return 'other';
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
  score += 0.2 * jaccard(tokenize(current.summary || ''), tokenize(past.summary || ''));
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
  const text = [issue?.summary, issue?.description, ...(issue?.fields || []).map((f) => f.name + ' ' + f.value)].join(' ');
  const looksPurchase = /purchase|procure|invoice|vendor|budget|renewal|subscription|license|\bbuy\b|\borders?\b|hardware|equipment/i.test(
    (issue?.requestType || '') + ' ' + text,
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
      message: 'Pending for ' + staleDays.toFixed(1) + ' days (threshold ' + staleAfterDays + 'd).',
      days: staleDays,
    });
  }

  if (amount != null && policyRules.length) {
    const inBand = (r) => amount > r.threshold && (r.cap == null || amount <= r.cap);
    const requiredHits = policyRules.filter((r) => (r.kind || 'required') === 'required' && inBand(r));
    const permissiveHits = policyRules.filter((r) => r.kind === 'permissive' && inBand(r));
    const hits = requiredHits.length ? requiredHits : permissiveHits;
    if (hits.length) {
      const top = hits.slice().sort((a, b) => b.threshold - a.threshold)[0];
      const covered = roleIsCovered(top.role, issue?.approverNames || []);
      const isRequired = (top.kind || 'required') === 'required';
      const amountLabel = '$' + amount.toLocaleString();
      const thresholdLabel = '$' + top.threshold.toLocaleString();
      let message;
      if (covered) {
        message = 'Amount ' + amountLabel + ' exceeds the ' + thresholdLabel + ' policy threshold; required approver (' + top.role + ') appears to be assigned.';
      } else if (isRequired) {
        message = 'Amount ' + amountLabel + ' exceeds the ' + thresholdLabel + ' policy threshold that requires ' + top.role + ', who does not appear among the current approvers.';
      } else {
        const capBit = top.cap != null ? '-$' + top.cap.toLocaleString() : '';
        message = 'Amount ' + amountLabel + ' is in the ' + thresholdLabel + capBit + ' band that may be approved by ' + top.role + '.';
      }
      flags.push({
        level: covered || !isRequired ? 'info' : 'alert',
        code: covered || !isRequired ? 'policy_threshold' : 'policy_mismatch',
        message,
        threshold: top.threshold,
        role: top.role,
        raw: top.raw,
      });
    }
  }

  const pastAmounts = similar
    .filter((s) => classifyDecision(s) !== 'canceled' && classifyDecision(s) !== 'pending')
    .filter((s) => s.score == null || s.score >= 0.5)
    .map((s) => s.amount)
    .filter((n) => Number.isFinite(n) && n > 0);
  const med = median(pastAmounts);
  if (amount != null && med != null && pastAmounts.length >= 3 && amount > 2 * med) {
    flags.push({
      level: 'alert',
      code: 'unusual_amount',
      message: 'Amount $' + amount.toLocaleString() + ' is more than twice the median of similar past requests ($' + med.toLocaleString() + ').',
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

  const closeDeclines = similar.filter((s) => classifyDecision(s) === 'declined' && similarScore(issue, s) >= 0.55);
  if (closeDeclines.length) {
    flags.push({
      level: 'alert',
      code: 'similar_declined',
      message: closeDeclines.length + ' similar past request(s) were declined, including ' + closeDeclines[0].key + '.',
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
