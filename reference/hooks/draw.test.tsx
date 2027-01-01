import type { ToolGroupCall } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const CARD = {
  title: 'Voice messages on the notes page',
  about: 'Hold-to-talk on the notes page. Built and tested; waiting on a phone check.',
  project: 'demo-app',
  blocks: [
    {
      type: 'lanes',
      lanes: [
        { state: 'you', items: [{ lead: 'Try it on the phone.', text: 'Slide left to cancel.', cost: '2 min', effort: 1 }] },
        { state: 'done', items: ['Mic on the notes page', 'Transcription wired up', '14 unit tests pass'] },
        { state: 'next', items: ['Publish the APK once you say go'] },
      ],
    },
    { type: 'decide', title: 'Mic label?', options: [{ label: 'Hold to talk', rec: true }, { label: 'Tap to talk' }] },
    { type: 'note', state: 'stop', text: '**Heads up:** no ElevenLabs key, so replies stay text-only.' },
    { type: 'lanes', lanes: [{ state: 'idle', items: ['Later'] }] },
    { type: 'exit', state: 'stop', text: "**Don't walk away yet.** The phone check decides the release.", sub: 'It takes 2 min.' },
  ],
}

const row = (input: unknown, extra: Record<string, unknown> = {}) => ({
  plugin: 'session-card',
  component: 'ToolUse',
  requestId: 'toolu_1',
  props: {
    tool_use_id: 'toolu_1',
    tool: 'mcp__session-card__card',
    input,
    isRunning: false,
    isErrored: false,
    isInterrupted: false,
    ...extra,
  },
}) as const

test('the card draws its header, lanes, question and note on every surface', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.register', () => ({ value: { tool: 'mcp__session-card__card' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...row(CARD), surface })
    expect((await ui.find({ type: 'Text', text: /^Your turn$/ }))?.text).toBe('Your turn')
    expect(await ui.find({ type: 'Text', text: /Voice messages on the notes page/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /3 done/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Then Claude/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Don't walk away yet/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Hold to talk/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Reply instead/ })).toBeFalsy()
    await ui.unmount()
  }
})

test('a step draws its title, its checklist and what is left', async ($, on) => {
  const card = {
    title: 'Voice',
    about: 'Waiting on a phone check.',
    blocks: [{ type: 'step', title: 'Try it on the phone', cost: '2 min', effort: 1, checks: ['Open the page', 'Hold the mic'] }],
  }
  const ui = await $.ui.mount({ ...row(card), surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Try it on the phone/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Hold the mic/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /2 of 2 left/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Your one next step/ })).toBeTruthy()
  await ui.unmount()
})

test('every other block of the original draws on every surface', async ($, on) => {
  const card = {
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
    ],
  }
  for (const surface of ['terminal', 'desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...row(card), surface })
    for (const text of [/step 3 of 5/, /since your last look/, /Booking form/, /Approve the pricing page/, /passed/, /Safe to ignore/,
      /Ideas for later/, /4 files touched/, /Ship gate/, /142 passed/, /#42/, /staging/, /src\/chat.ts/, /Tested/, /Irreversible/]) {
      expect(await ui.find({ type: 'Text', text })).toBeTruthy()
    }
    await ui.unmount()
  }
})

test('beside a question, your rows are left out and the rest sort yours-first', async ($, on) => {
  const card = {
    title: 'Kit',
    about: 'Rows and a rank.',
    blocks: [
      { type: 'rows', rows: [{ state: 'next', text: 'Run the juicer' }, { state: 'you', text: 'Pick a bowl' }, { state: 'stop', text: 'Knife is blunt' }] },
      { type: 'rank', items: ['Apple', 'Banana'] },
    ],
  }
  const ui = await $.ui.mount({ ...row(card), surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Pick a bowl/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /Knife is blunt/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /What first\?/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Send this order/ })).toBeTruthy()
  await ui.unmount()
})

test('rank draws its rows on the terminal and a drag list on the desktop', async ($, on) => {
  const card = { title: 'Kit', about: 'Rank.', blocks: [{ type: 'rank', items: ['Apple', 'Banana'] }] }
  const term = await $.ui.mount({ ...row(card), surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /Apple/ })).toBeTruthy()
  expect(await term.find({ type: 'Text', text: /Send this order/ })).toBeTruthy()
  await term.unmount()
  const desk = await $.ui.mount({ ...row(card), surface: 'desktop' })
  expect(await desk.find({ type: 'Client' })).toBeTruthy()
  expect(await desk.find({ type: 'Text', text: /Send this order/ })).toBeTruthy()
  await desk.unmount()
})

test('park draws Now, Park and Drop on each row and a send tile', async ($, on) => {
  const card = { title: 'Kit', about: 'Park.', blocks: [{ type: 'park', items: ['Shed', 'Goldfish'] }] }
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...row(card), surface })
    for (const text of [/Still open/, /Shed/, /Goldfish/, /Drop/, /Send these/, /stays parked/]) {
      expect(await ui.find({ type: 'Text', text })).toBeTruthy()
    }
    await ui.unmount()
  }
})

test('back draws where you left off, first under the header', async ($, on) => {
  const card = {
    title: 'Voice',
    about: 'Back after a break.',
    blocks: [{ type: 'back', ago: '42 min ago', doing: 'Voice messages', last: 'Tests pass', now: 'Try the mic' }],
  }
  const ui = await $.ui.mount({ ...row(card), surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Where you left off/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /42 min ago/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Try the mic/ })).toBeTruthy()
  await ui.unmount()
})

test('a refused card keeps the tool row', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine row</Text>
  })
  const ui = await $.ui.mount({ ...row({ blocks: [] }, { isErrored: true }), surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /engine row/ }))?.text).toBe('engine row')
  await ui.unmount()
})

test('another tool row is left alone', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine row</Text>
  })
  const ui = await $.ui.mount({ ...row(CARD, { tool: 'Bash' }), surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /engine row/ }))?.text).toBe('engine row')
  await ui.unmount()
})

// A card called right after other tools lands in the app's folded group of calls; it draws under
// the group's line, and a group without a card is left alone.
const group = (calls: ToolGroupCall[], isExpanded = false) => ({
  plugin: 'session-card',
  component: 'ToolGroup',
  requestId: 'group_1',
  props: { calls, isActive: false, isExpanded },
}) as const
const bash: ToolGroupCall = { tool_use_id: 'toolu_0', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false, output: { stdout: '', stderr: '' } }
const cardCall: ToolGroupCall = { tool_use_id: 'toolu_1', tool: 'mcp__session-card__card', input: CARD, isRunning: false, isErrored: false, isInterrupted: false, output: 'Card shown' }

test('a card in a folded tool group draws under the group line', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.register', () => ({ value: { tool: 'mcp__session-card__card' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const withCard = await $.ui.mount({ ...group([bash, cardCall]), surface })
    expect(await withCard.find({ type: 'Text', text: /Voice messages on the notes page/ })).toBeTruthy()
    await withCard.unmount()
    const without = await $.ui.mount({ ...group([bash]), surface })
    expect(await without.find({ type: 'Text', text: /Voice messages on the notes page/ })).toBeFalsy()
    await without.unmount()
  }
})
