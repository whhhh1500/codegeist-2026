# ApprovalPilot

Codegeist 2026 entry #2 (Business Teams + Best app with Atlassian MCP).

Approvers get a **decision brief** on each pending Jira Service Management approval (what's asked, amount, requester history, similar past outcomes, policy excerpt, risk flags) and can **approve, decline, delegate, or ask the requester** from the issue panel or from Claude / ChatGPT / Rovo via `rovo:mcp`.

Entry #1 [Decision Memory](https://github.com/whhhh1500/decision-memory) is a Software Teams Rovo agent. This app is a different product and user.

## Status (2026-12-01)

- `rovo:mcp` is Preview (supported). Manifest includes `app.rovo` metadata (needs Forge CLI 16+ to deploy).
- App registered and **deployed to development v2.4.0**, installed on Jira + Confluence at `errorr0819dev.atlassian.net`.
- App id: `ari:cloud:ecosystem::app/0af462e1-cd58-4561-9a23-5cfe19efb8e6`
- JSM project **APRV** (service desk id 1). Default assignee is UNASSIGNED (required: the approval workflow excludes reporter and assignee, so a PROJECT_LEAD default emptied the approver list).
- Global page **ApprovalPilot** (Apps → ApprovalPilot) and project page **ApprovalPilot Queue** list the current user's pending approvals (including requests delegated to them), sorted by risk, with per-row Approve / Decline / Ask requester and a Cover my queue form at the top. Rows carry an SLA lozenge (Aging after 1 day, Stale after 2, Escalate after 5). The hourly scheduled trigger posts an internal reminder on stale/escalate requests (2-day cooldown) and reapplies active delegation windows to newly pending requests without repeating comments.
- Purchase policy: https://errorr0819dev.atlassian.net/wiki/spaces/ENG/pages/4947969/Purchase+approval+policy
- Demo data (customer Jamie Chen, approver Zhang Shuai): APRV-16 Dell $1,200 approved, APRV-17 MacBook $1,400 approved, APRV-18 ThinkPad $1,300 declined, pending APRV-19 exec MacBook $8,500, APRV-20 Figma $3,900, APRV-21 "Buy office monitors", APRV-22 GitHub Advanced Security $15,000. Reseed with `python3 scripts/seed_aprv.py`.
- Live brief check against those tickets: APRV-19 review (policy_mismatch CFO, unusual_amount, similar_declined), APRV-20 approve_under_policy, APRV-21 ask_requester (missing_amount + missing_info), APRV-22 review (policy_mismatch Legal).
- Unit tests: `npm test` (47 passing) cover policy bands, JSM approval decisions, request-type extraction, the live flag cases above, queue decorate / sort / summarize helpers, SLA bands / nudge planning, and site-independent policy links.

External MCP endpoint (after enabling tools in Admin): `https://mcp.atlassian.com/forge/0af462e1-cd58-4561-9a23-5cfe19efb8e6`

Developer console: https://developer.atlassian.com/console/myapps/0af462e1-cd58-4561-9a23-5cfe19efb8e6

## Install and try it (judges)

**Install link:** [Install ApprovalPilot](https://developer.atlassian.com/console/install/0af462e1-cd58-4561-9a23-5cfe19efb8e6?signature=AYABeOLfv%2Fq3%2B6Q8mu%2FxneZRx%2FMAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2ZHhKWVSEFKCbinFpYxX4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH9pGZQJ5gbUWoRVGAIBEIA7qLx7abp4bXfl27xvPkpC183tP8GHBuS9qIEmyy0PCzKKoBjX1q9OKM0GICZM9a4HNosvxRuklEwifbYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG50v1O8DCv76jqLOGnC4%2BKAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMFL5Qjk7zHyKp6%2FIOAgEQgDtET%2BCk5U2PYvgHsDGvxxZ7AatNyBfdNOSww2y6IRb15JZMSmCXI2zGRwSgWCSDUaSfx90j3GjgwX6LKAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASvcU5TqPHVNzojl17Kyk64AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIAWUDBAEuMBEEDE%2BOFEOgouvIb3QG8CARCAO9kWBzbuWtx6KR5tATo6nVQmze7xLNuELs9AIohcZYkrkezZEcpABABu19W0ony%2FE9hviFgGG19qHqJSAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKd9W36WmiQme7EQsF4ssZn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKkPsC01MSxXoreg3g55yHHGigjuVcASfvFBnhUzNvWeCt8hrMqF%2B%2BIA30bg8ZhNSGy%2BXkIXhJU3%2FXJIPxBPiW8L9I%3D&product=jira&product=confluence)

Requirements: a Jira Cloud site with Jira Service Management, and Confluence on the same site for policy excerpts (optional; the brief still works without it). You need to be an approver on at least one request.

1. Open the install link, pick your site, install for **Jira** (and **Confluence** if offered), and accept the scopes. The app has no egress.
2. Create a JSM project (IT service management or general service template) and a request type whose workflow has an **approval** step with an Approvers field. Set the project's default assignee to **Unassigned**; JSM drops the reporter and assignee from the approver list.
3. In Confluence, create a policy page (any title containing *policy* or *approval*; the request's own words are not required on the page, ApprovalPilot falls back to a broad search and prefers pages with dollar thresholds), for example **Purchase approval policy**:
   > All purchases must include the vendor name, a dollar amount, and a business justification. Purchases over $5,000 need CFO approval. Purchases over $100 and at or under $5,000 may be approved by a manager. Software subscriptions greater than $10k must be approved by Legal.
4. Raise two or three requests (as a customer) with yourself as approver, for example `Laptop purchase … amount $1,200`, `… amount $8,500`, and one with no amount. Approve or decline one of them so history exists.
5. Open **Apps → ApprovalPilot** (or the **ApprovalPilot Queue** project page): pending requests are sorted by risk with Approve / Decline / Ask requester. Open a request to see the **ApprovalPilot** issue panel brief, the policy link, and **Delegate**.
6. MCP: in Atlassian Administration enable the ApprovalPilot MCP tools, then connect Rovo or an MCP client to `https://mcp.atlassian.com/forge/0af462e1-cd58-4561-9a23-5cfe19efb8e6` and ask "What approvals are waiting on me?". `skill.md` is the matching agent skill.

Unit tests without a site: `npm install && npm test`.

## Develop

```bash
set -a && source ~/.forge_env && set +a   # or forge login; see RUNBOOK.md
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
