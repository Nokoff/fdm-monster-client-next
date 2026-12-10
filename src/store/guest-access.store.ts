import { defineStore } from 'pinia'
import { GuestAccessService } from '@/backend/guest-access.service'
import { useProfileStore } from '@/store/profile.store'
import {
  APP_PAGES,
  DEFAULT_GUEST_PAGE_ACCESS,
  type GuestAccessLevel,
  type GuestPageAccess,
  type GuestPageKey
} from '@/shared/guest-pages'

/** Farm fork: which pages guests may see and use. Staff (ADMIN or OPERATOR) see everything. */
export const useGuestAccessStore = defineStore('guest-access', {
  state: () => ({
    pages: { ...DEFAULT_GUEST_PAGE_ACCESS } as GuestPageAccess,
    loaded: false
  }),
  getters: {
    /** Signed in with only the GUEST role */
    isGuest(): boolean {
      const roles = useProfileStore().roles
      return roles.includes('GUEST') && !roles.includes('ADMIN') && !roles.includes('OPERATOR')
    },
    level(): (key: GuestPageKey) => GuestAccessLevel {
      return (key) => (this.isGuest ? (this.pages[key] ?? 'none') : 'use')
    },
    canView(): (key: GuestPageKey) => boolean {
      return (key) => this.level(key) !== 'none'
    },
    canUse(): (key: GuestPageKey) => boolean {
      return (key) => this.level(key) === 'use'
    },
    /** Where to send a guest whose page is hidden: the first page they may see, else their account */
    homePath(): string {
      return APP_PAGES.find((p) => this.canView(p.key))?.path ?? '/settings/account'
    }
  },
  actions: {
    async load() {
      try {
        this.pages = await GuestAccessService.getPageAccess()
        this.loaded = true
      } catch (e) {
        console.error('[GuestAccess] Could not load guest page access', e)
      }
    },
    async save(pages: Partial<GuestPageAccess>) {
      this.pages = await GuestAccessService.updatePageAccess(pages)
    }
  }
})
