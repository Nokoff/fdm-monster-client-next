import { BaseService } from './base.service'
import { getBaseUri, getHttpClient } from '@/shared/http-client'

export type HeartfeltFileState =
  | 'none'
  | 'not_approved'
  | 'awaiting_checksum'
  | 'pending'
  | 'ready'
  | 'stale'
  | 'error'
  /** Sent back for a print fix on the website: the cached file must not be printed */
  | 'print_fix'

/** Something staff should check on a unit: a print fix while printing, an early print, an old file version... */
export interface HeartfeltUnitWarning {
  level: 'info' | 'warning' | 'error'
  code:
    | 'print_fix_while_printing'
    | 'printed_during_print_fix'
    | 'printed_early'
    | 'early_print'
    | 'old_file_version'
    | 'website_stage_mismatch'
    | 'file_check'
  message: string
}

/** Who started a unit before Ready to Print, and with what */
export interface HeartfeltEarlyPrint {
  by: string
  at: string
  stage: string
  fileVersion: number
  approved: boolean
  jobId: number
}

export interface HeartfeltFilament {
  slot: number
  color: string | null
  type: string | null
  grams: number | null
  paletteName: string | null
}

export interface HeartfeltUnit {
  ref: string
  orderId: string
  lineId: string
  sku: string | null
  itemName: string | null
  /** The product's short name on the website, when it has one */
  shortName?: string | null
  /** The text for the figurine's base, which usually names it */
  engraving?: string | null
  colourCount: number | null
  labelSeq: number | null
  fileBase: string
  stage: string
  personalisation: Record<string, unknown> | null
  removed: boolean
  printFile: {
    name: string
    version: number
    approved: boolean
    size_bytes?: number | null
    sha256?: string | null
    kind?: string | null
    printer_model?: string | null
  } | null
  fileState: HeartfeltFileState
  fileStorageId: string | null
  fileError: string | null
  filaments: HeartfeltFilament[]
  printerModel: string | null
  jobId: number | null
  jobStatus: string | null
  printStatus: 'printing' | 'printed' | 'failed' | null
  printerId: number | null
  printedFileName: string | null
  printedAt: string | null
  /** The unit's page in the website's Operations area (needs a staff sign-in there) */
  operationsUrl: string | null
  websiteStatus: HeartfeltWebsiteStatus | null
  /** print_file.version of the farm's downloaded copy */
  fileVersion: number | null
  printStartStage: string | null
  earlyPrint: HeartfeltEarlyPrint | null
  /** The printer the operator sent the file to from the slicer (dragged onto its Live card), until it starts */
  sentToPrinterId?: number | null
  sentToAt?: string | null
  /** Expected print time for a unit still to print: the file's slicer time, corrected by what the farm learned, else the farm's recent average */
  printSeconds?: number | null
  printSecondsFrom?: 'file' | 'average' | null
  /** How many times the slicer's time prints on its printer model take; 1 when not known yet */
  printTimeFactor?: number | null
  warnings: HeartfeltUnitWarning[]
  /** The product's checks still to tick before it prints; missing from older servers */
  openChecks?: string[]
  /** Which printer models take its colour count (each printer's colour range on the Farm page) */
  route?: HeartfeltUnitRoute
}

export interface HeartfeltUnitRoute {
  /** Colours the print uses: from the file when read, else the website's colour count */
  colours: number | null
  /** Printer model(s) whose colour range covers it, e.g. "Snapmaker U1" */
  label: string | null
  /** Why it cannot go there, e.g. sliced for another printer */
  problem: string | null
}

/** The newest print status event sent (or waiting to be sent) to the website for a unit */
export interface HeartfeltWebsiteStatus {
  status: 'printing' | 'printed' | 'failed'
  state: 'pending' | 'sent' | 'rejected'
  at: string
  stage: string | null
  error: string | null
  sentAt: string | null
  /** The website had already applied this event */
  duplicate: boolean
  /** Accepted but not applied, e.g. "older_than_last_event" */
  ignored: string | null
}

export interface HeartfeltOrder {
  id: string
  number: string
  version: number
  status: 'paid' | 'cancelled' | 'completed'
  customerName: string
  paidAt: string | null
  shipBy: string | null
  priority: string | null
  notes: string | null
  remoteUpdatedAt: string | null
  units: HeartfeltUnit[]
  progress: { units: number; ready: number; printing: number; printed: number }
}

export interface HeartfeltStatus {
  configured: boolean
  baseUrl: string | null
  cursor: string | null
  lastPollAt: string | null
  lastSuccessAt: string | null
  lastError: string | null
  paletteSize: number
  orders: number
  units: number
  statusSync?: { enabled: boolean; pending: number; rejected: number; lastSentAt: string | null; lastError: string | null }
}

export interface HeartfeltPollResult {
  configured: boolean
  received: number
  changed: number
  downloaded: number
  error: string | null
}

export interface PrinterSuggestion {
  printerId: number
  name: string
  suitable: boolean
  freeInSeconds: number | null
  matchedColours: number
  neededColours: number
  /** How many colours the print uses (the file's, or the website's count); 0 when unknown */
  colours: number
  missing: { color: string; type: string | null; paletteName: string | null }[]
  reasons: string[]
  score: number
}

/** A website unit worth printing next on a free printer, ranked by colours already loaded */
export interface NextPrintSuggestion {
  ref: string
  orderNumber: string
  customerName: string
  itemName: string | null
  /** The product's short name on the website, when it has one */
  shortName?: string | null
  /** The text for the figurine's base, which usually names it */
  engraving?: string | null
  shipBy: string | null
  /** The website marks the order as express */
  express?: boolean
  /** The order must have started printing by now to be ready before its ship-by day */
  lateToStart?: boolean
  operationsUrl: string | null
  /** The print file is an unsliced project that must be sliced before it can print */
  needsSlicing: boolean
  /** What does not look right about its file; missing from older servers */
  fileProblems?: string[]
  /** The product's checks nobody has ticked yet; missing from older servers */
  checks?: string[]
  matchedColours: number
  neededColours: number
  /** How many colours the print uses (the file's, or the website's count); 0 when unknown */
  colours: number
  missing: FilamentWant[]
  /** The printer's slots and the colour each needs for this print; empty when the print's colours are not known */
  slots?: SlotPlan[]
  /** The colours the print uses, as its file lists them */
  modelColours?: FilamentWant[]
  /** False when the file lists more colours than the print uses (an unsliced project): no swaps are worked out */
  coloursChecked?: boolean
  /** Loaded spools that may run out during the print, where the printer says what is left on them */
  shortages?: { label: string; color: string; paletteName: string | null; neededGrams: number; leftGrams: number }[]
  /** An express order on a printer that keeps failing, as no other can take it soon; missing from older servers */
  printerRisk?: string | null
  /** When it would run, started as soon as the printer is free and someone is there; null when not known (ISO) */
  expectedStart?: string | null
  expectedEnd?: string | null
  /** How long the printer then waits for someone to be there (working hours); 0 when the next print can follow */
  standsStillSeconds?: number | null
  /** Goes on after closing and ends around opening time or later */
  runsThroughNight?: boolean
  /** The print time is the farm's average, not the file's own */
  endEstimated?: boolean
}

export interface FilamentWant {
  color: string
  type: string | null
  paletteName: string | null
}

/** One of the printer's filament slots, and what the next print needs in it */
export interface SlotPlan {
  label: string
  /** Loaded now; null when empty */
  color: string | null
  type: string | null
  /** The palette colour the loaded spool snaps to */
  paletteName?: string | null
  loaded: boolean
  /** keep: holds a colour the print uses; swap: load `want` here; free: not used by the print */
  action: 'keep' | 'swap' | 'free'
  want: FilamentWant | null
}

/** Website order and units a printer's current file belongs to */
export interface FileOrderMatch {
  orderId: string
  orderNumber: string
  customerName: string
  shipBy: string | null
  matchedBy: 'ref' | 'label' | 'order'
  /** Whether the printer is on a figurine or on a base; null when the file name does not tell */
  part: 'figurine' | 'base' | null
  units: {
    ref: string
    itemName: string | null
    shortName?: string | null
    /** The text for the figurine's base, which usually names it */
    engraving?: string | null
    stage: string
    personalisation: Record<string, unknown> | null
    operationsUrl: string | null
    printStatus: string | null
    /** The website's current print file version */
    printFileVersion: number | null
    /** The version the printer's file holds, when its name tells */
    printingVersion: number | null
    warnings: HeartfeltUnitWarning[]
  }[]
}

/** What to check before a unit is printed */
export interface UnitChecklist {
  ref: string
  product: string | null
  /** The product's own checks; null when the website names no product */
  checks: string[] | null
  done: string[]
  doneBy: string | null
  doneAt: string | null
  /** The website's pre-print checklist; null while it does not send one */
  website: { enabled: boolean; checks: { text: string; help: string | null }[] } | null
}

export interface AssemblyOrder {
  orderNumber: string
  customerName: string
  shipBy: string | null
  express: boolean
  since: string | null
  units: { ref: string; name: string | null; stage: string; operationsUrl: string | null }[]
}

/** Orders with everything printed, and the bases still to print */
export interface Assembly {
  ready: AssemblyOrder[]
  bases: {
    ref: string
    orderNumber: string
    customerName: string
    shipBy: string | null
    express: boolean
    engraving: string | null
    state: 'to_print' | 'printing' | 'failed'
    printerId: number | null
    fileName: string
  }[]
}

const base = '/api/v2/integrations/heartfelt'

/** An order the server expects to miss its ship-by date */
export interface OrderRisk {
  orderId: string
  orderNumber: string
  express: boolean
  shipBy: string
  /** When its last unit should be printed; null when no working printer can take it */
  expectedAt: string | null
  cause: 'too_late' | 'queue' | 'not_ready' | 'no_printer' | 'printing'
  /** Why, in words */
  reason: string
  unitRef: string
  unitsLeft: number
}

export interface OrderForecast {
  at: string
  workingPrinters: number
  orders: OrderRisk[]
}

export class HeartfeltService extends BaseService {
  static async status() {
    return await this.get<HeartfeltStatus>(`${base}/status`)
  }

  static async sync() {
    return await this.post<HeartfeltPollResult>(`${base}/sync`)
  }

  static async orders(openOnly = false) {
    return await this.get<HeartfeltOrder[]>(`${base}/orders${openOnly ? '?open=true' : ''}`)
  }

  static async download(ref: string) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/download`)
  }

  static async queue(ref: string) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/queue`)
  }

  /** Admins only: start a unit before Ready to Print (the caller confirms with the user first) */
  static async printEarly(ref: string) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/print-early`)
  }

  static async setPrintStatus(ref: string, printStatus: 'printed' | 'failed' | null) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/print-status`, { printStatus })
  }

  static async assembly() {
    return await this.get<Assembly>(`${base}/assembly`)
  }

  /** The unit's base; the website is not told */
  static async setBaseStatus(ref: string, printStatus: 'printed' | 'failed' | null) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/base-status`, { printStatus })
  }

  static async checklist(ref: string) {
    return await this.get<UnitChecklist>(`${base}/units/${encodeURIComponent(ref)}/checklist`)
  }

  /** The whole list of ticked checks each time */
  static async setChecksDone(ref: string, checks: string[]) {
    return await this.post<UnitChecklist>(`${base}/units/${encodeURIComponent(ref)}/checklist`, { checks })
  }

  /** Changes the checks for every unit of this unit's product */
  static async setProductChecks(ref: string, checks: string[]) {
    return await this.post<UnitChecklist>(`${base}/units/${encodeURIComponent(ref)}/product-checks`, { checks })
  }

  /** Records the printer the unit was sent to from the slicer (null clears it); the farm sends nothing itself */
  static async setSentTo(ref: string, printerId: number | null) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/sent-to`, { printerId })
  }

  /** Downloads the unit's 3MF with the user's auth header and saves it via a temporary link */
  static async downloadFile(ref: string) {
    const http = await getHttpClient(true)
    const res = await http.get(`${base}/units/${encodeURIComponent(ref)}/file`, {
      responseType: 'blob',
      baseURL: await getBaseUri()
    })
    const disposition = String(res.headers?.['content-disposition'] ?? '')
    const name = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? `${ref}.3mf`
    const url = URL.createObjectURL(res.data as Blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }

  /** Object URL of the model picture in the unit's print file; the caller revokes it */
  static async thumbnailUrl(ref: string) {
    const response = await this.getDownload<ArrayBuffer>(`${base}/units/${encodeURIComponent(ref)}/thumbnail`)
    const type = String(response.headers['content-type'] ?? 'image/png')
    return URL.createObjectURL(new Blob([response.data], { type }))
  }

  /** Orders that will miss their ship-by date at the current pace, earliest ship-by first */
  static async atRisk() {
    return await this.get<OrderForecast>(`${base}/at-risk`)
  }

  /** Keyed by printer id: the best units to print next on each online printer, busy or not */
  static async nextPrints() {
    return await this.get<Record<number, NextPrintSuggestion[]>>(`${base}/next-prints`)
  }

  static async suggestions(ref: string) {
    return await this.get<PrinterSuggestion[]>(`${base}/units/${encodeURIComponent(ref)}/suggestions`)
  }
}
