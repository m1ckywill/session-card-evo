// The session card: its spec, the checks a card must pass, and the values the
// card works out for itself (the state word and the load line).

export type State = 'you' | 'stop' | 'next' | 'done' | 'idle'

export type Item = string | { text: string; lead?: string; cost?: string; effort?: 1 | 2 | 3 }

export type Block =
  | { type: 'lanes'; lanes: { state: State; items: Item[] }[] }
  | { type: 'checks'; title?: string; rows: { state: State; name: string; scope?: string; evidence?: string }[] }
  | { type: 'git'; branch: string; ahead?: number; behind?: number; dirty?: number; merged?: boolean; asOf?: string }
  | { type: 'cmd'; cmd: string }
  | { type: 'note'; state: State; text: string }
  | { type: 'decide'; title: string; options: { label: string; why?: string; rec?: boolean }[] }
  | { type: 'ask'; questions: { text: string; rec?: 'yes' | 'no' | 'later' }[] }
  | { type: 'approve'; title: string; text?: string }
  // Whether the user can walk away: idle = safe to stop, next = background work runs on, stop = don't go yet.
  | { type: 'exit'; state: ExitState; text: string; sub?: string }
  // The card's one action, with a checklist the user ticks for themselves (ticks are never sent).
  // `label` replaces the "Your one next step" tag; `report` asks for what worked, what broke and what wasn't tried.
  | { type: 'step'; title: string; checks?: string[]; cost?: string; effort?: 1 | 2 | 3; label?: string; report?: boolean }
  // Where you left off, on the first card after a break. Its Now row names the card's step or
  // question when there is one (see nowOf), else `now`.
  | { type: 'back'; doing: string; last: string; now?: string; ago?: string }
  // The original's other blocks, drawn as its renderer drew them.
  | { type: 'track'; stages: { label: string; state: State }[] }
  | { type: 'tiles'; tiles: { state: State; label: string; value: string | number }[] }
  | { type: 'rows'; rows: { state: State; text: string; tag?: string; cost?: string; effort?: 1 | 2 | 3 }[] }
  | { type: 'win'; text: string; meta?: string }
  | { type: 'skip'; text: string }
  | { type: 'later'; title?: string; text?: string; items?: Item[] }
  | { type: 'fold'; summary: string; items: Item[] }
  | { type: 'chips'; chips: { state: State; text: string }[] }
  | { type: 'meta'; text: string }
  | { type: 'reply'; title: string; placeholder?: string }
  | { type: 'rank'; title?: string; items: Item[] }
  | { type: 'park'; items: Item[] }
  | { type: 'pr'; number: number | string; title: string; status?: string; state?: State; meta?: { state: State; text: string }[] }
  | { type: 'env'; envs: { name: string; state: State; where?: string; version?: string; status?: string }[] }
  | { type: 'diff'; files: { path: string; add?: number; del?: number }[]; meta?: string }
  | { type: 'proof'; rows: { grade: Grade; text: string; how?: string }[] }
  | { type: 'risk'; title?: string; items: Item[]; irreversible?: boolean; rollback?: string; state?: State }

// How a claim was checked, from strongest to none: the original's proof grades.
export type Grade = 'observed' | 'tested' | 'inferred' | 'unchecked' | 'failed'
export const GRADES: Record<Grade, State> = { observed: 'done', tested: 'done', inferred: 'you', unchecked: 'idle', failed: 'stop' }

export const MAX_STEP_CHECKS = 6

export type ExitState = 'idle' | 'next' | 'stop'
export const EXIT_STATES: readonly ExitState[] = ['idle', 'next', 'stop']

export type Card = {
  title: string
  about: string
  project?: string
  // A short tag after the state word, e.g. "step 3 of 5" or "wrap up".
  tag?: string
  summary?: string
  blocks: Block[]
}

export const STATES: readonly State[] = ['you', 'stop', 'next', 'done', 'idle']
export const BLOCK_TYPES = [
  'lanes', 'checks', 'git', 'cmd', 'note', 'decide', 'ask', 'approve', 'exit', 'step', 'back',
  'track', 'tiles', 'rows', 'win', 'skip', 'later', 'fold', 'chips', 'meta', 'reply', 'rank', 'park',
  'pr', 'env', 'diff', 'proof', 'risk',
] as const

export const MAX_QUESTIONS = 2
export const MAX_OPTIONS = 3

export const WORD: Record<State, string> = {
  you: 'Your turn',
  stop: 'Blocked',
  next: "Claude's on it",
  done: 'All done',
  idle: 'Paused',
}

export type Checked = { ok: true; card: Card; warnings: string[] } | { ok: false; problems: string[] }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isState = (v: unknown): v is State => typeof v === 'string' && (STATES as readonly string[]).includes(v)

// How many questions a block asks: each `ask` question counts, a decide or approve counts once.
// reply, rank and park are questions too, answered in words.
const ONE_QUESTION = ['decide', 'approve', 'reply', 'rank', 'park']
export const questionsIn = (b: Block): number =>
  b.type === 'ask' ? b.questions.length : ONE_QUESTION.includes(b.type) ? 1 : 0

// What each block must hold, beyond its type; a missing field refuses the card.
const NEEDS: Record<string, [string, string][]> = {
  track: [['stages', 'list']],
  tiles: [['tiles', 'list']],
  rows: [['rows', 'list']],
  win: [['text', 'text']],
  skip: [['text', 'text']],
  fold: [['summary', 'text'], ['items', 'list']],
  chips: [['chips', 'list']],
  meta: [['text', 'text']],
  reply: [['title', 'text']],
  rank: [['items', 'list']],
  park: [['items', 'list']],
  pr: [['number', 'any'], ['title', 'text']],
  env: [['envs', 'list']],
  diff: [['files', 'list']],
  proof: [['rows', 'list']],
  risk: [['items', 'list']],
}

export function check(input: unknown): Checked {
  const problems: string[] = []
  const warnings: string[] = []
  const spec = (input ?? {}) as Record<string, unknown>

  if (!isText(spec.title)) problems.push('`title` is required: the session name, the same on every card.')
  if (!isText(spec.about)) problems.push('`about` is required: 1-2 sentences on the goal and where it stands.')
  if (!Array.isArray(spec.blocks)) problems.push('`blocks` must be a list.')
  if (problems.length > 0) return { ok: false, problems }

  const blocks: Block[] = []
  for (const raw of spec.blocks as unknown[]) {
    const b = (raw ?? {}) as Record<string, unknown>
    const type = b.type
    if (typeof type !== 'string' || !(BLOCK_TYPES as readonly string[]).includes(type)) {
      warnings.push(`Block type \`${String(type)}\` isn't supported yet and was left out.`)
      continue
    }
    if (type === 'lanes') {
      const lanes = Array.isArray(b.lanes) ? b.lanes : []
      if (lanes.some(l => !isState((l as { state?: unknown }).state))) {
        problems.push('Every lane needs a `state`: you, stop, next, done or idle.')
      }
    }
    if (type === 'decide') {
      const options = Array.isArray(b.options) ? b.options : []
      if (options.length < 2) problems.push('A `decide` needs at least 2 options.')
      if (options.length > MAX_OPTIONS) {
        problems.push(`A \`decide\` has ${options.length} options; keep it to ${MAX_OPTIONS} or fewer.`)
      }
      if (options.filter(o => (o as { rec?: unknown }).rec === true).length > 1) {
        problems.push('Mark at most one option as `rec`.')
      }
    }
    if (type === 'note' && !isState(b.state)) {
      problems.push('A `note` needs a `state`.')
    }
    if (type === 'exit') {
      if (typeof b.state !== 'string' || !(EXIT_STATES as readonly string[]).includes(b.state)) {
        problems.push('An `exit` needs a `state`: idle (safe to stop), next (background work runs on) or stop (don\'t go yet).')
      }
      if (!isText(b.text)) problems.push('An `exit` needs `text`.')
    }
    if (type === 'step') {
      if (!isText(b.title)) problems.push('A `step` needs a `title`: the one thing to do.')
      const checks = Array.isArray(b.checks) ? b.checks : []
      if (checks.length > MAX_STEP_CHECKS) {
        problems.push(`A \`step\` has ${checks.length} checks; keep it to ${MAX_STEP_CHECKS} or fewer.`)
      }
    }
    if (type === 'back' && (!isText(b.doing) || !isText(b.last))) {
      problems.push('A `back` needs `doing` (what the session was doing) and `last` (the last thing that happened).')
    }
    for (const [field, kind] of NEEDS[type] ?? []) {
      const v = b[field]
      const isOk = kind === 'list' ? Array.isArray(v) && v.length > 0 : kind === 'text' ? isText(v) : v !== undefined && v !== ''
      if (!isOk) problems.push(`A \`${type}\` needs \`${field}\`${kind === 'list' ? ' (a non-empty list)' : ''}.`)
    }
    if (type === 'later' && !isText(b.text) && !(Array.isArray(b.items) && b.items.length > 0)) {
      problems.push('A `later` needs `text` or `items`.')
    }
    if (type === 'track' && Array.isArray(b.stages) && (b.stages.length < 2 || b.stages.length > 6)) {
      problems.push('A `track` has 2-6 stages.')
    }
    if (type === 'rank' && Array.isArray(b.items) && b.items.length < 2) problems.push('A `rank` needs 2 or more items.')
    if (type === 'proof' && Array.isArray(b.rows)) {
      const bad = b.rows.filter(r => !((r as { grade?: unknown }).grade as string in GRADES))
      if (bad.length > 0) problems.push(`Every \`proof\` row needs a \`grade\`: ${Object.keys(GRADES).join(', ')}.`)
    }
    for (const [field, list] of [['rows', b.rows], ['tiles', b.tiles], ['stages', b.stages], ['chips', b.chips], ['envs', b.envs]] as const) {
      if (type === 'proof' || type === 'checks' || !Array.isArray(list)) continue
      if (list.some(r => !isState((r as { state?: unknown }).state))) problems.push(`Every \`${type}\` entry in \`${field}\` needs a \`state\`.`)
    }
    blocks.push(raw as Block)
  }

  const questions = blocks.reduce((n, b) => n + questionsIn(b), 0)
  const exits = blocks.filter((b): b is Extract<Block, { type: 'exit' }> => b.type === 'exit')
  if (exits.length > 1) problems.push('One `exit` per card.')
  const steps = blocks.filter(b => b.type === 'step').length
  if (steps > 1) problems.push('One `step` per card: it is the one thing to do.')
  if (steps > 0 && questions > 0) {
    problems.push('A card has one action: a `step` or a question, not both. Keep the one that unblocks the next step.')
  }
  // A step beside "safe to stop" is fine (the original pairs them: nothing is half-done, the step
  // waits for the user). A question beside it isn't: the original's own review flagged that.
  if (questions > 0 && exits.some(x => x.state === 'idle')) {
    problems.push('A card with a question open is not safe to stop: drop the idle `exit`, or use `stop`.')
  }
  if (questions > MAX_QUESTIONS) {
    problems.push(
      `This card asks ${questions} questions. Ask only the one that unblocks the next step and hold the rest for later cards.`,
    )
  } else if (questions === 2 && blocks.some(b => b.type !== 'ask' && questionsIn(b) > 0)) {
    problems.push('Two questions are allowed only when both are quick yes/no `ask` questions. Ask the one that unblocks the next step.')
  }

  if (blocks.filter(b => b.type === 'back').length > 1) problems.push('One `back` per card.')
  // rows is the lanes as one tagged list: both on a card would say Claude's next step twice.
  if (blocks.some(b => b.type === 'lanes') && blocks.some(b => b.type === 'rows')) {
    problems.push('Use `lanes` or `rows` on a card, not both: `rows` is the lanes as one tagged list.')
  }

  // In one list, every item has a time (and an effort) or none does: a mix can't be compared, and the
  // bare items look free.
  const lists: { name: string; items: unknown[] }[] = blocks.flatMap(b => {
    const raw = b as unknown as Record<string, unknown>
    if (b.type === 'lanes') return b.lanes.map(l => ({ name: `the ${l.state} lane`, items: l.items as unknown[] }))
    // In rows a time is the user's, so only their rows are held to it; others carry none.
    if (b.type === 'rows') return [{ name: 'your `rows`', items: b.rows.filter(r => r.state === 'you') as unknown[] }]
    return Array.isArray(raw.items) ? [{ name: `\`${b.type}\``, items: raw.items as unknown[] }] : []
  })
  for (const { name, items } of lists) {
    for (const field of ['cost', 'effort'] as const) {
      const has = items.filter(i => typeof i === 'object' && i !== null && (i as Record<string, unknown>)[field] !== undefined).length
      if (has > 0 && has < items.length) {
        problems.push(`In ${name}, give every item a \`${field}\` or none: ${has} of ${items.length} have one.`)
      }
    }
  }

  if (problems.length > 0) return { ok: false, problems }

  return {
    ok: true,
    card: {
      title: (spec.title as string).trim(),
      about: (spec.about as string).trim(),
      project: isText(spec.project) ? spec.project : undefined,
      tag: isText(spec.tag) ? spec.tag : undefined,
      summary: isText(spec.summary) ? spec.summary : undefined,
      blocks,
    },
    warnings,
  }
}

// Lane items and `rows` entries in a state: both are lists of open threads.
const itemsOf = (card: Card, state: State): Item[] =>
  card.blocks.flatMap(b =>
    b.type === 'lanes'
      ? b.lanes.filter(l => l.state === state).flatMap(l => l.items)
      : b.type === 'rows'
        ? b.rows.filter(r => r.state === state).map(r => ({ text: r.text, cost: r.cost, effort: r.effort }))
        : [],
  )

// A heads-up (a stop note) is a warning, not a blocker: it never makes the card Blocked,
// but it does keep it from going green, so it counts as idle. Blockers go in a stop lane.
const noteState = (s: State): State => (s === 'stop' ? 'idle' : s)

const hasState = (card: Card, state: State): boolean =>
  itemsOf(card, state).length > 0 ||
  card.blocks.some(
    b =>
      (b.type === 'note' && noteState(b.state) === state) ||
      (b.type === 'checks' && b.rows.some(r => r.state === state)),
  )

// What a `back`'s Now row says: the step's title, else the question, else its own `now`.
export function nowOf(card: Card, back: Extract<Block, { type: 'back' }>): string | undefined {
  const step = stepOf(card)
  if (step) return step.title
  for (const b of card.blocks) {
    if (b.type === 'decide' || b.type === 'approve' || b.type === 'reply') return `Answer: ${b.title}`
    if (b.type === 'rank') return `Answer: ${b.title ?? 'What first?'}`
    if (b.type === 'park') return 'Pick now, park or drop for what is still open'
    if (b.type === 'ask') return `Answer: ${b.questions.map(q => q.text).join(' · ')}`
  }

  return back.now
}

export const stepOf =(card: Card) => card.blocks.find((b): b is Extract<Block, { type: 'step' }> => b.type === 'step')

// What the card draws as yours: the step, else nothing beside a question, else the `you` lane.
const yoursOf = (card: Card): Item[] => {
  const step = stepOf(card)
  if (step) return [{ text: step.title, cost: step.cost }]
  if (card.blocks.some(b => questionsIn(b) > 0)) return []
  // A `back`'s `now` is something for the user to do.
  const now = card.blocks.flatMap(b => (b.type === 'back' && b.now ? [b.now] : []))

  return [...now, ...itemsOf(card, 'you')]
}

// The banner state: anything waiting on you makes it yours; green only with nothing open.
export function stateOf(card: Card): State {
  const questions = card.blocks.reduce((n, b) => n + questionsIn(b), 0)
  if (questions > 0 || yoursOf(card).length > 0) return 'you'
  if (hasState(card, 'stop')) return 'stop'
  if (hasState(card, 'next')) return 'next'
  if (hasState(card, 'idle')) return 'idle'
  if (hasState(card, 'done')) return 'done'
  return 'idle'
}

const minutes = (cost: string | undefined): number | undefined => {
  const m = cost?.match(/(\d+)\s*(\+)?\s*min/)
  return m ? Number(m[1]) : undefined
}

// The right-hand load: "2 things · about 7 min", "20+ min" when an item has no cost, or "Nothing needs you".
export function loadOf(card: Card): string {
  const questions = card.blocks.reduce((n, b) => n + questionsIn(b), 0)
  // Only what is drawn as yours is counted: the step, or the question, or the `you` lane.
  const yours = yoursOf(card)
  const count = yours.length + questions
  if (count === 0) return 'Nothing needs you'
  const costs = yours.map(i => (typeof i === 'string' ? undefined : minutes(i.cost)))
  const known = costs.filter((c): c is number => c !== undefined)
  const things = `${count} ${count === 1 ? 'thing' : 'things'}`
  if (known.length === 0) return things
  const total = known.reduce((a, b) => a + b, 0)
  const isPartial = known.length < costs.length

  return `${things} · about ${total}${isPartial ? '+' : ''} min`
}
