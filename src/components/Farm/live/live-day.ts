/** The Today menu's words. Pure functions, so they can be tested without the page. */
import type { DayPlan, FilamentNeed } from '@/backend/farm.service'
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

const weight = (grams: number) => (grams >= 1000 ? `${(grams / 1000).toFixed(1)} kg` : `${grams} g`)
const units = (n: number) => `${n} unit${n === 1 ? '' : 's'}`

/** "1.2 kg, 400 g on loaded spools" */
export function neededText(f: FilamentNeed['filaments'][number]) {
  const extra = f.unitsWithoutGrams ? `${f.grams ? ' + ' : ''}${units(f.unitsWithoutGrams)} not sliced` : ''
  const loaded = f.loadedGrams === null ? '' : `, ${weight(f.loadedGrams)} on loaded spools`
  return `${f.grams ? weight(f.grams) : ''}${extra}${loaded}`
}

export const needNote = (need: FilamentNeed) =>
  `Compare it with what is on your shelf.${need.unitsUnknown ? ` ${units(need.unitsUnknown)} not counted: colours not known yet.` : ''}`
