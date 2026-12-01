/**
 * Pure SLA / staleness helpers for ApprovalPilot.
 * No Forge imports — safe to unit test in Node.
 *
 * Bands (inclusive lower bound, using exact elapsed days):
 *   ok        — younger than agingAfterDays
 *   aging     — waiting, not yet nudged
 *   stale     — past the reminder threshold
 *   escalate  — past the escalation threshold
 */

export const DEFAULT_SLA = {
  agingAfterDays: 1,
  staleAfterDays: 2,
  escalateAfterDays: 5,
  nudgeEveryDays: 2,
};

const BAND_RANK = { ok: 0, aging: 1, stale: 2, escalate: 3 };

export function slaBandRank(band) {
  return Object.prototype.hasOwnProperty.call(BAND_RANK, band) ? BAND_RANK[band] : 0;
}

export function ageMsOf(item, now = Date.now()) {
  const iso = item?.pendingSince || item?.created;
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return now - t;
}

export function slaBandOf(ageDays, policy = DEFAULT_SLA) {
  if (ageDays == null || !Number.isFinite(ageDays)) return 'ok';
  if (ageDays >= policy.escalateAfterDays) return 'escalate';
  if (ageDays >= policy.staleAfterDays) return 'stale';
  if (ageDays >= policy.agingAfterDays) return 'aging';
  return 'ok';
}

/**
 * @returns {{ ageDays: number|null, ageExactDays: number|null, band: string, shouldNudge: boolean, shouldEscalate: boolean }}
 */
export function slaOf(item = {}, now = Date.now(), policy = DEFAULT_SLA) {
  const ms = ageMsOf(item, now);
  if (ms == null) {
    return { ageDays: null, ageExactDays: null, band: 'ok', shouldNudge: false, shouldEscalate: false };
  }
  const ageExactDays = ms / 86400000;
  const ageDays = Math.floor(ageExactDays);
  const band = slaBandOf(ageExactDays, policy);
  return {
    ageDays,
    ageExactDays,
    band,
    shouldNudge: band === 'stale' || band === 'escalate',
    shouldEscalate: band === 'escalate',
  };
}

/**
 * Whether a scheduled pass should post a reminder now.
 * Only stale/escalate bands are eligible; honors the cooldown window.
 */
export function shouldSendNudge({
  band,
  lastNudgeAt = null,
  now = Date.now(),
  minIntervalDays = DEFAULT_SLA.nudgeEveryDays,
 } = {}) {
  if (band !== 'stale' && band !== 'escalate') return false;
  if (!lastNudgeAt) return true;
  const t = new Date(lastNudgeAt).getTime();
  if (!Number.isFinite(t)) return true;
  return now - t >= minIntervalDays * 86400000;
}

export function formatNudgeComment({ ageExactDays, recommendation, flags = [], band } = {}) {
  const days = Number.isFinite(ageExactDays) ? ageExactDays.toFixed(1) : '?';
  const rec = recommendation || 'review';
  const flagText = (flags || []).map((f) => f.message).filter(Boolean).join(' ');
  const head = band === 'escalate'
    ? 'ApprovalPilot escalation: this request has been pending for ' + days + ' days and is past the escalation threshold.'
    : 'ApprovalPilot reminder: this request has been pending for ' + days + ' days.';
  const recBit = ' Recommendation: ' + rec + '.';
  return flagText ? head + recBit + ' ' + flagText : head + recBit;
}

/**
 * Decide which pending issues to nudge on a scheduled pass.
 * issues: [{ key, pendingSince|created|fields.created, recommendation, flags }]
 * lastNudgeByKey: { [issueKey]: ISO timestamp string | { at } }
 */
export function planStalePass({
  issues = [],
  lastNudgeByKey = {},
  now = Date.now(),
  policy = DEFAULT_SLA,
 } = {}) {
  const actions = [];
  for (const issue of issues || []) {
    const key = issue.key;
    if (!key) continue;
    const pendingSince = issue.pendingSince || issue.created || issue.fields?.created || null;
    const sla = slaOf({ ...issue, pendingSince }, now, policy);
    const raw = lastNudgeByKey[key];
    const lastNudgeAt = raw && typeof raw === 'object' ? raw.at : raw;
    if (!shouldSendNudge({
      band: sla.band,
      lastNudgeAt,
      now,
      minIntervalDays: policy.nudgeEveryDays,
    })) continue;
    actions.push({
      type: 'nudge',
      key,
      sla,
      comment: formatNudgeComment({
        ageExactDays: sla.ageExactDays,
        recommendation: issue.recommendation,
        flags: issue.flags,
        band: sla.band,
      }),
    });
  }
  return actions;
}
