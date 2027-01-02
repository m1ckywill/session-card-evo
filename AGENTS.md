## Base repo

Assume the base repo for any PR or change is the user's repo, `m1ckywill/session-card-evo`. Never target `timoconnellaus/session-card` unless explicitly instructed.

## Workflow

When starting a new implementation, fetch and base the work on the current `origin/main`:
`git fetch origin && git rebase origin/main` (or start the new worktree from `origin/main`).
If a branch holds only planning work and no implementation yet, rebase it onto the latest
`origin/main` instead of an older local base.

Create implementation worktrees under `/home/mike/.local/share/opencode/worktree/`; keep `/tmp/opencode` for scratch notes only. `/tmp` is a separate filesystem (so `git worktree move` fails across it), and an ancestor `package.json` there can change Node module resolution.

## Pull request workflow

All changes to `main` must go through a pull request. Never push directly to `main` or force-push `origin/main` without explicit approval from the session owner.

1. Create a feature branch from `origin/main`: `git fetch origin && git checkout -b <branch> origin/main`
2. Implement and test on the branch.
3. Push the branch to origin: `git push origin <branch>`
4. Open a PR from the branch against `main` via `gh pr create` or GitHub UI.
5. Review passes and `node --test tests/*.test.js` is green before merging.
6. Merge via the PR, not by pushing directly to `main`.

Editing `renderer.js` requires recomputing the sha384 integrity hash in `skills/session-card/SKILL.md` — `tests/release.test.js` enforces the match. Never change one without the other.

## Coding standards (reviewer checklist)

The reviewer agent enforces these mechanical rules on every diff:

- If a diff touches `renderer.js`, `tests/release.test.js` must pass (SKILL.md sha384 integrity hash synced to the new renderer content).
- No untracked `__pycache__/` or `*.pyc` artifacts may be left in the working tree after running hook tests.
- `node --test tests/*.test.js` must be green (71+ tests) on `upstream/interactive-parity` before any merge into it; never merge red.


## Integration Testing

**All integration tests MUST be run through a sub-agent** to ensure proper session management and consistent test execution.

### Why Sub-Agents for Testing

- Prevents session fragmentation and scattered test processes
- Ensures consistent test environment and reporting
- Provides centralized observability of test outcomes
- Enables proper error handling and recovery patterns

### Test Execution Command

Do **not** run `node --test tests/*.test.js` directly from agent sessions. Instead:

1. **Through sub-agent**: Use the opencode-improvement infrastructure to route test execution through a sub-agent
2. **Direct human execution**: Only human operators running tests manually outside of agent sessions may run `node --test tests/*.test.js` directly

### Sub-Agent Wrapper

A wrapper script is available at `/home/mike/projects/opencode-improvement/.scratch/run-tests-subagent.sh` that spawns a sub-agent to run the test suite.

**Never commit test results from direct `node --test` execution** in agent session logs. Always route through the sub-agent wrapper.

### Exception

Human operators working outside of agent sessions may run tests directly, but should be aware that this bypasses the session management and observability features.

---

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `m1ckywill/session-card-evo` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to labels of the same name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
