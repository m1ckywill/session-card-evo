import { expect, test } from 'claude-code/testing'

// Every block and every click path on each surface, not just the desktop: a press on a tile, park's
// Now/Park/Drop, rank's arrows (the desktop drags instead), a step's checkbox, and the send tiles.
// What these can't tell: how a surface lays it out, or whether a real click reaches the button.

// The test body's two arguments ($ and on), taken from test()'s own type.
type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type Engine = Parameters<Body>[0]
type On = Parameters<Body>[1]
type Surface = 'terminal' | 'desktop' | 'vscode' | 'mobile'

const SURFACES: Surface[] = ['terminal', 'desktop', 'vscode', 'mobile']
const CARD_TOOL = 'mcp__session-card__card'

// Each surface's card gets its own id, so what one stored (ticks, order, picks) never leaks into the next.
const mount = ($: Engine, input: unknown, surface: Surface) =>
  $.ui.mount({
    plugin: 'session-card',
    component: 'ToolUse',
    requestId: `toolu_${surface}`,
    surface,
    props: { tool_use_id: `toolu_${surface}`, tool: CARD_TOOL, input, isRunning: false, isErrored: false, isInterrupted: false },
  })

// Stands in for the engine: an empty message box, and what is sent collected. Set once, before the
// test's first call on $.
const engine = (on: On) => {
  const sent: string[] = []
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }) as never)
  on('prompt.fill', (_, e) => ({ isFilled: true, text: (e as { text: string }).text, cursor: 0 }) as never)
  on('prompt.submit', (_, e) => {
    sent.push((e as { text: string }).text)
    return { text: (e as { text: string }).text } as never
  })
  return sent
}

// Shows the card as the model would, so it becomes the live one; clears what was sent before.
const show = async ($: Engine, sent: string[], card: Record<string, unknown>, surface: Surface) => {
  sent.length = 0
  await ($.tool as unknown as { run: (x: unknown) => Promise<unknown> }).run({ tool: CARD_TOOL, tool_use_id: `toolu_${surface}`, ...card })
}

// A press, then a fresh drawing, as a redraw after the stored change would give.
const pressThenRedraw = async ($: Engine, card: unknown, surface: Surface, key: string) => {
  const ui = await mount($, card, surface)
  await ui.press({ key })
  await ui.unmount()
}

const EVERY_BLOCK = {
  title: 'Kit',
  about: 'Every block.',
  tag: 'step 3 of 5',
  blocks: [
    { type: 'win', text: '**+3 done** since your last look', meta: '5 of 7 overall' },
    { type: 'track', stages: [{ label: 'Plan', state: 'done' }, { label: 'Booking form', state: 'next' }, { label: 'Ship', state: 'idle' }] },
    { type: 'rows', rows: [{ state: 'you', text: 'Approve the pricing page', cost: '5 min' }, { state: 'stop', text: 'Stripe keys' }] },
    { type: 'tiles', tiles: [{ state: 'done', label: 'passed', value: 142 }] },
    { type: 'skip', text: 'the deprecation warning' },
    { type: 'later', items: ['Index on pet_id'] },
    { type: 'fold', summary: '4 files touched', items: ['a.ts'] },
    { type: 'chips', chips: [{ state: 'idle', text: 'v2' }] },
    { type: 'meta', text: 'Fetched just now' },
    { type: 'checks', title: 'Ship gate', rows: [{ state: 'done', name: 'Unit tests', scope: 'app', evidence: '142 passed' }] },
    { type: 'pr', number: 42, title: 'Chat mode', status: 'Open', meta: [{ state: 'done', text: 'CI green' }] },
    { type: 'env', envs: [{ name: 'staging', state: 'done', version: 'v1.2', status: 'live' }] },
    { type: 'diff', files: [{ path: 'src/chat.ts', add: 40, del: 3 }] },
    { type: 'proof', rows: [{ grade: 'tested', text: 'Booking works', how: 'e2e' }] },
    { type: 'risk', items: ['Drops the old table'], irreversible: true, rollback: 'npm run migrate:down' },
    { type: 'git', branch: 'main', ahead: 1, dirty: 2 },
    { type: 'cmd', cmd: 'npm test' },
    { type: 'exit', state: 'idle', text: 'Safe to stop here.' },
  ],
}

test('every block draws on every surface, VS Code included', async $ => {
  for (const surface of SURFACES) {
    const ui = await mount($, EVERY_BLOCK, surface)
    for (const text of [/step 3 of 5/, /since your last look/, /Booking form/, /Approve the pricing page/, /passed/, /Safe to ignore/,
      /Ideas for later/, /4 files touched/, /Ship gate/, /142 passed/, /#42/, /staging/, /src\/chat.ts/, /Tested/, /Irreversible/,
      /main/, /Safe to stop here/]) {
      expect([surface, String(text), !!(await ui.find({ type: 'Text', text }))]).toEqual([surface, String(text), true])
    }
    // The command is a Code element, not Text.
    expect([surface, !!(await ui.find({ type: 'Code' }))]).toEqual([surface, true])
    await ui.unmount()
  }
})

test('a tile click sends the answer on every surface', async ($, on) => {
  const sent = engine(on)
  const card = { title: 'Kit', about: 'Tile.', blocks: [{ type: 'decide', title: 'Fruit?', options: [{ label: 'Apple' }, { label: 'Pear' }] }] }
  for (const surface of SURFACES) {
    await show($, sent, card, surface)
    await pressThenRedraw($, card, surface, 'q1-1-b')
    expect([surface, [...sent]]).toEqual([surface, ['1b. Pear']])
  }
})

test('approve sends, and a two-question card waits for both, on every surface', async ($, on) => {
  const sent = engine(on)
  const approve = { title: 'Kit', about: 'Approve.', blocks: [{ type: 'approve', title: 'The plan' }] }
  const ask = { title: 'Kit', about: 'Ask.', blocks: [{ type: 'ask', questions: [{ text: 'Ship?' }, { text: 'Tag it?' }] }] }
  for (const surface of SURFACES) {
    await show($, sent, approve, surface)
    await pressThenRedraw($, approve, surface, 'q1-0-b')
    expect([surface, [...sent]]).toEqual([surface, ['1 Approve']])

    // The first of two answers only fills the box.
    await show($, sent, ask, surface)
    await pressThenRedraw($, ask, surface, 'q1-0-b')
    expect([surface, sent.length]).toEqual([surface, 0])
  }
})

test('park: Now, Park and Drop, then one send, on every surface', async ($, on) => {
  const sent = engine(on)
  const card = { title: 'Kit', about: 'Park.', blocks: [{ type: 'park', items: ['Shed', 'Goldfish', 'Spices'] }] }
  for (const surface of SURFACES) {
    await show($, sent, card, surface)
    await pressThenRedraw($, card, surface, 'park-0-1-now')
    await pressThenRedraw($, card, surface, 'park-0-2-drop')
    await pressThenRedraw($, card, surface, 'q1-0-b')
    expect([surface, [...sent]]).toEqual([surface, ['1 Now: Goldfish. Park: Shed. Drop: Spices.']])
  }
})

test('rank: arrows move rows where there is no drag list, and the order sends, on every surface', async ($, on) => {
  const sent = engine(on)
  const card = { title: 'Kit', about: 'Rank.', blocks: [{ type: 'rank', items: ['Apple', 'Banana', 'Cherry'] }] }
  for (const surface of SURFACES) {
    await show($, sent, card, surface)
    const ui = await mount($, card, surface)
    const hasDrag = !!(await ui.find({ type: 'Client' }))
    await ui.unmount()
    // Only the desktop draws the drag list; everywhere else has the arrows.
    expect([surface, hasDrag]).toEqual([surface, surface === 'desktop'])
    if (!hasDrag) await pressThenRedraw($, card, surface, 'rank-0-2--1')
    await pressThenRedraw($, card, surface, 'q1-0-b')
    const want = hasDrag ? '1 Order: Apple, Banana, Cherry' : '1 Order: Apple, Cherry, Banana'
    expect([surface, [...sent]]).toEqual([surface, [want]])
  }
})

test('a step ticks its checks on every surface, and sends nothing', async ($, on) => {
  const sent = engine(on)
  const card = { title: 'Kit', about: 'Step.', blocks: [{ type: 'step', title: 'Try it', cost: '2 min', checks: ['Open it', 'Hold the mic'] }] }
  for (const surface of SURFACES) {
    await show($, sent, card, surface)
    await pressThenRedraw($, card, surface, 'step-0-c0')
    const ui = await mount($, card, surface)
    expect([surface, !!(await ui.find({ type: 'Text', text: /1 of 2 left/ }))]).toEqual([surface, true])
    expect([surface, [...sent]]).toEqual([surface, []])
    await ui.unmount()
  }
})
