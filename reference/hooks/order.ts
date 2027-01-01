// What came right before each card call in the main conversation: the person's prompt, text from the
// model, or another tool call. The app folds a run of tool calls into one line, and a card called
// straight after another tool lands in that fold; text between them keeps the card on its own row.

export type Before = 'prompt' | 'text' | 'tool'

// The parts of a session.append row the tracker reads.
export type Row = {
  door: string
  agentId?: string
  content: ReadonlyArray<{ type: string; text?: string; id?: string; name?: string }>
}

export type Order = {
  // Feed every row as session.append sees it.
  see: (row: Row) => void
  // What came right before the card call with this id; undefined where no row for it was seen.
  before: (toolUseId: string) => Before | undefined
  // Whether to refuse this card call: it follows a tool, and no card was refused yet this turn.
  // Once per turn, so a model that keeps slipping still gets its card (drawn under the group line).
  refuse: (toolUseId: string) => boolean
}

// Keep the last 50 cards' answers.
const KEEP = 50

export function trackOrder(cardTool: string): Order {
  let last: Before = 'prompt'
  let refusedThisTurn = false
  const seen = new Map<string, Before>()

  return {
    see: row => {
      // Subagents keep conversations of their own and never draw the card.
      if (row.agentId) return
      if (row.door === 'prompt') {
        last = 'prompt'
        refusedThisTurn = false
        return
      }
      if (row.door !== 'response') return
      for (const block of row.content) {
        if (block.type === 'text' && (block.text ?? '').trim() !== '') last = 'text'
        if (block.type === 'tool_use') {
          if (block.name === cardTool && block.id) {
            seen.set(block.id, last)
            if (seen.size > KEEP) seen.delete(seen.keys().next().value as string)
          }
          last = 'tool'
        }
      }
    },
    before: id => seen.get(id),
    refuse: id => {
      if (refusedThisTurn || seen.get(id) !== 'tool') return false
      refusedThisTurn = true
      return true
    },
  }
}
