import { expect, test } from 'claude-code/testing'

import { place, sendsOnPress, sendsWhenComplete, stillThere } from './reply'

test('two questions send once both are answered and nothing else is typed', async () => {
  const both = { '1': '1 Yes', '2': '2 No' }
  expect(sendsWhenComplete('1 Yes\n2 No', both, [1, 2])).toBe(true)
  // Only one answered.
  expect(sendsWhenComplete('1 Yes', { '1': '1 Yes' }, [1, 2])).toBe(false)
  // Words of their own wait for Enter.
  expect(sendsWhenComplete('1 Yes\n2 No\nbut check X first', both, [1, 2])).toBe(false)
  // One question is sendsOnPress's job.
  expect(sendsWhenComplete('1 Yes', { '1': '1 Yes' }, [1])).toBe(false)
})

test('a click sends only on a one-question card with an empty box and a complete answer', async () => {
  expect(sendsOnPress(box(''), 1, '1a. Hold')).toBe(true)
  expect(sendsOnPress(box('  \n'), 1, '1a. Hold')).toBe(true)
  // Typed words go with the answer: fill, don't send.
  expect(sendsOnPress(box('but bigger'), 1, '1a. Hold')).toBe(false)
  // Two questions: one click can't answer both.
  expect(sendsOnPress(box(''), 2, '1 Yes')).toBe(false)
  // An answer that asks for more words.
  expect(sendsOnPress(box(''), 1, '1 Approve with a change: ')).toBe(false)
})

const box = (text: string, cursor = text.length) => ({ text, cursor })

test('a pick in an empty box writes its line', async () => {
  expect(place(box(''), 1, undefined, '1a. Hold to talk', [1])).toEqual({
    kind: 'write',
    text: '1a. Hold to talk',
    cursor: 16,
    line: '1a. Hold to talk',
  })
})

test('a pick goes after what the person typed, which stays as typed', async () => {
  const r = place(box('Looks good so far', 4), 1, undefined, '1a. Hold', [1])
  expect(r).toEqual({ kind: 'write', text: 'Looks good so far\n1a. Hold', cursor: 4, line: '1a. Hold' })
})

test('a second pick on the same question replaces only its own line', async () => {
  const r = place(box('note\n1a. Hold'), 1, '1a. Hold', '1b. Tap', [1])
  expect(r.kind === 'write' && r.text).toBe('note\n1b. Tap')
})

test('pressing the picked tile again takes its line out', async () => {
  const r = place(box('note\n1a. Hold'), 1, '1a. Hold', '1a. Hold', [1])
  expect(r).toEqual({ kind: 'write', text: 'note', cursor: 4, line: null })
})

test("an answer the person wrote themselves is never overwritten", async () => {
  expect(place(box('1 hold, but bigger'), 1, undefined, '1a. Hold', [1])).toEqual({ kind: 'edited' })
  // Their edit of the mod's line makes it theirs too.
  expect(place(box('1a. Hold please'), 1, '1a. Hold', '1b. Tap', [1])).toEqual({ kind: 'edited' })
})

test('picks sit in question order', async () => {
  const r = place(box('2 Yes'), 1, undefined, '1 No', [1, 2])
  expect(r.kind === 'write' && r.text).toBe('1 No\n2 Yes')
  expect(r.kind === 'write' && r.cursor).toBe(5 + 5)
})

test('a line that asks for more puts the caret after it', async () => {
  const r = place(box('hi', 0), 1, undefined, '1 Approve with a change: ', [1])
  expect(r).toEqual({ kind: 'write', text: 'hi\n1 Approve with a change: ', cursor: 28, line: '1 Approve with a change: ' })
})

test('only picks still in the box are kept', async () => {
  expect(stillThere('1a. Hold\nmore', { '1': '1a. Hold', '2': '2 Yes' })).toEqual({ '1': '1a. Hold' })
})
