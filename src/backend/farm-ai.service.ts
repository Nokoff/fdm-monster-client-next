import { BaseService } from './base.service'

export interface FarmAiStatus {
  /** False without an API key on the server */
  configured: boolean
  /** Questions per day, and how many of them are left */
  limit: number
  left: number
}

export interface FarmAiTurn {
  question: string
  answer: string
}

/** Farm fork: questions about the farm, answered by Claude. Staff only. */
export class FarmAiService extends BaseService {
  static async status() {
    return await this.get<FarmAiStatus>('/api/v2/farm-ai/')
  }

  /** `error` says in words why there is no answer */
  static async ask(question: string, history: FarmAiTurn[]) {
    return await this.post<{ answer?: string; left?: number; error?: string }>('/api/v2/farm-ai/ask', { question, history })
  }
}
