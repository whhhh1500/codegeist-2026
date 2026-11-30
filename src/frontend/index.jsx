/**
 * Jira issue panel: decision brief for a pending JSM approval, with
 * approve / decline / ask-requester / delegate actions.
 */
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Text, TextArea, Textfield, Em,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const FLAG = {
  alert: { appearance: 'removed', label: 'Needs review' },
  warn: { appearance: 'moved', label: 'Missing info' },
  info: { appearance: 'inprogress', label: 'Note' },
};

const REC = {
  approve_under_policy: { appearance: 'success', title: 'Looks approvable under policy' },
  ask_requester: { appearance: 'warning', title: 'Ask the requester before deciding' },
  review: { appearance: 'error', title: 'Review before acting' },
};

const money = (n) => (n == null ? '—' : `$${Number(n).toLocaleString()}`);

const FlagLozenge = ({ level }) => {
  const s = FLAG[level] || FLAG.info;
  return <Lozenge appearance={s.appearance} isBold={level === 'alert'}>{s.label}</Lozenge>;
};

const App = () => {
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [question, setQuestion] = useState('');
  const [delegateTo, setDelegateTo] = useState('');
  const [until, setUntil] = useState('');
  const [delegateNote, setDelegateNote] = useState('');
  const [flash, setFlash] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setBrief(await invoke('getBrief'));
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (name, payload, okMessage) => {
    setBusy(true);
    setFlash(null);
    try {
      await invoke(name, payload);
      setFlash(okMessage);
      await load();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="ApprovalPilot failed">
        <Text>{error}</Text>
        <Button appearance="subtle" onClick={load}>Retry</Button>
      </SectionMessage>
    );
  }
  if (!brief) return <Spinner label="Building approval brief" />;

  const rec = REC[brief.recommendation] || REC.review;
  const pending = brief.pendingApprovals || [];
  const canAnswer = pending.some((a) => a.canAnswerApproval);

  return (
    <Stack space="space.200">
      {flash && <SectionMessage appearance="confirmation" title={flash}><Text>The request was updated.</Text></SectionMessage>}
      <SectionMessage appearance={rec.appearance} title={rec.title}>
        <Text>
          {brief.requestType ? `${brief.requestType} · ` : ''}
          Amount {money(brief.amount)}
          {brief.requester?.displayName ? ` · from ${brief.requester.displayName}` : ''}
        </Text>
      </SectionMessage>

      {brief.flags.length > 0 && (
        <Stack space="space.050">
          <Strong>Flags</Strong>
          {brief.flags.map((f) => (
            <Inline key={f.code} space="space.100" alignBlock="start">
              <FlagLozenge level={f.level} />
              <Text>{f.message}</Text>
            </Inline>
          ))}
        </Stack>
      )}

      {(brief.fields || []).length > 0 && (
        <Stack space="space.050">
          <Strong>Key fields</Strong>
          {brief.fields.map((f) => (
            <Text key={f.id}><Em>{f.name}:</Em> {f.value}</Text>
          ))}
        </Stack>
      )}

      <Stack space="space.050">
        <Strong>Requester history</Strong>
        {brief.history.firstTime ? (
          <Text>No earlier resolved requests found for this person.</Text>
        ) : (
          <Text>
            {brief.history.total} prior resolved request(s): {brief.history.approved} approved, {brief.history.declined} declined.
          </Text>
        )}
      </Stack>

      {brief.similar.length > 0 && (
        <Stack space="space.050">
          <Strong>Similar past approvals</Strong>
          {brief.similar.map((s) => (
            <Text key={s.key}>
              {s.key}: {s.summary} · {s.resolution || s.status} · {money(s.amount)} (score {s.score})
            </Text>
          ))}
        </Stack>
      )}

      {brief.policy.pages.length > 0 && (
        <Stack space="space.050">
          <Strong>Policy</Strong>
          {brief.policy.pages.map((p) => (
            <Box key={p.id}>
              {p.url ? <Link href={p.url} openNewTab>{p.title}</Link> : <Text>{p.title}</Text>}
              {p.excerpt ? <Text size="small">{p.excerpt}</Text> : null}
            </Box>
          ))}
          {brief.policy.rules.map((r, i) => (
            <Text key={i} size="small">Threshold: amounts over {money(r.threshold)} require {r.role}.</Text>
          ))}
        </Stack>
      )}

      {pending.length === 0 && (
        <Text size="small"><Em>No pending approval was found on this issue.</Em></Text>
      )}

      {canAnswer && (
        <Stack space="space.100">
          <Inline space="space.100">
            <Button appearance="primary" isDisabled={busy} onClick={() => run('approve', {}, 'Approved')}>
              Approve
            </Button>
            <Button appearance="danger" isDisabled={busy || reason.trim().length < 3} onClick={() => run('decline', { reason }, 'Declined')}>
              Decline
            </Button>
          </Inline>
          <TextArea placeholder="Reason required to decline" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Inline space="space.100" alignBlock="end">
            <TextArea placeholder="Question for the requester" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <Button isDisabled={busy || question.trim().length < 3} onClick={() => run('askRequester', { question }, 'Question sent')}>
              Ask requester
            </Button>
          </Inline>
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
      )}

      <Button appearance="subtle" spacing="compact" isDisabled={busy} onClick={load}>Refresh brief</Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
