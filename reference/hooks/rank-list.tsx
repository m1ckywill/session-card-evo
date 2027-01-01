// The rank list on the desktop, drawn as a Client so rows can be dragged: a ≡ grip, the position and
// the item. A press anywhere on a row picks it up, and letting go over another row puts it there.
// While dragging, the list shows the new order with the row tinted. (Arrows were tried here first;
// a press could not be told reliably from one arrow to the other, so the desktop drags only.)
// Every change is posted to the hooks module, which stores it and redraws with the new order.
import type { ClientModule, ClientPointerEvent } from 'claude-code'

type Props = { labels: string[]; isLive: boolean; ink: string; tint: string; n: number }
// `from` is -1 while nothing is held. `pending` is the order just dropped (item indexes), shown until
// the stored order comes back as new props, so the list doesn't snap back and forward; `basis` is the
// labels it was dropped over, to tell when the new props have arrived.
type State = { from: number; over: number; x: number; moved: boolean; listening: boolean; pending?: number[]; basis?: string }
const IDLE = { from: -1, over: -1, x: 0, moved: false }


const RankList: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const { labels, isLive, ink, tint, n } = props
  const size = labels.length
  const send = (from: number, to: number) => surface.post({ n, size, from, to })
  const state: State = surface.state ?? { ...IDLE, listening: false }

  // Which row a pointer row falls on: the region's rows shared evenly among the items.
  const rowAt = (event: ClientPointerEvent) => {
    const y = event.fine?.y ?? event.y + 0.5
    const each = surface.rows > 0 ? surface.rows / size : 1
    return Math.max(0, Math.min(size - 1, Math.floor(y / each)))
  }

  // Set on every draw (a later call replaces the listener), so it always sees the current labels.
  if (isLive) {
    surface.onPointer(event => {
      const now = (surface.state ?? state) as State
      if (event.type === 'down' && event.button === 'left') {
        const row = rowAt(event)
        surface.setState({ from: row, over: row, x: event.x, moved: false, listening: true })
        return
      }
      if (now.from === -1) return
      if (event.type === 'move' && event.button) {
        const over = rowAt(event)
        if (over !== now.over) surface.setState({ ...now, over, moved: true })
        return
      }
      if (event.type === 'up') {
        // A drag drops where the pointer is; a press without one changes nothing.
        const to = now.moved ? now.over : now.from
        if (to === now.from) {
          surface.setState({ ...IDLE, listening: true })
          return
        }
        const order = labels.map((_, i) => i)
        const [picked] = order.splice(now.from, 1)
        order.splice(to, 0, picked as number)
        surface.setState({ ...IDLE, listening: true, pending: order, basis: JSON.stringify(labels) })
        send(now.from, to)
      }
    })
  }

  // The order shown: the one just dropped until the stored order arrives, else as given, with the
  // dragged row moved to where the pointer is.
  const isPending = !!state.pending && state.basis === JSON.stringify(labels)
  const shown = isPending && state.pending ? [...state.pending] : labels.map((_, i) => i)
  const isDragging = state.from !== -1 && state.moved
  if (isDragging) {
    const [picked] = shown.splice(state.from, 1)
    shown.splice(state.over, 0, picked as number)
  }

  return (
    <Box flexDirection="column" rowGap="xs">
      {shown.map((item, pos) => {
        const isPicked = isDragging && item === state.from
        return (
          <Box key={`row-${item}`} flexDirection="row" columnGap={1} alignItems="center" backgroundColor={isPicked ? tint : undefined}>
            {/* The grip: says the row drags. Dim on an old card, which no longer moves. */}
            <Text dimColor={!isLive && !isPicked} color={isPicked ? ink : undefined} weight="semibold">≡</Text>
            <Box width={2}>
              <Text mono color={ink}>{String(pos + 1)}</Text>
            </Box>
            <Box flexShrink={1}>
              <Text weight={isPicked ? 'semibold' : 'regular'}>{labels[item] ?? ''}</Text>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

export default RankList
