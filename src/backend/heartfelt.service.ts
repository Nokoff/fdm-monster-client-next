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
}

/** The newest print status event sent (or waiting to be sent) to the website for a unit */
export interface HeartfeltWebsiteStatus {
  status: 'printing' | 'printed' | 'failed'
  state: 'pending' | 'sent' | 'rejected'
  at: string
  stage: string | null
  error: string | null
}

export interface HeartfeltOrder {
  id: string
  number: string
  version: number
  status: 'paid' | 'cancelled'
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
  shipBy: string | null
  operationsUrl: string | null
  /** The print file is an unsliced project that must be sliced before it can print */
  needsSlicing: boolean
  matchedColours: number
  neededColours: number
  missing: { color: string; type: string | null; paletteName: string | null }[]
}

/** Website order and units a printer's current file belongs to */
export interface FileOrderMatch {
  orderId: string
  orderNumber: string
  customerName: string
  shipBy: string | null
  matchedBy: 'ref' | 'label' | 'order'
  units: {
    ref: string
    itemName: string | null
    stage: string
    personalisation: Record<string, unknown> | null
    operationsUrl: string | null
  }[]
}

const base = '/api/v2/integrations/heartfelt'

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

  static async setPrintStatus(ref: string, printStatus: 'printed' | 'failed' | null) {
    return await this.post<HeartfeltUnit>(`${base}/units/${encodeURIComponent(ref)}/print-status`, { printStatus })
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

  /** Keyed by printer id: the best units to print next on each free or finished printer */
  static async nextPrints() {
    return await this.get<Record<number, NextPrintSuggestion[]>>(`${base}/next-prints`)
  }

  static async suggestions(ref: string) {
    return await this.get<PrinterSuggestion[]>(`${base}/units/${encodeURIComponent(ref)}/suggestions`)
  }
}
