import type { EngineInterface, RenderChildren } from 'claude-code'

import { GRADES, loadOf, nowOf, questionsIn, stateOf, stepOf, WORD } from './card'
import type { Block, Card, Item, State } from './card'

// Catppuccin Mocha (https://catppuccin.com/palette), made for dark mode: on a light background
// these pastels are hard to read.
const INK: Record<State, string> = {
  you: '#cba6f7',
  stop: '#f38ba8',
  next: '#89dceb',
  done: '#a6e3a1',
  idle: 'inactive',
}
const TINT = 'rgba(203,166,247,0.14)'
// Each state's faint fill, for pills and highlighted rows.
const TINTS: Record<State, string> = {
  you: TINT,
  stop: 'rgba(243,139,168,0.14)',
  next: 'rgba(137,220,235,0.14)',
  done: 'rgba(166,227,161,0.13)',
  idle: 'rgba(147,153,178,0.12)',
}
// Heads-ups (a stop note, a "don't go yet" exit): Mocha peach, in place of the app's Claude orange.
const HEADS_UP = '#fab387'
const LANE_MAX = 3
// The one vertical gap on the card: between lines, between sections, and in the header.
const GAP = 'xs' as const

type ResolveArg = Parameters<EngineInterface['ui']['resolve']>[0]

const itemText = (i: Item) => (typeof i === 'string' ? i : [i.lead, i.text].filter(Boolean).join(' '))

// What the drawing needs from the mod's state, and what a press does.
export type Live = {
  // Only the latest card, until you send, answers presses.
  isLive: boolean
  // The line each question's pick wrote, by question number.
  picked: Record<string, string>
  // A folded list is unfolded: 'done' for the done line, `fold-<block>` for a fold block.
  isOpen: (key: string) => boolean
  press: (n: number, line: string) => Promise<void>
  toggle: (key: string) => Promise<void>
  // The step's ticked checks, by index; ticking is local and works on any card.
  ticked: number[]
  tick: (i: number) => Promise<void>
  // A rank's order as item indexes (undefined: as given), and a move of one row up (-1) or down (1).
  order: (n: number) => number[] | undefined
  move: (n: number, size: number, from: number, by: -1 | 1) => Promise<void>
  // A park's choice per item ('now', 'park', 'drop', '' for none), and a press on one (again: clears).
  choices: (n: number) => string[] | undefined
  choose: (n: number, size: number, i: number, choice: string) => Promise<void>
}

export const LOCKED: Live = {
  isLive: false,
  picked: {},
  isOpen: () => false,
  press: async () => {},
  toggle: async () => {},
  ticked: [],
  tick: async () => {},
  order: () => undefined,
  move: async () => {},
  choices: () => undefined,
  choose: async () => {},
}

// Draws the card the `card` tool was called with, in place of its row.
export function drawCard($: EngineInterface, e: ResolveArg, card: Card, live: Live = LOCKED) {
  const el = $.ui.resolve(e)
  const { Box, Text } = el
  const state = stateOf(card)
  const asks = card.blocks.reduce((n, b) => n + questionsIn(b), 0)

  // **bold** and `code` runs inside a line of text.
  const rich = (text: string, color?: string, dim?: boolean) =>
    text
      .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
      .filter(part => part !== '')
      .map(part =>
        part.startsWith('**') ? (
          <Text weight="semibold" color={color}>{part.slice(2, -2)}</Text>
        ) : part.startsWith('`') ? (
          <Text mono color={color} dimColor={dim}>{part.slice(1, -1)}</Text>
        ) : (
          <Text color={color} dimColor={dim}>{part}</Text>
        ),
      )

  const effortBar = (n: 1 | 2 | 3, key: string, color: string) => (
    <Box flexDirection="row" gap={1} alignItems="center">
      {[1, 2, 3].map(i => (
        <Box key={`${key}-e${i}`} width={2} height={1} backgroundColor={i <= n ? color : 'inactive'} />
      ))}
    </Box>
  )

  const arrowLine = (item: Item, s: State, key: string) => (
    <Box key={key} flexDirection="row" gap={1} alignItems="center" flexWrap="wrap">
      <Text color={INK[s]}>→</Text>
      {typeof item !== 'string' && item.lead && <Text weight="semibold">{item.lead}</Text>}
      <Text>{rich(typeof item === 'string' ? item : item.text, undefined, typeof item !== 'string' && !!item.lead)}</Text>
      {typeof item !== 'string' && item.cost && <Text mono dimColor size="footnote">{item.cost}</Text>}
      {typeof item !== 'string' && item.effort && effortBar(item.effort, key, INK[s] === 'inactive' ? 'subtle' : INK[s])}
    </Box>
  )

  const lanes = (b: Extract<Block, { type: 'lanes' }>, bi: number) => {
    const of = (s: State) => b.lanes.filter(l => l.state === s).flatMap(l => l.items)
    // Order: what was done, what's waiting (on you, or blocked), what happens next.
    const rows: RenderChildren[] = []
    const done = of('done')
    if (done.length > 0) {
      // Folded to one line; "show" unfolds it, on old cards too (it answers nothing).
      rows.push(
        <Box key={`l${bi}-done`} flexDirection="row" gap={1} alignItems="center">
          <Box flexShrink={1}>
            <Text wrap="end">
              <Text color={INK.done}>✓ {done.length} done</Text>
              {!live.isOpen('done') && <Text dimColor> · {done.map(itemText).join(', ')}</Text>}
            </Text>
          </Box>
          {done.length > 1 && (
            <el.Button key={`l${bi}-show`} plain dimColor onPress={() => live.toggle('done')}>
              {live.isOpen('done') ? 'hide' : 'show'}
            </el.Button>
          )}
        </Box>,
      )
      if (live.isOpen('done')) {
        done.forEach((it, i) =>
          rows.push(
            <Box key={`l${bi}-done-${i}`} paddingLeft={2}>
              <Text dimColor>{rich(itemText(it), undefined, true)}</Text>
            </Box>,
          ),
        )
      }
    }
    // With a question on the card, the question is the action: your arrow lines are left out.
    // A step is the action too.
    const waiting: readonly State[] = asks > 0 || stepOf(card) ? ['stop'] : ['you', 'stop']
    for (const s of waiting) {
      const items = of(s)
      items.slice(0, LANE_MAX).forEach((it, i) => rows.push(arrowLine(it, s, `l${bi}-${s}-${i}`)))
      if (items.length > LANE_MAX) {
        rows.push(<Text dimColor>   + {items.length - LANE_MAX} more</Text>)
      }
    }
    const idle = of('idle')
    if (idle.length > 0) {
      rows.push(
        // A bold label so the line doesn't sink into the background; the items stay dim.
        <Text>
          <Text weight="semibold">○ Not yet: </Text>
          <Text dimColor>{idle.map(itemText).join('; ')}</Text>
        </Text>,
      )
    }

    return <Box flexDirection="column" rowGap={GAP}>{rows}</Box>
  }

  const GLYPH: Record<State, string> = { you: '→', stop: '✗', next: '↻', done: '✓', idle: '○' }

  // A small tag in a state's colour, as the original's pills.
  // `low` drops the pill's top and bottom room, for pills stacked in a list (rows), where full-height
  // ones touched each other's borders.
  const pill = (text: string, s: State, key?: string, width?: number, low?: boolean) => (
    <Box key={key} borderStyle="round" borderColor={s === 'idle' ? 'subtle' : INK[s]} backgroundColor={TINTS[s]} paddingX={1} paddingY={low ? 0 : undefined} width={width} alignItems="center" justifyContent="center" flexShrink={0}>
      <Text color={s === 'idle' ? undefined : INK[s]} dimColor={s === 'idle'} size="caption" weight="medium">{text}</Text>
    </Box>
  )

  // The user's time and effort: "◷ 2 min" and the effort boxes.
  const costOf = (cost: string | undefined, effort: 1 | 2 | 3 | undefined, key: string, color: string) =>
    cost || effort ? (
      <Box flexDirection="row" gap={1} alignItems="center">
        {cost && <Text mono dimColor size="footnote">◷ {cost}</Text>}
        {effort && effortBar(effort, key, color)}
      </Box>
    ) : null

  // A plain list with the rest folded behind "+N more".
  const list = (items: Item[], max: number, key: string) => (
    <Box flexDirection="column">
      {items.slice(0, max).map((it, i) => (
        <Text key={`${key}-${i}`}>
          <Text dimColor>· </Text>
          {rich(itemText(it))}
        </Text>
      ))}
      {items.length > max && <Text dimColor>  + {items.length - max} more</Text>}
    </Box>
  )

  // Results as the plain lines the user confirmed (mark, name, scope, "· evidence"), held in a light
  // box so they read as one group. The mod can't draw a rule between rows, only a whole border.
  const checks = (b: Extract<Block, { type: 'checks' }>, bi: number) => (
    <Box key={`checks-${bi}`} flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={1}>
      {b.title && <Text weight="semibold">{b.title}</Text>}
      {b.rows.map((r, i) => (
        <Text key={`checks-${bi}-${i}`}>
          <Text color={INK[r.state]}>{GLYPH[r.state]} </Text>
          <Text>{r.name}</Text>
          {r.scope && <Text dimColor> {r.scope}</Text>}
          {r.evidence && <Text dimColor> · {r.evidence}</Text>}
        </Text>
      ))}
    </Box>
  )

  // The plan as a vertical stepper: filled circles for done, running, yours and failed; rings for not yet.
  const STAGE_MARK: Record<State, string> = {
    done: '<path d="M5.6 9.2l2.3 2.3 4.6-4.8" fill="none" stroke="#11111b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    next: '<path d="M7.3 5.9v6.2l4.8-3.1z" fill="none" stroke="#11111b" stroke-width="1.5" stroke-linejoin="round"/>',
    you: '<circle cx="9" cy="7" r="2" fill="none" stroke="#11111b" stroke-width="1.5"/><path d="M5.6 12.6c.6-1.6 1.9-2.4 3.4-2.4s2.8.8 3.4 2.4" fill="none" stroke="#11111b" stroke-width="1.5" stroke-linecap="round"/>',
    stop: '<path d="M6.5 6.5l5 5M11.5 6.5l-5 5" stroke="#11111b" stroke-width="1.8" stroke-linecap="round"/>',
    idle: '',
  }
  const stageDot = (s: State) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">${
      s === 'idle'
        ? '<circle cx="9" cy="9" r="8" fill="none" stroke="#7f849c" stroke-width="1.5"/>'
        : `<circle cx="9" cy="9" r="9" fill="${INK[s]}"/>${STAGE_MARK[s]}`
    }</svg>`
  const stageLink = (s: State) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 6"><rect x="8" y="0" width="2" height="6" rx="1" fill="${s === 'idle' ? '#7f849c' : INK[s]}" fill-opacity="0.55"/></svg>`
  const TERM_STAGE: Record<State, string> = { done: '✓', next: '▶', you: '●', stop: '✗', idle: '○' }

  const track = (b: Extract<Block, { type: 'track' }>, bi: number) => (
    <Box key={`track-${bi}`} flexDirection="column">
      {b.stages.map((x, i) => (
        <Box key={`track-${bi}-${i}`} flexDirection="column">
          {i > 0 && (Svg ? <Svg source={stageLink(x.state)} alt="" width={18} height={6} /> : <Text dimColor>│</Text>)}
          <Box flexDirection="row" gap={1} alignItems="center">
            {Svg ? (
              <Svg source={stageDot(x.state)} alt={`${x.label}: ${WORD[x.state]}`} width={18} height={18} />
            ) : (
              <Text color={INK[x.state] === 'inactive' ? undefined : INK[x.state]} dimColor={x.state === 'idle'}>{TERM_STAGE[x.state]}</Text>
            )}
            <Text color={x.state === 'idle' ? undefined : INK[x.state]} weight={x.state === 'you' ? 'semibold' : 'regular'}>{rich(x.label, x.state === 'idle' ? undefined : INK[x.state])}</Text>
          </Box>
        </Box>
      ))}
    </Box>
  )

  // Counts as small pills, the number first.
  const tiles = (b: Extract<Block, { type: 'tiles' }>, bi: number) => (
    <Box key={`tiles-${bi}`} flexDirection="row" gap={1} flexWrap="wrap">
      {b.tiles.map((t, i) => (
        <Box key={`tiles-${bi}-${i}`} flexDirection="row" gap={1} borderStyle="round" borderColor={t.state === 'idle' ? 'subtle' : INK[t.state]} backgroundColor={TINTS[t.state]} paddingX={1}>
          <Text mono weight="medium" size="caption" color={t.state === 'idle' ? undefined : INK[t.state]}>{String(t.value)}</Text>
          <Text size="caption" color={t.state === 'idle' ? undefined : INK[t.state]}>{t.label}</Text>
        </Box>
      ))}
    </Box>
  )

  // One tagged list, yours tinted.
  const ROW_TAG: Record<State, string> = { done: 'Done', you: 'You', next: 'Claude', stop: 'Blocked', idle: 'Later' }
  // Yours first, then blocked, Claude's, done and later, as the original sorts them. Beside a question
  // or step, your rows are left out: that is the card's one action (as with the you lane).
  const ROW_ORDER: State[] = ['you', 'stop', 'next', 'done', 'idle']
  const rows = (b: Extract<Block, { type: 'rows' }>, bi: number) => {
    const hidesYours = asks > 0 || !!stepOf(card)
    const shown = [...b.rows]
      .filter(r => !(hidesYours && r.state === 'you'))
      .sort((x, y) => ROW_ORDER.indexOf(x.state) - ROW_ORDER.indexOf(y.state))
    if (shown.length === 0) return null
    const tagWidth = Math.max(...shown.map(r => (r.tag ?? ROW_TAG[r.state]).length)) + 2

    return (
      <Box key={`rows-${bi}`} flexDirection="column" borderStyle="round" borderColor="subtle" rowGap={GAP} paddingY={GAP}>
        {shown.map((r, i) => (
          <Box key={`rows-${bi}-${i}`} flexDirection="row" gap={1} alignItems="center" paddingX={1} paddingY={0} backgroundColor={r.state === 'you' ? TINT : undefined} flexWrap="wrap">
            {pill(r.tag ?? ROW_TAG[r.state], r.state, undefined, tagWidth, true)}
            <Text weight={r.state === 'you' ? 'medium' : 'regular'}>{rich(r.text)}</Text>
            {costOf(r.cost, r.effort, `rows-${bi}-${i}`, INK[r.state] === 'inactive' ? 'subtle' : INK[r.state])}
          </Box>
        ))}
      </Box>
    )
  }

  // Progress since the last card: facts, no praise.
  const win = (b: Extract<Block, { type: 'win' }>, bi: number) => (
    <Box key={`win-${bi}`} flexDirection="row" gap={1} alignItems="center">
      <Text color={INK.done}>↗</Text>
      <Text>{rich(b.text, INK.done)}</Text>
      <Box flexGrow={1} />
      {b.meta && <Text dimColor size="footnote">{b.meta}</Text>}
    </Box>
  )

  const skip = (b: Extract<Block, { type: 'skip' }>, bi: number) => (
    <Text key={`skip-${bi}`}>
      <Text dimColor>⊘ </Text>
      <Text weight="semibold" dimColor>Safe to ignore: </Text>
      {rich(b.text, undefined, true)}
    </Text>
  )

  const later = (b: Extract<Block, { type: 'later' }>, bi: number) => (
    <Box key={`later-${bi}`} flexDirection="column">
      <Text weight="semibold">{b.title ?? 'Ideas for later, no rush'}</Text>
      {b.text ? <Text dimColor>{rich(b.text, undefined, true)}</Text> : (
        <Box flexDirection="column">
          {(b.items ?? []).slice(0, 5).map((it, i) => <Text key={`later-${bi}-${i}`} dimColor>{rich(itemText(it), undefined, true)}</Text>)}
          {(b.items ?? []).length > 5 && <Text dimColor>+ {(b.items ?? []).length - 5} more</Text>}
        </Box>
      )}
    </Box>
  )

  // A summary line that unfolds its items, on old cards too.
  const fold = (b: Extract<Block, { type: 'fold' }>, bi: number) => {
    const key = `fold-${bi}`
    const isOpen = live.isOpen(key)

    return (
      <Box key={key} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text dimColor>{rich(b.summary, undefined, true)}</Text>
          <el.Button plain dimColor onPress={() => live.toggle(key)}>{isOpen ? 'hide' : 'show'}</el.Button>
        </Box>
        {isOpen && <Box paddingLeft={2}>{list(b.items, b.items.length, key)}</Box>}
      </Box>
    )
  }

  const chips = (b: Extract<Block, { type: 'chips' }>, bi: number) => (
    <Box key={`chips-${bi}`} flexDirection="row" gap={1} flexWrap="wrap">
      {b.chips.map((c, i) => pill(c.text, c.state, `chips-${bi}-${i}`))}
    </Box>
  )

  // A pull request: number, title and status, then its checks and reviews in their colours.
  const pr = (b: Extract<Block, { type: 'pr' }>, bi: number) => {
    const s = b.state ?? 'next'

    return (
      <Box key={`pr-${bi}`} flexDirection="column" borderStyle="round" borderColor={INK[s] === 'inactive' ? 'subtle' : INK[s]} paddingX={1}>
        <Box flexDirection="row" gap={1} alignItems="center">
          <Text color={INK[s] === 'inactive' ? undefined : INK[s]}>⇄</Text>
          <Text mono color={INK[s] === 'inactive' ? undefined : INK[s]}>#{String(b.number).replace(/^#/, '')}</Text>
          <Box flexShrink={1} flexGrow={1}>
            <Text weight="semibold" wrap="end">{rich(b.title)}</Text>
          </Box>
          {pill(b.status ?? 'Open', s)}
        </Box>
        {b.meta && b.meta.length > 0 && (
          <Box flexDirection="row" gap={2} flexWrap="wrap">
            {b.meta.map((m, i) => (
              <Text key={`pr-${bi}-${i}`} size="footnote" color={m.state === 'idle' ? undefined : INK[m.state]} dimColor={m.state === 'idle'}>
                {GLYPH[m.state]} {m.text}
              </Text>
            ))}
          </Box>
        )}
      </Box>
    )
  }

  // Where it's deployed: a dot in the state's colour, the name, where, version, and status on the right.
  const env = (b: Extract<Block, { type: 'env' }>, bi: number) => (
    <Box key={`env-${bi}`} flexDirection="column">
      {b.envs.map((x, i) => (
        <Box key={`env-${bi}-${i}`} flexDirection="row" gap={1} alignItems="center" flexWrap="wrap">
          <Text color={INK[x.state]}>●</Text>
          <Text weight="semibold">{x.name}</Text>
          {x.where && <Text dimColor size="footnote">{x.where}</Text>}
          {x.version && <Text mono size="footnote">{x.version}</Text>}
          <Box flexGrow={1} />
          {x.status && <Text size="footnote" color={x.state === 'idle' ? undefined : INK[x.state]} dimColor={x.state === 'idle'}>{x.status}</Text>}
        </Box>
      ))}
    </Box>
  )

  // Changed files: path, +added −removed, and a bar scaled to the biggest change.
  const diff = (b: Extract<Block, { type: 'diff' }>, bi: number) => {
    const BAR = 8
    const max = Math.max(1, ...b.files.map(f => (f.add ?? 0) + (f.del ?? 0)))

    return (
      <Box key={`diff-${bi}`} flexDirection="column">
        {b.files.map((f, i) => {
          const add = Math.round(((f.add ?? 0) / max) * BAR)
          const del = Math.round(((f.del ?? 0) / max) * BAR)

          return (
            <Box key={`diff-${bi}-${i}`} flexDirection="row" gap={1} alignItems="center">
              <Box flexGrow={1} flexShrink={1}>
                <Text mono size="footnote" wrap="end">{f.path}</Text>
              </Box>
              <Text mono size="footnote">
                <Text color={INK.done}>+{f.add ?? 0} </Text>
                <Text color={INK.stop}>−{f.del ?? 0}</Text>
              </Text>
              <Box flexDirection="row" width={BAR} flexShrink={0}>
                {add > 0 && <Box width={add} height={1} backgroundColor={INK.done} />}
                {del > 0 && <Box width={del} height={1} backgroundColor={INK.stop} />}
              </Box>
            </Box>
          )
        })}
        {b.meta && <Text dimColor size="footnote">{rich(b.meta, undefined, true)}</Text>}
      </Box>
    )
  }

  // Each claim with how it was checked: a graded tag, the claim, and how under it.
  const proof = (b: Extract<Block, { type: 'proof' }>, bi: number) => (
    <Box key={`proof-${bi}`} flexDirection="column" rowGap={GAP}>
      {b.rows.map((r, i) => (
        <Box key={`proof-${bi}-${i}`} flexDirection="row" gap={1}>
          {pill(r.grade.charAt(0).toUpperCase() + r.grade.slice(1), GRADES[r.grade], undefined, 11)}
          <Box flexDirection="column" flexShrink={1}>
            <Text>{rich(r.text)}</Text>
            {r.how && <Text dimColor size="footnote">{rich(r.how, undefined, true)}</Text>}
          </Box>
        </Box>
      ))}
    </Box>
  )

  // What could go wrong and how to undo it; red when it can't be undone.
  const risk = (b: Extract<Block, { type: 'risk' }>, bi: number) => {
    const s = b.state ?? (b.irreversible ? 'stop' : 'you')

    return (
      <Box key={`risk-${bi}`} flexDirection="column" borderStyle="round" borderColor={INK[s] === 'inactive' ? 'subtle' : INK[s]} paddingX={1} gap={1}>
        <Box flexDirection="row" gap={1} alignItems="center">
          <Text color={INK[s] === 'inactive' ? undefined : INK[s]} weight="semibold">⛨ {b.title ?? 'Risk and rollback'}</Text>
          <Box flexGrow={1} />
          {b.irreversible && pill('Irreversible', 'stop')}
        </Box>
        {list(b.items, 6, `risk-${bi}`)}
        {b.rollback && <el.Code source={b.rollback} language="shell" />}
      </Box>
    )
  }

  const git = (b: Extract<Block, { type: 'git' }>) => {
    const chips: { text: string; color?: string }[] = [{ text: b.branch }]
    if (b.ahead) chips.push({ text: `${b.ahead} ahead` })
    if (b.behind) chips.push({ text: `${b.behind} behind`, color: INK.stop })
    if (b.dirty) chips.push({ text: `${b.dirty} uncommitted`, color: INK.stop })
    if (b.merged !== undefined) chips.push({ text: b.merged ? 'merged' : 'not merged' })
    if (!b.dirty && !b.behind) chips.push({ text: 'clean' })

    return (
      <Box flexDirection="row" gap={1} flexWrap="wrap" alignItems="center">
        {chips.map((c, i) => (
          <Box key={`git-${i}`} borderStyle="round" borderColor="subtle" paddingX={1}>
            <Text mono size="footnote" color={c.color}>{c.text}</Text>
          </Box>
        ))}
        {b.asOf && <Text dimColor size="footnote">fetched {b.asOf}</Text>}
      </Box>
    )
  }

  // A heads-up (stop) note is drawn in peach (HEADS_UP); other notes in their state's colour.
  const note = (b: Extract<Block, { type: 'note' }>) => {
    const color = b.state === 'stop' ? HEADS_UP : INK[b.state] === 'inactive' ? undefined : INK[b.state]

    return (
      <Text>
        <Text color={color ?? 'inactive'}>{b.state === 'stop' ? '⚠ ' : '· '}</Text>
        {rich(b.text, color, b.state === 'idle')}
      </Text>
    )
  }

  // Each answer is a tile; on the live card a press writes its line into the message box.
  let qn = 0
  type Tile = { line: string; label: string; rec?: boolean; why?: string }

  // A question's answers as a row of tiles, all one size: as wide as the widest and as tall as
  // the tallest, so a tile without a tag never shrinks. Text is centred both ways.
  const tileRow = (n: number, list: Tile[]) => {
    const lines = 1 + (list.some(t => t.rec) ? 1 : 0) + (list.some(t => t.why) ? 1 : 0)
    const longest = Math.max(...list.map(t => Math.max(t.label.length, t.rec ? 'Recommended'.length : 0, t.why?.length ?? 0)))
    // Cells: the text plus 1 of padding each side. The desktop draws the border outside these,
    // so adding it again (as before) left too much space.
    const width = Math.min(longest, 36) + 2
    const height = lines

    return (
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        {list.map((t, i) => {
          const isOn = live.picked[String(n)] === t.line
          const face = (
            <Box
              key={`q${n}-${i}`}
              flexDirection="column"
              alignItems="center"
              justifyContent="center"
              width={width}
              minHeight={height}
              borderStyle="round"
              borderColor={isOn ? INK.you : 'subtle'}
              backgroundColor={isOn ? TINT : undefined}
              paddingX={1}
            >
              <Text weight={isOn ? 'bold' : 'regular'}>{t.label}</Text>
              {t.rec && <Text color={INK.you} size="caption">Recommended</Text>}
              {t.why && <Text dimColor size="footnote">{t.why}</Text>}
            </Box>
          )
          if (!live.isLive) return face

          return (
            <el.Button key={`q${n}-${i}-b`} plain onPress={() => live.press(n, t.line)}>
              {face}
            </el.Button>
          )
        })}
      </Box>
    )
  }
  // A checkbox like the original's: a grey rounded square, filled violet with a white tick once ticked.
  // Drawn as SVG on the desktop (fonts there draw ☑ as a green emoji); a plain glyph elsewhere.
  const BOX_OFF = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="#9399b2" stroke-width="1.4"/></svg>`
  const BOX_ON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="${INK.you}" stroke="${INK.you}" stroke-width="1.4"/><path d="M4.6 8.3l2.3 2.3 4.6-4.8" fill="none" stroke="#11111b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  const Svg = e.surface === 'desktop' && 'Svg' in el ? el.Svg : undefined
  const checkbox = (isTicked: boolean) =>
    Svg ? (
      <Svg source={isTicked ? BOX_ON : BOX_OFF} alt={isTicked ? 'ticked' : 'not ticked'} width={14} height={14} />
    ) : (
      <Text color={isTicked ? INK.you : 'inactive'}>{isTicked ? '■' : '□'}</Text>
    )

  // The step, as the original drew it: a "Your one next step" tag with the cost beside it, the
  // title large on its own line, then the checklist (ticked by click), then the report hint.
  const step = (b: Extract<Block, { type: 'step' }>, bi: number) => {
    const checks = b.checks ?? []
    const left = checks.length - live.ticked.length

    return (
      <Box key={`step-${bi}`} flexDirection="column" borderStyle="round" borderColor={INK.you} paddingX={1} gap={1}>
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1} alignItems="center" flexWrap="wrap">
            {pill(b.label ?? 'Your one next step', 'you', undefined, undefined, true)}
            {costOf(b.cost, b.effort, `step-${bi}`, INK.you)}
            <Box flexGrow={1} />
            {checks.length > 0 && (
              <Text dimColor size="footnote">{left === 0 ? 'all ticked' : `${left} of ${checks.length} left`}</Text>
            )}
          </Box>
          <Text size="heading" weight="medium">{rich(b.title)}</Text>
        </Box>
        {checks.length > 0 && (
          // No gap between rows (the drawn boxes space them enough); indented under the title.
          <Box flexDirection="column" paddingLeft={2} paddingBottom={1}>
            {checks.map((c, i) => {
              const isTicked = live.ticked.includes(i)

              return (
                <el.Button key={`step-${bi}-c${i}`} plain onPress={() => live.tick(i)}>
                  <Box flexDirection="row" gap={1} alignItems="center">
                    {checkbox(isTicked)}
                    <Text dimColor={isTicked}>{rich(c, undefined, isTicked)}</Text>
                  </Box>
                </el.Button>
              )
            })}
          </Box>
        )}
        {b.report && <Text dimColor size="footnote">Reply with what worked, what broke and what you didn't try.</Text>}
      </Box>
    )
  }

  const question =(n: number, title: string, hint: string | undefined, body: RenderChildren, key: string) => (
    <Box key={key} flexDirection="column" borderStyle="round" borderColor={INK.you} paddingX={1} gap={1}>
      <Box flexDirection="row" gap={1} alignItems="center">
        <Box backgroundColor={TINT} paddingX={1}>
          <Text color={INK.you} size="caption" weight="semibold">{String(n)}</Text>
        </Box>
        <Text weight="semibold">{title}</Text>
        {hint && <Text dimColor size="footnote">{hint}</Text>}
      </Box>
      {body}
    </Box>
  )

  const questionsOf = (b: Block, bi: number) => {
    if (b.type === 'decide') {
      qn += 1
      const n = qn
      return question(
        n,
        b.title,
        undefined,
        tileRow(
          n,
          b.options.map((o, i) => {
            const letter = String.fromCharCode(97 + i)
            return { line: `${n}${letter}. ${o.label}`, label: `${letter}. ${o.label}`, rec: !!o.rec, why: o.why }
          }),
        ),
        `q${bi}`,
      )
    }
    if (b.type === 'ask') {
      return (
        <Box flexDirection="column" gap={1}>
          {b.questions.map((q, i) => {
            qn += 1
            const n = qn
            return question(
              n,
              q.text,
              undefined,
              tileRow(
                n,
                ['Yes', 'No', 'Later'].map(c => ({ line: `${n} ${c}`, label: c, rec: q.rec === c.toLowerCase() })),
              ),
              `q${bi}-${i}`,
            )
          })}
        </Box>
      )
    }
    if (b.type === 'approve') {
      qn += 1
      const n = qn
      return question(
        n,
        b.title,
        undefined,
        <Box flexDirection="column" gap={1}>
          {b.text && <Text dimColor>{b.text}</Text>}
          {tileRow(
            n,
            ['Approve', 'Approve with a change', 'No'].map(c => ({
              line: c === 'Approve with a change' ? `${n} ${c}: ` : `${n} ${c}`,
              label: c,
            })),
          )}
        </Box>,
        `q${bi}`,
      )
    }
    // Answered in words: an example of the answer under the question.
    if (b.type === 'reply') {
      qn += 1
      return question(qn, b.title, undefined, b.placeholder ? <Text dimColor>For example: {b.placeholder}</Text> : null, `q${bi}`)
    }
    // A list to put in order: ↑ and ↓ move a row on the live card, and one tile sends the order
    // as it stands (as any tile: at once on a one-question card with an empty box).
    if (b.type === 'rank') {
      qn += 1
      const n = qn
      const size = b.items.length
      const order = live.order(n) ?? b.items.map((_, i) => i)
      const labels = order.map(i => itemText(b.items[i] ?? ''))
      // Both arrows on every row, matching square buttons on the left of the item; one that can't
      // move (top row's ↑, bottom row's ↓, or any arrow on an old card) is greyed, never missing.
      // The terminal draws a border as extra rows, so there the arrows are plain glyphs.
      const isFramed = e.surface !== 'terminal'
      const arrow = (glyph: string, from: number, by: -1 | 1, canMove: boolean) => {
        const isOn = live.isLive && canMove
        const face = isFramed ? (
          // A low box: no padding, the glyph at body size and semibold so it fills the box.
          <Box borderStyle="round" borderColor={isOn ? 'subtle' : 'inactive'} width={3} paddingY={0} alignItems="center" justifyContent="center">
            <Text dimColor={!isOn} weight="semibold">{glyph}</Text>
          </Box>
        ) : (
          <Text dimColor={!isOn}>{glyph}</Text>
        )
        if (!isOn) return <Box key={`rank-${bi}-${from}-${by}`}>{face}</Box>

        return (
          <el.Button key={`rank-${bi}-${from}-${by}`} plain onPress={() => live.move(n, size, from, by)}>
            {face}
          </el.Button>
        )
      }

      return question(
        n,
        b.title ?? 'What first?',
        undefined,
        <Box flexDirection="column" gap={1}>
          {/* On the desktop the list is a Client, so rows can also be dragged; elsewhere the arrows alone. */}
          {e.surface === 'desktop' && 'Client' in el ? (
            <el.Client
              key={`rank-${bi}-drag`}
              module="./rank-list.tsx"
              props={{ labels, isLive: live.isLive, ink: INK.you, tint: TINT, n }}
            />
          ) : (
          <Box flexDirection="column" rowGap={GAP}>
            {labels.map((label, pos) => (
              <Box key={`rank-${bi}-row-${order[pos]}`} flexDirection="row" gap={1} alignItems="center">
                <Box flexDirection="row" columnGap="sm">
                  {arrow('↑', pos, -1, pos > 0)}
                  {arrow('↓', pos, 1, pos < size - 1)}
                </Box>
                <Box width={2}>
                  <Text mono color={INK.you}>{String(pos + 1)}</Text>
                </Box>
                <Box flexShrink={1}>
                  <Text>{rich(label)}</Text>
                </Box>
              </Box>
            ))}
          </Box>
          )}
          {tileRow(n, [{ line: `${n} Order: ${labels.join(', ')}`, label: 'Send this order' }])}
        </Box>,
        `q${bi}`,
      )
    }

    return null
  }

  // Open threads to keep, park or drop, answered by click: Now, Park or Drop on each row (a picked one
  // tinted violet, as a picked tile; pressed again it clears), then one tile sends them all. What has
  // no pick is sent as parked, so "park all" is the send tile alone.
  const PARK_CHOICES = [
    ['now', 'Now'],
    ['park', 'Park'],
    ['drop', 'Drop'],
  ] as const
  const park = (b: Extract<Block, { type: 'park' }>, bi: number) => {
    qn += 1
    const n = qn
    const size = b.items.length
    const chosen = live.choices(n) ?? []
    const isFramed = e.surface !== 'terminal'
    const labels = b.items.map(itemText)
    const choice = (i: number, value: string, word: string) => {
      const isOn = chosen[i] === value
      const face = isFramed ? (
        <Box borderStyle="round" borderColor={isOn ? INK.you : 'subtle'} backgroundColor={isOn ? TINT : undefined} width={6} paddingY={0} alignItems="center" justifyContent="center">
          <Text size="caption" weight={isOn ? 'bold' : 'regular'} color={isOn ? INK.you : undefined} dimColor={!isOn && !live.isLive}>{word}</Text>
        </Box>
      ) : (
        <Text color={isOn ? INK.you : undefined} dimColor={!isOn} weight={isOn ? 'bold' : 'regular'}>{isOn ? `[${word}]` : ` ${word} `}</Text>
      )
      if (!live.isLive) return <Box key={`park-${bi}-${i}-${value}`}>{face}</Box>

      return (
        <el.Button key={`park-${bi}-${i}-${value}`} plain onPress={() => live.choose(n, size, i, value)}>
          {face}
        </el.Button>
      )
    }
    const group = (value: string, word: string) => {
      const names = labels.filter((_, i) => (chosen[i] || 'park') === value)
      return names.length > 0 ? `${word}: ${names.join(', ')}.` : ''
    }
    const line = `${n} ${['Now', 'Park', 'Drop'].map(w => group(w.toLowerCase(), w)).filter(Boolean).join(' ')}`

    return question(
      n,
      'Still open',
      undefined,
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column" rowGap={GAP}>
          {b.items.map((item, i) => (
            <Box key={`park-${bi}-row-${i}`} flexDirection="row" gap={1} alignItems="center">
              <Box flexDirection="row" columnGap="sm">
                {PARK_CHOICES.map(([value, word]) => choice(i, value, word))}
              </Box>
              <Box flexShrink={1}>
                <Text dimColor={chosen[i] === 'drop'}>{rich(itemText(item), undefined, chosen[i] === 'drop')}</Text>
              </Box>
              {typeof item !== 'string' && costOf(item.cost, item.effort, `park-${bi}-${i}`, INK.you)}
            </Box>
          ))}
        </Box>
        <Text dimColor size="footnote">Anything without a pick stays parked.</Text>
        {tileRow(n, [{ line, label: 'Send these' }])}
      </Box>,
      `park-${bi}`,
    )
  }

  // "Then Claude" closes the card, under the questions, whichever lanes block it came from.
  const nextLine = () => {
    const next = card.blocks.flatMap(b =>
      b.type === 'lanes' ? b.lanes.filter(l => l.state === 'next').flatMap(l => l.items) : [],
    )
    if (next.length === 0) return null

    return (
      <Text>
        <Text color={INK.next}>↳ Then Claude: </Text>
        <Text dimColor>{next.map(itemText).join('; then ')}</Text>
      </Text>
    )
  }

  // Whether you can walk away: a door for safe to stop, an hourglass for work running on,
  // peach (as a heads-up) for don't go yet. Bold leads stay full strength.
  const exitLine = () => {
    const x = card.blocks.find((b): b is Extract<Block, { type: 'exit' }> => b.type === 'exit')
    if (!x) return null
    const mark = { idle: { glyph: '⇥', color: INK.done }, next: { glyph: '⧗', color: INK.next }, stop: { glyph: '⚠', color: HEADS_UP } }[x.state]

    return (
      <Box flexDirection="row" gap={1}>
        <Text color={mark.color}>{mark.glyph}</Text>
        <Box flexDirection="column" flexShrink={1}>
          <Text>{rich(x.text, x.state === 'stop' ? HEADS_UP : undefined)}</Text>
          {x.sub && <Text dimColor size="footnote">{rich(x.sub, undefined, true)}</Text>}
        </Box>
      </Box>
    )
  }

  // Where you left off: first under the header, as the original drew it. Labels in a dim column;
  // "Now" is the user's, in violet.
  const backPart = () => {
    const b = card.blocks.find((x): x is Extract<Block, { type: 'back' }> => x.type === 'back')
    if (!b) return null
    const row = (label: string, text: string, isYours = false) => (
      <Box key={`back-${label}`} flexDirection="row" gap={1}>
        <Box width={6} flexShrink={0}>
          <Text color={isYours ? INK.you : undefined} dimColor={!isYours} size="footnote">{label}</Text>
        </Box>
        <Box flexShrink={1}>
          <Text color={isYours ? INK.you : undefined} weight={isYours ? 'semibold' : 'regular'}>{rich(text)}</Text>
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" rowGap={GAP}>
        <Box flexDirection="row" gap={1}>
          <Text dimColor>↺ Where you left off</Text>
          <Box flexGrow={1} />
          {b.ago && <Text dimColor size="footnote">{b.ago}</Text>}
        </Box>
        {row('Doing', b.doing)}
        {row('Last', b.last)}
        {nowOf(card, b) && row('Now', nowOf(card, b) ?? '', true)}
      </Box>
    )
  }

  // A text line carries leading above and below its letters; a border starts at the box's edge.
  // So a bordered block gets that much room above and below, and every gap reads the same.
  const BORDERED = ['decide', 'ask', 'approve', 'reply', 'rank', 'park', 'step', 'checks', 'rows', 'pr', 'risk']
  const boxed = (b: Block, drawn: RenderChildren | null, bi: number) =>
    drawn !== null && BORDERED.includes(b.type) ? (
      <Box key={`boxed-${bi}`} flexDirection="column" marginY="xs">
        {drawn}
      </Box>
    ) : (
      drawn
    )

  const block = (b: Block, bi: number) => {
    switch (b.type) {
      case 'lanes':
        return lanes(b, bi)
      case 'checks':
        return checks(b, bi)
      case 'track':
        return track(b, bi)
      case 'tiles':
        return tiles(b, bi)
      case 'rows':
        return rows(b, bi)
      case 'win':
        return win(b, bi)
      case 'skip':
        return skip(b, bi)
      case 'later':
        return later(b, bi)
      case 'fold':
        return fold(b, bi)
      case 'chips':
        return chips(b, bi)
      case 'meta':
        return <Text key={`meta-${bi}`} dimColor size="footnote">{rich(b.text, undefined, true)}</Text>
      case 'park':
        return park(b, bi)
      case 'pr':
        return pr(b, bi)
      case 'env':
        return env(b, bi)
      case 'diff':
        return diff(b, bi)
      case 'proof':
        return proof(b, bi)
      case 'risk':
        return risk(b, bi)
      case 'git':
        return git(b)
      case 'cmd':
        return <el.Code source={b.cmd} language="shell" />
      case 'note':
        return note(b)
      case 'exit':
        return null // drawn last, above Then Claude
      case 'step':
        return step(b, bi)
      case 'back':
        return null // drawn first, under the header
      default:
        return questionsIn(b) > 0 ? questionsOf(b, bi) : null
    }
  }

  return (
    // One gap between every section, the same step as between lane lines (GAP), so a question box
    // sits as far from the line above it as the lines sit from each other. The terminal draws a
    // step down as no gap, so it keeps one blank row there.
    <Box flexDirection="column" borderStyle="round" borderColor="subtle" paddingX={2} paddingY={1} rowGap={e.surface === 'terminal' || e.surface === 'vscode' ? 1 : GAP}>
      <Box flexDirection="column" rowGap={GAP}>
        <Box flexDirection="row" gap={1} alignItems="center" flexWrap="wrap">
          <Text color={INK[state]}>●</Text>
          <Text color={INK[state]} weight="semibold">{WORD[state]}</Text>
          {card.tag && <Text color={INK[state] === 'inactive' ? undefined : INK[state]} dimColor={state === 'idle'}>· {card.tag}</Text>}
          <Text weight="semibold">{card.title}</Text>
          {card.project && <Text mono dimColor size="footnote">{card.project}</Text>}
          <Box flexGrow={1} />
          <Text dimColor size="footnote">{loadOf(card)}</Text>
        </Box>
        <Box paddingLeft={2}>
          <Text dimColor>{rich(card.about, undefined, true)}</Text>
        </Box>
      </Box>
      {/* Empty slots left out: the desktop spaces even a null child, which doubled some gaps. */}
      {/* Where you left off, progress since last look and the tracker lead; the rest keeps Claude's order. */}
      {[
        backPart(),
        ...card.blocks.map((b, i) => (b.type === 'win' || b.type === 'track' ? boxed(b, block(b, i), i) : null)),
        ...card.blocks.map((b, i) => (b.type === 'win' || b.type === 'track' ? null : boxed(b, block(b, i), i))),
        exitLine(),
        nextLine(),
      ].filter(x => x !== null && x !== undefined)}
    </Box>
  )
}
