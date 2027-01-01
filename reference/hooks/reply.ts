// Writing tile picks into the message box without touching what the person typed.
// The rule: the mod only changes lines it wrote that the person hasn't edited since.

export type Box = { text: string; cursor: number }

export type Placed =
  | { kind: 'write'; text: string; cursor: number; line: string | null }
  | { kind: 'edited' } // the person has typed their own answer to this question

// A line that answers question n, whoever wrote it: "1a", "1 yes", "1: ...", "1. ...".
const answers = (line: string, n: number) => new RegExp(`^${n}(?![0-9])`).test(line.trim())

/**
 * Where a press on question `n` leaves the box.
 * `prev` is the line the mod last wrote for n; `pick` is the pressed tile's line.
 * Pressing the tile that is already picked takes its line out.
 */
export function place(box: Box, n: number, prev: string | undefined, pick: string, order: number[]): Placed {
  const lines = box.text === '' ? [] : box.text.split('\n')
  const at = prev === undefined ? -1 : lines.indexOf(prev)

  // No line of ours, but a line answering n: the person wrote it, so leave it be.
  if (at === -1 && lines.some(l => answers(l, n))) return { kind: 'edited' }

  const isUnpick = prev === pick && at !== -1
  const next = [...lines]
  let changedAt: number
  let removed = 0
  let added = 0

  const old = at === -1 ? '' : (lines[at] ?? '')

  if (isUnpick) {
    changedAt = offsetOf(lines, at)
    removed = old.length + (lines.length > 1 ? 1 : 0)
    next.splice(at, 1)
  } else if (at !== -1) {
    changedAt = offsetOf(lines, at)
    removed = old.length
    added = pick.length
    next[at] = pick
  } else {
    // In question order among the pick lines; otherwise after everything typed.
    const after = order.slice(order.indexOf(n) + 1)
    const before = next.findIndex(l => after.some(m => answers(l, m)))
    const index = before === -1 ? next.length : before
    changedAt = offsetOf(next, index)
    added = pick.length + (next.length > 0 ? 1 : 0)
    next.splice(index, 0, pick)
  }

  const text = next.join('\n')
  // A caret at the end stays at the end; elsewhere it stays put unless the change sat before it.
  const delta = added - removed
  const moved = box.cursor > changedAt ? Math.max(changedAt, box.cursor + delta) : box.cursor
  const cursor = box.cursor >= box.text.length ? text.length : Math.min(moved, text.length)
  const ownCursor = !isUnpick && pick.endsWith(': ') ? offsetOf(next, next.indexOf(pick)) + pick.length : cursor

  return { kind: 'write', text, cursor: ownCursor, line: isUnpick ? null : pick }
}

const offsetOf = (lines: string[], index: number) =>
  lines.slice(0, index).reduce((n, l) => n + l.length + 1, 0)

/**
 * A press sends at once, instead of filling the box, only on a one-question card with an
 * empty box, and only for an answer that is complete ("Approve with a change: " asks for more).
 * With anything typed, the press fills, so the person's words go with it.
 */
export const sendsOnPress = (box: Box, questions: number, line: string) =>
  questions === 1 && box.text.trim() === '' && !line.endsWith(': ')

/**
 * On a card with several questions, the press that answers the last one sends, but only when
 * the box holds the pick lines and nothing else: anything typed waits for the person's Enter.
 */
export function sendsWhenComplete(text: string, lines: Record<string, string>, order: number[]): boolean {
  if (order.length < 2 || order.some(n => lines[String(n)] === undefined)) return false
  if (Object.values(lines).some(l => l.endsWith(': '))) return false
  const typed = text.split('\n').filter(l => l.trim() !== '')
  const picks = new Set(Object.values(lines))

  return typed.length === picks.size && typed.every(l => picks.has(l))
}

// The picks whose lines are still in the box; a line the person removed or edited drops its pick.
export function stillThere(text: string, lines: Record<string, string>): Record<string, string> {
  const present = new Set(text.split('\n'))

  return Object.fromEntries(Object.entries(lines).filter(([, line]) => present.has(line)))
}
