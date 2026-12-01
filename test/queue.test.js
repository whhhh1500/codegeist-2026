import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decorateQueueItem, sortQueue, summarizeQueue } from '../src/lib/queue.js';

const NOW = Date.parse('2026-12-01T00:00:00.000Z');

describe('decorateQueueItem', () => {
  it('computes ageDays from pendingSince and assigns a review riskRank', () => {
    const d = decorateQueueItem({
      key: 'APRV-19',
      recommendation: 'review',
      amount: 8500,
      pendingSince: '2026-11-28T00:00:00.000Z',
    }, NOW);
    assert.equal(d.ageDays, 3);
    assert.equal(d.riskRank, 0);
    assert.equal(d.sla.band, 'stale');
    assert.equal(d.sla.shouldNudge, true);
    assert.equal(typeof d.sortKey, 'string');
    assert.match(d.sortKey, /APRV-19$/);
  });

  it('falls back to created when pendingSince is missing', () => {
    const d = decorateQueueItem({
      key: 'APRV-20',
      recommendation: 'approve_under_policy',
      created: '2026-11-30T00:00:00.000Z',
    }, NOW);
    assert.equal(d.ageDays, 1);
    assert.equal(d.riskRank, 2);
  });

  it('returns null ageDays when no date is present or the date is invalid', () => {
    assert.equal(decorateQueueItem({ key: 'A', recommendation: 'review' }, NOW).ageDays, null);
    assert.equal(decorateQueueItem({ key: 'B', pendingSince: 'not-a-date' }, NOW).ageDays, null);
  });

  it('attaches escalate SLA for requests older than 5 days', () => {
    const d = decorateQueueItem({
      key: 'APRV-OLD',
      recommendation: 'review',
      pendingSince: '2026-11-20T00:00:00.000Z',
    }, NOW);
    assert.equal(d.sla.band, 'escalate');
    assert.equal(d.sla.shouldEscalate, true);
  });

  it('ranks ask_requester between review and approvable', () => {
    const ask = decorateQueueItem({ key: 'Q', recommendation: 'ask_requester' }, NOW);
    const review = decorateQueueItem({ key: 'R', recommendation: 'review' }, NOW);
    const ok = decorateQueueItem({ key: 'O', recommendation: 'approve_under_policy' }, NOW);
    assert.ok(review.riskRank < ask.riskRank);
    assert.ok(ask.riskRank < ok.riskRank);
  });
});

describe('sortQueue', () => {
  it('orders review, then ask_requester, then approve_under_policy', () => {
    const sorted = sortQueue([
      { key: 'C', recommendation: 'approve_under_policy', pendingSince: '2026-11-01T00:00:00.000Z', amount: 9999 },
      { key: 'B', recommendation: 'ask_requester', pendingSince: '2026-11-01T00:00:00.000Z', amount: 9999 },
      { key: 'A', recommendation: 'review', pendingSince: '2026-11-30T00:00:00.000Z', amount: 1 },
    ], NOW);
    assert.deepEqual(sorted.map((i) => i.key), ['A', 'B', 'C']);
  });

  it('within a band sorts by ageDays descending then amount descending', () => {
    const sorted = sortQueue([
      { key: 'NEW-SMALL', recommendation: 'review', pendingSince: '2026-11-30T00:00:00.000Z', amount: 100 },
      { key: 'OLD-SMALL', recommendation: 'review', pendingSince: '2026-11-20T00:00:00.000Z', amount: 100 },
      { key: 'OLD-LARGE', recommendation: 'review', pendingSince: '2026-11-20T00:00:00.000Z', amount: 8000 },
      { key: 'NODATE', recommendation: 'review', amount: 99999 },
    ], NOW);
    assert.deepEqual(sorted.map((i) => i.key), ['OLD-LARGE', 'OLD-SMALL', 'NEW-SMALL', 'NODATE']);
  });

  it('places items with error last, after every recommendation band', () => {
    const sorted = sortQueue([
      { key: 'ERR', error: 'failed to load', recommendation: 'review', pendingSince: '2026-10-01T00:00:00.000Z', amount: 99999 },
      { key: 'OK', recommendation: 'approve_under_policy', pendingSince: '2026-11-30T00:00:00.000Z', amount: 1 },
    ], NOW);
    assert.deepEqual(sorted.map((i) => i.key), ['OK', 'ERR']);
    assert.ok(sorted[1].riskRank > sorted[0].riskRank);
  });

  it('uses issue key as a stable tie-breaker', () => {
    const sorted = sortQueue([
      { key: 'APRV-22', recommendation: 'review', pendingSince: '2026-11-29T00:00:00.000Z', amount: 100 },
      { key: 'APRV-19', recommendation: 'review', pendingSince: '2026-11-29T00:00:00.000Z', amount: 100 },
    ], NOW);
    assert.deepEqual(sorted.map((i) => i.key), ['APRV-19', 'APRV-22']);
  });

  it('does not mutate the input array', () => {
    const items = [
      { key: 'B', recommendation: 'ask_requester' },
      { key: 'A', recommendation: 'review' },
    ];
    const snapshot = structuredClone(items);
    sortQueue(items, NOW);
    assert.deepEqual(items, snapshot);
  });
});

describe('summarizeQueue', () => {
  it('counts review, ask, approvable, errors, and delegated items', () => {
    const counts = summarizeQueue([
      { key: 'A', recommendation: 'review' },
      { key: 'B', recommendation: 'review', delegated: true },
      { key: 'C', recommendation: 'ask_requester' },
      { key: 'D', recommendation: 'approve_under_policy', delegated: true },
      { key: 'E', error: 'boom', delegated: true },
    ]);
    assert.deepEqual(counts, { review: 2, ask: 1, approvable: 1, errors: 1, delegated: 3, aging: 0, stale: 0, escalate: 0 });
  });

  it('does not count an error item in a recommendation bucket', () => {
    const counts = summarizeQueue([{ key: 'E', error: 'x', recommendation: 'review' }]);
    assert.equal(counts.review, 0);
    assert.equal(counts.errors, 1);
    assert.equal(counts.delegated, 0);
  });

  it('counts stale and escalate bands from item.sla', () => {
    const counts = summarizeQueue([
      { key: 'A', recommendation: 'review', sla: { band: 'stale' } },
      { key: 'B', recommendation: 'ask_requester', sla: { band: 'aging' } },
      { key: 'C', recommendation: 'review', sla: { band: 'escalate' } },
      { key: 'D', recommendation: 'approve_under_policy', sla: { band: 'ok' } },
    ]);
    assert.equal(counts.aging, 1);
    assert.equal(counts.stale, 1);
    assert.equal(counts.escalate, 1);
  });
});

