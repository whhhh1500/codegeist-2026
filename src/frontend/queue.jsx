/**
 * Jira global / project page: ApprovalPilot queue of pending approvals
 * for the current user (including requests delegated to them).
 */
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge, Box, Button, EmptyState, Heading, Inline, Link, Lozenge,
  SectionMessage, Spinner, Stack, Strong, Text, TextArea, Textfield, Em, useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const REC = {
  review: { appearance: 'removed', label: 'Review' },
  ask_requester: { appearance: 'moved', label: 'Ask requester' },
  approve_under_policy: { appearance: 'success', label: 'Approvable' },
};

const SLA = {
  aging: { appearance: 'moved', label: 'Aging' },
  stale: { appearance: 'removed', label: 'Stale' },
  escalate: { appearance: 'removed', label: 'Escalate' },
};

const money = (n) => (n == null ? '—' : `$${Number(n).toLocaleString()}`);

const ageLabel = (days) => {
  if (days == null) return '—';
  if (days === 1) return '1 day';
  return `${days} days`;
};

const flagSummary = (flags = []) => (
  flags.map((f) => (f.code || '').replace(/_/g, ' ')).filter(Boolean).join(' · ')
);

const browseHref = (siteUrl, key) => {
  const base = String(siteUrl || '').replace(/\/$/, '');
  return base ? `${base}/browse/${key}` : `/browse/${key}`;
};

const App = () => {
  const context = useProductContext();
  const siteUrl = context?.siteUrl;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openKey, setOpenKey] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [delegateTo, setDelegateTo] = useState('');
  const [until, setUntil] = useState('');
  const [delegateNote, setDelegateNote] = useState('');
  const [flash, setFlash] = useState(null);

  const draftOf = (key) => drafts[key] || { reason: '', question: '' };
  const patchDraft = (key, patch) => {
    setDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] || { reason: '', question: '' }), ...patch } }));
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await invoke('listPending'));
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (name, payload, okMessage) => {
    setBusy(true);
    setFlash(null);
    setError(null);
    try {
      await invoke(name, payload);
      setFlash(okMessage);
      if (payload.issueKey) {
        setOpenKey(null);
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[payload.issueKey];
          return next;
        });
      }
      await load();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) return <Spinner label="Loading approval queue" />;

  if (!data && error) {
    return (
      <SectionMessage appearance="error" title="ApprovalPilot queue failed">
        <Text>{error}</Text>
        <Button appearance="subtle" onClick={load}>Retry</Button>
      </SectionMessage>
    );
  }

  const items = data.items || [];
  const counts = data.counts || { review: 0, ask: 0, approvable: 0, errors: 0, delegated: 0, aging: 0, stale: 0, escalate: 0 };

  return (
    <Stack space="space.200">
      <Heading as="h1" size="large">ApprovalPilot Queue</Heading>
      <Inline space="space.100" shouldWrap>
        <Badge appearance="primary">{data.count || 0}</Badge>
        <Text>pending</Text>
        <Badge appearance="important">{counts.review}</Badge>
        <Text>need review</Text>
        <Badge appearance="added">{counts.approvable}</Badge>
        <Text>approvable</Text>
        <Badge>{counts.ask}</Badge>
        <Text>ask requester</Text>
        <Badge appearance="discovery">{counts.delegated}</Badge>
        <Text>delegated to you</Text>
        <Badge appearance="moved">{counts.aging || 0}</Badge>
        <Text>aging</Text>
        <Badge appearance="important">{(counts.stale || 0) + (counts.escalate || 0)}</Badge>
        <Text>past SLA</Text>
        <Badge appearance="removed">{counts.errors}</Badge>
        <Text>errors</Text>
      </Inline>

      {flash && (
        <SectionMessage appearance="confirmation" title={flash}>
          <Text>The queue was updated.</Text>
        </SectionMessage>
      )}
      {error && (
        <SectionMessage appearance="error" title="Action failed">
          <Text>{error}</Text>
          <Button appearance="subtle" onClick={load}>Retry</Button>
        </SectionMessage>
      )}

      <Stack space="space.100">
        <Strong>Cover my queue</Strong>
        <Text size="small">Add a teammate as approver on your pending requests, and on new ones, until the end date.</Text>
        <Textfield
          label="Delegate to"
          name="delegateTo"
          placeholder="Name or email"
          value={delegateTo}
          onChange={(e) => setDelegateTo(e.target.value)}
        />
        <Inline space="space.100" alignBlock="end">
          <Textfield
            label="Until"
            name="until"
            placeholder="YYYY-MM-DD"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
          <Textfield
            label="Note"
            name="delegateNote"
            placeholder="Optional note"
            value={delegateNote}
            onChange={(e) => setDelegateNote(e.target.value)}
          />
          <Button
            isDisabled={busy || delegateTo.trim().length < 2 || until.trim().length < 8}
            onClick={() => run('delegate', { delegateTo, until, note: delegateNote }, 'Delegated')}
          >
            Delegate
          </Button>
        </Inline>
      </Stack>

      {items.length === 0 ? (
        <EmptyState
          header="No pending approvals"
          description="Nothing is waiting on you right now, including queues a teammate delegated to you."
          primaryAction={<Button appearance="subtle" onClick={load}>Refresh</Button>}
        />
      ) : (
        <Stack space="space.150">
          {items.map((item) => {
            const rec = REC[item.recommendation] || { appearance: 'default', label: item.error ? 'Error' : (item.recommendation || 'Pending') };
            const open = openKey === item.key;
            const draft = draftOf(item.key);
            const flags = flagSummary(item.flags);
            return (
              <Box key={item.key} padding="space.100">
                <Stack space="space.075">
                  <Inline space="space.100" shouldWrap alignBlock="center">
                    <Link href={browseHref(siteUrl, item.key)} openNewTab>{item.key}</Link>
                    <Text>{item.summary || '—'}</Text>
                  </Inline>
                  <Inline space="space.100" shouldWrap alignBlock="center">
                    <Text>{money(item.amount)}</Text>
                    <Lozenge appearance={rec.appearance} isBold={item.recommendation === 'review'}>{rec.label}</Lozenge>
                    <Text>{ageLabel(item.ageDays)}</Text>
                    {item.sla && SLA[item.sla.band] ? (
                      <Lozenge appearance={SLA[item.sla.band].appearance} isBold={item.sla.band === 'escalate'}>
                        {SLA[item.sla.band].label}
                      </Lozenge>
                    ) : null}
                    {item.delegated ? <Lozenge appearance="inprogress">Delegated</Lozenge> : null}
                    {!item.error && (
                      <Button
                        appearance="subtle"
                        spacing="compact"
                        isDisabled={busy}
                        onClick={() => setOpenKey(open ? null : item.key)}
                      >
                        {open ? 'Hide actions' : 'Actions'}
                      </Button>
                    )}
                  </Inline>
                  {flags ? <Text size="small"><Em>{flags}</Em></Text> : null}
                  {item.error ? <Text size="small">Could not load brief: {item.error}</Text> : null}
                  {open && !item.error && (
                    <Stack space="space.100">
                      <Inline space="space.100">
                        <Button
                          appearance="primary"
                          isDisabled={busy}
                          onClick={() => run('approve', { issueKey: item.key }, `Approved ${item.key}`)}
                        >
                          Approve
                        </Button>
                        <Button
                          appearance="danger"
                          isDisabled={busy || draft.reason.trim().length < 3}
                          onClick={() => run('decline', { issueKey: item.key, reason: draft.reason }, `Declined ${item.key}`)}
                        >
                          Decline
                        </Button>
                      </Inline>
                      <TextArea
                        placeholder="Reason required to decline (at least 3 characters)"
                        value={draft.reason}
                        onChange={(e) => patchDraft(item.key, { reason: e.target.value })}
                      />
                      <Inline space="space.100" alignBlock="end">
                        <TextArea
                          placeholder="Question for the requester (at least 3 characters)"
                          value={draft.question}
                          onChange={(e) => patchDraft(item.key, { question: e.target.value })}
                        />
                        <Button
                          isDisabled={busy || draft.question.trim().length < 3}
                          onClick={() => run('askRequester', { issueKey: item.key, question: draft.question }, `Question sent on ${item.key}`)}
                        >
                          Ask requester
                        </Button>
                      </Inline>
                    </Stack>
                  )}
                </Stack>
              </Box>
            );
          })}
          <Button appearance="subtle" spacing="compact" isDisabled={busy} onClick={load}>Refresh queue</Button>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
