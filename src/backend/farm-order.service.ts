import { BaseService } from './base.service'
import { getBaseUri, getHttpClient } from '@/shared/http-client'

export interface OrderProgress {
  copies: number
  completed: number
  printing: number
  failed: number
  waiting: number
}

export interface OrderItemDto {
  id: number
  fileStorageId: string
  fileName: string
  quantity: number
  printerModel: string | null
  unitCost: number | null
  unitPrice: number | null
  calculatedUnitPrice: number | null
  priceOverridden: boolean
  lineCost: number | null
  lineTotal: number | null
  progress: OrderProgress
}

export type OrderStatus = 'draft' | 'queued' | 'done' | 'delivered' | 'cancelled'

export interface OrderDto {
  id: number
  reference: string
  customerName: string
  customerContact: string | null
  status: OrderStatus
  dueDate: string | null
  notes: string | null
  currency: string
  items: OrderItemDto[]
  totalCost: number | null
  totalPrice: number | null
  progress: OrderProgress
  createdAt: string
  updatedAt: string
}

export interface OrderInput {
  customerName: string
  customerContact?: string | null
  dueDate?: string | null
  notes?: string | null
  items: { fileStorageId: string; quantity: number; unitPrice?: number | null }[]
}

export class FarmOrderService extends BaseService {
  static async list(status?: string) {
    return await this.get<OrderDto[]>(`/api/v2/farm/orders/${status ? `?status=${encodeURIComponent(status)}` : ''}`)
  }

  static async create(input: OrderInput) {
    return await this.post<OrderDto>('/api/v2/farm/orders/', input)
  }

  static async update(id: number, input: OrderInput) {
    return await this.put<OrderDto>(`/api/v2/farm/orders/${id}`, input)
  }

  static async setStatus(id: number, status: OrderStatus) {
    return await this.post<OrderDto>(`/api/v2/farm/orders/${id}/status`, { status })
  }

  static async remove(id: number) {
    return await this.delete(`/api/v2/farm/orders/${id}`)
  }

  /** Downloads the CSV with the user's auth header and saves it via a temporary link */
  static async downloadCsv() {
    const http = await getHttpClient(true)
    const res = await http.get('/api/v2/farm/orders/export.csv', { responseType: 'blob', baseURL: await getBaseUri() })
    const url = URL.createObjectURL(res.data as Blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
}
