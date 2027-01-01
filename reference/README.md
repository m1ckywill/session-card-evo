# session-card

A Claude Code mod that replaces the desktop app's end-of-turn box with a session card: what's done, what's waiting on you and what happens next, with one-click answers.

At the end of each turn Claude calls the plugin's `card` tool. The card shows colour-coded lanes (needs you, blocked, running, done, not started), at most one question with tiles you can click to answer, and optional blocks such as a step-by-step checklist, a list to rank, or open threads to do now, park or drop. Clicking a tile writes the answer into the message box, and sends it when the answer is complete.

## Install

This repository is private: you need access to it on GitHub, and git on your computer signed in to GitHub.

At the prompt of a terminal session:

```
/plugin install session-card --marketplace mike-lannock/session-card-plugin
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```bash
claude plugin install session-card --marketplace mike-lannock/session-card-plugin
```

## Compatibility

- Built for the Claude desktop app (Code tab); it draws on the terminal, desktop, VS Code and mobile surfaces.
- It hides the app's own end-of-turn tool (`mcp__ccd_turn__wrap_up`) by name. If a future app version renames or changes that tool, the app's box may come back beside the card.
- Tested on Claude Code 2.1.347.
- Colours are [Catppuccin Mocha](https://catppuccin.com/palette), a dark-mode palette. In light mode the pastel text is hard to read.

## Known issues

- **The card can land in the app's folded group of tool calls** ([#1](https://github.com/mike-lannock/session-card-plugin/issues/1)). When Claude calls the card straight after another tool, the app folds it into that run of calls. The plugin refuses the first such card in a turn and asks for text first, so the retry sits on its own row. The refused attempt shows as an error row in the group. If Claude slips twice in one turn, the card is drawn under the group line and also appears inside the group when you open it.
- **It relies on the app's end-of-turn tool name** ([#2](https://github.com/mike-lannock/session-card-plugin/issues/2)). The app's own box is hidden by matching `mcp__ccd_turn__wrap_up` exactly. If an app update renames that tool, the box comes back beside the card. After an app update, end a turn and check that only the card shows.
- **The colours are hard to read in light mode** ([#3](https://github.com/mike-lannock/session-card-plugin/issues/3)). The card uses Catppuccin Mocha, a dark-mode palette, and can't tell which mode the app is in.

## Development

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

`tsconfig.json` extends `.claude-plugin/types/tsconfig.json`, which Claude Code writes the first time it loads the plugin (for example with `claude --plugin-dir .`). Until then an editor shows the `claude-code` imports as unresolved.

### Releasing a change

Bump `version` in `.claude-plugin/plugin.json` with every change you push. Installed copies are stored by version (`~/.claude/plugins/cache/session-card-plugin/session-card/<version>/`), so a push that keeps the same version is not picked up by `claude plugin update`. After updating, run `/reload-plugins` or restart Claude Code.

## License

MIT
