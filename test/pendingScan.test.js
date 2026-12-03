import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approvalJql, isPendingFor, rankCandidates } from '../src/lib/pendingScan.js';

const me = '712020:me';
const live = [{ id: '19', finalDecision: 'pending', canAnswerApproval: true,
  approvers: [{ approver: { accountId: me, displayName: 'Zhang Shuai' }, approverDecision: 'pending' }] }];

describe('pendingScan', () => {
  it('matches a live-shaped pending approval for its approver', () => {
    assert.equal(isPendingFor(live, me), true);
    assert.equal(isPendingFor(live, 'someone-else'), false);
    assert.equal(isPendingFor(live), true);
  });
  it('ignores approvals that are decided or already answered by the user', () => {
    assert.equal(isPendingFor([{ ...live[0], finalDecision: 'approved' }], me), false);
    assert.equal(isPendingFor([{ ...live[0], approvers: [{ approver: { accountId: me }, approverDecision: 'approved' }] }], me), false);
    assert.equal(isPendingFor([], me), false);
    assert.equal(isPendingFor(null, me), false);
  });
  it('checks approval statuses first, skips canceled, and caps calls', () => {
    const mk = (key, name) => ({ key, fields: { status: { name } } });
    const ranked = rankCandidates([mk('A', 'Waiting for support'), mk('B', 'Canceled'), mk('C', 'Waiting for approval')], 2);
    assert.deepEqual(ranked.map((i) => i.key), ['C', 'A']);
  });
  it('builds approval JQL without breaking out of the quoted id', () => {
    assert.match(approvalJql('a"b'), /approver = "ab"/);
    assert.match(approvalJql(), /approval = pending\(\)/);
  });
});
