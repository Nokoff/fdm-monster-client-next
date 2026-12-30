import { BaseService } from './base.service'

export type NotificationChannelType = 'telegram' | 'ntfy' | 'webhook' | 'whatsapp'

export interface NotificationChannelDto {
  id: number
  name: string
  type: NotificationChannelType
  enabled: boolean
  config: Record<string, string>
  events: string[]
  attachSnapshot: boolean
  createdAt?: string
}

export type NotificationChannelInput = Omit<NotificationChannelDto, 'id' | 'createdAt'>

export interface NotificationDeliveryResult {
  channelId: number
  ok: boolean
  error?: string
}

export class NotificationService extends BaseService {
  static async listEvents() {
    return await this.get<string[]>('/api/v2/notifications/events')
  }

  static async listChannels() {
    return await this.get<NotificationChannelDto[]>('/api/v2/notifications/channels')
  }

  static async createChannel(input: NotificationChannelInput) {
    return await this.post<NotificationChannelDto>('/api/v2/notifications/channels', input)
  }

  static async updateChannel(id: number, input: NotificationChannelInput) {
    return await this.put<NotificationChannelDto>(`/api/v2/notifications/channels/${id}`, input)
  }

  static async deleteChannel(id: number) {
    return await this.delete(`/api/v2/notifications/channels/${id}`)
  }

  static async testChannel(id: number) {
    return await this.post<NotificationDeliveryResult>(`/api/v2/notifications/channels/${id}/test`)
  }
}
