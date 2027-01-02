import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '@/components/Dashboard/DashboardView.vue'
import PrinterGridView from '@/components/PrinterGrid/PrinterGridView.vue'
import PrintersView from '@/components/PrinterList/PrintersView.vue'
import Settings from '@/components/Settings/SettingsView.vue'
import UserManagementSettings from '@/components/Settings/UserManagementSettings.vue'
import GuestAccessSettings from '@/components/Settings/GuestAccessSettings.vue'
import WorkingHoursSettings from '@/components/Settings/WorkingHoursSettings.vue'
import PrinterSettings from '@/components/Settings/PrinterSettings.vue'
import FloorSettings from '@/components/Settings/FloorSettings.vue'
import EmergencyCommands from '@/components/Settings/EmergencyCommands.vue'
import NotFoundView from '@/components/NotFound/NotFoundView.vue'
import { useAuthStore } from '@/store/auth.store'
import { useGuestAccessStore } from '@/store/guest-access.store'
import { pageForPath } from '@/shared/guest-pages'
import { RouteNames } from './route-names'
import PermissionDenied from '../components/Login/PermissionDenied.vue'
import LoginView from '../components/Login/LoginView.vue'
import RegistrationView from '../components/Login/RegistrationView.vue'
import CameraGridView from '../components/CameraGrid/CameraGridView.vue'
import FirstTimeSetupView from '../components/FirstTimeSetup/FirstTimeSetupView.vue'
import AccountSettings from '../components/Settings/AccountSettings.vue'
import ServerProtectionSettings from '../components/Settings/ServerProtectionSettings.vue'
import SoftwareUpgradeSettings from '../components/Settings/SoftwareUpgradeSettings.vue'
import DiagnosticsSettings from '../components/Settings/DiagnosticsSettings.vue'
import PrintJobsView from '../components/PrintJobs/PrintJobsView.vue'
import MaintenanceLogsView from '../components/MaintenanceLogs/MaintenanceLogsView.vue'
import FilesView from '../components/Files/FilesView.vue'
import ExperimentalSettings from '@/components/Settings/ExperimentalSettings.vue'
import SlicerSettings from '@/components/Settings/SlicerSettings.vue'
import ApiKeysSettings from '@/components/Settings/ApiKeysSettings.vue'
import NotificationSettings from '@/components/Settings/NotificationSettings.vue'
import CostingSettings from '@/components/Settings/CostingSettings.vue'
import FarmView from '@/components/Farm/FarmView.vue'
import OrdersView from '@/components/Farm/OrdersView.vue'
import LiveView from '@/components/Farm/LiveView.vue'
import PrinterActionView from '@/components/Farm/PrinterActionView.vue'
import StreamView from '@/components/Farm/StreamView.vue'
import WebOrdersView from '@/components/Farm/WebOrdersView.vue'
import DebugSocketSettings from "@/components/Settings/DebugSocketSettings.vue";
import AboutSettings from "@/components/Settings/AboutSettings.vue";

const NeedsAuth = {
  requiresAuth: true
}

const NoAuth = {
  requiresAuth: false
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: RouteNames.Home,
      meta: NeedsAuth,
      redirect: '/live'
    },
    {
      path: '/dashboard',
      name: RouteNames.Dashboard,
      meta: NeedsAuth,
      component: DashboardView
    },
    {
      path: '/printer-grid',
      name: 'PrinterGrid',
      meta: NeedsAuth,
      component: PrinterGridView
    },
    {
      path: '/first-time-setup',
      name: RouteNames.FirstTimeSetup,
      meta: NoAuth,
      component: FirstTimeSetupView
    },
    {
      path: '/login',
      name: RouteNames.Login,
      meta: NoAuth,
      component: LoginView
    },
    {
      path: '/registration',
      name: RouteNames.Registration,
      meta: NoAuth,
      component: RegistrationView
    },
    {
      path: '/printer-list',
      name: RouteNames.PrintersView,
      meta: NeedsAuth,
      component: PrintersView
    },
    {
      path: '/cameras',
      name: RouteNames.CameraGridView,
      meta: NeedsAuth,
      component: CameraGridView
    },
    {
      path: '/settings',
      component: Settings,
      meta: NeedsAuth,
      children: [
        {
          path: '',
          meta: NeedsAuth,
          redirect: '/settings/printer'
        },
        {
          path: 'account',
          meta: NeedsAuth,
          component: AccountSettings
        },
        {
          path: 'server-protection',
          meta: NeedsAuth,
          component: ServerProtectionSettings
        },
        {
          path: 'floors',
          meta: NeedsAuth,
          component: FloorSettings
        },
        {
          path: 'user-management',
          meta: NeedsAuth,
          component: UserManagementSettings
        },
        {
          path: 'working-hours',
          meta: NeedsAuth,
          component: WorkingHoursSettings
        },
        {
          path: 'guest-access',
          meta: NeedsAuth,
          component: GuestAccessSettings
        },
        {
          path: 'printer',
          meta: NeedsAuth,
          component: PrinterSettings
        },
        {
          path: 'emergency-commands',
          meta: NeedsAuth,
          component: EmergencyCommands
        },
        {
          path: 'software-upgrade',
          meta: NeedsAuth,
          component: SoftwareUpgradeSettings
        },
        {
          path: 'diagnostics',
          meta: NeedsAuth,
          component: DiagnosticsSettings
        },
        {
          path: 'experimental',
          meta: NeedsAuth,
          component: ExperimentalSettings
        },
        {
          path: 'slicer',
          meta: NeedsAuth,
          component: SlicerSettings
        },
        {
          path: 'costing',
          meta: NeedsAuth,
          component: CostingSettings
        },
        {
          path: 'notifications',
          meta: NeedsAuth,
          component: NotificationSettings
        },
        {
          path: 'api-keys',
          meta: NeedsAuth,
          component: ApiKeysSettings
        },
        {
          path: "debug-socket",
          meta: NeedsAuth,
          component: DebugSocketSettings,
        },
        {
          path: "about",
          meta: NeedsAuth,
          component: AboutSettings,
        }
      ]
    },
    {
      path: '/farm',
      name: RouteNames.Farm,
      meta: NeedsAuth,
      component: FarmView
    },
    {
      path: '/live',
      name: RouteNames.Live,
      // Shows by itself that its data is out of date, so it stays up while the server is away
      meta: { ...NeedsAuth, handlesDisconnect: true },
      component: LiveView
    },
    {
      // One printer on a phone: where the button in a notification goes
      path: '/live/printer/:id(\\d+)',
      name: RouteNames.PrinterAction,
      meta: NeedsAuth,
      component: PrinterActionView
    },
    {
      // For viewers at home: captured by OBS and streamed to YouTube. No menu or top bar.
      path: '/stream',
      name: RouteNames.Stream,
      meta: { ...NeedsAuth, chromeless: true, handlesDisconnect: true },
      component: StreamView
    },
    {
      path: '/orders',
      name: RouteNames.Orders,
      meta: NeedsAuth,
      component: OrdersView
    },
    {
      path: '/web-orders',
      name: RouteNames.WebOrders,
      meta: NeedsAuth,
      component: WebOrdersView
    },
    {
      path: '/jobs',
      name: RouteNames.PrintJobs,
      meta: NeedsAuth,
      component: PrintJobsView
    },
    {
      path: '/maintenance-logs',
      name: 'MaintenanceLogs',
      meta: NeedsAuth,
      component: MaintenanceLogsView
    },
    {
      path: '/files',
      name: RouteNames.Files,
      meta: NeedsAuth,
      component: FilesView
    },
    {
      path: '/permission-denied',
      name: RouteNames.PermissionDenied,
      meta: NeedsAuth,
      component: PermissionDenied
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: NotFoundView
    }
  ]
})

router.beforeEach(async (to, from, next) => {
  // This prevents login page from being shown when already logged in
  const authStore = useAuthStore()

  // Note that we do not let loginRequired === null coerce to false as that means its not loaded
  if (!to?.meta?.requiresAuth || authStore.loginRequired === false) {
    console.debug(`No auth required on route ${ to.fullPath }`)
    return next()
  }
    // TODO why is this here again? This causes the app not to initialize properly (SocketIO/settings in AppLoader)
    // else if (authStore.loginRequired === null) {
    //   return next();
  // }
  else {
    console.debug(
      `Auth required on route ${ to.fullPath } (loginRequired=${ authStore.loginRequired }, registration=${ authStore.registration }, wizardState=${ authStore.wizardState }, requiresAuth=${ to?.meta?.requiresAuth })`
    )
  }

  authStore.loadTokens()
  if (!authStore.hasAuthToken && !authStore.hasRefreshToken) {
    console.debug('Not logged in, redirecting to login page')
    // Prevent redirect loop if already on login page
    if (to.name === RouteNames.Login) {
      console.debug('Already on login page, allowing navigation')
      return next()
    }
    return next({
      path: '/login',
      query: { redirect: to.fullPath }
    })
  }

  // Guests only open the pages an admin allowed (Settings > Guest access); the store loads with the app
  const guestAccess = useGuestAccessStore()
  const page = pageForPath(to.path)
  if (guestAccess.loaded && page && !guestAccess.canView(page.key) && to.path !== guestAccess.homePath) {
    return next(guestAccess.homePath)
  }

  return next()
})

export default router
