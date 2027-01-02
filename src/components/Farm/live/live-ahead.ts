/** The texts of the coming week and the what-if. Pure functions, so they can be tested without the page. */
import type { WeekAhead, WhatIf } from '@/backend/farm.service'

type Model = WeekAhead['models'][number]

export const units = (n: number) => `${n} unit${n === 1 ? '' : 's'}`

const when = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const orders = (numbers: string[]) => numbers.map((n) => `#${n}`).join(', ')

export function roomText(m: Model) {
  if (!m.working) return 'No working printer'
  if (m.unitsLater) return `Full: ${units(m.unitsLater)} will not be done within the week`
  const length = `${Math.max(1, Math.round(m.printSeconds / 3600))} h`
  return m.room ? `Room for ${m.room} more print${m.room === 1 ? '' : 's'} of about ${length}` : 'Full'
}

/** "3 printers (P4 is out), 12 units to print, 2 of them without a file, done by Thu 8 Jan, 14:00" */
export function workText(m: Model) {
  const total = m.working + m.out.length
  const out = m.out.length ? ` (out: ${m.out.join(', ')})` : ''
  const work = m.units
    ? `${units(m.units)} to print${m.unitsNotReady ? `, ${m.unitsNotReady} not ready yet` : ''}`
    : 'nothing waiting'
  return `${total} printer${total === 1 ? '' : 's'}${out}, ${work}${m.busyUntil ? `, done by ${when(m.busyUntil)}` : ''}`
}

export function whatIfLines(w: WhatIf): string[] {
  const back = when(w.until)
  const lines = [
    ...w.late.map((r) => r.text),
    ...w.later.map((r) => `#${r.orderNumber} is late anyway, and then only printed about ${when(r.expectedAt)}`)
  ]
  if (w.rescued.length) lines.unshift(`${orders(w.rescued)} would make ${w.rescued.length === 1 ? 'its date' : 'their dates'}`)
  if (w.outNow) {
    lines.unshift(`${w.name} is out of use now. If it is back ${back}:`)
    if (!w.rescued.length) lines.push('No late order would make its date because of it.')
  } else {
    const n = w.late.length
    lines.unshift(
      n
        ? `${w.name} out until ${back}: ${n} order${n === 1 ? '' : 's'} would be late`
        : `${w.name} out until ${back}: no other order would be late`
    )
  }
  if (w.lateAnyway) lines.push(`Late either way: ${w.lateAnyway}`)
  return lines
}
