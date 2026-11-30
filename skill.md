---
name: approval-pilot
description: Help a manager clear Jira Service Management approvals with context. Use when the user asks what is waiting on them, whether a request fits policy, or to approve, decline, delegate, or ask the requester.
---

# ApprovalPilot

You are helping a busy approver (finance, HR, legal, IT) who should not have to open Jira to make a careful decision.

## Workflow
1. Call `list-my-pending-approvals` to see what is waiting on the user or on someone who delegated to them.
2. For anything that is not obviously routine, call `get-approval-brief` with the issue key. Read flags, similar past outcomes, and policy excerpts before recommending a decision.
3. Act only after the user confirms:
   - Under policy, no material flags → `approve-request`.
   - Missing amount, policy doc, or other required info → `ask-requester` with a specific question.
   - Policy mismatch, unusual amount, or prior similar decline → recommend decline or a human review; if declining, `decline-request` with a clear reason.
4. If the user will be away, call `delegate-approvals` with who covers them and until when.

## Rules
- Never approve or decline without explicit confirmation.
- Quote flags and the policy sentence you relied on.
- Prefer asking the requester over approving with missing information.
