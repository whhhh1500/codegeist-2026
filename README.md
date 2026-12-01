# ApprovalPilot

Codegeist 2026 entry #2 (Business Teams + Best app with Atlassian MCP).

Approvers get a **decision brief** on each pending Jira Service Management approval (what's asked, amount, requester history, similar past outcomes, policy excerpt, risk flags) and can **approve, decline, delegate, or ask the requester** from the issue panel or from Claude / ChatGPT / Rovo via `rovo:mcp`.

Entry #1 [Decision Memory](https://github.com/whhhh1500/decision-memory) is a Software Teams Rovo agent. This app is a different product and user.

## Status (2026-12-01)

- `rovo:mcp` is Preview (supported). Manifest includes `app.rovo` metadata (needs Forge CLI 16+ to deploy).
- App registered and **deployed to development v2.3.0**, installed on Jira + Confluence at `errorr0819dev.atlassian.net`.
- App id: `ari:cloud:ecosystem::app/0af462e1-cd58-4561-9a23-5cfe19efb8e6`
- JSM project **APRV** (service desk id 1). Default assignee is UNASSIGNED (required: the approval workflow excludes reporter and assignee, so a PROJECT_LEAD default emptied the approver list).
- Global page **ApprovalPilot** (Apps → ApprovalPilot) and project page **ApprovalPilot Queue** list the current user's pending approvals (including requests delegated to them), sorted by risk, with per-row Approve / Decline / Ask requester and a Cover my queue form at the top. Rows carry an SLA lozenge (Aging after 1 day, Stale after 2, Escalate after 5). The hourly scheduled trigger posts an internal reminder on stale/escalate requests (2-day cooldown) and reapplies active delegation windows to newly pending requests without repeating comments.
- Purchase policy: https://errorr0819dev.atlassian.net/wiki/spaces/ENG/pages/4947969/Purchase+approval+policy
- Demo data (customer Jamie Chen, approver Zhang Shuai): APRV-16 Dell $1,200 approved, APRV-17 MacBook $1,400 approved, APRV-18 ThinkPad $1,300 declined, pending APRV-19 exec MacBook $8,500, APRV-20 Figma $3,900, APRV-21 "Buy office monitors", APRV-22 GitHub Advanced Security $15,000. Reseed with `python3 scripts/seed_aprv.py`.
- Live brief check against those tickets: APRV-19 review (policy_mismatch CFO, unusual_amount, similar_declined), APRV-20 approve_under_policy, APRV-21 ask_requester (missing_amount + missing_info), APRV-22 review (policy_mismatch Legal).
- Unit tests: `npm test` (43 passing) cover policy bands, JSM approval decisions, request-type extraction, the live flag cases above, queue decorate / sort / summarize helpers, and SLA bands / nudge planning.

External MCP endpoint (after enabling tools in Admin): `https://mcp.atlassian.com/forge/0af462e1-cd58-4561-9a23-5cfe19efb8e6`

Developer console: https://developer.atlassian.com/console/myapps/0af462e1-cd58-4561-9a23-5cfe19efb8e6

## Develop

```bash
set -a && source ~/.forge_env && set +a   # or forge login
npm test
npm install
# deploy requires Forge CLI 16+ because of app.rovo
npx @forge/cli@16 deploy
npx @forge/cli@16 install -e development -s errorr0819dev.atlassian.net -p Jira --confirm-scopes --non-interactive
```

## Next

1. Confirm the ApprovalPilot queue (Apps → ApprovalPilot, or the APRV project page), open APRV-19..22 from the list, then the issue panel, then invoke `rovo:mcp` from a Rovo custom agent.
2. Production deploy, <3 min demo video, Devpost entry #2 (Business Teams + MCP bonus).

## Issue panel actions

Approvers who can answer the pending approval see Approve, Decline (reason required), Ask requester, and Delegate. Delegation saves an absence window, adds the teammate as an approver on currently pending requests, and covers new ones until the end date (YYYY-MM-DD, inclusive).
