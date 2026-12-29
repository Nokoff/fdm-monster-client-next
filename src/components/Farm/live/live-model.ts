import type { LiveFilamentSlot, LivePrinter } from '@/backend/farm.service'
import type { FileOrderMatch, HeartfeltOrder, HeartfeltUnit, NextPrintSuggestion, OrderRisk } from '@/backend/heartfelt.service'
import { isBambuType } from '@/shared/printer-types.constants'
import { STAGES, stageLabel } from '../heartfelt-stages'

/**
 * Display logic for the Live page, kept apart from the components so the cards, the overview strip and the alert
 * panel all agree on what a printer's status is and what needs someone.
 */

/** One status per printer, each with its own colour (see the --lv-* tokens in LiveView) */
export type DisplayStatus =
  | 'printing'
  | 'heating'
  | 'paused'
  | 'complete'
  | 'idle'
  | 'cancelled'
  | 'error'
  | 'offline'
  | 'disabled'
  | 'unknown'

export interface StatusStyle {
  label: string
  icon: string
  /** Token name: green, blue, amber, orange, teal, red, grey, muted */
  tone: 'green' | 'blue' | 'amber' | 'orange' | 'teal' | 'red' | 'grey' | 'muted'
}

export const STATUS_STYLES: Record<DisplayStatus, StatusStyle> = {
  printing: { label: 'Printing', icon: 'print', tone: 'green' },
  heating: { label: 'Heating', icon: 'local_fire_department', tone: 'blue' },
  paused: { label: 'Paused', icon: 'pause_circle', tone: 'amber' },
  complete: { label: 'Finished', icon: 'task_alt', tone: 'amber' },
  idle: { label: 'Idle', icon: 'radio_button_unchecked', tone: 'grey' },
  cancelled: { label: 'Cancelled', icon: 'cancel', tone: 'grey' },
  error: { label: 'Error', icon: 'error', tone: 'red' },
  offline: { label: 'Offline', icon: 'cloud_off', tone: 'muted' },
  disabled: { label: 'Disabled', icon: 'block', tone: 'muted' },
  unknown: { label: 'Unknown', icon: 'help', tone: 'muted' }
}

/** The unit a printer takes next: the first one sent to it from the slicer, else its Print next suggestion */
export interface NextUnit {
  ref: string
  orderNumber: string
  needsSlicing: boolean
}

/**
 * What a finished or idle printer needs while work is waiting, and how loudly. Orange, not red, for a finished one:
 * red stays for faults. A cancelled print leaves something on the bed too, so it counts as finished here. With the printer's next unit known, the text says which one, and whether it needs slicing
 * first; otherwise it counts the units waiting at Ready to Print.
 */
export function turnaroundPriority(
  status: DisplayStatus,
  hasWaitingWork: boolean,
  next: NextUnit | null = null,
  waiting = 0
) {
  if (!hasWaitingWork && !next) return undefined
  const unit = next ? `#${next.orderNumber} ${shortUnit(next.ref)}` : null
  const backlog = waiting ? `${waiting} waiting at Ready to Print` : 'work is waiting'
  if (needsBedCleared(status)) {
    return { tone: 'orange', action: `Clear the bed · ${unit ? `next: ${unit}` : backlog}` } as const
  }
  if (status === 'idle') {
    if (!unit) return { tone: 'amber', action: `Start the next job · ${backlog}` } as const
    return { tone: 'amber', action: next!.needsSlicing ? `Slice and send ${unit}` : `Start ${unit}` } as const
  }
}

/** The last print, whole or partial, is still on the plate */
export function needsBedCleared(status: DisplayStatus) {
  return status === 'complete' || status === 'cancelled'
}

export function isHeating(t: { current: number | null; target: number | null }) {
  return !!t.target && t.current !== null && t.target - t.current > 5
}

export function displayStatus(p: LivePrinter): DisplayStatus {
  if (!p.enabled) return 'disabled'
  if (!p.online || p.state === 'offline') return 'offline'
  if (p.state === 'printing') {
    // Still warming up at the start of the job: the printer reports printing but nothing is laid down yet
    const early = (p.progress ?? 0) < 1
    if (early && p.temperatures.some(isHeating)) return 'heating'
    return 'printing'
  }
  // The printer keeps saying "complete" or "cancelled" until the next print; once the bed is marked clear it is ready
  if ((p.state === 'complete' || p.state === 'cancelled') && p.bedClear) return 'idle'
  return p.state
}

/** Printer paused itself (runout, fault) or stopped with an error: shown as a band across the camera */
export function pauseError(p: LivePrinter): { title: string; message: string } | null {
  if (!p.online) return null
  if (p.state === 'paused' && p.stateMessage) {
    return {
      title: p.printerState === 'error' ? 'Paused: printer error' : 'Paused by the printer',
      message: p.stateMessage
    }
  }
  if (p.state === 'error') return { title: 'Printer error', message: p.stateText || p.error || 'The printer reported an error' }
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------------------------------------------

/** critical: hardware fault / needs someone now (red); warning: workflow or operational (amber); info (blue) */
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertKind = 'hardware' | 'workflow' | 'operational' | 'info'

export const SEVERITY_RANK: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 }

export interface LiveAlert {
  /** Stable while the same issue lasts: used for acknowledging and for "first seen" */
  id: string
  severity: AlertSeverity
  kind: AlertKind
  printerId: number | null
  printerName: string
  orderNumber: string | null
  unit: string | null
  title: string
  detail: string | null
  action: string
  url: string | null
}

export function shortUnit(ref: string) {
  return ref.replace(/^ORD-\d+-/, '#')
}

/** What an offline printer was printing when it was last heard from; it may well still be printing */
export function lastPrintText(p: LivePrinter, now: number): string | null {
  const last = p.lastPrint
  if (!last || p.online) return null
  const seenAt = Date.parse(last.seenAt)
  const name = printingName(last.order) ?? (last.fileName ? cleanFileName(last.fileName) : 'a print')
  const at = last.progress === null ? '' : ` at ${Math.floor(last.progress)}%`
  const text = `Was printing ${name}${at}, last seen ${eta(seenAt, 0)}`
  if (last.remainingSeconds === null) return text
  const left = seenAt + last.remainingSeconds * 1000 - now
  return left > 0 ? `${text}. Due ~${eta(now, left / 1000)} if it kept going` : `${text}. Should be done by now if it kept going`
}

/** What needs someone on this printer, most serious first. Disabled printers raise nothing. */
export function alertsFor(p: LivePrinter, now = Date.now()): LiveAlert[] {
  if (!p.enabled) return []
  const base = { printerId: p.printerId, printerName: p.name, orderNumber: p.order?.orderNumber ?? null }
  const firstUrl = p.order?.units.find((u) => u.operationsUrl)?.operationsUrl ?? null
  const out: LiveAlert[] = []

  if (!p.online || p.state === 'offline') {
    const lost = lastPrintText(p, now)
    out.push({
      ...base,
      orderNumber: p.lastPrint?.order?.orderNumber ?? null,
      id: `${p.printerId}:offline`,
      severity: lost ? 'critical' : 'warning',
      kind: 'operational',
      unit: null,
      title: lost ? 'Offline during a print' : 'Offline',
      detail: lost ?? p.error,
      action: 'Check the printer is powered on and on the network',
      url: null
    })
    return out
  }

  if (p.state === 'error') {
    out.push({
      ...base,
      id: `${p.printerId}:error:${p.stateText ?? p.error ?? ''}`,
      severity: 'critical',
      kind: 'hardware',
      unit: null,
      title: 'Printer error',
      detail: p.stateText || p.error,
      action: isBambuType(p.printerType)
        ? 'Clear the fault at the printer, then restart the print or press Bed cleared on its card'
        : 'Clear the fault at the printer, then restart the print',
      url: null
    })
  } else if (p.state === 'paused') {
    if (p.stateMessage && p.printerState === 'error') {
      out.push({
        ...base,
        id: `${p.printerId}:pause-error:${p.stateMessage}`,
        severity: 'critical',
        kind: 'hardware',
        unit: null,
        title: 'Paused by a printer error',
        detail: p.stateMessage,
        action: 'Fix the fault at the printer, then resume',
        url: null
      })
    } else if (p.stateMessage) {
      out.push({
        ...base,
        id: `${p.printerId}:pause-printer:${p.stateMessage}`,
        severity: 'warning',
        kind: 'operational',
        unit: null,
        title: 'Paused by the printer',
        detail: p.stateMessage,
        action: 'Sort it out at the printer (e.g. load filament), then resume',
        url: null
      })
    } else {
      out.push({
        ...base,
        id: `${p.printerId}:paused`,
        severity: 'warning',
        kind: 'operational',
        unit: null,
        title: 'Paused',
        detail: p.stateText,
        action: 'Resume when ready, or stop the print',
        url: null
      })
    }
  } else if (p.state === 'unknown') {
    out.push({
      ...base,
      id: `${p.printerId}:unknown`,
      severity: 'warning',
      kind: 'operational',
      unit: null,
      title: 'Status unknown',
      detail: p.stateText,
      action: 'Check the printer connection',
      url: null
    })
  }

  // Website workflow warnings: never red, they are about the process, not the machine
  for (const u of p.order?.units ?? []) {
    for (const w of u.warnings ?? []) {
      out.push({
        ...base,
        id: `${p.printerId}:${u.ref}:${w.code}`,
        severity: w.level === 'info' ? 'info' : 'warning',
        kind: w.level === 'info' ? 'info' : 'workflow',
        unit: shortUnit(u.ref),
        title: workflowTitle(w.code, w.message),
        detail: w.message,
        action: workflowAction(w.code),
        url: u.operationsUrl ?? firstUrl
      })
    }
  }

  if (p.state === 'complete' && !p.bedClear) {
    out.push({
      ...base,
      id: `${p.printerId}:complete:${p.fileName ?? ''}`,
      severity: 'info',
      kind: 'info',
      unit: null,
      title: 'Finished',
      detail: null,
      action: 'Clear the bed and start the next print',
      url: firstUrl
    })
  }

  // Website level 'error' warnings sort ahead of other amber ones
  const levelRank = (a: LiveAlert) =>
    SEVERITY_RANK[a.severity] * 10 + (a.kind === 'hardware' ? 0 : a.kind === 'operational' ? 1 : 2)
  return out.sort((a, b) => levelRank(a) - levelRank(b))
}

function workflowTitle(code: string, message: string) {
  switch (code) {
    case 'printed_early':
      return 'Printed before Ready to Print'
    case 'early_print':
      return 'Started before Ready to Print'
    case 'old_file_version':
      return 'Old file version'
    case 'website_stage_mismatch':
      return 'Website stage mismatch'
    case 'print_fix_while_printing':
      return 'Sent back for a print fix while printing'
    case 'printed_during_print_fix':
      return 'Printed during a print fix'
    default:
      return message
  }
}

function workflowAction(code: string) {
  switch (code) {
    case 'printed_early':
    case 'early_print':
      return 'Check the unit was approved before using this print'
    case 'old_file_version':
      return 'Check the print matches the latest file on the website'
    case 'website_stage_mismatch':
      return 'Check the unit stage on the website'
    case 'print_fix_while_printing':
    case 'printed_during_print_fix':
      return 'Check the print fix on the website before using this print'
    default:
      return 'Review in Operations'
  }
}

/**
 * Which alerts to remember although they are not showing: those of a printer that is offline or not answering
 * properly. It says nothing about them until it is back, and then they are the same issue, not a new one.
 */
export function heldAlerts(currentIds: Iterable<string>): (id: string) => boolean {
  const away: string[] = []
  for (const id of currentIds) {
    const m = /^(\d+:)(offline|unknown)$/.exec(id)
    if (m) away.push(m[1])
  }
  return (id) => away.some((prefix) => id.startsWith(prefix))
}

export const AT_RISK_ID = 'orders:at-risk:'
/** Orders named in the alert; the rest are counted */
const AT_RISK_NAMED = 8

/**
 * The alert's id holds its orders. An earlier id that already covers them all is kept, so an order that ships does not
 * bring an acknowledged alert back, while an order that joins does.
 */
export function atRiskId(risks: OrderRisk[], earlier: string[]): string {
  const orders = risks.map((r) => r.orderNumber).sort()
  const covers = (id: string) => {
    const known = id.slice(AT_RISK_ID.length).split(',')
    return id.startsWith(AT_RISK_ID) && orders.every((o) => known.includes(o))
  }
  return earlier.find(covers) ?? AT_RISK_ID + orders.join(',')
}

/** One alert for all the orders that will miss their ship-by date, so a busy week does not bury the printers' alerts */
export function atRiskAlert(risks: OrderRisk[], now: number, id = atRiskId(risks, [])): LiveAlert | null {
  if (!risks.length) return null
  const named = risks.slice(0, AT_RISK_NAMED).map((r) => {
    const at = r.expectedAt ? new Date(r.expectedAt) : null
    const printed = at
      ? `, printed ~${at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ${clockTime(at.getTime())}`
      : ''
    return `#${r.orderNumber} ship by ${shipByText(r.shipBy, now)?.text ?? r.shipBy}${printed} (${r.reason})`
  })
  if (risks.length > AT_RISK_NAMED) named.push(`and ${risks.length - AT_RISK_NAMED} more`)
  return {
    id,
    severity: 'warning',
    kind: 'workflow',
    printerId: null,
    printerName: 'Orders',
    orderNumber: null,
    unit: null,
    title: risks.length === 1 ? '1 order will miss its ship-by date' : `${risks.length} orders will miss their ship-by date`,
    detail: named.join(' · '),
    action: 'Print these first, get their files ready, or agree a new date with the customer',
    url: null
  }
}

/** The alerts someone has to act on now: red ones, orders that will be late, and a paused printer, which stands still until it is seen to */
export function needsSomeoneNow(a: LiveAlert): boolean {
  return a.severity === 'critical' || a.id.startsWith(AT_RISK_ID) || /^\d+:(paused$|pause-printer:)/.test(a.id)
}

/** Worst severity among the alerts that are still showing (info does not count as attention) */
export function worstSeverity(alerts: LiveAlert[]): AlertSeverity | null {
  let worst: AlertSeverity | null = null
  for (const a of alerts) if (worst === null || SEVERITY_RANK[a.severity] < SEVERITY_RANK[worst]) worst = a.severity
  return worst
}

// ---------------------------------------------------------------------------------------------------------------
// Next print readiness (only what the website integration actually tells us)
// ---------------------------------------------------------------------------------------------------------------

export type Readiness = 'express' | 'late' | 'ready' | 'filament_changes' | 'colours_unknown'

export interface ReadinessBadge {
  key: Readiness
  label: string
  tone: StatusStyle['tone']
  icon: string
}

/** The server matched the print to the printer's slots: the swap plan's Model and Printer columns show each swap */
export function hasSwapPlan(s: NextPrintSuggestion) {
  return !!s.slots?.length
}

/** `withPlan`: the swap plan shows beside the badges, so the filament changes are not counted again */
export function readinessOf(s: NextPrintSuggestion, withPlan = false): ReadinessBadge[] {
  const out: ReadinessBadge[] = []
  if (s.missing.length && !(withPlan && hasSwapPlan(s))) {
    out.push({
      key: 'filament_changes',
      label: `${s.missing.length} filament change${s.missing.length === 1 ? '' : 's'}`,
      tone: 'amber',
      icon: 'swap_horiz'
    })
  }
  if (!s.colours && !s.neededColours) out.push({ key: 'colours_unknown', label: 'Colours unknown', tone: 'grey', icon: 'help' })
  // An unsliced file can't print yet, so it is never called ready
  if (!out.length && !s.needsSlicing && !s.missing.length) out.push({ key: 'ready', label: 'Ready to print', tone: 'green', icon: 'check_circle' })
  if (s.lateToStart) out.unshift({ key: 'late', label: 'Late to start', tone: 'red', icon: 'alarm_off' })
  if (s.express) out.unshift({ key: 'express', label: 'Express', tone: 'red', icon: 'bolt' })
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------------------------------------------

export function duration(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return m ? `${m}m` : '<1m'
}

export function clockTime(ms: number) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function eta(now: number, remainingSeconds: number) {
  const done = new Date(now + remainingSeconds * 1000)
  const sameDay = done.toDateString() === new Date(now).toDateString()
  const time = clockTime(done.getTime())
  return sameDay ? time : `${done.toLocaleDateString([], { weekday: 'short' })} ${time}`
}

export function cleanFileName(name: string) {
  return name
    .split('/')
    .pop()!
    .replace(/\.(gcode\.3mf|3mf|gcode|bgcode)$/i, '')
}

/**
 * A short name for what a printer is printing: the base engraving of its unit (or units), else the product.
 * Null when the file matches no unit, so the file name has to do.
 */
export function printingName(order: FileOrderMatch | null | undefined): string | null {
  const names = (order?.units ?? []).map((u) => u.engraving || u.shortName || u.itemName).filter(Boolean)
  return [...new Set(names)].join(' · ') || null
}

/**
 * A single-colour printer shows only the spool feeding the nozzle, not every AMS tray. With none in the nozzle it
 * shows the loaded trays instead: the AMS feeds any of them by itself, and colour matching counts them all.
 */
export function shownSlots(p: LivePrinter): LiveFilamentSlot[] {
  if (!p.singleColour) return p.filaments
  const inNozzle = p.filaments.filter((f) => f.inNozzle)
  return inNozzle.length ? inNozzle : p.filaments.filter((f) => f.loaded)
}

/** Whether a single-colour printer is showing its AMS trays because nothing is in the nozzle */
export function noSpoolInNozzle(p: LivePrinter) {
  return p.singleColour && !p.filaments.some((f) => f.inNozzle)
}

/**
 * A ship-by date the same way everywhere on the page: "16 Dec", with the year when it is not this year. Overdue is
 * red, due within two days amber. Dates are calendar days (the website sends YYYY-MM-DD), compared in local time.
 */
export function shipByText(value: string | null | undefined, now: number): { text: string; tone: StatusStyle['tone'] | null; title: string } | null {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return { text: value, tone: null, title: `Ship by ${value}` }
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
  const text = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {})
  })
  const when =
    days < 0 ? `${-days} day${days === -1 ? '' : 's'} overdue` : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
  return { text, tone: days < 0 ? 'red' : days <= 2 ? 'amber' : null, title: `Ship by ${value} (${when})` }
}

/** "2d 5h", "5h 12m" or "42m" */
export function shortDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const d = Math.floor(minutes / 1440)
  const h = Math.floor((minutes % 1440) / 60)
  const m = minutes % 60
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}

/**
 * Countdown to the latest time a unit can start printing and still be done before its ship-by day: the start of
 * the ship-by date (local time) less its print time. Red once that time has passed, amber inside the last day.
 */
export function startByCountdown(
  shipBy: string | null | undefined,
  printSeconds: number | null | undefined,
  printSecondsFrom: 'file' | 'average' | null | undefined,
  now: number
): { text: string; tone: StatusStyle['tone'] | null; title: string; late: boolean } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(shipBy ?? '')
  if (!m || !printSeconds || printSeconds <= 0) return null
  const shipDay = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime()
  const startBy = shipDay - printSeconds * 1000
  const left = startBy - now
  const at = new Date(startBy).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
  const source = printSecondsFrom === 'file' ? "the file's slicer time" : 'the average of recent figurine prints'
  const title = `Start by ${at} to finish before the ship-by day. Print time about ${shortDuration(printSeconds * 1000)}, from ${source}.`
  if (left <= 0) return { text: `${shortDuration(-left)} late to start`, tone: 'red', title, late: true }
  return { text: `Start in ${shortDuration(left)}`, tone: left < 86_400_000 ? 'amber' : null, title, late: false }
}

/** Bed and the nozzle in use; everything else goes in the tooltip */
export function splitTemperatures(p: LivePrinter) {
  const temps = p.temperatures
  const bed = temps.find((t) => /bed/i.test(t.name)) ?? null
  const nozzles = temps.filter((t) => /^nozzle$|^T\d+$/i.test(t.name))
  const activeLabel = p.filaments.find((f) => f.active)?.label
  const nozzle =
    nozzles.find((t) => t.name === activeLabel) ?? nozzles.find((t) => (t.target ?? 0) > 0) ?? nozzles[0] ?? null
  const rest = temps.filter((t) => t !== bed && t !== nozzle)
  return { bed, nozzle, rest }
}

export function tempText(t: { name: string; current: number | null; target: number | null }) {
  return `${t.name} ${t.current ?? '–'}°${t.target ? ` / ${t.target}°` : ''}`
}

// ---------------------------------------------------------------------------------------------------------------
// Ready-to-print queue (website units waiting for a printer)
// ---------------------------------------------------------------------------------------------------------------

/** A website unit at Ready to Print that is not printed, queued or on a printer yet */
export interface ReadyQueueEntry {
  ref: string
  orderNumber: string
  customerName: string
  itemName: string | null
  shortName: string | null
  /** The text for the figurine's base, which usually names it */
  engraving: string | null
  shipBy: string | null
  express: boolean
  operationsUrl: string | null
  /** The farm has downloaded the 3MF, so it can be downloaded from here */
  fileReady: boolean
  fileStorageId: HeartfeltUnit['fileStorageId']
  fileState: HeartfeltUnit['fileState']
  needsSlicing: boolean
  /** Printer the colour count sends it to, e.g. "Snapmaker U1" */
  goesTo: string | null
  /** Why it cannot go there yet, e.g. sliced for another printer */
  routeProblem: string | null
  colours: number
  /** Printed before and failed: this one is a reprint */
  reprint: boolean
  /** Sent back to the artist for a print fix: it prints again once the fixed file is back at Ready to Print */
  printFix: boolean
  /** The printer it was sent to from the slicer (dropped on that printer's Live card), until it starts */
  sentToPrinterId: number | null
  printSeconds: number | null
  printSecondsFrom: 'file' | 'average' | null
}

/** Drag-and-drop payload type for a Ready to Print unit (the value is its ref) */
export const UNIT_DRAG_TYPE = 'application/x-farm-unit'

export function isUnitDrag(e: DragEvent): boolean {
  return !!e.dataTransfer && Array.from(e.dataTransfer.types).includes(UNIT_DRAG_TYPE)
}

export function startUnitDrag(e: DragEvent, ref: string) {
  if (!e.dataTransfer) return
  e.dataTransfer.setData(UNIT_DRAG_TYPE, ref)
  e.dataTransfer.setData('text/plain', ref)
  e.dataTransfer.effectAllowed = 'move'
}

const ACTIVE_JOB = ['QUEUED', 'PRINTING', 'PAUSED']

/**
 * The units the website says are Ready to Print, in the order they should go: express first, then the earliest
 * ship-by date, then the order paid first, then the unit's place in the order. Units already printed, in the
 * farm queue or on a printer are left out. Units at Print Fix are in too, like a reprint: they print again once
 * the artist's fixed file is back, even if the broken one was printed already. A unit whose print failed is a reprint,
 * also while the website still has it at Printing.
 */
export function readyQueue(orders: HeartfeltOrder[], onPrinter: Set<string>): ReadyQueueEntry[] {
  const rows: (ReadyQueueEntry & { paidAt: string; seq: number })[] = []
  for (const o of orders) {
    if (o.status !== 'paid') continue
    for (const u of o.units) {
      const printFix = u.stage === 'print_fix'
      const failedPrint = u.stage === 'printing' && u.printStatus === 'failed'
      if (u.removed || (u.stage !== 'ready_for_print' && !printFix && !failedPrint)) continue
      if (u.printStatus === 'printing' || (u.printStatus === 'printed' && !printFix)) continue
      if (ACTIVE_JOB.includes(u.jobStatus ?? '') || onPrinter.has(u.ref)) continue
      rows.push({
        ref: u.ref,
        orderNumber: o.number,
        customerName: o.customerName,
        itemName: u.itemName,
        shortName: u.shortName ?? null,
        engraving: u.engraving ?? null,
        shipBy: o.shipBy,
        express: o.priority === 'express',
        operationsUrl: u.operationsUrl,
        fileReady: u.fileState === 'ready' && !!u.fileStorageId,
        fileStorageId: u.fileState === 'ready' ? u.fileStorageId : null,
        fileState: u.fileState,
        needsSlicing: u.printFile?.kind === 'project',
        goesTo: u.route?.label ?? null,
        routeProblem: u.route?.problem ?? null,
        colours: u.route?.colours ?? u.colourCount ?? 0,
        reprint: u.printStatus === 'failed' && !printFix,
        printFix,
        sentToPrinterId: u.sentToPrinterId ?? null,
        printSeconds: u.printSeconds ?? null,
        printSecondsFrom: u.printSecondsFrom ?? null,
        paidAt: o.paidAt ?? '',
        seq: u.labelSeq ?? Number(u.ref.split('-').pop())
      })
    }
  }
  rows.sort(
    (a, b) =>
      Number(b.express) - Number(a.express) ||
      (a.shipBy ?? '9999').localeCompare(b.shipBy ?? '9999') ||
      a.paidAt.localeCompare(b.paidAt) ||
      a.orderNumber.localeCompare(b.orderNumber, undefined, { numeric: true }) ||
      a.seq - b.seq
  )
  return rows.map(({ paidAt: _p, seq: _s, ...r }) => r)
}

/** A website unit on a paid order that is still before Ready to Print (being designed, approved or prepared) */
export interface NotReadyEntry {
  ref: string
  orderNumber: string
  customerName: string
  itemName: string | null
  stage: string
  stageLabel: string
  stageTone: StatusStyle['tone']
  shipBy: string | null
  express: boolean
  operationsUrl: string | null
  colours: number
  printSeconds: number | null
  printSecondsFrom: 'file' | 'average' | null
}

/** Stages before Ready to Print, in workflow order (Print Fix is listed with Ready to Print) */
const NOT_READY_STAGES = Object.keys(STAGES).slice(0, Object.keys(STAGES).indexOf('print_fix'))

const STAGE_TONE: Record<string, StatusStyle['tone']> = {
  awaiting_approval: 'amber',
  changes_requested: 'orange',
  design_approved: 'teal',
  print_prep: 'teal',
  awaiting_print_approval: 'amber'
}

/**
 * Units on paid orders that are not at Ready to Print yet, nearest to it first (Print check, then Preparing
 * Print File, ...), then in the Ready to Print order: express, ship-by date, paid first, place in the order.
 * Units already printing or printed early, or in the farm queue or on a printer, are left out.
 */
export function notReadyQueue(orders: HeartfeltOrder[], onPrinter: Set<string>): NotReadyEntry[] {
  const rows: (NotReadyEntry & { step: number; paidAt: string; seq: number })[] = []
  for (const o of orders) {
    if (o.status !== 'paid') continue
    for (const u of o.units) {
      const step = NOT_READY_STAGES.indexOf(u.stage)
      if (u.removed || step < 0) continue
      if (u.printStatus === 'printing' || u.printStatus === 'printed') continue
      if (ACTIVE_JOB.includes(u.jobStatus ?? '') || onPrinter.has(u.ref)) continue
      rows.push({
        ref: u.ref,
        orderNumber: o.number,
        customerName: o.customerName,
        itemName: u.itemName,
        stage: u.stage,
        stageLabel: stageLabel(u.stage),
        stageTone: STAGE_TONE[u.stage] ?? 'grey',
        shipBy: o.shipBy,
        express: o.priority === 'express',
        operationsUrl: u.operationsUrl,
        colours: u.route?.colours ?? u.colourCount ?? 0,
        printSeconds: u.printSeconds ?? null,
        printSecondsFrom: u.printSecondsFrom ?? null,
        step,
        paidAt: o.paidAt ?? '',
        seq: u.labelSeq ?? Number(u.ref.split('-').pop())
      })
    }
  }
  rows.sort(
    (a, b) =>
      b.step - a.step ||
      Number(b.express) - Number(a.express) ||
      (a.shipBy ?? '9999').localeCompare(b.shipBy ?? '9999') ||
      a.paidAt.localeCompare(b.paidAt) ||
      a.orderNumber.localeCompare(b.orderNumber, undefined, { numeric: true }) ||
      a.seq - b.seq
  )
  return rows.map(({ step: _t, paidAt: _p, seq: _s, ...r }) => r)
}

/** Why a queued unit's 3MF cannot be downloaded yet, in plain words */
export function fileStateText(state: HeartfeltUnit['fileState']): string {
  switch (state) {
    case 'ready':
      return 'File ready'
    case 'pending':
    case 'awaiting_checksum':
      return 'Downloading from the website'
    case 'not_approved':
      return 'File not approved yet'
    case 'stale':
      return 'Newer file on the website'
    case 'error':
      return 'Download failed'
    case 'print_fix':
      return 'Sent back for a print fix'
    default:
      return 'No file yet'
  }
}

/** Toolhead indexes of slots named T0, T1…, the only ones the unload command can reach (Klipper, e.g. Snapmaker U1) */
export function swapExtruders(slots: { label: string }[]): number[] {
  return slots.flatMap((s) => {
    const m = /^T(\d+)$/.exec(s.label)
    return m ? [Number(m[1])] : []
  })
}

/**
 * A plain name for a colour with no palette name, e.g. a spool set by hand on the printer as #000000. Rough on
 * purpose: it only has to tell spools apart at a glance.
 */
export function basicColourName(hex: string | null | undefined): string | null {
  const m = /^#?([0-9a-f]{6})/i.exec(hex?.trim() ?? '')
  if (!m) return null
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (l < 0.12) return 'Black'
  if (l > 0.92) return 'White'
  if (s < 0.15) return l < 0.4 ? 'Dark grey' : 'Grey'
  let h = 0
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h = (h * 60 + 360) % 360
  if (h < 15 || h >= 345) return l > 0.7 ? 'Pink' : 'Red'
  if (h < 40) return l < 0.45 ? 'Brown' : l > 0.75 ? 'Beige' : 'Orange'
  if (h < 70) return l > 0.75 ? 'Cream' : 'Yellow'
  if (h < 170) return 'Green'
  if (h < 200) return 'Teal'
  if (h < 255) return 'Blue'
  if (h < 290) return 'Purple'
  return 'Pink'
}
