# ApprovalPilot runbook (maintainer box)

## Forge CLI login

The Forge CLI on this box is **not** logged in via `forge login` / keychain. Every new shell must load
API-token credentials from the environment before any `forge` command, otherwise you get `Error: Not logged in`.

Where the credentials live (values are never committed or printed):

- `~/.forge_env` (mode 600) — exports `FORGE_EMAIL`, `FORGE_API_TOKEN`, `FORGE_DISABLE_ANALYTICS`, `PATH`. Primary source.
- `/workspace/earn/codegeist/.atlassian_token` (mode 600) — same Atlassian API token as a raw value (used by `scripts/seed_aprv.py`).
- Account: the Atlassian account that owns site `errorr0819dev.atlassian.net`.

```bash
set -a && source ~/.forge_env && set +a
npx @forge/cli@16 whoami        # should print "Logged in as ..."
```

## Deploy and install

```bash
cd /workspace/earn/codegeist/idea2
set -a && source ~/.forge_env && set +a
npm test
npx @forge/cli@16 deploy -e development --non-interactive
npx @forge/cli@16 deploy -e production  --non-interactive
# first install per product; afterwards use: install --upgrade -e <env> -s <site> -p <product>
npx @forge/cli@16 install -e production -s errorr0819dev.atlassian.net -p jira       --confirm-scopes --non-interactive
npx @forge/cli@16 install -e production -s errorr0819dev.atlassian.net -p confluence --confirm-scopes --non-interactive
npx @forge/cli@16 install list
```

Note: errorr0819dev has both the development and production installations, so ApprovalPilot UI modules
may appear twice there (the development copy is labelled with the environment).
