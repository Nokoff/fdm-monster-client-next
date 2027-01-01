/** The Week menu's table. Pure functions, so they can be tested without the page. */
import type { WeekFigures } from '@/backend/farm.service'

export interface WeekRow {
  label: string
  detail?: string
  current: string
  last: string
  /** The first of the causes of lost time: a line goes above it */
  firstLost?: boolean
}

type WeekTime = NonNullable<WeekFigures['time']>

const NOT_KNOWN = '–'
const hours = (seconds: number) => (seconds > 0 && seconds < 1800 ? '< 1 h' : `${Math.round(seconds / 3600)} h`)

export function weekRows(current: WeekFigures, last: WeekFigures): WeekRow[] {
  const row = (label: string, of: (w: WeekFigures) => string, detail?: string): WeekRow => ({
    label,
    detail,
    current: of(current),
    last: of(last)
  })
  const time = (of: (t: WeekTime) => string) => (w: WeekFigures) => (w.time ? of(w.time) : NOT_KNOWN)
  const late = current.orders.late.map((n) => `#${n}`).join(', ')

  // This week's worst first, then what only last week had
  const causes = new Map<string, { label: string; worst?: string }>()
  for (const l of current.time?.lost ?? []) causes.set(l.cause, { label: l.label, worst: l.printers[0]?.name })
  for (const l of last.time?.lost ?? []) if (!causes.has(l.cause)) causes.set(l.cause, { label: l.label })

  return [
    row(
      'Orders printed before their ship-by day',
      (w) => (w.orders.due ? `${w.orders.inTime} of ${w.orders.due}` : NOT_KNOWN),
      late ? `Not in time this week: ${late}` : undefined
    ),
    row('Prints finished', (w) => String(w.prints.finished)),
    row('Prints failed', (w) => String(w.prints.failed)),
    row('Hours printed', time((t) => `${hours(t.printingSeconds)} (${t.printingPercent}%)`)),
    ...[...causes].map(([cause, { label, worst }], i) => ({
      ...row(
        `Lost: ${label.charAt(0).toLowerCase()}${label.slice(1)}`,
        time((t) => hours(t.lost.find((l) => l.cause === cause)?.seconds ?? 0)),
        worst ? `Most this week: ${worst}` : undefined
      ),
      firstLost: i === 0
    }))
  ]
}

/** The day the hours count from, when that is inside these two weeks */
export function countedSince(current: WeekFigures, last: WeekFigures): string | null {
  const since = last.time ? last.time.since : current.time?.since
  return since ? new Date(`${since}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' }) : null
}
