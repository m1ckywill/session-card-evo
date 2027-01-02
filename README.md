## TO DO:
1. Bring over updates from private repo for full claude code mod
2. Add profile support ✓
3. Add profiles for Tim (original) & Mike (my tweaks)
4. Port to opencode


All credit to Tim (https://github.com/timoconnellaus) for the upstream, this was an amazing jumping off point, exactly the inspiration I was after!


# session-card

**A status card for when Claude has finished and it's your turn: what's done, what you need to do next, and what's blocked.**

Long chat scrollback is hard to scan, especially when you have several sessions going or you have ADHD. With this plugin, when Claude finishes and is waiting on you, the reply ends with a small colour-coded card, so you can see the next thing to do at a glance without reading back through the chat. It only appears when it's genuinely your turn (never while Claude is still waiting on background work), so it stays signal, not noise.

<p align="center"><img src="docs/images/your-turn.png" width="640" alt="A session card: Your turn and the session title on one line, a short description, two arrow lines for what you need to do, one-line summaries of what's done and what Claude does next, and a heads-up"></p>

## Install

In Claude Code, run:

```
/plugin marketplace add timoconnellaus/session-card
/plugin install session-card@session-card
```

Then restart Claude Code, or start a new session. There's nothing to configure.

**Where it works:** the Claude desktop app (Code tab), claude.ai and mobile, which can draw inline widgets. In a plain terminal the plugin stays out of the way and nothing changes.

## Using it

1. **Work as usual.** When Claude has finished and the next move is yours, its reply ends with a card.
2. **Read the card from the top.** The first line says whose turn it is and which session this is, with a short description underneath, so you know which one you're looking at. Arrows mark what you need to do. What's done and what Claude does next take one line each, and you can tap the done line to see the full list.
3. **Answer in chat.** By default the card is information only: no buttons or inputs. Questions are numbered with lettered options and Claude's recommendation marked, so "1a, 2 yes" is a full answer. Claude also ends with a suggested reply, which usually becomes the Tab suggestion in the message box: Tab, then Enter.

If you opt into interactive mode with `SESSION_CARD_INTERACTIVE=1` (see Settings), cards for that Claude Code session also bring back controls and forms: radio and checkbox inputs, text boxes, copy buttons, an answer footer with "Put in my reply", a quiet Reset to defaults, and a folded message preview. "Put in my reply" composes your answers into the message box for you to review and send yourself; it does not send automatically. Decide, ask and approve blocks render as answer tiles: tap a tile to select it, tap the chosen tile again to toggle it off, and the choice is composed into the message preview (not sent) until you press "Put in my reply". Rank blocks can move rows up or down and drop or restore them, keeping the active order and listing dropped items in the reply; when every item is dropped the block is skipped entirely and nothing is sent for it. Park blocks offer Now / Park / Drop per thread, with Park suggested, plus a Park all and stop button when the card asks for it. A test-report step asks for Works / Broken / Didn't try on each check plus optional feedback, while a plain step checklist stays local to the card and is never sent. Safe defaults still apply: test-report checks start unset, required answers block sending until complete, and approvals are never preselected unless the card asks for it.

The colours always mean the same thing:

| Colour | Means |
|---|---|
| Violet | Your turn: something to try, decide or approve |
| Rose | Blocked, or seen failing |
| Cyan | What Claude does next |
| Green | Done and checked in this session |
| Grey | Not started, unknown or stale |

Cards follow your light or dark theme and fit phone screens.

<p align="center"><img src="docs/images/your-turn-light.png" width="420" alt="The same card in light mode"> &nbsp; <img src="docs/images/your-turn-phone.png" width="230" alt="The same card at phone width"></p>

## What a card can show

Claude builds each card from a kit of blocks and picks the ones that fit the moment. Here are the common shapes.

### Back from a break

Where you left off, the one next step with a quick checklist, progress since you last looked, and whether it's safe to stop.

<p align="center"><img src="docs/images/back-from-a-break.png" width="600" alt="Where you left off, one next step with checkboxes, progress since last look, and safe to stop here"></p>

### Progress

A vertical stepper with "you are here", and a count of what's on whom.

<p align="center"><img src="docs/images/progress-track.png" width="600" alt="A vertical progress stepper with three done stages, the current stage, and the last stage still to come"></p>

### Lots of items

One list with your items first, then what's blocked and what Claude does next. Commands for you to run show as code.

<p align="center"><img src="docs/images/scoreboard.png" width="600" alt="A tagged list of items, yours first, and a command to run"></p>

### Ship check

The git state (branch, ahead and behind, uncommitted changes, merged or not), the pull request, a ship gate of checks, and what's live where. Checks that weren't run, or ran before the last edit, show as their own grey states instead of quietly counting as passed.

<p align="center"><img src="docs/images/ship-check.png" width="600" alt="Branch and git chips, a pull request summary, a ship gate of checks with passed, failed, stale and not-run states, and a deploy list"></p>

### Ready for review

What changed, how we know it works (observed, tested, inferred or unchecked), and the risk with a rollback command you can copy.

<p align="center"><img src="docs/images/ready-for-review.png" width="600" alt="Files changed with plus and minus counts, graded evidence, and a risk and rollback box"></p>

### Questions

A decision with lettered options and Claude's recommendation marked, a batch of yes/no/later questions, and a plan to approve. Questions are numbered across the card, and you answer them in chat ("1a, 2 yes"); in opt-in interactive mode these blocks become form controls instead (see Using it).

<p align="center"><img src="docs/images/questions.png" width="600" alt="Numbered questions: a decision with lettered options and a recommendation, yes/no/later questions and a plan to approve, each with a hint on how to answer in chat"></p>

### Test results and priorities

A device-test checklist whose ticks are reported back, reordering the next steps, and a free-text box.

<p align="center"><img src="docs/images/report-and-reorder.png" width="600" alt="A test checklist with a what-went-wrong box, a reorderable list of next steps, and a text box"></p>

### All done

Done, with the finished list folded away, a way to park or drop open threads, and ideas for later.

<p align="center"><img src="docs/images/all-done.png" width="600" alt="A green All done banner, a folded done list, park/now/drop choices and ideas for later"></p>

## Honest by design

The skill has firm rules against overclaiming:

- Green needs evidence from this session.
- "Not run" and "stale" are shown, never left out.
- Red is only for something seen failing.
- "Builds" never stands in for "tests pass", and "deployed" never stands in for "installed".
- "Claude's on it" only shows when something is really running (a deploy, CI). When Claude has stopped and needs your go, the card says it's your turn.
- "All done" needs a clean slate.

## Settings

All optional, as environment variables:

| Variable | Effect |
|---|---|
| `SESSION_CARD_HOOK=0` | Turns off both hooks: the stop hook that reminds Claude to show a card when it's done and waiting on you, and the SessionStart hook that reports whether interactive mode is enabled |
| `SESSION_CARD_MIN_TOOLS=3` | Reminds only after turns with at least this many tool calls or a file edit (default 0: every turn) |
| `SESSION_CARD_TERMINAL=1` | Lets the hook nudge in a plain terminal session too (off by default) |
| `SESSION_CARD_INTERACTIVE=1` | Enables opt-in interactive cards for the session: buttons, forms, copy controls, answer footer and preview (off by default; unset, `0`, or any other value keeps cards information-only) |
| `SESSION_CARD_PROFILE=<name>` | Activates a profile: when set, the card spec includes a `"profile"` field and you can customize `title`, `about`, `project`, and `blocks` without modifying Tim's renderer. The renderer integrity hash remains valid. |

**Setting lifecycle.** Set these variables in the environment before launching Claude Code (or before running the command that starts it). They are read when Claude Code launches and inherited by hook processes for that run. `/clear` does not change them — the SessionStart hook runs again with the same values. `/reload-plugins` reloads plugin files but does not refresh the process environment, so a changed value is not picked up there; restart Claude Code to change any of them. `SESSION_CARD_INTERACTIVE` follows the same lifecycle as `SESSION_CARD_TERMINAL`. The plain-terminal gate still applies to interactive mode: in a plain terminal both hooks stay quiet unless `SESSION_CARD_TERMINAL=1` overrides it. `SESSION_CARD_HOOK=0` still disables both hooks.

## How it works

The plugin has three parts:

- **A skill** (`skills/session-card/SKILL.md`). It tells Claude when and how to draw a card, describes every block, and sets the honesty rules.
- **A SessionStart hook** (`hooks/session_start.py`). At session start it reads `SESSION_CARD_INTERACTIVE` and tells Claude whether interactive cards are enabled for that session, so the skill knows whether to set the card spec's `"interactive": true` guard. Without the guard, cards stay information-only.
- **A stop hook** (`hooks/stop.py`). When a desktop or mobile turn ends with Claude waiting on you and no card, it nudges Claude once with wording that matches the active mode (information-only or interactive). It stays quiet while background agents, workflows or backgrounded commands are still running (servers and watchers aside).

To draw a card, Claude writes a short JSON spec and passes it to the `show_widget` tool, together with a renderer loaded from this repo through jsDelivr. If `SESSION_CARD_PROFILE` is set, include a `"profile"` field in the spec.

```html
<div id="sc"></div>
<script src="https://cdn.jsdelivr.net/gh/timoconnellaus/session-card@v3.2.0/renderer.js" integrity="…" crossorigin="anonymous"></script>
<script>SessionCard.render('#sc', { title: "…", about: "…", project: "…", summary: "…", blocks: [ … ], profile: "…" })</script>
```

```html
<div id="sc"></div>
<script src="https://cdn.jsdelivr.net/gh/timoconnellaus/session-card@v3.2.0/renderer.js" integrity="…" crossorigin="anonymous"></script>
<script>SessionCard.render('#sc', { title: "…", about: "…", blocks: [ … ] })</script>
```

The renderer is pinned to a version tag, with an integrity hash. Widgets can only load scripts from a few CDNs, which is why the renderer isn't self-hosted. Claude writes about 1 KB of JSON per card instead of a page of HTML.

## Developing

- **Pre-commit tests:** Enable the repo's test hook once per clone with `git config core.hooksPath .githooks`. Before each commit it runs `node --test tests/*.test.js` from the repo root, and skips with a note when no `tests/*.test.js` files exist.
- `gallery/index.html` renders every example in `gallery/examples.js`, with buttons for dark mode and phone width. Serve the repo with any static server (`python3 -m http.server`) and open `/gallery/`. `?only=N` shows a single example with no page around it; the README images are taken that way.
- Run the hook, renderer and parity test suites with `node --test tests/*.test.js` (Node built-ins and Python stdlib only; use the glob so unrelated TypeScript files under `reference/` aren't picked up by bare `node --test`).
- **To release:**
  1. Change `renderer.js` and bump `VERSION`.
  2. Commit and tag `vX.Y.Z`.
  3. In the skill, point the renderer URL at the new tag and update its `integrity` hash (`openssl dgst -sha384 -binary renderer.js | openssl base64 -A`).
  4. Bump `.claude-plugin/plugin.json`.
  5. Wait about 30 seconds before fetching the new tag from jsDelivr. A fetch that comes too early caches "file not found". If that happens, clear it with `curl https://purge.jsdelivr.net/gh/timoconnellaus/session-card@vX.Y.Z/renderer.js`, then check the hash matches.

  Old tags keep working, so cards drawn by older installs don't break.

## License

MIT
