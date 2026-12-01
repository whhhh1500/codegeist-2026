# ApprovalPilot demo video script (<3 min)

Target: Codegeist 2026 entry #2, Business Teams + Best app with Atlassian MCP.
Site: https://errorr0819dev.atlassian.net  Project: APRV  Approver: Zhang Shuai

Do not approve or decline the four pending demo tickets (APRV-19..22) during recording unless you immediately restore them. Prefer a throwaway request if you need to show a live approve.

## 0:00–0:25 Hook and queue
Open Apps → ApprovalPilot on https://errorr0819dev.atlassian.net (or the ApprovalPilot Queue project page under APRV).

Voice: Approvers in Jira Service Management get a queue of requests and almost no context. They bounce between the ticket, past decisions, and a policy page. ApprovalPilot starts with one queue of everything waiting on you — including requests a teammate delegated — sorted by risk. You can act from the row, or open the issue for the full brief.

Show: the summary counts (pending, need review, approvable), APRV-19 and APRV-22 at the top as review, APRV-21 as ask, APRV-20 as approvable. Point out the Aging / Stale / Escalate lozenges and the past-SLA count when any request is old enough (demo tickets may still be fresh). Point at Cover my queue at the top, then expand one row to show Approve / Decline / Ask requester. Do not submit those actions on the demo tickets.

Click APRV-19 to open the issue.

## 0:25–1:15 Issue panel brief (APRV-19, then 20 or 21)
On https://errorr0819dev.atlassian.net/browse/APRV-19, expand the ApprovalPilot panel.

Voice: This $8,500 executive MacBook is flagged for review. Policy says amounts over $5,000 need the CFO. The amount is unusual versus earlier laptop buys, and a similar ThinkPad request was declined. The policy excerpt is one click away.

Scroll flags, history, similar (APRV-18), and policy link.

Cut to APRV-20 (Figma $3,900 — looks approvable under the manager band) or APRV-21 (ask the requester: no amount).

Voice: Mid-band purchases that already fit policy are marked approvable. Incomplete ones tell you to ask before you decide.

Show Approve / Decline / Ask requester / Delegate controls. Type a sample question in Ask requester if you use a throwaway ticket; otherwise just point at the controls.

## 1:15–1:50 MCP / Rovo
Open Rovo chat or Claude/ChatGPT connected to the Forge MCP endpoint.

Prompt 1: "List my pending ApprovalPilot approvals."
Prompt 2: "Get the approval brief for APRV-19."
Prompt 3 (optional, throwaway ticket only): "Ask the requester on APRV-XX why the amount is missing."

Voice: The same brief and the same actions are tools: list my queue, get a brief, approve, decline, delegate, or ask the requester. You stay in the agent you already work in.

## 1:50–2:20 Delegate
Back on the ApprovalPilot queue (or a pending issue panel), show Cover my queue. Fill Delegate to (a teammate), Until (a date next week), optional note. Do not click Delegate on the production demo queue unless you can revert it.

Voice: When you are out, name a cover and an end date. ApprovalPilot adds them as an approver on your open requests and keeps covering new ones until that date.

## 2:20–2:45 Close
Voice: ApprovalPilot is a Forge app for JSM approvers — a risk-sorted queue, a brief on the issue, policy and history included, and the same workflow over MCP. Built for Codegeist 2026.

Show: app name + errorr0819dev site, no secrets.
