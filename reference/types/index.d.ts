// What the latest card has written into the message box: one line per question number.
export type Picks = { card: string; lines: Record<string, string> }

declare module 'claude-code' {
  interface PluginState {
    'session-card': {
      // The card whose tiles respond to presses; null once you send (older cards lock).
      active: Shaped<string | null>
      picks: Shaped<Picks | null>
      // Cards whose done list is unfolded.
      open: Shaped<string[]>
      // A step's ticked checks, by card: local only, never sent.
      ticked: Shaped<Record<string, number[]>>
      // A rank's current order (item indexes), by card: moved with the arrows, sent with its tile.
      ranked: Shaped<Record<string, number[]>>
      // A park's choice per item ('now', 'park', 'drop' or '' for none yet), by card.
      parked: Shaped<Record<string, string[]>>
    }
  }
}
