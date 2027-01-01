import { expect, test } from 'claude-code/testing'

import { trackOrder } from './order'

const CARD = 'mcp__session-card__card'
const prompt = { door: 'prompt', content: [{ type: 'text', text: 'run a command then show the card' }] }
const text = (t: string) => ({ door: 'response', content: [{ type: 'text', text: t }] })
const call = (id: string, name: string) => ({ door: 'response', content: [{ type: 'tool_use', id, name }] })
const result = { door: 'tool-result', content: [{ type: 'tool_result' }] }

test('a card straight after another tool is marked as after a tool', () => {
  const order = trackOrder(CARD)
  for (const row of [prompt, call('t1', 'Bash'), result, call('c1', CARD)]) order.see(row)
  expect(order.before('c1')).toBe('tool')
})

test('text between the last tool and the card marks it as after text', () => {
  const order = trackOrder(CARD)
  for (const row of [prompt, call('t1', 'Bash'), result, text('It ran.'), call('c1', CARD)]) order.see(row)
  expect(order.before('c1')).toBe('text')
})

test('a card first in its turn is marked as after the prompt', () => {
  const order = trackOrder(CARD)
  for (const row of [call('t0', 'Bash'), result, prompt, call('c1', CARD)]) order.see(row)
  expect(order.before('c1')).toBe('prompt')
})

test('blank text, thinking and subagent rows do not count as text', () => {
  const order = trackOrder(CARD)
  const rows = [
    prompt,
    call('t1', 'Bash'),
    result,
    text('   '),
    { door: 'response', content: [{ type: 'thinking' }] },
    { door: 'response', agentId: 'a1', content: [{ type: 'text', text: 'a subagent speaks' }] },
    call('c1', CARD),
  ]
  for (const row of rows) order.see(row)
  expect(order.before('c1')).toBe('tool')
})

test('a card never seen has no answer', () => {
  expect(trackOrder(CARD).before('nope')).toBeUndefined()
})

test('only the first card after a tool is refused in a turn; the next prompt starts over', () => {
  const order = trackOrder(CARD)
  for (const row of [prompt, call('t1', 'Bash'), result, call('c1', CARD)]) order.see(row)
  expect(order.refuse('c1')).toBe(true)
  for (const row of [result, call('c2', CARD)]) order.see(row)
  expect(order.before('c2')).toBe('tool')
  expect(order.refuse('c2')).toBe(false)
  for (const row of [result, prompt, call('t2', 'Bash'), result, call('c3', CARD)]) order.see(row)
  expect(order.refuse('c3')).toBe(true)
})

test('a card after text, after the prompt or never seen is not refused', () => {
  const order = trackOrder(CARD)
  for (const row of [prompt, call('c1', CARD), result, call('t1', 'Bash'), result, text('Done.'), call('c2', CARD)]) order.see(row)
  expect(order.refuse('c1')).toBe(false)
  expect(order.refuse('c2')).toBe(false)
  expect(order.refuse('nope')).toBe(false)
})
