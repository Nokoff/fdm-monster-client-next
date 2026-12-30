/** The name shown to people. index.html and public/img/manifest.webmanifest repeat it, as they can't import this. */
export const APP_NAME = 'Heartfelt Creations Print Farm'

/** For file names of downloads */
export const APP_SLUG = 'heartfelt-print-farm'

/** Said on the sign-in page, by the time on the viewer's own clock */
export function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 5 || hour >= 18) return 'Good evening'
  return hour < 12 ? 'Good morning' : 'Good afternoon'
}

/** One is picked at random while the app loads */
export const LOADING_MESSAGES = [
  `Loading ${APP_NAME}`,
  'Warming up the nozzles',
  'Levelling the beds with love',
  'Untangling the filament',
  'Waking the printers gently',
  'Counting figurines',
  'Checking what ships next',
  'Printing hearts, layer by layer',
  'Sweeping up the purge',
  'Clearing away the spaghetti'
]
