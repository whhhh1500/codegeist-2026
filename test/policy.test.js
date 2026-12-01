import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pageUrl, policyPagesFromSearch, excerptFrom } from '../src/lib/policyLinks.js';

describe('policy page links work on any install site', () => {
  const page = {
    id: '4947969',
    title: 'Purchase approval policy',
    body: { view: { value: '<p>Purchases over <b>$5,000</b> need CFO approval.</p>' } },
    _links: { webui: '/spaces/ENG/pages/4947969/Purchase+approval+policy' },
  };

  it('uses the search response base, not a hard-coded site', () => {
    const [p] = policyPagesFromSearch({ results: [page], _links: { base: 'https://judge-site.atlassian.net/wiki' } });
    assert.equal(p.url, 'https://judge-site.atlassian.net/wiki/spaces/ENG/pages/4947969/Purchase+approval+policy');
    assert.equal(p.title, 'Purchase approval policy');
    assert.equal(p.excerpt, 'Purchases over $5,000 need CFO approval.');
  });

  it('prefers a per-page base and trims trailing slashes', () => {
    const withBase = { ...page, _links: { ...page._links, base: 'https://other.atlassian.net/wiki/' } };
    assert.equal(pageUrl(withBase, 'https://ignored.example/wiki'), 'https://other.atlassian.net/wiki/spaces/ENG/pages/4947969/Purchase+approval+policy');
  });

  it('falls back to a same-host /wiki path when no base is returned', () => {
    assert.equal(pageUrl(page), '/wiki/spaces/ENG/pages/4947969/Purchase+approval+policy');
    assert.equal(pageUrl({ _links: { webui: '/wiki/x' } }), '/wiki/x');
  });

  it('keeps absolute links and returns null without webui', () => {
    assert.equal(pageUrl({ _links: { webui: 'https://a.atlassian.net/wiki/x' } }), 'https://a.atlassian.net/wiki/x');
    assert.equal(pageUrl({}), null);
    assert.deepEqual(policyPagesFromSearch({}), []);
    assert.equal(excerptFrom({ excerpt: 'plain' }), 'plain');
  });
});
