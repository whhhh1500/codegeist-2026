# ApprovalPilot

Codegeist 2026 entry #2 (Business Teams + Best app with Atlassian MCP).

Approvers get a **decision brief** on each pending Jira Service Management approval (what's asked, amount, requester history, similar past outcomes, policy excerpt, risk flags) and can **approve, decline, delegate, or ask the requester** from the issue panel or from Claude / ChatGPT / Rovo via `rovo:mcp`.

Entry #1 [Decision Memory](https://github.com/whhhh1500/decision-memory) is a Software Teams Rovo agent. This app is a different product and user.

## Status (2026-12-01)

- `rovo:mcp` is Preview (supported). Manifest includes `app.rovo` metadata (needs Forge CLI 16+ to deploy).
- App registered and **deployed to development v2.0.0**, installed on Jira + Confluence at `errorr0819dev.atlassian.net`.
- App id: `ari:cloud:ecosystem::app/0af462e1-cd58-4561-9a23-5cfe19efb8e6`
- JSM project **APRV** (Approval Pilot Demo, service desk id 1) created on the same site. Built-in request types include "Purchase over $100" and "Purchase under $100".
- Unit tests: `npm test` (13 passing) cover amount/policy parsing, risk flags, similarity, and recommendations.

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

1. Seed a Confluence purchase policy page and demo APRV requests (with multi-level approvals).
2. Open an APRV issue, verify the ApprovalPilot panel brief, then invoke MCP tools from a Rovo custom agent.
3. Production deploy, <3 min demo video, Devpost entry #2 (Business Teams + MCP bonus).
