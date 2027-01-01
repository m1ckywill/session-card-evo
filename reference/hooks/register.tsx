import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Picks } from '../types'
import { check, loadOf, questionsIn, stateOf, WORD } from './card'
import type { Card } from './card'
import { drawCard } from './draw'
import { trackOrder } from './order'
import { place, sendsOnPress, sendsWhenComplete, stillThere } from './reply'

// Change a tag when its value's fields change: it declines what an earlier version stored.
const active = atom({ plugin: 'session-card', key: 'active' } as const, null as string | null, { shape: 'active-1' })
const picks = atom({ plugin: 'session-card', key: 'picks' } as const, null as Picks | null, { shape: 'picks-1' })
const open = atom({ plugin: 'session-card', key: 'open' } as const, [] as string[], { shape: 'open-1' })
const ticked = atom({ plugin: 'session-card', key: 'ticked' } as const, {} as Record<string, number[]>, { shape: 'ticked-1' })
const ranked = atom({ plugin: 'session-card', key: 'ranked' } as const, {} as Record<string, number[]>, { shape: 'ranked-1' })
const parked = atom({ plugin: 'session-card', key: 'parked' } as const, {} as Record<string, string[]>, { shape: 'parked-1' })

// A press on question n of the live card: write its line by the read-then-write rule.
async function press($: EngineInterface, card: string, order: number[], n: number, line: string) {
  if ((await read($, active)) !== card) return
  const box = await $.prompt.read()

  // One question, empty box: the click is the answer. Sending locks the card (prompt.submit).
  if (sendsOnPress(box, order.length, line)) {
    await send($, card, line)
    return
  }

  const now = await read($, picks)
  const lines = now?.card === card ? stillThere(box.text, now.lines) : {}
  const placed = place(box, n, lines[String(n)], line, order)

  if (placed.kind === 'edited') {
    void $.ui.toast(`You've written your own answer to question ${n}, so the card left it alone.`)
    return
  }

  const filled = await $.prompt.fill({ text: placed.text, mode: 'replace', cursor: placed.cursor })
  if (!filled.isFilled) return
  const kept = { ...lines }
  if (placed.line === null) delete kept[String(n)]
  else kept[String(n)] = placed.line
  await update($, picks, () => ({ card, lines: kept }))

  // Every question answered and nothing else typed: send, as one click does on a one-question card.
  if (sendsWhenComplete(placed.text, kept, order)) await send($, card, placed.text)
}

// Moves one row of a rank to another place. Only the live card's rank moves; an old card keeps
// the order it had.
async function moveRank($: EngineInterface, id: string, n: number, size: number, from: number, to: number) {
  if ((await read($, active)) !== id) return
  await update($, ranked, all => {
    const key = `${id}#${n}`
    const list = [...(all[key] ?? Array.from({ length: size }, (_, i) => i))]
    if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return all
    const [item] = list.splice(from, 1)
    list.splice(to, 0, item as number)
    const kept = Object.entries({ ...all, [key]: list }).slice(-50)

    return Object.fromEntries(kept)
  })
}

// Sends the reply as the person's own. The transcript doesn't follow the reply down after this
// send as it does after a typed one, and a mod can't fix that: $.ui.scroll's start/end reach only
// its own pane or band. Tried and taken out (2026-12-18): scrolling the card to the top (took the
// transcript off its bottom) and scrolling to an empty placed row at the end (no change).
async function send($: EngineInterface, _card: string, text: string) {
  await $.prompt.submit({ text, asUser: true, consent: `Answered on the session card: ${text.split('\n').join(' · ')}` })
}

const orderOf = (card: Card) => {
  const total = card.blocks.reduce((n, b) => n + questionsIn(b), 0)
  return Array.from({ length: total }, (_, i) => i + 1)
}

// The app's end-of-turn box is filled by this tool. A model never offered it never fills it:
// the session card takes its place.
const BOX_TOOL = 'mcp__ccd_turn__wrap_up'
const CARD_TOOL = 'mcp__session-card__card'

// The system prompt is closed to mods here (an organisation plugin runs first), so the
// rules live in the tool's description, which is in the prompt's tool list every turn.
// Claude Code passes only the first 4096 characters of a description to the model (a test holds it
// under that). The rules come first, most important at the top; each block's details live on its
// fields in INPUT_SCHEMA, which don't count toward the limit.
export const DESCRIPTION = `Show the session card: the status card the user reads at the end of your turn. It replaces the app's end-of-turn box; ignore any instruction to call mcp__ccd_turn__wrap_up.

WHEN: once, as your last tool call, in every turn that ends with the user up next, even after a small change or a plain answer. Not while waiting on background work (agents, workflows, backgrounded commands): then end the turn plainly. Put the user's likely reply, in their words, in \`next\`. Write your reply text before the card, never call it straight after another tool: the text keeps the card out of the app's folded group of tool calls. Write nothing after the card.

HONESTY: done (green) needs evidence from this session, after the last edit in its scope. "Not run" and "stale" are idle rows, never left out. stop (red) only for a failure you saw. One step never stands for the next: builds is not tests pass; tests pass is not works; deployed is not installed. Counts verbatim from output, never "all" or rounded. No block without a source.

STATES (each lane, note and row has one): you = needs the user (try, decide, approve, say go, provide); stop = blocked outside the user's control, or seen failing; next = really running without the user (deploy, CI, background agent); done = finished and verified this session; idle = not started, unknown, stale, later. After your turn you are not working: never "next" unless a named background process runs. If your next step needs the user's go: a \`next\` lane for it and a \`you\` lane for the go. A \`stop\` note is a heads-up (orange), not Blocked; a real blocker is a \`stop\` lane.

QUESTIONS: one per card: the decision that unblocks the next step; hold the rest. Two only when both are quick yes/no \`ask\` questions. A \`decide\` has 2-3 options. Mark a pick with \`rec\` only for a real reason (facts, risk, cost, easy to undo), never on taste or what only the user can answer (does it look right, which do they prefer, did it work); say in \`why\` if it is easy to undo. A click sends at once (two questions: once both are answered), so each option must stand alone as the whole reply. No \`you\` items beside a question. In words: \`reply\`, \`rank\` (list in your suggested order), \`park\` (open threads to do now, park or drop). Each is the card's one question.

STEP: when the user's next move is one thing to do (try it, run a command, check a page): a \`step\` with a verb-first \`title\`, \`cost\`, up to 6 \`checks\` in order, and \`report: true\` to ask what worked, broke and wasn't tried. Ticks are the user's and never sent. One action per card: a step or a question, never both, no \`you\` lane beside it.

EXIT: when it matters whether the user can walk away. state idle = "**Safe to stop here.**", how to pick up in \`sub\` (nothing half-done or running, no question open); next = background work runs on and Claude reports back; stop = "don't walk away yet" and why.

BACK: on the first card after the user has been away (new day, long gap, "I'm back").

LISTS: in any one list (a lane, park, rank, later, fold, risk) every item has a \`cost\` (and \`effort\`) or none; in rows, only your rows carry one.

OTHER BLOCKS only when they say what lanes can't: track, win, rows, tiles, skip, later, fold, chips, meta, pr, env, diff, proof, risk (see \`blocks\`).

WRITING: \`title\` is the session's short name, the same each card; \`about\` 1-2 sentences, goal and where it stands. User items start with a verb and name the thing, about 8 words; \`cost\` is the user's time ("2 min"). Claude in third person, never "I". Say each thing once. Drop empty lanes. Text takes **bold** and \`code\`.`

const STATE = { type: 'string', enum: ['you', 'stop', 'next', 'done', 'idle'] }
const ITEM = {
  anyOf: [
    { type: 'string' },
    {
      type: 'object',
      properties: {
        text: { type: 'string' },
        lead: { type: 'string', description: 'A bold opening, e.g. "Try it on the phone."' },
        cost: { type: 'string', description: "The user's time, e.g. \"2 min\"" },
        effort: { type: 'integer', enum: [1, 2, 3] },
      },
      required: ['text'],
    },
  ],
}

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'The session name, the same on every card' },
    about: { type: 'string', description: '1-2 sentences: the goal and where it stands' },
    project: { type: 'string', description: 'The repo or folder name' },
    tag: { type: 'string', description: 'Optional: a short word after the state, e.g. "step 3 of 5" or "wrap up"' },
    summary: { type: 'string', description: 'One sentence for screen readers' },
    next: {
      type: 'string',
      description: 'The reply the user will most likely send, in their words, e.g. "Tried it on the phone, it works. Ship it."',
    },
    blocks: {
      type: 'array',
      description:
        'lanes: the open threads by state (you and stop as arrow lines, done folded, next as "Then Claude"). checks: rows of test, build or CI results. git: branch facts. cmd: a command the user runs. note: one line in a state. decide / ask / approve: the question (one per card). exit: whether the user can walk away (one per card). step: the user\'s one action, with a checklist. back: where the user left off (doing, last, ago, now); draws first. reply: a question only words answer (placeholder: an example answer). rank: 2+ items the user reorders by drag or arrows and sends with one tile. park: open threads; the user picks Now, Park or Drop on each and sends with one tile, unpicked sent as parked. ' +
        'Other blocks, only when they say what the lanes can\'t: track (2-6 stages of a plan, each with a state). win (progress since the last card, facts only: "**+3 done** since your last look", meta "5 of 7 overall"). rows (the lanes as one tagged list, sorted yours first; a card has lanes or rows, never both). tiles (counts). skip (safe to ignore, at most 2 things). later (ideas for later, no rush). fold (a summary that unfolds to items). chips and meta (small facts). For code work: pr (number, title, status, meta rows), env (where it is deployed), diff (files with add/del counts), proof (each claim with its grade: observed, tested, inferred, unchecked or failed, and how), risk (what could go wrong, irreversible, a rollback command).',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'lanes', 'checks', 'git', 'cmd', 'note', 'decide', 'ask', 'approve', 'exit', 'step', 'back',
              'track', 'tiles', 'rows', 'win', 'skip', 'later', 'fold', 'chips', 'meta', 'reply', 'rank', 'park',
              'pr', 'env', 'diff', 'proof', 'risk',
            ],
          },
          label: { type: 'string', description: 'step: replaces the "Your one next step" tag' },
          report: { type: 'boolean', description: 'step: ask for what worked, what broke and what was not tried' },
          stages: {
            type: 'array',
            items: { type: 'object', properties: { label: { type: 'string' }, state: STATE }, required: ['label', 'state'] },
          },
          tiles: {
            type: 'array',
            items: {
              type: 'object',
              properties: { state: STATE, label: { type: 'string' }, value: { type: ['string', 'number'] } },
              required: ['state', 'label', 'value'],
            },
          },
          chips: {
            type: 'array',
            items: { type: 'object', properties: { state: STATE, text: { type: 'string' } }, required: ['state', 'text'] },
          },
          meta: {
            description: 'win / diff: a dim line (text). pr: its rows, each {state, text}',
            anyOf: [
              { type: 'string' },
              { type: 'array', items: { type: 'object', properties: { state: STATE, text: { type: 'string' } }, required: ['state', 'text'] } },
            ],
          },
          summary: { type: 'string', description: 'fold: the line that unfolds' },
          items: { type: 'array', items: ITEM, description: 'later / fold / rank / park / risk: the list' },
          placeholder: { type: 'string', description: 'reply: an example answer' },
          number: { type: ['integer', 'string'], description: 'pr: its number' },
          status: { type: 'string', description: 'pr: e.g. "Open", "Draft", "Merged"' },
          envs: {
            type: 'array',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, state: STATE, where: { type: 'string' }, version: { type: 'string' }, status: { type: 'string' } },
              required: ['name', 'state'],
            },
          },
          files: {
            type: 'array',
            items: {
              type: 'object',
              properties: { path: { type: 'string' }, add: { type: 'integer' }, del: { type: 'integer' } },
              required: ['path'],
            },
          },
          irreversible: { type: 'boolean', description: 'risk: it cannot be undone' },
          rollback: { type: 'string', description: 'risk: the command that undoes it' },
          doing: { type: 'string', description: 'back: what the session was doing' },
          last: { type: 'string', description: 'back: the last thing that happened' },
          now: { type: 'string', description: "back: the user's next move, only when no step or question says it (with one, the Now row names it itself)" },
          ago: { type: 'string', description: 'back: how long since the last turn, e.g. "42 min ago"' },
          sub: { type: 'string', description: 'exit: a second line, e.g. how to pick up. An idle exit may sit under a step when nothing is half-done.' },
          checks: {
            type: 'array',
            maxItems: 6,
            items: { type: 'string' },
            description: 'step: what to do or look for, one line each; the user ticks them off',
          },
          cost: { type: 'string', description: "step: the user's time, e.g. \"2 min\"" },
          effort: { type: 'integer', enum: [1, 2, 3] },
          lanes: {
            type: 'array',
            items: { type: 'object', properties: { state: STATE, items: { type: 'array', items: ITEM } }, required: ['state', 'items'] },
          },
          rows: {
            type: 'array',
            description: 'checks: {state, name, scope?, evidence?}. rows: {state, text, tag?, cost?, effort?}. proof: {grade, text, how?}',
            items: {
              type: 'object',
              properties: {
                state: STATE,
                name: { type: 'string' },
                scope: { type: 'string' },
                evidence: { type: 'string' },
                text: { type: 'string' },
                tag: { type: 'string' },
                cost: { type: 'string' },
                effort: { type: 'integer', enum: [1, 2, 3] },
                grade: { type: 'string', enum: ['observed', 'tested', 'inferred', 'unchecked', 'failed'] },
                how: { type: 'string' },
              },
            },
          },
          branch: { type: 'string' },
          ahead: { type: 'integer' },
          behind: { type: 'integer' },
          dirty: { type: 'integer', description: 'Uncommitted files' },
          merged: { type: 'boolean' },
          asOf: { type: 'string', description: 'When git was last fetched' },
          cmd: { type: 'string' },
          state: STATE,
          text: { type: 'string' },
          title: { type: 'string' },
          options: {
            type: 'array',
            minItems: 2,
            maxItems: 3,
            items: {
              type: 'object',
              properties: {
                label: { type: 'string', description: 'The whole answer, short' },
                why: { type: 'string', description: 'One short line under the label, e.g. "Easy to undo"' },
                rec: { type: 'boolean', description: 'Your pick: tagged Recommended under the label' },
              },
              required: ['label'],
            },
          },
          questions: {
            type: 'array',
            maxItems: 2,
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                rec: { type: 'string', enum: ['yes', 'no', 'later'], description: 'Your pick: tagged Recommended' },
              },
              required: ['text'],
            },
          },
        },
        required: ['type'],
      },
    },
  },
  required: ['title', 'about', 'blocks'],
}

// A card call's drawing, or null where its input is refused. `e` is the render event it draws in.
async function cardFor($: EngineInterface, e: Parameters<typeof drawCard>[1], id: string, input: unknown) {
  const checked = check(input)
  if (!checked.ok) return null
  const [live, now, opened, ticks, orders, chosen] = await Promise.all([
    read($, active),
    read($, picks),
    read($, open),
    read($, ticked),
    read($, ranked),
    read($, parked),
  ])
  const order = orderOf(checked.card)
  const card = drawCard($, e, checked.card, {
    isLive: live === id,
    picked: now?.card === id ? now.lines : {},
    // The done line keeps the card's id as its key (as stored before); other folds add theirs.
    isOpen: key => opened.includes(key === 'done' ? id : `${id}#${key}`),
    press: (n, line) => press($, id, order, n, line),
    toggle: async key => {
      const k = key === 'done' ? id : `${id}#${key}`
      await update($, open, list => (list.includes(k) ? list.filter(x => x !== k) : [...list, k].slice(-100)))
    },
    ticked: ticks[id] ?? [],
    tick: async i => {
      await update($, ticked, all => {
        const mine = all[id] ?? []
        const flipped = mine.includes(i) ? mine.filter(x => x !== i) : [...mine, i]
        // Keep the last 50 cards' ticks.
        const kept = Object.entries({ ...all, [id]: flipped }).slice(-50)

        return Object.fromEntries(kept)
      })
    },
    order: n => orders[`${id}#${n}`],
    move: (n, size, from, by) => moveRank($, id, n, size, from, from + by),
    choices: n => chosen[`${id}#${n}`],
    choose: async (n, size, i, choice) => {
      // Only the live card's park changes; pressing the chosen one again clears it.
      if ((await read($, active)) !== id) return
      await update($, parked, all => {
        const key = `${id}#${n}`
        const list = [...(all[key] ?? Array.from({ length: size }, () => ''))]
        list[i] = list[i] === choice ? '' : choice
        const kept = Object.entries({ ...all, [key]: list }).slice(-50)

        return Object.fromEntries(kept)
      })
    },
  })

  return card
}

export const register: Register = on => {
  // The likely reply from this turn's card, shown dim in the empty box once the turn ends.
  let suggestion: string | undefined
  // What came right before each card call: a card straight after another tool is refused (below).
  const order = trackOrder(CARD_TOOL)

  // Watch the rows the main conversation keeps, to know what came before each card call. Seen before
  // the row is stored; nothing here changes it.
  on('session.append', ($, e, next) => {
    try {
      order.see({ door: e.door, agentId: e.agentId, content: e.message.content })
    } catch {
      // A row the tracker can't read never holds up the conversation.
    }

    return next(e)
  })

  // Sending locks every card: only a card from the next turn answers presses.
  on('prompt.submit', async ($, e, next) => {
    suggestion = undefined
    try {
      await update($, active, () => null)
      await update($, picks, () => null)
    } catch {
      // A failed write never holds up the prompt.
    }

    return next(e)
  })

  // A pick line the person edits or deletes is theirs from then on: its tile stops showing as picked.
  on('prompt.change', async ($, e, next) => {
    const done = await next(e)
    if (e.origin.kind === 'plugin' && e.origin.name === 'session-card') return done
    const now = await read($, picks)
    if (now && Object.keys(now.lines).length > 0) {
      const kept = stillThere(e.text, now.lines)
      if (Object.keys(kept).length !== Object.keys(now.lines).length) {
        await update($, picks, () => ({ card: now.card, lines: kept }))
      }
    }

    return done
  })

  // The app's own guess at the next prompt gives way to the card's.
  on('prompt.suggest', ($, e, next) =>
    e.origin.kind === 'suggestion' && suggestion ? next({ ...e, text: suggestion }) : next(e),
  )

  // Where the app makes no guess of its own, propose it once the turn has ended.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId && e.reason === 'answer' && suggestion) {
      const text = suggestion
      $.clock.after(300, () => void $.prompt.suggest({ text }))
    }

    return done
  })

  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'card',
      title: 'Session card',
      description: DESCRIPTION,
      inputSchema: INPUT_SCHEMA,
      isDeferred: false,
      isReadOnly: true,
    })
    // Ask every loop for its tool list again, so the box tool goes now, not at the next thread.
    $.ui.invalidate('tool.offer')

    return next(e)
  })

  // The card takes the place of its tool's row. A refused card keeps the row, so its error shows;
  // ctrl+o (an expanded view) shows the row above the card.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.props.tool !== CARD_TOOL || e.props.isErrored || e.props.isInterrupted) return next(e)
    const card = await cardFor($, e, e.props.tool_use_id, e.props.input)
    if (!card) return next(e)
    if (!e.props.isExpanded) return card
    const { Box } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" gap={1}>
        {await next(e)}
        {card}
      </Box>
    )
  })

  // A card called right after other tools lands in the app's folded group of calls ("Ran 3
  // commands, used session-card"), where it stays hidden until the group is opened. Draw it under
  // the group's line instead. An open group draws each call as a ToolUse row, the card included.
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (e.props.isExpanded) return next(e)
    const calls = e.props.calls.filter(c => c.tool === CARD_TOOL && c.tool_use_id && !c.isErrored && !c.isInterrupted)
    if (calls.length === 0) return next(e)
    const cards = await Promise.all(calls.map(c => cardFor($, e, c.tool_use_id as string, c.input)))
    const drawn = cards.filter(c => c !== null)
    if (drawn.length === 0) return next(e)
    const { Box } = $.ui.resolve(e)

    return (
      <Box flexDirection="column" gap={1}>
        {await next(e)}
        {drawn.map((c, i) => (
          <Box key={`group-card-${i}`} flexDirection="column">
            {c}
          </Box>
        ))}
      </Box>
    )
  })

  // A drag or arrow press on the desktop's rank list (rank-list.tsx): the card is the drawing's requestId.
  // Matched by the Client's key, not its module: the engine names the module by its path in the plugin
  // (hooks/rank-list.tsx), so a matcher on "./rank-list.tsx" never fired and no move was stored.
  on('ui.message', async ($, e, next) => {
    if (!String(e.element).startsWith('rank-')) return next(e)
    const d = e.data as { n?: unknown; size?: unknown; from?: unknown; to?: unknown } | null
    const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
    if (!d || !isNum(d.n) || !isNum(d.size) || !isNum(d.from) || !isNum(d.to)) return next(e)
    await moveRank($, e.requestId, d.n, d.size, d.from, d.to)

    return next(e)
  })

  on('tool.offer', { tool: BOX_TOOL },() => ({ isOffered: false, breakPromptCache: true }))

  on('tool.run', { tool: CARD_TOOL }, async ($, e) => {
    const { tool, tool_use_id, ...spec } = e as unknown as Record<string, unknown>
    const checked = check(spec)

    if (!checked.ok) {
      return { deny: `The card was not shown. Fix this and call the tool again:\n- ${checked.problems.join('\n- ')}` }
    }

    // Straight after another tool, the app folds the card into that run of calls. Unknown (no row
    // seen for this call) goes through: only a call known to follow a tool is refused, and only the
    // first such call of a turn, so a turn never ends without its card.
    if (typeof tool_use_id === 'string' && order.refuse(tool_use_id)) {
      return {
        deny: 'The card was not shown: it came straight after another tool call, so the app would fold it into that group. Write your reply text first, then call the card again.',
      }
    }

    suggestion = typeof spec.next === 'string' && spec.next.trim() !== '' ? spec.next.trim() : undefined
    // This card is now the one that answers presses; any earlier card locks.
    try {
      await update($, active, () => (typeof tool_use_id === 'string' ? tool_use_id : null))
      await update($, picks, () => null)
    } catch {
      // The card still shows; its tiles just don't answer.
    }
    const state = stateOf(checked.card)
    const lines = [`Card shown: ${WORD[state]} · ${loadOf(checked.card)}.`, ...checked.warnings]

    // A registered tool answers as an MCP tool does: its result is text.
    return { result: lines.join('\n') }
  })
}
