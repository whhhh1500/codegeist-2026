# Codegeist 2026 — Entry #2 idea (researched 2026-12-01 UTC+8)

> Entry #1 **Decision Memory** is already submitted (Software Teams + Best Agents; https://devpost.com/software/decision-memory).
> Rules allow multiple submissions if "unique and substantially different" → entry #2 targets a **different category (Business Teams) and different bonus (Best app with Atlassian MCP)**.

## 1. Contest facts (from codegeist2026.devpost.com overview + /rules, fetched 2026-12-01)
- Deadline: 2026-12-22 12:00 PST = **2026-12-23 04:00 UTC+8**.
- Categories (1st $15k / 2nd $8k / 3rd $5k each):
  - **Apps for Software Teams** – smarter code reviews, deployment awareness, issue triage.
  - **Apps for Business Teams** – marketing, sales, HR, finance, support, legal "move faster with the right information in front of them".
  - **Apps for Specialized Industries** – healthcare, finance, manufacturing, automotive…
- Bonus (6 × $1,500 each): Best Agents (rovo:agent / agentConnector / reusable rovo:skill+rovo:action); **Best app with Atlassian MCP (rovo:mcp module, optionally + open-source skill.md)**; Best Teamwork Graph integration; Best Marketplace published app (listing or review ticket).
- Judging: Stage 1 pass/fail (fits theme, uses required APIs). Stage 2, equal 20% each: Technological Implementation, Design, Potential Impact, Innovation/Idea, Presentation (video end-to-end; judges may not watch >3 min).
- Multiple submissions allowed if substantially different. Forge LLM optional, no credits.

## 2. Candidate pains (sourced)
| # | Pain | Evidence | Crowding |
|---|---|---|---|
| 1 | Portal customers can't edit request fields after submit | [JSDCLOUD-93](https://jira.atlassian.com/browse/JSDCLOUD-93) **1,002 votes**/538 watchers | ✗ Crowded: Actions for JSM (Deviniti, 1,047 installs), Portal Edits, Modify My Request, Customer Portal Actions; native Forms workaround |
| 2 | Customers can't vote/"me too" on requests | [JSDCLOUD-1743](https://jira.atlassian.com/browse/JSDCLOUD-1743) **491 votes**/222 watchers | ✗ Portal Fields for JSM has "affects me too"; JPD insights |
| 3 | **Approvers never get reminded; approvals stall** | [JSDCLOUD-8369](https://jira.atlassian.com/browse/JSDCLOUD-8369) **297 votes**, Gathering Interest; Automation workaround only single-level ([KB](https://support.atlassian.com/jira/kb/jira-service-management-cloud-use-automation-rule-to-notify-pending-approvers/)) | △ rule-based reminder apps exist |
| 4 | **No approval delegation when approver is away** | [JSDCLOUD-7867](https://jira.atlassian.com/browse/JSDCLOUD-7867) **255 votes**, Future Consideration; [Community 2469918](https://community.atlassian.com/forums/discussion/2469918/delegation-for-approvals); [Community 3279468](https://community.atlassian.com/forums/discussion/3279468/your-approver-is-away-the-approval-doesnt-have-to-wait) | △ CoverMe, Stanki Approval Flow do delegation |
| 5 | JSM virtual/Rovo agent gives wrong/no answers despite KB | [r/jira "honest 2 month trial… waste of time"](https://www.reddit.com/r/jira/comments/1shnoye/gave_jsms_virtual_service_agent_an_honest_2_month/) (13 pts, 8 comments, 2026-04); [Community 3230918](https://community.atlassian.com/forums/discussion/3230918/ai-agent-incorrect-response) | △ Atlassian investing natively (Suggested topics, Request Resolver) |
| 6 | Email replies don't attach / create duplicates | [JSDCLOUD-4354](https://jira.atlassian.com/browse/JSDCLOUD-4354) (25MB); [r/jira 11qkizq](https://www.reddit.com/r/jira/comments/11qkizq/clients_responses_not_making_it_to_jsm/); [KB duplicates](https://support.atlassian.com/jira/kb/resolve-duplicate-ticket-creation-from-email-replies-in-jsm-cloud/) | ✗ platform mail handling, not app-fixable |
| 7 | Offboarding / leave handover of Jira+Confluence work | [Community 3254158](https://community.atlassian.com/forums/Jira-questions/How-do-you-handle-Jira-asset-cleanup-when-an-employee-leaves/qaq-p/3254158); r/atlassian page-owner-left | ✗ Now crowded: TeamBit Steward, Leaver Guard, Leaver Cleanup, CoverMe, Page Owner Manager |
| 8 | Duplicate check at issue creation | [JRACLOUD-1633](https://jira.atlassian.com/browse/JRACLOUD-1633) 167 votes | ✗ many apps + Rovo native |

## 3. Top-3 originality check
1. **Approvals (pains 3+4)** – existing: CoverMe (OOO reassign incl. JSM approvals), Stanki Approval Flow (delegation, repeating reminders), Unitlane guides, Portal Edits (custom approval cycles). All are *rule engines inside Jira*. None gives the approver a **decision brief** or lets them act **from outside Jira via MCP/agents**. Past winners 2023–2025 (2025: Secure Notes, Sherlock Sync, AI Backlog, Frank, Sidekick4All, File Field Cloud, FleetOps, YardMaster, Compliant Workflows; bonus: Immutable Ledger, Risk Manager, DevOps Commander, EpicStory, PitStop…) — no approvals app.
2. Customer demand/voting (pain 2) – Portal Fields + JPD cover it → low innovation.
3. Virtual-agent answer quality (pain 5) – Atlassian shipping native features → high risk of "already exists".

## 4. Chosen idea: **ApprovalPilot — approve with context, from anywhere** (Business Teams + Best app with Atlassian MCP; also rovo:action → Best Agents eligible but bonus pick = MCP to differ from entry #1)
Problem: finance/HR/legal/IT approvers (managers who rarely open Jira) let JSM approvals rot (297-vote reminder request), and when they're away nothing moves (255-vote delegation request). When they do look, they lack context and ping the requester.

What it does (Forge, JSM + Confluence):
- **Approval brief** (jira:issuePanel + portal view): for each pending approval, auto-builds: what's asked, amount/fields, requester's history, *similar past approvals and their outcomes*, linked Confluence policy page excerpt (e.g. "purchases > $5k need CFO"), risk flags (policy mismatch, missing info).
- **rovo:mcp server** exposing tools: `list_my_pending_approvals`, `get_approval_brief`, `approve`, `decline(reason)`, `delegate(until, to)`, `ask_requester(question)`. Ships an open-source `skill.md` so a manager can clear approvals from Claude/ChatGPT/Cursor ("what's waiting on me? approve the two under policy, ask about the third").
- **Smart nudges + escalation**: scheduledTrigger finds stale approvals (multi-level, which the native Automation workaround can't), nudges approver with the brief, escalates to delegate/manager after SLA.
- **Delegation windows**: approver sets "away until X → delegate Y"; app adds delegate as approver on new/pending approvals and logs an audit comment (scoped to app; respects JSM approval permissions; acts asUser).
- Same tools as rovo:action for the Rovo chat.

Why original: competitors = static rules; ApprovalPilot = context brief + policy grounding + agent/MCP actuation outside Jira. Substantially different from Decision Memory (different product: JSM approvals, different user: business approvers, different bonus).

Feasibility (one dev, ~2 weeks): JSM REST `/rest/servicedeskapi/request/{key}/approval` (+ POST approve/decline), Jira search `approval = pending()`, Confluence CQL for policy pages, Forge KVS, scheduledTrigger, UI Kit panel, rovo:mcp + rovo:action. Brief via heuristics + Rovo (no paid LLM). Risks: rovo:mcp module maturity/EAP status and whether judges' sites have it → verify in week 1; fallback keep rovo:action (Agents) so bonus still possible. Need JSM enabled on dev site errorr0819dev.

## 5. Next steps
1. Verify `rovo:mcp` manifest module docs + availability on dev site; add JSM to errorr0819dev (free dev site; Atlassian account already exists).
2. Scaffold `forge create` (UI Kit, JSM), seed demo: 3 request types (purchase, access, contract review), multi-level approvals, Confluence policy page.
3. Build brief → MCP tools → nudges/delegation → video (<3 min core) → Devpost submit as entry #2 (Business Teams, MCP bonus).
