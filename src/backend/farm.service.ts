import type { FileOrderMatch } from './heartfelt.service'
import { BaseService } from './base.service'

export interface FarmPrinterStatus {
  printerId: number
  name: string
  printerType: number
  enabled: boolean
  connected: boolean
  connectionIssue?: string
  busy: boolean
  bedClear: boolean
  autoDispatch: boolean
  /** The fewest and most colours a print may use to go to this printer; null = no limit */
  minColours: number | null
  maxColours: number | null
  printerModel: string | null
  bedStateChangedAt: string | null
  bedStateReason: string | null
  queuedJobs: number
  matchingPoolJobs: number
  blockedReason: string | null
}

/** What the Farm page can change per printer */
export interface FarmPrinterSettings {
  autoDispatch?: boolean
  minColours?: number | null
  maxColours?: number | null
  printerModel?: string | null
}

export interface FarmPoolJob {
  id: number
  fileName: string
  queuePosition: number | null
  printerModel: string | null
  estimatedTimeSeconds: number | null
  filamentGrams: number | null
  currency: string
  estimatedCost: number | null
  suggestedPrice: number | null
  createdAt: string
}

export interface FarmCostSettings {
  currency: string
  filamentCostPerKg: number
  electricityCostPerKwh: number
  labourCostPerPrint: number
  failureMarkupPercent: number
  profitMarginPercent: number
  defaultPrinterPowerWatts: number
  defaultMachineHourlyRate: number
}

export interface CostBreakdown {
  currency: string
  quantity: number
  filamentGrams: number
  printHours: number
  filament: number
  electricity: number
  machine: number
  labour: number
  baseCost: number
  failureAllowance: number
  totalCost: number
  profit: number
  price: number
  unitCost: number
  unitPrice: number
}

export interface PowerLossResumeEvent {
  at: string
  printerId: number
  printerName: string
  action: 'restart' | 'restore' | 'gave-up' | 'error'
  message: string
}

export interface PowerLossResumeStatus {
  enabled: boolean
  /** Seconds the server waits before acting */
  delaySeconds: number
  /** Most recent actions, newest first */
  events: PowerLossResumeEvent[]
}

export interface TangleResumeStatus {
  enabled: boolean
  /** Seconds the server waits after the pause before resuming */
  delaySeconds: number
  /** Klipper printers and the toolhead indexes (extruder[N]) whose tangle alerts are auto-resumed */
  printers: { printerId: number; name: string; extruders: number[] }[]
  events: { at: string; printerId: number; printerName: string; action: 'resume' | 'gave-up' | 'left'; message: string }[]
}

/** The Snapmaker U1's camera AI checks, as set on the printer */
export interface AiDetectionState {
  /** All AI checks on the printer */
  enabled: boolean
  /** Spaghetti detection while printing */
  spaghetti: boolean
  /** Clear-bed check before a print */
  bedCheck: boolean
}

export interface AiDetectionPrinter {
  printerId: number
  name: string
  /** null while the printer can't be reached, or when it has no AI detection */
  detection: AiDetectionState | null
  /** Answered, but has no AI detection (not a U1) */
  unsupported: boolean
  error: string | null
}

export type LiveState = 'printing' | 'paused' | 'idle' | 'complete' | 'cancelled' | 'error' | 'offline' | 'unknown'

export interface LiveFilamentSlot {
  label: string
  color: string | null
  type: string | null
  name: string | null
  loaded: boolean
  active: boolean
  /** The spool feeding the nozzle, also while idle */
  inNozzle: boolean
  remainingPercent: number | null
}

/** critical: hardware fault / needs someone now (red); warning: workflow or operational (amber); info (blue) */
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertKind = 'hardware' | 'workflow' | 'operational' | 'info'

/** Something that needs someone, as the server worked it out */
export interface LiveAlert {
  /** Stable while the same issue lasts: used for acknowledging and for "since" */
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
  /** When it started; missing on the alerts the page itself adds (server unreachable, orders at risk) */
  since?: string
  /** Put off on every screen; missing on the alerts the page itself adds, which cannot be */
  snooze?: AlertSnooze | null
}

export interface AlertSnooze {
  /** ISO; null = until the alert is over */
  until: string | null
  reason: string
  by: string | null
  at: string
}

/** `opening` is the start of the next working day, `cleared` until the alert is over */
export type SnoozeFor = 'hour' | '4hours' | 'opening' | 'week' | 'cleared'

export interface LiveAlertSettings {
  /** Low utilisation alert: below this percentage of enabled printers printing while work waits (0 = off) */
  lowUseBelow: number
  /** ...for this many minutes in a row, so the gap between two jobs does not count */
  lowUseMinutes: number
  /** One reminder when a stopped printer still waits for someone after this many minutes (0 = never) */
  remindMinutes: number
}

export interface WeekAhead {
  until: string
  models: {
    printerModel: string | null
    working: number
    /** Names of the printers that are offline, in error or disabled */
    out: string[]
    units: number
    unitsNotReady: number
    busyUntil: string | null
    /** Units that will not be done within the week */
    unitsLater: number
    printSeconds: number
    /** How many more prints of that length fit in */
    room: number
  }[]
  unitsWithoutPrinter: number
}

export interface WhatIf {
  name: string
  until: string
  /** It is out of use now: the answer is about having it back then */
  outNow: boolean
  late: { orderNumber: string; text: string }[]
  later: { orderNumber: string; expectedAt: string; was: string }[]
  rescued: string[]
  lateAnyway: number
}

export interface LivePrinter {
  printerId: number
  name: string
  printerType: number
  enabled: boolean
  /** Kept for single-colour prints: show only the spool in the nozzle */
  singleColour: boolean
  online: boolean
  error: string | null
  state: LiveState
  stateText: string | null
  /** printing, paused (by a person or by the printer, e.g. filament runout) or error; null when no print is running */
  printerState: 'printing' | 'paused' | 'error' | null
  /** Why the printer paused itself or stopped with an error, as it reports it; null for a pause by a person */
  stateMessage: string | null
  fileName: string | null
  progress: number | null
  elapsedSeconds: number | null
  remainingSeconds: number | null
  layer: number | null
  totalLayers: number | null
  temperatures: { name: string; current: number | null; target: number | null }[]
  filaments: LiveFilamentSlot[]
  hasThumbnail: boolean
  camera: { id: number; sourceType: 'url' | 'bambu' | 'snapmaker'; streamURL: string | null } | null
  /** Website order and units the current file belongs to */
  order: FileOrderMatch | null
  /** Someone marked the bed clear since the last print ended; missing from older servers */
  bedClear?: boolean
  /** Jobs in the farm's queue this printer can take, by its model and colour range; missing from older servers */
  queuedJobs?: number
  /** On an offline printer that was in the middle of a print: what it was doing when last heard from */
  lastPrint?: LastPrint | null
  /** What needs someone on this printer, most serious first */
  alerts?: LiveAlert[]
  updatedAt: string
}

export interface LastPrint {
  fileName: string | null
  progress: number | null
  remainingSeconds: number | null
  order: FileOrderMatch | null
  seenAt: string
}

export interface FarmDispatchResult {
  printerId: number
  jobId: number
  fileName: string
  source: 'printer-queue' | 'farm-pool'
}

/** Whole hours of the day */
export interface DayHours {
  from: number
  /** Up to 24, midnight */
  to: number
}

/** When someone can clear a bed and start a print: the usual hours, and the days that differ */
export interface AttendedHours extends DayHours {
  /** Weekdays (0 = Sunday) with other hours; null = nobody is there. Missing from older servers. */
  days?: Record<string, DayHours | null>
  /** Dates nobody is there, "2027-01-15" */
  daysOff?: string[]
}

/** Something that keeps going wrong, as the server worked it out from the last 14 days */
export interface FarmPattern {
  id: string
  kind: 'problem' | 'printer' | 'product' | 'offline'
  printerId: number | null
  printerName: string | null
  title: string
  detail: string
  /** Something to check, not a diagnosis */
  check: string
  times: number
  firstAt: string
  lastAt: string
  minutesLost: number
  trend: 'worse' | 'better' | 'same' | null
  /** The last repair for it, when it has come back since */
  repair?: { doneAt: string; times: number }
}

/** What was repaired, and whether the problem it was for stayed away */
export interface FarmRepair {
  id: number
  patternId: string | null
  problem: string | null
  printerId: number | null
  printerName: string | null
  fix: string
  doneAt: string
  outcome: 'quiet' | 'solved' | 'less' | 'back' | null
  outcomeText: string | null
}

/** The filament the open orders still need, most needed first */
export interface FilamentNeed {
  filaments: {
    color: string
    type: string | null
    paletteName: string | null
    grams: number
    units: number
    /** Units that use it, but whose file does not say how much */
    unitsWithoutGrams: number
    /** Left on loaded spools whose printer says so */
    loadedGrams: number | null
  }[]
  /** Units whose colours are not known yet */
  unitsUnknown: number
}

/** A week as the server counted it; `time` is null when the printers' hours were not counted yet */
export interface WeekFigures {
  from: string
  to: string
  prints: { finished: number; failed: number; cancelled: number }
  orders: { due: number; inTime: number; late: string[] }
  time: {
    /** The first day that counts ("2026-01-05"), when that is after the week's first */
    since: string | null
    printingSeconds: number
    printingPercent: number
    nightSeconds: number
    lost: { cause: string; label: string; seconds: number; printers: { name: string; seconds: number }[] }[]
  } | null
}

/** The best time today for one visit to the printers */
export interface BestRound {
  at: string
  printers: { printerId: number; name: string; freeAt: string }[]
  later: { printerId: number; name: string; freeAt: string }[]
}

/** What each printer prints today, one after the other, and the spools to change before each print */
export interface DayPlan {
  /** Prints that start before it are in the plan */
  until: string
  printers: {
    printerId: number
    name: string
    prints: {
      ref: string
      orderNumber: string
      startsAt: string
      endsAt: string
      /** The print time is an average or a guess */
      estimated: boolean
      needsSlicing: boolean
      /** False when nobody knows the print's colours yet */
      coloursKnown: boolean
      swaps: {
        slot: string
        out: { color: string; paletteName: string | null } | null
        load: { color: string; type: string | null; paletteName: string | null }
      }[]
      shortages: { label: string; paletteName: string | null; neededGrams: number; leftGrams: number }[]
    }[]
  }[]
}

export class FarmService extends BaseService {
  static async attendedHours() {
    return await this.get<AttendedHours>('/api/v2/farm/attended-hours')
  }

  static async updateAttendedHours(hours: AttendedHours) {
    return await this.put<AttendedHours>('/api/v2/farm/attended-hours', hours)
  }

  static async listPrinters() {
    return await this.get<FarmPrinterStatus[]>('/api/v2/farm/printers')
  }

  static async updatePrinter(
    printerId: number,
    settings: FarmPrinterSettings
  ) {
    return await this.put(`/api/v2/farm/printers/${printerId}`, settings)
  }

  static async setBedClear(printerId: number, clear: boolean) {
    return await this.post(`/api/v2/farm/printers/${printerId}/bed-clear`, { clear })
  }

  static async listPool() {
    return await this.get<FarmPoolJob[]>('/api/v2/farm/pool')
  }

  static async addFileToPool(fileStorageId: string) {
    return await this.post('/api/v2/farm/pool/from-file', { fileStorageId })
  }

  static async removeFromPool(jobId: number) {
    return await this.delete(`/api/v2/farm/pool/${jobId}`)
  }

  static async reorderPool(jobIds: number[]) {
    return await this.post('/api/v2/farm/pool/reorder', { jobIds })
  }

  static async getCostSettings() {
    return await this.get<FarmCostSettings>('/api/v2/farm/costing/settings')
  }

  static async updateCostSettings(settings: Partial<FarmCostSettings>) {
    return await this.put<FarmCostSettings>('/api/v2/farm/costing/settings', settings)
  }

  static async getPrinterRates(printerId: number) {
    return await this.get<{ powerWatts: number; machineHourlyRate: number }>(`/api/v2/farm/costing/printers/${printerId}`)
  }

  static async updatePrinterRates(printerId: number, rates: { powerWatts?: number | null; machineHourlyRate?: number | null }) {
    return await this.put(`/api/v2/farm/costing/printers/${printerId}`, rates)
  }

  static async estimate(input: { filamentGrams: number; printSeconds: number; quantity?: number; printerId?: number | null }) {
    return await this.post<CostBreakdown>('/api/v2/farm/costing/estimate', input)
  }

  static async getPowerLossResume() {
    return await this.get<PowerLossResumeStatus>('/api/v2/farm/live/power-loss-resume')
  }

  static async setPowerLossResume(enabled: boolean) {
    return await this.put<PowerLossResumeStatus>('/api/v2/farm/live/power-loss-resume', { enabled })
  }

  static async setPowerLossResumeDelay(delaySeconds: number) {
    return await this.put<PowerLossResumeStatus>('/api/v2/farm/live/power-loss-resume', { delaySeconds })
  }

  /** Unloads toolheads of a Klipper printer (Snapmaker U1) so their spools can be swapped */
  static async unloadFilaments(printerId: number, extruders: number[]) {
    return await this.post<{ extruders: number[]; skipped: number[] }>(`/api/v2/farm/live/${printerId}/unload`, { extruders })
  }

  static async getTangleResume() {
    return await this.get<TangleResumeStatus>('/api/v2/farm/live/tangle-resume')
  }

  static async setTangleResume(enabled: boolean) {
    return await this.put<TangleResumeStatus>('/api/v2/farm/live/tangle-resume', { enabled })
  }

  static async setTangleResumeDelay(delaySeconds: number) {
    return await this.put<TangleResumeStatus>('/api/v2/farm/live/tangle-resume', { delaySeconds })
  }

  static async setTangleResumeToolheads(printerId: number, extruders: number[]) {
    return await this.put<TangleResumeStatus>(`/api/v2/farm/live/tangle-resume/printers/${printerId}`, { extruders })
  }

  /** The U1 feeder's false wheel_speed fault: its own switch and toolheads, same shape as the tangle ones */
  static async getFeederResume() {
    return await this.get<TangleResumeStatus>('/api/v2/farm/live/feeder-resume')
  }

  static async setFeederResume(enabled: boolean) {
    return await this.put<TangleResumeStatus>('/api/v2/farm/live/feeder-resume', { enabled })
  }

  static async setFeederResumeDelay(delaySeconds: number) {
    return await this.put<TangleResumeStatus>('/api/v2/farm/live/feeder-resume', { delaySeconds })
  }

  static async setFeederResumeToolheads(printerId: number, extruders: number[]) {
    return await this.put<TangleResumeStatus>(`/api/v2/farm/live/feeder-resume/printers/${printerId}`, { extruders })
  }

  static async getAiDetection() {
    return await this.get<{ printers: AiDetectionPrinter[] }>('/api/v2/farm/live/ai-detection')
  }

  static async setAiDetection(printerId: number, change: Partial<AiDetectionState>) {
    return await this.put<AiDetectionPrinter>(`/api/v2/farm/live/ai-detection/printers/${printerId}`, change)
  }

  /** Everything that needs someone now, the farm's own alerts included, and the farm-wide alert settings */
  static async getLiveAlerts() {
    return await this.get<{ alerts: LiveAlert[]; settings: LiveAlertSettings }>('/api/v2/farm/live/alerts')
  }

  static async setLiveAlertSettings(change: Partial<LiveAlertSettings>) {
    return await this.put<{ settings: LiveAlertSettings }>('/api/v2/farm/live/alerts', change)
  }

  /** Puts an alert off on every screen */
  static async snoozeAlert(id: string, length: SnoozeFor, reason: string) {
    return await this.post<{ snooze: AlertSnooze }>('/api/v2/farm/live/alerts/snooze', { id, for: length, reason })
  }

  static async unsnoozeAlert(id: string) {
    return await this.post<{ snooze: null }>('/api/v2/farm/live/alerts/unsnooze', { id })
  }

  /** What keeps happening, costliest first. Staff only. */
  static async getLivePatterns() {
    return await this.get<{ patterns: FarmPattern[] }>('/api/v2/farm/live/patterns')
  }

  /** This week so far and last week. Staff only. */
  static async getLiveWeek() {
    return await this.get<{ current: WeekFigures; last: WeekFigures }>('/api/v2/farm/live/week')
  }

  /** The room in the coming 7 days, per printer model. Staff only. */
  static async getLiveAhead() {
    return await this.get<WeekAhead>('/api/v2/farm/live/ahead')
  }

  /** Which orders would be late with this printer out for some days. Changes nothing. Staff only. */
  static async getWhatIf(printerId: number, days: number, finishPrint: boolean) {
    return await this.get<WhatIf>(
      `/api/v2/farm/live/what-if?printerId=${printerId}&days=${days}&finishPrint=${finishPrint}`
    )
  }

  /** Null when one visit would not free two printers. Staff only. */
  static async getLiveRound() {
    return await this.get<{ round: BestRound | null }>('/api/v2/farm/live/round')
  }

  /** Staff only */
  static async getLiveDay() {
    return await this.get<DayPlan>('/api/v2/farm/live/day')
  }

  /** Staff only */
  static async getLiveFilament() {
    return await this.get<FilamentNeed>('/api/v2/farm/live/filament')
  }

  /** Newest first. Staff only. */
  static async listRepairs() {
    return await this.get<{ repairs: FarmRepair[] }>('/api/v2/farm/repairs')
  }

  /** For a problem that keeps happening, or other work on a printer */
  static async addRepair(repair: { fix: string } & ({ patternId: string } | { printerId: number })) {
    return await this.post('/api/v2/farm/repairs', repair)
  }

  static async deleteRepair(id: number) {
    return await this.delete(`/api/v2/farm/repairs/${id}`)
  }

  static async listLive(timeoutMs?: number) {
    return await this.get<LivePrinter[]>('/api/v2/farm/live', timeoutMs ? { timeout: timeoutMs } : undefined)
  }

  /** Thumbnail of the file being printed, as an object URL (the request needs the auth header) */
  static async getLiveThumbnailUrl(printerId: number) {
    const response = await this.getDownload<ArrayBuffer>(`/api/v2/farm/live/${printerId}/thumbnail`)
    const type = String(response.headers['content-type'] ?? 'image/png')
    return URL.createObjectURL(new Blob([response.data], { type }))
  }

  static async dispatchNow() {
    return await this.post<FarmDispatchResult[]>('/api/v2/farm/dispatch')
  }
}
