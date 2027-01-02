#!/usr/bin/env python3
"""Environment gates shared by the session-card hooks.

SESSION_CARD_HOOK=0 turns both hooks off. A plain terminal
(CLAUDE_CODE_ENTRYPOINT missing or cli) stays quiet unless SESSION_CARD_TERMINAL=1.
SESSION_CARD_INTERACTIVE=1 enables interactive mode; any other value or unset
keeps the information-only default.
"""
import os


def interactive_enabled():
    return os.environ.get("SESSION_CARD_INTERACTIVE") == "1"


def profile_enabled():
    """Return the configured profile name (SESSION_CARD_PROFILE), or None.

    A set, non-blank value activates a profile: the card spec includes a
    "profile" field and title/about/project/blocks may be customized via
    spec fields without modifying the renderer.
    """
    value = os.environ.get("SESSION_CARD_PROFILE", "")
    return value.strip() or None


def active():
    if os.environ.get("SESSION_CARD_HOOK") == "0":
        return False
    # Cards need the desktop app, claude.ai or mobile; a plain terminal can't draw them.
    entry = os.environ.get("CLAUDE_CODE_ENTRYPOINT", "")
    if (not entry or entry == "cli") and os.environ.get("SESSION_CARD_TERMINAL") != "1":
        return False
    return True
