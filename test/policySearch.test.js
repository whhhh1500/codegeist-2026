import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPolicyCqls, requestTokens, rankPolicyPages, needsBroadSearch, scorePolicyPage } from '../src/lib/policySearch.js';

const policy = {
  id: '1',
  title: 'Purchase approval policy',
  excerpt: 'Purchases over $5,000 need CFO approval. Purchases over $100 and at or under $5,000 may be approved by a manager.',
};
const processPage = { id: '2', title: 'Approval process overview', excerpt: 'How approvals move through the service desk.' };
const travel = { id: '3', title: 'Travel policy', excerpt: 'Flights above $2,000 require VP approval.' };

describe('policy search strategy', () => {
  it('builds a strict query with request words, then a broad fallback', () => {
    const cqls = buildPolicyCqls({ requestType: 'Purchase', summary: 'Laptop purchase amount $1,200' });
    assert.equal(cqls.length, 2);
    assert.match(cqls[0], /text~"purchase laptop amount"/);
    assert.doesNotMatch(cqls[1], /laptop/);
    assert.match(cqls[1], /^type=page AND \(title~policy OR title~approval/);
  });

  it('drops bare numbers from the strict query and skips it when no words remain', () => {
    assert.deepEqual(requestTokens({ summary: 'Laptop 1200 $1' }), ['laptop']);
    assert.equal(buildPolicyCqls({ summary: '1200' }).length, 1);
    assert.equal(buildPolicyCqls({}).length, 1);
  });

  it('only falls back when the strict results have no thresholds', () => {
    assert.equal(needsBroadSearch([]), true);
    assert.equal(needsBroadSearch([processPage]), true);
    assert.equal(needsBroadSearch([processPage, policy]), false);
  });
});

describe('policy page ranking', () => {
  it('finds the generic policy page via the broad search when strict search misses it', () => {
    const strict = [];
    const broad = [processPage, policy];
    const pages = rankPolicyPages([strict, broad], requestTokens({ summary: 'Laptop purchase' }));
    assert.deepEqual(pages.map((p) => p.id), ['1']);
  });

  it('keeps pages without thresholds out when a threshold page exists', () => {
    const pages = rankPolicyPages([[processPage], [policy, travel]], requestTokens({ summary: 'Laptop purchase' }));
    assert.deepEqual(pages.map((p) => p.id), ['1', '3']);
  });

  it('prefers the page matching the request words among threshold pages', () => {
    const pages = rankPolicyPages([[travel, policy]], requestTokens({ summary: 'Flights to Berlin' }), 1);
    assert.deepEqual(pages.map((p) => p.id), ['3']);
  });

  it('dedupes across searches and still returns a page when none have thresholds', () => {
    const pages = rankPolicyPages([[processPage], [processPage]], []);
    assert.deepEqual(pages.map((p) => p.id), ['2']);
    assert.ok(scorePolicyPage(policy).score > scorePolicyPage(processPage).score);
  });
});
