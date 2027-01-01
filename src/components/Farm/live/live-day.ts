/** The Today menu's words. Pure functions, so they can be tested without the page. */
import type { DayPlan } from '@/backend/farm.service'
import { basicColourName } from './live-model'

type Print = DayPlan['printers'][number]['prints'][number]
type Colour = { color: string; paletteName: string | null }

export const colourName = (c: Colour) => c.paletteName ?? basicColourName(c.color) ?? c.color

export const swapCount = (plan: DayPlan) =>
  plan.printers.reduce((n, d) => n + d.prints.reduce((m, p) => m + p.swaps.length, 0), 0)

/** The spools to get ready, with how often each is loaded */
export function spoolsToFetch(plan: DayPlan) {
  const spools = new Map<string, { name: string; color: string; times: number }>()
  for (const d of plan.printers) {
    for (const p of d.prints) {
      for (const { load } of p.swaps) {
        const name = [colourName(load), load.type].filter(Boolean).join(' ')
        const spool = spools.get(name) ?? { name, color: load.color, times: 0 }
        spool.times++
        spools.set(name, spool)
      }
    }
  }
  return [...spools.values()].sort((a, b) => b.times - a.times || a.name.localeCompare(b.name))
}

/** What to know about a print besides its swaps */
export function printNotes(p: Print): string[] {
  const notes = p.shortages.map(
    (s) => `${s.paletteName ?? s.label} may run out: needs ${s.neededGrams} g, about ${s.leftGrams} g left`
  )
  if (p.needsSlicing) notes.push('Slice it first')
  if (!p.coloursKnown) notes.push('Colours not known yet')
  return notes
}
