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
  printerModel: string | null
  bedStateChangedAt: string | null
  bedStateReason: string | null
  queuedJobs: number
  matchingPoolJobs: number
  blockedReason: string | null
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

export interface FarmDispatchResult {
  printerId: number
  jobId: number
  fileName: string
  source: 'printer-queue' | 'farm-pool'
}

export class FarmService extends BaseService {
  static async listPrinters() {
    return await this.get<FarmPrinterStatus[]>('/api/v2/farm/printers')
  }

  static async updatePrinter(printerId: number, settings: { autoDispatch?: boolean; printerModel?: string | null }) {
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

  static async dispatchNow() {
    return await this.post<FarmDispatchResult[]>('/api/v2/farm/dispatch')
  }
}
