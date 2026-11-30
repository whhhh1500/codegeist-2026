#!/usr/bin/env python3
"""Seed APRV demo JSM requests on errorr0819dev (user's own dev site). Never prints secrets.

Working flow learned the hard way:
  - Default project assignee must be UNASSIGNED. The approval workflow excludes
    reporter and assignee, so if Zhang is both PROJECT_LEAD assignee and Approver,
    JSM snapshots an empty approver list.
  - Raise requests on behalf of a customer (Jamie Chen), with Zhang only in Approvers.
  - Approve/decline uses the JSM request approval API. Decline may leave Jira
    resolution as "Cannot Reproduce"; briefs should use approval.finalDecision.

Idempotent: if the seven demo summaries already exist in a healthy state, exit.
Pass --reseed to create any missing summaries (does not cancel existing tickets).
"""
import json, os, sys, base64, time, urllib.request, urllib.error

SITE = "https://errorr0819dev.atlassian.net"
EMAIL = "errorr0819@gmail.com"
CUSTOMER = "errorr0819+requester@gmail.com"
APPROVER = "712020:7c8e37cf-d59f-4100-a3cb-3016e923d79d"
TOKEN_PATH = "/workspace/earn/codegeist/.atlassian_token"
PROJECT = "APRV"


def load_auth():
    token = open(TOKEN_PATH).read().strip()
    if ":" in token and "@" in token.split(":")[0]:
        return token
    return f"{EMAIL}:{token}"


AUTH = load_auth()


def request(method, path, body=None):
    url = path if path.startswith("http") else SITE + path
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Basic " + base64.b64encode(AUTH.encode()).decode())
    req.add_header("Accept", "application/json")
    req.add_header("X-ExperimentalApi", "opt-in")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=45) as res:
            raw = res.read().decode("utf-8", "replace")
            return res.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = raw[:2000]
        return e.code, parsed


HISTORY = [
    {
        "tag": "h1_dell_1200",
        "summary": "Laptop purchase for design team",
        "description": "Purchase a Dell XPS 15 laptop for the design team, vendor Dell, amount $1,200. Business justification: replace an aging workstation that can no longer run our design tools reliably.",
        "after": "approve",
        "comment": "Approved under manager purchase policy.",
    },
    {
        "tag": "h2_mbp_1400",
        "summary": "Laptop purchase for engineering new hire",
        "description": "Purchase a MacBook Pro 14 for a new engineer, vendor Apple, amount $1,400. Business justification: standard onboarding equipment listed in the engineering hardware catalog.",
        "after": "approve",
        "comment": "Approved under manager purchase policy.",
    },
    {
        "tag": "h3_thinkpad_1300",
        "summary": "Laptop purchase for contractor",
        "description": "Purchase a ThinkPad X1 laptop for a 6-month contractor, vendor Lenovo, amount $1,300. Business justification: temporary workstation for the contract term.",
        "after": "decline",
        "comment": "Contractors should use existing loaner laptops; new hardware purchases for contract staff are not approved.",
    },
]
PENDING = [
    {
        "tag": "p4_exec_8500",
        "summary": "Laptop purchase for executive office",
        "description": "Purchase a MacBook Pro 16-inch for the executive office, vendor Apple, amount $8,500. Business justification: executive workstation refresh. This is a one-time capital purchase.",
    },
    {
        "tag": "p5_figma_3900",
        "summary": "Annual Figma organization license renewal",
        "description": "Renew the Figma Organization software subscription for 30 designers, vendor Figma, amount $3,900. Business justification: keep the design toolchain without interruption for the next 12 months.",
    },
    {
        "tag": "p6_monitors_short",
        "summary": "Buy office monitors",
        "description": "need monitors",
    },
    {
        "tag": "p7_ghas_15000",
        "summary": "Enterprise GitHub Advanced Security subscription",
        "description": "Purchase a GitHub Advanced Security software subscription for the engineering org, vendor GitHub, amount $15,000. Business justification: required for secret scanning and code security across all repositories for the next year.",
    },
]


def ensure_unassigned():
    st, data = request("PUT", f"/rest/api/3/project/{PROJECT}", {"assigneeType": "UNASSIGNED"})
    print("assigneeType_unassigned", st)
    return st, data


def create_over100(item):
    body = {
        "serviceDeskId": "1",
        "requestTypeId": "8",
        "requestFieldValues": {
            "summary": item["summary"],
            "description": item["description"],
            "customfield_10003": [{"accountId": APPROVER}],
        },
        "raiseOnBehalfOf": CUSTOMER,
    }
    return request("POST", "/rest/servicedeskapi/request", body)


def list_approvals(key):
    status, data = request("GET", f"/rest/servicedeskapi/request/{key}/approval")
    vals = []
    if isinstance(data, dict):
        vals = data.get("values") or data.get("approvals") or []
    return status, vals


def answer(key, approval_id, decision):
    return request(
        "POST",
        f"/rest/servicedeskapi/request/{key}/approval/{approval_id}",
        {"decision": decision},
    )


def add_comment(key, text):
    return request(
        "POST",
        f"/rest/servicedeskapi/request/{key}/comment",
        {"body": text, "public": True},
    )


def search_project():
    st, data = request("POST", "/rest/api/3/search/jql", {
        "jql": f"project={PROJECT} ORDER BY key ASC",
        "maxResults": 50,
        "fields": ["summary", "status", "resolution", "assignee", "reporter"],
    })
    return st, (data.get("issues") if isinstance(data, dict) else []) or []


def is_canceled(issue):
    st = ((issue.get("fields") or {}).get("status") or {}).get("name") or ""
    return "cancel" in st.lower()


def healthy_existing(issues):
    """Return map summary -> {key, status, approvals} for non-canceled demo tickets."""
    wanted = {i["summary"]: i for i in HISTORY + PENDING}
    found = {}
    for issue in issues:
        fv = issue.get("fields") or {}
        summary = fv.get("summary")
        if summary not in wanted or is_canceled(issue):
            continue
        key = issue["key"]
        _, vals = list_approvals(key)
        pending = [a for a in vals if str(a.get("finalDecision") or "pending").lower() in ("pending", "current", "")]
        finals = [str(a.get("finalDecision") or "").lower() for a in vals]
        approvers = []
        for a in vals:
            for row in a.get("approvers") or []:
                u = row.get("approver") or {}
                if u.get("displayName"):
                    approvers.append(u.get("displayName"))
        rec = {
            "key": key,
            "status": (fv.get("status") or {}).get("name"),
            "finals": finals,
            "can_answer": any(a.get("canAnswerApproval") for a in pending) if pending else False,
            "approvers": approvers,
            "wanted": wanted[summary],
        }
        expected = wanted[summary].get("after")
        if expected in ("approve", "decline"):
            rec["healthy"] = expected in finals
        else:
            rec["healthy"] = bool(pending) and rec["can_answer"] and bool(approvers)
        found[summary] = rec
    return found


def main():
    reseed = "--reseed" in sys.argv
    ensure_unassigned()
    st, issues = search_project()
    print("existing_issues", st, len(issues))
    found = healthy_existing(issues)
    created = []
    missing = []
    for item in HISTORY + PENDING:
        rec = found.get(item["summary"])
        if rec and rec.get("healthy"):
            print("HEALTHY", rec["key"], item["tag"], rec["status"], rec["finals"])
        else:
            missing.append(item)
            if rec:
                print("UNHEALTHY", rec.get("key"), item["tag"], rec)
            else:
                print("MISSING", item["tag"])

    if not missing and not reseed:
        print("SKIP_CREATE: healthy demo set already present")
        out = {"skipped": True, "existing": {s: {"key": r["key"], "healthy": r["healthy"], "finals": r["finals"]} for s, r in found.items()}}
        path = "/workspace/earn/tmp/aprv_seed_result.json"
        with open(path, "w") as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        print("WROTE", path)
        return 0

    if not missing:
        print("SKIP_CREATE: nothing missing (ignore --reseed without --force-duplicate)")
        return 0

    for item in missing:
        status, data = create_over100(item)
        key = None
        if isinstance(data, dict):
            key = data.get("issueKey") or data.get("key")
        rec = {"tag": item["tag"], "http": status, "key": key}
        if not key:
            rec["error"] = data
        print("CREATE", rec)
        created.append({**rec, "after": item.get("after"), "comment": item.get("comment")})
        time.sleep(0.4)

    for rec in created:
        if rec.get("after") in ("approve", "decline") and rec.get("key"):
            st, vals = list_approvals(rec["key"])
            rec["approvals_http"] = st
            rec["approval_ids"] = [a.get("id") for a in vals]
            pending = [a for a in vals if str(a.get("finalDecision") or "pending").lower() in ("pending", "current", "")]
            if not pending and vals:
                pending = vals
            if not pending:
                rec["answer_error"] = "no_approval_found"
                print("NO_APPROVAL", rec["key"], "list_http", st, "n", len(vals))
                continue
            aid = pending[0].get("id")
            ast, abody = answer(rec["key"], aid, rec["after"])
            rec["answer_http"] = ast
            rec["answer_body_ok"] = ast in (200, 201, 204)
            if rec.get("comment"):
                cst, _ = add_comment(rec["key"], rec["comment"])
                rec["comment_http"] = cst
            print("ANSWER", rec["key"], rec["after"], "http", ast, "comment", rec.get("comment_http"))
            time.sleep(0.3)

    out_path = "/workspace/earn/tmp/aprv_seed_result.json"
    with open(out_path, "w") as f:
        json.dump(created, f, ensure_ascii=False, indent=2)
    print("WROTE", out_path)
    return 0 if all(c.get("key") for c in created) else 1


if __name__ == "__main__":
    sys.exit(main())
