import { BaseService } from './base.service'
import type { GuestPageAccess } from '@/shared/guest-pages'

export class GuestAccessService extends BaseService {
  static async getPageAccess() {
    return (await this.get<{ pages: GuestPageAccess }>('/api/v2/guest-access/')).pages
  }

  static async updatePageAccess(pages: Partial<GuestPageAccess>) {
    return (await this.put<{ pages: GuestPageAccess }>('/api/v2/guest-access/', { pages })).pages
  }
}
