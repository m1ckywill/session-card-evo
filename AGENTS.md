## Base repo

Assume the base repo for any PR or change is the user's repo, `m1ckywill/session-card-evo`. Never target `timoconnellaus/session-card` unless explicitly instructed.

## Workflow

When starting a new implementation, fetch and base the work on the current `origin/main`:
`git fetch origin && git rebase origin/main` (or start the new worktree from `origin/main`).
If a branch holds only planning work and no implementation yet, rebase it onto the latest
`origin/main` instead of an older local base.

Create implementation worktrees under `/home/mike/.local/share/opencode/worktree/`; keep `/tmp/opencode` for scratch notes only. `/tmp` is a separate filesystem (so `git worktree move` fails across it), and an ancestor `package.json` there can change Node module resolution.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `m1ckywill/session-card-evo` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to labels of the same name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
