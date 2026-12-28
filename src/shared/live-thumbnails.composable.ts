import { onUnmounted, reactive } from 'vue'
import { FarmService, type LivePrinter } from '@/backend/farm.service'

/** A preview that could not be loaded is often only busy: the print is just starting */
const RETRY_MS = 60_000

/** The slicer's picture of what each printer is printing, by printer id; call `update` with every poll */
export function useLiveThumbnails() {
  const thumbnails = reactive<Record<number, string>>({})
  const requests = new Map<number, { file: string; retryAt: number }>()

  async function update(p: LivePrinter) {
    const key = p.hasThumbnail ? (p.fileName ?? '') : ''
    const previous = requests.get(p.printerId)
    if (previous?.file === key && previous.retryAt > Date.now()) return
    // Offline for a moment: keep the picture, the same job is usually still there
    if (!key && !p.online) return
    const request = { file: key, retryAt: Infinity }
    requests.set(p.printerId, request)
    if (thumbnails[p.printerId]) URL.revokeObjectURL(thumbnails[p.printerId])
    delete thumbnails[p.printerId]
    if (!key) return
    try {
      const url = await FarmService.getLiveThumbnailUrl(p.printerId)
      // The next print started, or the page closed, while this one loaded
      if (requests.get(p.printerId) !== request) URL.revokeObjectURL(url)
      else thumbnails[p.printerId] = url
    } catch {
      request.retryAt = Date.now() + RETRY_MS
    }
  }

  onUnmounted(() => {
    requests.clear()
    Object.values(thumbnails).forEach((u) => URL.revokeObjectURL(u))
  })

  return { thumbnails, update }
}
