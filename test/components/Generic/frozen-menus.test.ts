import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createVuetify } from 'vuetify'
import NavigationBar from '@/components/NavigationBar.vue'
import SettingsView from '@/components/Settings/SettingsView.vue'
import router from '@/router'
import { APP_PAGES } from '@/shared/guest-pages'
import { frozenSettings, settingsPage } from '@/router/setting.constants'
import { useProfileStore } from '@/store/profile.store'

// These use images from public/, which vitest can't import
vi.mock('/img/DavidZwart.jpg', () => ({ default: '' }))
vi.mock('/img/OIG.jpg', () => ({ default: '' }))
vi.mock('/img/logo.svg', () => ({ default: '' }))

/** The menu paths a component offers, read from its computed list */
function menuPaths(component: any, key: string): string[] {
  const wrapper = shallowMount(component, { global: { plugins: [createVuetify()] } })
  const list = (wrapper.vm as any).$.setupState[key]
  return Object.values(list).map((i: any) => (Array.isArray(i) ? i[2] : i.path))
}

describe('menus without the frozen pages', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useProfileStore().$patch({ userId: 1, roles: ['ADMIN'] } as any)
  })

  it('lists only the pages still in use', () => {
    expect(menuPaths(NavigationBar, 'items')).toEqual([
      '/live',
      '/printer-list',
      '/farm',
      '/web-orders',
      '/cameras',
      '/settings'
    ])
  })

  it('lists only the settings still in use', () => {
    expect(menuPaths(SettingsView, 'visibleItems')).toEqual([
      '/settings/printer',
      '/settings/working-hours',
      '/settings/server-protection',
      '/settings/user-management',
      '/settings/guest-access',
      '/settings/account',
      '/settings/notifications',
      '/settings/api-keys',
      '/settings/about'
    ])
  })

  it('keeps admin-only settings from other staff', () => {
    useProfileStore().$patch({ roles: ['OPERATOR'] } as any)
    const paths = menuPaths(SettingsView, 'visibleItems')
    expect(paths).not.toContain('/settings/api-keys')
    expect(paths).not.toContain('/settings/guest-access')
  })

  it('still opens every frozen page by its address', () => {
    const paths = [
      ...APP_PAGES.filter((p) => p.frozen).map((p) => p.path),
      ...Object.entries(settingsPage)
        .filter(([key]) => frozenSettings.has(key))
        .map(([, page]) => page.path)
    ]
    expect(paths).toHaveLength(14)
    for (const path of paths) expect(router.resolve(path).name, path).not.toBe('NotFound')
  })
})
