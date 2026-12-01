/**
 * Pure helpers for the ApprovalPilot queue page.
 * No Forge imports — safe to unit test in Node.
 */
import { slaOf } from './sla.js';


const RISK_RANK = {
  review: 0,
  ask_requester: 1,
  approve_under_policy: 2,
};

const ERROR_RANK = 99;
const UNKNOWN_RANK = 50;

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

export function riskRankOf(item) {
  if (item?.error) return ERROR_RANK;
  const rec = item?.recommendation;
  if (rec && Object.prototype.hasOwnProperty.call(RISK_RANK, rec)) return RISK_RANK[rec];
  return UNKNOWN_RANK;
}

/**
 * Whole days elapsed since pendingSince (preferred) or created.
 * Returns null when no usable date is present.
 */
export function ageDaysOf(item, now = Date.now()) {
  const iso = item?.pendingSince || item?.created;
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.floor((now - t) / 86400000);
}

/**
 * Ascending string key: risk band, then older first, then larger amount, then issue key.
 */
export function sortKeyOf({ riskRank, ageDays, amount, key } = {}) {
  const rank = isFiniteNumber(riskRank) ? riskRank : UNKNOWN_RANK;
  const age = isFiniteNumber(ageDays) ? ageDays : -1;
  const amt = isFiniteNumber(amount) ? amount : -1;
  const agePart = String(1_000_000 - age).padStart(8, '0');
  const amtPart = String(1_000_000_000_000 - amt).padStart(16, '0');
  return `${String(rank).padStart(3, '0')}:${agePart}:${amtPart}:${key || ''}`;
}

export function decorateQueueItem(item = {}, now = Date.now()) {
  const ageDays = ageDaysOf(item, now);
  const riskRank = riskRankOf(item);
  const sortKey = sortKeyOf({
    riskRank,
    ageDays,
    amount: item.amount,
    key: item.key,
  });
  const sla = slaOf(item, now);
  return { ...item, ageDays, riskRank, sortKey, sla };
}

function compareQueueItems(a, b) {
  const ae = a.error ? 1 : 0;
  const be = b.error ? 1 : 0;
  if (ae !== be) return ae - be;
  if (a.sortKey < b.sortKey) return -1;
  if (a.sortKey > b.sortKey) return 1;
  return 0;
}

/**
 * Decorates (if needed) and sorts a list: review, ask_requester,
 * approve_under_policy, then any other band; errors always last.
 * Within a band: ageDays desc, then amount desc, then issue key.
 * Does not mutate the input array.
 */
export function sortQueue(items = [], now = Date.now()) {
  return (items || [])
    .map((item) => decorateQueueItem(item, now))
    .sort(compareQueueItems);
}

export function summarizeQueue(items = []) {
  const counts = { review: 0, ask: 0, approvable: 0, errors: 0, delegated: 0, aging: 0, stale: 0, escalate: 0 };
  for (const item of items || []) {
    if (item?.error) counts.errors += 1;
    else if (item?.recommendation === 'review') counts.review += 1;
    else if (item?.recommendation === 'ask_requester') counts.ask += 1;
    else if (item?.recommendation === 'approve_under_policy') counts.approvable += 1;
    if (item?.delegated) counts.delegated += 1;
    const band = item?.sla?.band;
    if (band === 'aging') counts.aging += 1;
    else if (band === 'stale') counts.stale += 1;
    else if (band === 'escalate') counts.escalate += 1;
  }
  return counts;
}
