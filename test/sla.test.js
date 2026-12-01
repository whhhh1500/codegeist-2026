import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SLA, slaBandOf, slaOf, shouldSendNudge, formatNudgeComment, planStalePass,
} from '../src/lib/sla.js';

const NOW = Date.parse('2026-12-01T00:00:00.000Z');
const hoursAgo = (h) => new Date(NOW - h * 3600000).toISOString();
const daysAgo = (d) => new Date(NOW - d * 86400000).toISOString();

describe('slaBandOf', () => {
  it('uses inclusive lower bounds of the default policy', () => {
    assert.equal(slaBandOf(0, DEFAULT_SLA), 'ok');
    assert.equal(slaBandOf(0.9, DEFAULT_SLA), 'ok');
    assert.equal(slaBandOf(1, DEFAULT_SLA), 'aging');
    assert.equal(slaBandOf(1.9, DEFAULT_SLA), 'aging');
    assert.equal(slaBandOf(2, DEFAULT_SLA), 'stale');
    assert.equal(slaBandOf(4.9, DEFAULT_SLA), 'stale');
    assert.equal(slaBandOf(5, DEFAULT_SLA), 'escalate');
    assert.equal(slaBandOf(12, DEFAULT_SLA), 'escalate');
  });

  it('treats missing or non-finite age as ok', () => {
    assert.equal(slaBandOf(null), 'ok');
    assert.equal(slaBandOf(undefined), 'ok');
    assert.equal(slaBandOf(Number.NaN), 'ok');
  });
});

describe('slaOf', () => {
  it('computes floor ageDays and exact days, and flags nudge/escalate', () => {
    const stale = slaOf({ pendingSince: daysAgo(2.4) }, NOW);
    assert.equal(stale.ageDays, 2);
    assert.ok(Math.abs(stale.ageExactDays - 2.4) < 1e-9);
    assert.equal(stale.band, 'stale');
    assert.equal(stale.shouldNudge, true);
    assert.equal(stale.shouldEscalate, false);

    const esc = slaOf({ created: daysAgo(5) }, NOW);
    assert.equal(esc.band, 'escalate');
    assert.equal(esc.shouldNudge, true);
    assert.equal(esc.shouldEscalate, true);

    const fresh = slaOf({ pendingSince: hoursAgo(3) }, NOW);
    assert.equal(fresh.band, 'ok');
    assert.equal(fresh.shouldNudge, false);
  });

  it('prefers pendingSince over created', () => {
    const s = slaOf({ pendingSince: daysAgo(1), created: daysAgo(10) }, NOW);
    assert.equal(s.band, 'aging');
    assert.equal(s.ageDays, 1);
  });

  it('returns a safe ok object when no usable date is present', () => {
    const s = slaOf({ key: 'X' }, NOW);
    assert.deepEqual(s, { ageDays: null, ageExactDays: null, band: 'ok', shouldNudge: false, shouldEscalate: false });
    assert.equal(slaOf({ pendingSince: 'nope' }, NOW).band, 'ok');
  });
});

describe('shouldSendNudge', () => {
  it('never nudges ok or aging bands', () => {
    assert.equal(shouldSendNudge({ band: 'ok', now: NOW }), false);
    assert.equal(shouldSendNudge({ band: 'aging', now: NOW }), false);
  });

  it('nudges stale or escalate when there is no prior stamp', () => {
    assert.equal(shouldSendNudge({ band: 'stale', now: NOW }), true);
    assert.equal(shouldSendNudge({ band: 'escalate', lastNudgeAt: null, now: NOW }), true);
  });

  it('respects the cooldown and treats a bad stamp as missing', () => {
    assert.equal(shouldSendNudge({ band: 'stale', lastNudgeAt: daysAgo(1), now: NOW, minIntervalDays: 2 }), false);
    assert.equal(shouldSendNudge({ band: 'stale', lastNudgeAt: daysAgo(2), now: NOW, minIntervalDays: 2 }), true);
    assert.equal(shouldSendNudge({ band: 'escalate', lastNudgeAt: 'not-a-date', now: NOW }), true);
  });
});

describe('formatNudgeComment', () => {
  it('writes a reminder with recommendation and optional flags', () => {
    const text = formatNudgeComment({
      ageExactDays: 2.5,
      recommendation: 'review',
      flags: [{ message: 'Amount looks unusual.' }],
      band: 'stale',
    });
    assert.match(text, /pending for 2.5 days/);
    assert.match(text, /Recommendation: review/);
    assert.match(text, /Amount looks unusual/);
    assert.doesNotMatch(text, /escalation threshold/);
  });

  it('uses escalation wording past the escalate threshold', () => {
    const text = formatNudgeComment({ ageExactDays: 6, recommendation: 'ask_requester', band: 'escalate' });
    assert.match(text, /escalation threshold/);
    assert.match(text, /Recommendation: ask_requester/);
  });
});

describe('planStalePass', () => {
  it('nudges only stale/escalate items that are off cooldown', () => {
    const actions = planStalePass({
      now: NOW,
      lastNudgeByKey: {
        'APRV-STALE-RECENT': { at: daysAgo(1) },
        'APRV-STALE-OLD': daysAgo(3),
      },
      issues: [
        { key: 'APRV-FRESH', created: hoursAgo(5), recommendation: 'approve_under_policy' },
        { key: 'APRV-AGING', pendingSince: daysAgo(1.2), recommendation: 'review' },
        { key: 'APRV-STALE-RECENT', fields: { created: daysAgo(3) }, recommendation: 'review' },
        { key: 'APRV-STALE-OLD', created: daysAgo(3), recommendation: 'review', flags: [{ message: 'Need CFO.' }] },
        { key: 'APRV-ESC', created: daysAgo(8), recommendation: 'review' },
        { recommendation: 'review', created: daysAgo(10) },
      ],
    });
    assert.deepEqual(actions.map((a) => a.key), ['APRV-STALE-OLD', 'APRV-ESC']);
    assert.equal(actions[0].type, 'nudge');
    assert.equal(actions[0].sla.band, 'stale');
    assert.match(actions[0].comment, /Need CFO/);
    assert.equal(actions[1].sla.band, 'escalate');
    assert.match(actions[1].comment, /escalation threshold/);
  });
});
