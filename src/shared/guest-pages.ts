/**
 * Farm fork: the pages in the left menu, and what guests may do on each (Settings > Guest access).
 * Keys match the server's GUEST_PAGE_KEYS.
 */
export type GuestAccessLevel = 'none' | 'view' | 'use'

export type GuestPageKey =
  | 'live'
  | 'dashboard'
  | 'printerGrid'
  | 'printers'
  | 'farm'
  | 'orders'
  | 'webOrders'
  | 'cameras'
  | 'jobs'
  | 'files'
  | 'maintenance'

export type GuestPageAccess = Record<GuestPageKey, GuestAccessLevel>

export interface AppPage {
  key: GuestPageKey
  icon: string
  title: string
  path: string
  /** What a guest can do at "use", shown under Guest access */
  useHint: string
  /** Not developed any more (see CLAUDE.md in printfarm-manager): off the menu, but its address still works */
  frozen?: boolean
}

export const APP_PAGES: AppPage[] = [
  { key: 'live', icon: 'mdi:mdi-monitor-dashboard', title: 'Live', path: '/live', useHint: 'Pause, resume and stop prints, the auto-resume switches, mark units sent, download 3MFs' },
  { key: 'dashboard', icon: 'dashboard', title: 'Dashboard', path: '/dashboard', useHint: 'Stop prints', frozen: true },
  { key: 'printerGrid', icon: 'view_module', title: 'Printer Grid', path: '/printer-grid', useHint: 'Pause, resume and stop prints, start files on a printer, upload to a printer', frozen: true },
  { key: 'printers', icon: 'mdi:mdi-printer', title: 'Printers', path: '/printer-list', useHint: 'Pause, resume and stop prints, start files on a printer, complete maintenance' },
  { key: 'farm', icon: 'mdi:mdi-tray-full', title: 'Farm', path: '/farm', useHint: 'Bed clear, printer farm settings, the job pool and dispatch' },
  { key: 'orders', icon: 'mdi:mdi-receipt-text-outline', title: 'Orders', path: '/orders', useHint: 'Create, edit and delete orders', frozen: true },
  { key: 'webOrders', icon: 'mdi:mdi-web', title: 'Website orders', path: '/web-orders', useHint: 'Sync, download and queue units, set print status (not print early)' },
  { key: 'cameras', icon: 'mdi:mdi-camera', title: 'Cameras', path: '/cameras', useHint: 'Same as view: camera setup stays with staff' },
  { key: 'jobs', icon: 'mdi:mdi-history', title: 'Print Jobs', path: '/jobs', useHint: 'Set job outcomes and queue jobs (not delete)', frozen: true },
  { key: 'files', icon: 'mdi:mdi-folder', title: 'Files', path: '/files', useHint: 'Upload, analyse, delete and queue files', frozen: true },
  { key: 'maintenance', icon: 'mdi:mdi-bug', title: 'Maintenance', path: '/maintenance-logs', useHint: 'Log and complete maintenance (not delete)', frozen: true }
]

export const DEFAULT_GUEST_PAGE_ACCESS: GuestPageAccess = {
  live: 'view',
  dashboard: 'none',
  printerGrid: 'none',
  printers: 'none',
  farm: 'none',
  orders: 'none',
  webOrders: 'none',
  cameras: 'none',
  jobs: 'none',
  files: 'none',
  maintenance: 'none'
}

/** The page a path belongs to, if it is one of the menu pages */
export function pageForPath(path: string): AppPage | undefined {
  return APP_PAGES.find((p) => path === p.path || path.startsWith(p.path + '/'))
}
