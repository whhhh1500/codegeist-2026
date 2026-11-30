import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractAmounts, primaryAmount, parseUntil, median, tokenize, jaccard } from '../src/lib/text.js';
import { parsePolicyRules, buildFlags, recommend, similarScore, classifyDecision, roleIsCovered } from '../src/lib/flags.js';
import { buildBrief, normalizeIssue, adfToText, compactHistory, requestTypeFrom } from '../src/lib/brief.js';

describe('amount parsing', () => {
  it('reads $5,000 and USD 5k and 5000 USD', () => {
    assert.equal(primaryAmount('Please approve a purchase of $5,000 for laptops'), 5000);
    assert.equal(primaryAmount('Budget is USD 5k this quarter'), 5000);
    assert.equal(primaryAmount('Total 12,500 USD plus tax'), 12500);
    assert.deepEqual(extractAmounts('Quote $1,200 or $2,400'), [1200, 2400]);
  });
  it('returns null when no amount is present', () => {
    assert.equal(primaryAmount('Please grant staging access'), null);
  });
});

describe('policy rules', () => {
  const policy = 'Purchases over $5,000 need CFO approval. Access requests above USD 0 are not covered. Legal review is required for contracts greater than $10k must be approved by Legal.';
  it('extracts dollar thresholds and roles', () => {
    const rules = parsePolicyRules(policy);
    assert.ok(rules.some((r) => r.threshold === 5000 && /CFO/i.test(r.role)));
    assert.ok(rules.some((r) => r.threshold === 10000 && /Legal/i.test(r.role)));
  });
});

describe('flags and recommendation', () => {
  const now = Date.parse('2026-12-01T04:00:00Z');

  it('flags missing amount on a purchase and recommends asking', () => {
    const flags = buildFlags({
      issue: {
        summary: 'New vendor purchase for office chairs',
        description: 'We would like to buy chairs for the new floor.',
        requestType: 'Purchase request',
        amount: null,
        created: '2026-12-01T00:00:00Z',
      },
      requesterHistory: [{ key: 'ITSM-1', status: 'Approved' }],
      now,
    });
    assert.ok(flags.some((f) => f.code === 'missing_amount'));
    assert.equal(recommend(flags), 'ask_requester');
  });

  it('flags policy mismatch when amount exceeds threshold and CFO is not an approver', () => {
    const flags = buildFlags({
      issue: {
        summary: 'Renew Salesforce',
        description: 'Annual renewal. Amount $12,000 as quoted last week.',
        requestType: 'Purchase request',
        amount: 12000,
        approverNames: ['Alex Manager'],
        created: '2026-12-01T00:00:00Z',
        pendingSince: '2026-12-01T00:00:00Z',
      },
      policyRules: [{ threshold: 5000, role: 'CFO', raw: 'over $5,000 need CFO' }],
      requesterHistory: [{ key: 'ITSM-2' }],
      now,
    });
    assert.ok(flags.some((f) => f.code === 'policy_mismatch' && f.role === 'CFO'));
    assert.equal(recommend(flags), 'review');
  });

  it('is info-only when the required role is already an approver', () => {
    const flags = buildFlags({
      issue: {
        summary: 'Renew Salesforce',
        description: 'Annual renewal for $12,000 as quoted.',
        amount: 12000,
        approverNames: ['Jordan CFO'],
        created: '2026-12-01T00:00:00Z',
      },
      policyRules: [{ threshold: 5000, role: 'CFO', raw: 'over $5,000 need CFO' }],
      requesterHistory: [{ key: 'ITSM-2' }],
      now,
    });
    const hit = flags.find((f) => f.code === 'policy_threshold');
    assert.ok(hit);
    assert.equal(hit.level, 'info');
    assert.equal(recommend(flags), 'approve_under_policy');
  });

  it('flags unusual amount vs similar history and stale pending', () => {
    const flags = buildFlags({
      issue: {
        summary: 'Laptop purchase',
        description: 'Need a laptop for the new designer, quoted $9,000.',
        requestType: 'Purchase request',
        amount: 9000,
        created: '2026-11-20T00:00:00Z',
        pendingSince: '2026-11-20T00:00:00Z',
      },
      similar: [
        { key: 'P-1', amount: 1200, requestType: 'Purchase request', summary: 'Laptop purchase' },
        { key: 'P-2', amount: 1400, requestType: 'Purchase request', summary: 'Laptop purchase' },
        { key: 'P-3', amount: 1300, requestType: 'Purchase request', summary: 'Laptop purchase' },
      ],
      requesterHistory: [{ key: 'P-1' }],
      staleAfterDays: 2,
      now,
    });
    assert.ok(flags.some((f) => f.code === 'unusual_amount'));
    assert.ok(flags.some((f) => f.code === 'stale' && f.days > 10));
    assert.equal(recommend(flags), 'review');
  });

  it('flags a close declined neighbour', () => {
    const issue = {
      summary: 'VPN access to production',
      description: 'Please grant production VPN access for on-call.',
      requestType: 'Access request',
      amount: null,
      created: '2026-12-01T00:00:00Z',
    };
    const past = {
      key: 'ACC-9',
      summary: 'VPN access to production',
      description: 'Please grant production VPN access.',
      requestType: 'Access request',
      resolution: 'Declined',
      status: 'Declined',
    };
    assert.ok(similarScore(issue, past) >= 0.55);
    const flags = buildFlags({
      issue: { ...issue, description: 'Please grant production VPN access for overnight on-call coverage.' },
      similar: [past],
      requesterHistory: [past],
      now,
    });
    assert.ok(flags.some((f) => f.code === 'similar_declined'));
    assert.equal(recommend(flags), 'review');
  });
});

describe('buildBrief', () => {
  it('normalizes a raw Jira issue and produces a structured brief', () => {
    const issue = {
      key: 'ITSM-42',
      names: { customfield_10010: 'Vendor', customfield_10011: 'Amount', status: 'Status' },
      fields: {
        summary: 'Buy design tool licenses',
        description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Annual Figma renewal for 12 seats at $4,200.' }] }] },
        created: '2026-11-30T00:00:00Z',
        status: { name: 'Waiting for approval' },
        reporter: { accountId: 'abc', displayName: 'Sam Requester' },
        customfield_10010: { value: 'Figma' },
        customfield_10011: '4200 USD',
      },
      requestType: 'Purchase request',
    };
    const brief = buildBrief({
      issue,
      approvals: [{ id: '1', name: 'Manager approval', finalDecision: 'pending', canAnswerApproval: true, approvers: [] }],
      requesterHistory: [
        { key: 'ITSM-10', summary: 'Figma add-on', status: 'Done', resolution: 'Approved', amount: 400 },
      ],
      similar: [
        { key: 'ITSM-11', summary: 'Buy design tool licenses', description: 'Figma renewal', requestType: 'Purchase request', status: 'Done', resolution: 'Approved', amount: 3900 },
      ],
      policyPages: [{
        id: '1',
        title: 'Purchase policy',
        url: 'https://example/wiki/purchase',
        excerpt: 'Purchases over $5,000 need CFO approval. Under that, a manager may approve.',
      }],
      now: Date.parse('2026-12-01T04:00:00Z'),
    });
    assert.equal(brief.key, 'ITSM-42');
    assert.equal(brief.amount, 4200);
    assert.equal(brief.requester.displayName, 'Sam Requester');
    assert.equal(brief.pendingApprovals.length, 1);
    assert.equal(brief.history.approved, 1);
    assert.ok(brief.similar.some((s) => s.key === 'ITSM-11'));
    assert.ok(brief.policy.rules.some((r) => r.threshold === 5000));
    assert.equal(brief.recommendation, 'approve_under_policy');
    assert.ok(brief.fields.some((f) => f.name === 'Vendor' && f.value === 'Figma'));
  });

  it('turns ADF into plain text', () => {
    assert.equal(
      adfToText({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] }).trim(),
      'Hello',
    );
  });

  it('counts approved vs declined history', () => {
    const h = compactHistory([
      { key: 'A', resolution: 'Approved' },
      { key: 'B', status: 'Declined' },
      { key: 'C', status: 'Done', resolution: 'Approved' },
    ]);
    assert.equal(h.total, 3);
    assert.equal(h.approved, 2);
    assert.equal(h.declined, 1);
  });
});

describe('helpers', () => {
  it('parses until dates inclusively', () => {
    assert.equal(parseUntil('2026-12-15'), '2026-12-15T23:59:59.000Z');
    assert.ok(parseUntil('2026-12-15T10:00:00Z').startsWith('2026-12-15'));
    assert.equal(parseUntil('not-a-date'), null);
  });
  it('median and tokenize work as expected', () => {
    assert.equal(median([1, 3, 2]), 2);
    assert.equal(median([1, 2, 3, 4]), 2.5);
    assert.ok(tokenize('Please approve this request for laptops').includes('laptops'));
    assert.ok(jaccard(['laptop', 'renewal'], ['laptop', 'mouse']) > 0);
  });
});

describe('live policy and JSM quirks', () => {
  const policy = 'All purchases must include the vendor name, a dollar amount, and a business justification. Purchases over $5,000 need CFO approval. Purchases over $100 and at or under $5,000 may be approved by a manager. Software subscriptions greater than $10k must be approved by Legal.';
  const now = Date.parse('2026-12-01T04:00:00Z');

  it('parses required thresholds and a permissive manager band', () => {
    const rules = parsePolicyRules(policy);
    const cfo = rules.find((r) => r.role === 'CFO');
    const mgr = rules.find((r) => /manager/i.test(r.role));
    const legal = rules.find((r) => r.role === 'Legal');
    assert.equal(cfo.threshold, 5000);
    assert.equal(cfo.kind, 'required');
    assert.equal(mgr.threshold, 100);
    assert.equal(mgr.cap, 5000);
    assert.equal(mgr.kind, 'permissive');
    assert.equal(legal.threshold, 10000);
    assert.equal(legal.kind, 'required');
  });

  it('treats generic manager role as covered when any named approver is assigned', () => {
    assert.equal(roleIsCovered('a manager', ['Zhang Shuai']), true);
    assert.equal(roleIsCovered('CFO', ['Zhang Shuai']), false);
    assert.equal(roleIsCovered('CFO', ['Jordan CFO']), true);
  });

  it('does not mismatch a mid-band Figma renewal just because the approver is not named Manager', () => {
    const flags = buildFlags({
      issue: {
        summary: 'Annual Figma organization license renewal',
        description: 'Renew the Figma Organization software subscription for 30 designers, vendor Figma, amount $3,900.',
        amount: 3900,
        approverNames: ['Zhang Shuai'],
        created: '2026-12-01T00:00:00Z',
      },
      policyRules: parsePolicyRules(policy),
      requesterHistory: [{ key: 'APRV-16', decision: 'approved' }],
      now,
    });
    assert.ok(!flags.some((f) => f.code === 'policy_mismatch'));
    const hit = flags.find((f) => f.code === 'policy_threshold');
    assert.ok(hit);
    assert.equal(hit.level, 'info');
    assert.equal(recommend(flags), 'approve_under_policy');
  });

  it('flags missing amount on a short Buy ... purchase', () => {
    const flags = buildFlags({
      issue: {
        summary: 'Buy office monitors',
        description: 'need monitors',
        requestType: 'Purchase over $100',
        amount: null,
        created: '2026-12-01T00:00:00Z',
      },
      requesterHistory: [{ key: 'APRV-16', decision: 'approved' }],
      now,
    });
    assert.ok(flags.some((f) => f.code === 'missing_amount'));
    assert.ok(flags.some((f) => f.code === 'missing_info'));
    assert.equal(recommend(flags), 'ask_requester');
  });

  it('classifies JSM approval decisions even when resolution is empty or Cannot Reproduce', () => {
    assert.equal(classifyDecision({ status: 'Waiting for approval' }), 'pending');
    assert.equal(classifyDecision({ status: 'Waiting for support', resolution: null, approvals: [{ finalDecision: 'approved' }] }), 'approved');
    assert.equal(classifyDecision({ status: 'Resolved', resolution: 'Cannot Reproduce', approvals: [{ finalDecision: 'declined' }] }), 'declined');
    const h = compactHistory([
      { key: 'A', status: 'Waiting for approval' },
      { key: 'B', status: 'Waiting for support', approvals: [{ finalDecision: 'approved' }] },
      { key: 'C', status: 'Resolved', resolution: 'Cannot Reproduce', approvals: [{ finalDecision: 'declined' }] },
    ]);
    assert.equal(h.approved, 1);
    assert.equal(h.declined, 1);
    assert.equal(h.total, 3);
  });

  it('reads JSM request type and approver names from live-shaped issues', () => {
    const issue = {
      key: 'APRV-19',
      names: { customfield_10010: 'Request Type' },
      fields: {
        summary: 'Laptop purchase for executive office',
        description: 'Purchase a MacBook Pro 16-inch for the executive office, vendor Apple, amount $8,500.',
        created: '2026-12-01T00:00:00Z',
        status: { name: 'Waiting for approval' },
        reporter: { accountId: 'jamie', displayName: 'Jamie Chen' },
        customfield_10010: { requestType: { id: '8', name: 'Purchase over $100' } },
      },
    };
    assert.equal(requestTypeFrom(issue.fields, issue), 'Purchase over $100');
    const brief = buildBrief({
      issue,
      approvals: [{ id: '19', finalDecision: 'pending', approvers: [{ approver: { displayName: 'Zhang Shuai' }, approverDecision: 'pending' }] }],
      requesterHistory: [
        { key: 'APRV-16', summary: 'Laptop purchase for design team', status: 'Waiting for support', amount: 1200, requestType: 'Purchase over $100', approvals: [{ finalDecision: 'approved' }] },
        { key: 'APRV-17', summary: 'Laptop purchase for engineering new hire', status: 'Waiting for support', amount: 1400, requestType: 'Purchase over $100', approvals: [{ finalDecision: 'approved' }] },
        { key: 'APRV-18', summary: 'Laptop purchase for contractor', status: 'Resolved', resolution: 'Cannot Reproduce', amount: 1300, requestType: 'Purchase over $100', approvals: [{ finalDecision: 'declined' }] },
        { key: 'APRV-20', summary: 'Annual Figma organization license renewal', status: 'Waiting for approval', amount: 3900, requestType: 'Purchase over $100' },
      ],
      similar: [
        { key: 'APRV-16', summary: 'Laptop purchase for design team', description: 'Dell XPS $1,200', amount: 1200, requestType: 'Purchase over $100', decision: 'approved' },
        { key: 'APRV-17', summary: 'Laptop purchase for engineering new hire', description: 'MacBook $1,400', amount: 1400, requestType: 'Purchase over $100', decision: 'approved' },
        { key: 'APRV-18', summary: 'Laptop purchase for contractor', description: 'ThinkPad $1,300', amount: 1300, requestType: 'Purchase over $100', status: 'Resolved', resolution: 'Cannot Reproduce', approvals: [{ finalDecision: 'declined' }] },
      ],
      policyPages: [{ id: '4947969', title: 'Purchase approval policy', excerpt: policy }],
      now,
    });
    assert.equal(brief.requestType, 'Purchase over $100');
    assert.equal(brief.amount, 8500);
    assert.equal(brief.history.approved, 2);
    assert.equal(brief.history.declined, 1);
    assert.ok(brief.flags.some((f) => f.code === 'policy_mismatch' && f.role === 'CFO'));
    assert.ok(brief.flags.some((f) => f.code === 'unusual_amount'));
    assert.ok(brief.flags.some((f) => f.code === 'similar_declined'));
    assert.equal(brief.recommendation, 'review');
  });
});
