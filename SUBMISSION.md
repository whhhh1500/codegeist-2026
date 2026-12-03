# ApprovalPilot — Codegeist 2026 Devpost draft (entry #2)

**Not submitted yet.** Blocking items are listed at the bottom. Copy the sections below into the Devpost form.

| Field | Value |
|---|---|
| Project name | ApprovalPilot |
| Tagline | Approve Jira Service Management requests with context, from the queue, the issue, or any MCP agent. |
| Category | Apps for Business Teams |
| Bonus prize | Best app with Atlassian MCP (`rovo:mcp` module + open-source `skill.md`) |
| Forge app id | `ari:cloud:ecosystem::app/0af462e1-cd58-4561-9a23-5cfe19efb8e6` |
| Repo | https://github.com/whhhh1500/codegeist-2026 (currently **private**; make it public or share with judges before submitting) |
| Installation link | [Install link](https://developer.atlassian.com/console/install/0af462e1-cd58-4561-9a23-5cfe19efb8e6?signature=AYABeOLfv%2Fq3%2B6Q8mu%2FxneZRx%2FMAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2ZHhKWVSEFKCbinFpYxX4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH9pGZQJ5gbUWoRVGAIBEIA7qLx7abp4bXfl27xvPkpC183tP8GHBuS9qIEmyy0PCzKKoBjX1q9OKM0GICZM9a4HNosvxRuklEwifbYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG50v1O8DCv76jqLOGnC4%2BKAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMFL5Qjk7zHyKp6%2FIOAgEQgDtET%2BCk5U2PYvgHsDGvxxZ7AatNyBfdNOSww2y6IRb15JZMSmCXI2zGRwSgWCSDUaSfx90j3GjgwX6LKAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASvcU5TqPHVNzojl17Kyk64AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIAWUDBAEuMBEEDE%2BOFEOgouvIb3QG8CARCAO9kWBzbuWtx6KR5tATo6nVQmze7xLNuELs9AIohcZYkrkezZEcpABABu19W0ony%2FE9hviFgGG19qHqJSAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKd9W36WmiQme7EQsF4ssZn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKkPsC01MSxXoreg3g55yHHGigjuVcASfvFBnhUzNvWeCt8hrMqF%2B%2BIA30bg8ZhNSGy%2BXkIXhJU3%2FXJIPxBPiW8L9I%3D&product=jira&product=confluence) |
| Demo video | **TODO** — YouTube, Public, under 3 minutes (script: `VIDEO_SCRIPT.md`) |
| Deadline | 2026-12-22 12:00 PST (2026-12-23 04:00 UTC+8) |

---

## Inspiration

JSM approvals stall. Two of the most-voted JSM Cloud suggestions are about exactly this: approvers are never reminded ([JSDCLOUD-8369](https://jira.atlassian.com/browse/JSDCLOUD-8369)) and approvals cannot be delegated when the approver is away ([JSDCLOUD-7867](https://jira.atlassian.com/browse/JSDCLOUD-7867)). The approvers are usually finance, HR, legal, or IT managers who rarely open Jira. When they do, a request is just a ticket: they have to dig up the policy page, remember what was decided on similar requests, and often message the requester before they can decide.

Existing apps add rule engines for reminders or reassignment. We wanted to give the approver the decision itself: what is being asked, whether it fits policy, and what happened last time, in the place they already are, including an AI agent outside Jira.

## What it does

- **Risk-sorted approval queue** (Jira global page and project page): everything waiting on you, including requests a teammate delegated to you. Each row shows the recommendation (approvable, review, ask requester), flags, and an SLA badge (Aging after 1 day, Stale after 2, Escalate after 5). Approve, decline, or ask the requester inline.
- **Decision brief on the issue panel**: amount and key fields, requester history, similar past requests and their final decision, the matching Confluence policy excerpt with a link, and flags such as:
  - *policy mismatch*: the policy says purchases over $5,000 need the CFO, and the CFO is not an approver;
  - *unusual amount*: far above the median of similar past requests;
  - *similar declined*: a near-identical request was declined before;
  - *missing amount / missing info*: the brief tells you to ask before deciding.
- **Act from anywhere via `rovo:mcp`**: six tools (`list-my-pending-approvals`, `get-approval-brief`, `approve-request`, `decline-request`, `delegate-approvals`, `ask-requester`) available to Rovo and to external MCP clients. An open-source `skill.md` tells the agent to quote the flags and policy sentence and never approve or decline without confirmation.
- **Cover my queue (delegation)**: name a teammate and an end date. ApprovalPilot adds them as an approver on your pending requests, keeps covering new ones until the end date, and writes an audit comment.
- **Stale reminders**: an hourly trigger posts an internal reminder (not customer-visible) on stale or escalated requests, with a 2-day cooldown so it never spams.

## How we built it

- Forge, Node.js 24 runtime, UI Kit (`@forge/react`) for the issue panel, global page, and project page.
- Jira Service Management request approval REST API to read and answer approvals as the user (`asUser`), Jira search for `approval = pending()`, Confluence CQL search for policy pages.
- Policy parsing, flags, similarity, queue ranking, and SLA planning are pure functions in `src/lib/*`, shared by the UI resolvers, the MCP tools, and the scheduled trigger, and covered by unit tests (`npm test`).
- Delegation windows and nudge cooldowns live in Forge KVS. No external servers, no egress (Runs on Atlassian eligible).

## Challenges we ran into

- **Empty approver lists**: the JSM approval step excludes the reporter and assignee, so a project default assignee equal to the approver silently produced zero approvers. The demo project uses an unassigned default.
- **Decline status**: a declined request can carry an unrelated Jira resolution, so briefs read the approval's `finalDecision`, not the resolution.
- **Policy text is prose**: "over $100 and at or under $5,000 may be approved by a manager" is a permissive band, while "over $5,000 need CFO approval" is a requirement. The parser distinguishes both so in-policy requests are not flagged.
- **Finding the right policy page on any site**: a strict Confluence search that also required the request's words ("laptop") missed a generic purchase policy on a fresh site, so the brief silently lost its checks. ApprovalPilot now searches strict first, falls back to a broad policy search only when no thresholds were found, and ranks pages so ones with machine-readable thresholds and matching words win, while unrelated "approval process" pages are dropped.
- **Agent safety**: MCP tools that write (approve, decline, delegate, ask) are described as confirm-first, and every action runs as the calling user, so JSM permissions still apply.

## Accomplishments that we're proud of

- On the demo site the briefs match what a careful approver would conclude: the $8,500 executive laptop goes to review (CFO required, unusual amount, similar request declined), the $3,900 Figma renewal is approvable under the manager band, a request with no amount gets "ask the requester", and the $15,000 security subscription is flagged for Legal.
- One code path for queue, panel, MCP, and trigger, so an agent sees exactly what the panel shows.

## What we learned

- Approval context is mostly already in the site (past requests and a policy page); the value is in assembling it at decision time.
- Deterministic checks for amounts and thresholds plus an agent for the conversation is a better split than asking a model to read policy from scratch.

## What's next

- Multi-level approval awareness in the queue (which step you are on).
- Per-project SLA and policy page configuration.
- Marketplace listing.

## Built with

Atlassian Forge, Jira Service Management, Jira Cloud, Confluence Cloud, Rovo MCP (`rovo:mcp`), Forge KVS, UI Kit, JavaScript, Node.js.

## Testing instructions for judges

See README → **Install and try it (judges)**. Short version: install from the link, create a JSM project with an approval step, add a Confluence page titled "Purchase approval policy", raise a request, then open Apps → ApprovalPilot.

---

## Still missing before submit

1. ~~Production deploy~~ done (production 2.1.0 on 2026-12-04, installed on errorr0819dev).
2. Distribution → Sharing link from the Developer Console (browser, Atlassian login) → paste into README and the table above.
3. Record the demo video from `VIDEO_SCRIPT.md` and upload to YouTube as Public.
4. Make the repo public (or move the app into a public repo).
5. Fill the Devpost form for entry #2 (Business Teams + MCP bonus).
