import { expect, test } from 'claude-code/testing'

import { check, loadOf, nowOf, stateOf } from './card'
import { DESCRIPTION } from './register'

// Claude Code passes only the first 4096 characters of a tool's description to the model: past that,
// rules are cut off without notice to Claude.
test('the card tool description fits in the 4096 characters the model sees', async () => {
  expect(DESCRIPTION.length).toBeLessThanOrEqual(4096)
  for (const rule of ['WHEN:', 'HONESTY:', 'STATES', 'QUESTIONS:', 'STEP:', 'EXIT:', 'BACK:', 'LISTS:', 'WRITING:']) {
    expect(DESCRIPTION.includes(rule)).toBe(true)
  }
})
import type { Card } from './card'

const base = { title: 'Voice messages', about: 'Built and tested; waiting on a phone check.' }

const ok = (blocks: unknown[]): Card => {
  const c = check({ ...base, blocks })
  if (!c.ok) throw new Error(c.problems.join('; '))

  return c.card
}

test('a card without title or about is refused', async () => {
  const c = check({ blocks: [] })
  expect(c.ok).toBe(false)
})

test('an unknown block is dropped with a warning', async () => {
  const c = check({ ...base, blocks: [{ type: 'actions', buttons: [] }] })
  expect(c.ok).toBe(true)
  if (c.ok) {
    expect(c.card.blocks.length).toBe(0)
    expect(c.warnings.length).toBe(1)
  }
})

test('three questions are refused', async () => {
  const c = check({ ...base, blocks: [{ type: 'ask', questions: [{ text: 'a?' }, { text: 'b?' }, { text: 'c?' }] }] })
  expect(c.ok).toBe(false)
})

test('two yes/no questions are allowed, but not a decide plus a question', async () => {
  expect(check({ ...base, blocks: [{ type: 'ask', questions: [{ text: 'a?' }, { text: 'b?' }] }] }).ok).toBe(true)
  const mixed = check({
    ...base,
    blocks: [
      { type: 'decide', title: 'Label?', options: [{ label: 'Hold' }, { label: 'Tap' }] },
      { type: 'ask', questions: [{ text: 'Publish?' }] },
    ],
  })
  expect(mixed.ok).toBe(false)
})

test('a decide with four options is refused', async () => {
  const c = check({
    ...base,
    blocks: [{ type: 'decide', title: 'Pick', options: [{ label: 'a' }, { label: 'b' }, { label: 'c' }, { label: 'd' }] }],
  })
  expect(c.ok).toBe(false)
})

test('anything waiting on you makes it your turn', async () => {
  const card = ok([
    { type: 'lanes', lanes: [{ state: 'done', items: ['Mic'] }, { state: 'you', items: [{ text: 'Try it', cost: '2 min' }] }] },
  ])
  expect(stateOf(card)).toBe('you')
  expect(loadOf(card)).toBe('1 thing · about 2 min')
})

test('green never shows with anything open', async () => {
  const open = ok([{ type: 'lanes', lanes: [{ state: 'done', items: ['Mic'] }, { state: 'idle', items: ['Docs'] }] }])
  expect(stateOf(open)).toBe('idle')
  const clean = ok([{ type: 'lanes', lanes: [{ state: 'done', items: ['Mic'] }] }])
  expect(stateOf(clean)).toBe('done')
  expect(loadOf(clean)).toBe('Nothing needs you')
})

test('a heads-up note never makes the card Blocked, and never lets it go green', async () => {
  const done = { type: 'lanes', lanes: [{ state: 'done', items: ['Built'] }] }
  expect(stateOf(ok([done, { type: 'note', state: 'stop', text: 'Heads up' }]))).toBe('idle')
  // A stop lane still blocks.
  expect(stateOf(ok([{ type: 'lanes', lanes: [{ state: 'stop', items: ['CI red'] }] }]))).toBe('stop')
})

test('exit: one per card, never "safe to stop" with a question open, and no effect on the header', async () => {
  const safe = { type: 'exit', state: 'idle', text: 'Safe to stop here.' }
  const decide = { type: 'decide', title: 'Label?', options: [{ label: 'Hold' }, { label: 'Tap' }] }
  expect(check({ title: 't', about: 'a', blocks: [safe, decide] }).ok).toBe(false)
  expect(check({ title: 't', about: 'a', blocks: [safe, safe] }).ok).toBe(false)
  expect(check({ title: 't', about: 'a', blocks: [{ type: 'exit', state: 'done', text: 'x' }] }).ok).toBe(false)
  // "Don't go yet" can sit beside a question.
  expect(check({ title: 't', about: 'a', blocks: [{ ...safe, state: 'stop' }, decide] }).ok).toBe(true)
  const done = { type: 'lanes', lanes: [{ state: 'done', items: ['Built'] }] }
  expect(stateOf(ok([done, safe]))).toBe('done')
})

test('step: the one action, never beside a question, and it is what the load counts', async () => {
  const step = { type: 'step', title: 'Try it on the phone', cost: '2 min', checks: ['Open it', 'Hold the mic'] }
  const decide = { type: 'decide', title: 'Label?', options: [{ label: 'Hold' }, { label: 'Tap' }] }
  expect(check({ title: 't', about: 'a', blocks: [step, decide] }).ok).toBe(false)
  expect(check({ title: 't', about: 'a', blocks: [step, step] }).ok).toBe(false)
  expect(check({ title: 't', about: 'a', blocks: [{ type: 'step', title: 'x', checks: ['1', '2', '3', '4', '5', '6', '7'] }] }).ok).toBe(false)
  // As in the original: a step can sit above "safe to stop".
  expect(check({ title: 't', about: 'a', blocks: [step, { type: 'exit', state: 'idle', text: 'Safe' }] }).ok).toBe(true)
  // A you lane beside a step is not drawn, so not counted.
  const card = ok([{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'Other', cost: '5 min' }] }] }, step])
  expect(stateOf(card)).toBe('you')
  expect(loadOf(card)).toBe('1 thing · about 2 min')
})

test('back: needs doing and last; Now names the step or question, else its own now', async () => {
  const back = { type: 'back', ago: '42 min ago', doing: 'Voice messages', last: 'Tests pass', now: 'Try the mic' }
  expect(check({ title: 't', about: 'a', blocks: [{ type: 'back', doing: 'x' }] }).ok).toBe(false)
  const alone = ok([back])
  expect(loadOf(alone)).toBe('1 thing')
  expect(nowOf(alone, alone.blocks[0] as never)).toBe('Try the mic')
  const withStep = ok([back, { type: 'step', title: 'Try it on the phone', cost: '2 min' }])
  expect(nowOf(withStep, withStep.blocks[0] as never)).toBe('Try it on the phone')
  // Counted once: the step, not the step plus now.
  expect(loadOf(withStep)).toBe('1 thing · about 2 min')
  const withQuestion = ok([back, { type: 'decide', title: 'Label?', options: [{ label: 'Hold' }, { label: 'Tap' }] }])
  expect(nowOf(withQuestion, withQuestion.blocks[0] as never)).toBe('Answer: Label?')
})

test('the original\'s other blocks: required fields, questions, and rows that count as yours', async () => {
  const c = (blocks: unknown[]) => check({ title: 't', about: 'a', blocks })
  expect(c([{ type: 'win', text: '**+3 done** since your last look', meta: '5 of 7 overall' }]).ok).toBe(true)
  expect(c([{ type: 'win' }]).ok).toBe(false)
  expect(c([{ type: 'track', stages: [{ label: 'Plan', state: 'done' }] }]).ok).toBe(false)
  expect(c([{ type: 'track', stages: [{ label: 'Plan', state: 'done' }, { label: 'Ship' }] }]).ok).toBe(false)
  expect(c([{ type: 'proof', rows: [{ grade: 'guessed', text: 'x' }] }]).ok).toBe(false)
  expect(c([{ type: 'later' }]).ok).toBe(false)
  // reply, rank and park are the card's one question.
  const reply = { type: 'reply', title: 'What did you see?' }
  expect(c([reply, { type: 'rank', items: ['a', 'b'] }]).ok).toBe(false)
  expect(c([reply, { type: 'ask', questions: [{ text: 'Ship?' }] }]).ok).toBe(false)
  expect(loadOf(ok([reply]))).toBe('1 thing')
  // Rows tagged you are yours; a blocked row blocks.
  const rows = ok([{ type: 'rows', rows: [{ state: 'you', text: 'Approve pricing', cost: '5 min' }, { state: 'stop', text: 'Keys' }] }])
  // In rows only your rows are held to all-or-none.
  expect(c([{ type: 'rows', rows: [{ state: 'you', text: 'A', cost: '2 min' }, { state: 'you', text: 'B' }] }]).ok).toBe(false)
  expect(stateOf(rows)).toBe('you')
  expect(loadOf(rows)).toBe('1 thing · about 5 min')
  expect(stateOf(ok([{ type: 'rows', rows: [{ state: 'stop', text: 'Keys' }] }]))).toBe('stop')
  // In one list, every item has a time or none does.
  expect(c([{ type: 'park', items: ['Shed', { text: 'Spices', cost: '10 min' }] }]).ok).toBe(false)
  expect(c([{ type: 'park', items: [{ text: 'Shed', cost: '1 h' }, { text: 'Spices', cost: '10 min' }] }]).ok).toBe(true)
  expect(c([{ type: 'lanes', lanes: [{ state: 'done', items: ['Built'] }, { state: 'idle', items: [{ text: 'Paint', cost: '5 min' }] }] }]).ok).toBe(true)
  // rows is the lanes as one list: never both on a card.
  expect(c([{ type: 'lanes', lanes: [{ state: 'next', items: ['Plate it'] }] }, { type: 'rows', rows: [{ state: 'next', text: 'Juice' }] }]).ok).toBe(false)
})

test('with a question on the card, only the question counts', async () => {
  const card = ok([
    { type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'Try it', cost: '2 min' }] }] },
    { type: 'decide', title: 'Label?', options: [{ label: 'Hold' }, { label: 'Tap' }] },
  ])
  expect(loadOf(card)).toBe('1 thing')
})

test('a list with times on some items but not all is refused', async () => {
  const mixed = { title: 't', about: 'a', blocks: [{ type: 'lanes', lanes: [{ state: 'you', items: [{ text: 'Try it', cost: '5 min' }, 'Decide'] }] }] }
  expect(check(mixed).ok).toBe(false)
})
