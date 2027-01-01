#!/usr/bin/env python3
"""SessionStart hook: tell Claude whether interactive session-card mode is on for this session.

SESSION_CARD_HOOK=0 turns it off. It stays quiet in a plain terminal
(CLAUDE_CODE_ENTRYPOINT=cli) unless SESSION_CARD_TERMINAL=1, matching the stop hook.
SESSION_CARD_INTERACTIVE=1 turns interactive mode on; any other value or unset means the
information-only default.
"""
import json
import os
import sys

INTERACTIVE_CONTEXT = (
    "Session card interactive mode is enabled for this session (SESSION_CARD_INTERACTIVE=1). "
    "When you show a session card, set the top-level guard \"interactive\": true in the spec so "
    "controls, forms, copy buttons and the answer footer are active, following the session-card "
    "skill's interactive guidance. Cards without the guard stay information-only."
)

DEFAULT_CONTEXT = (
    "Session card interactive mode is disabled for this session. Show information-only session "
    "cards and do not set an interactive guard: cards have no buttons, inputs or copy controls, "
    "and the user answers in chat."
)


def drain_stdin():
    try:
        if not sys.stdin.isatty():
            sys.stdin.read()
    except Exception:
        pass


def main():
    if os.environ.get("SESSION_CARD_HOOK") == "0":
        return
    # Cards need the desktop app, claude.ai or mobile; a plain terminal can't draw them.
    entry = os.environ.get("CLAUDE_CODE_ENTRYPOINT", "")
    if (not entry or entry == "cli") and os.environ.get("SESSION_CARD_TERMINAL") != "1":
        return
    drain_stdin()
    context = (
        INTERACTIVE_CONTEXT
        if os.environ.get("SESSION_CARD_INTERACTIVE") == "1"
        else DEFAULT_CONTEXT
    )
    print(json.dumps({
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": context,
        }
    }))


if __name__ == "__main__":
    main()
