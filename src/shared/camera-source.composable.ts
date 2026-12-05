import { ref } from 'vue'
import { CameraStreamService } from '@/backend/camera-stream.service'
import { getBaseUri } from '@/shared/http-client'
import { CameraStream, isProxiedCameraSource } from '@/models/camera-streams/camera-stream'

function joinBase(base: string, path: string) {
  return base.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '')
}

/** Resolves the <img> src for a camera: a plain URL, or a ticketed server proxy stream. */
export async function resolveCameraStreamSrc(camera: CameraStream): Promise<string> {
  if (!isProxiedCameraSource(camera.sourceType)) {
    return camera.streamURL
  }
  if (!camera.id) {
    return ''
  }
  const ticket = await CameraStreamService.getCameraTicket(camera.id)
  return joinBase(await getBaseUri(), ticket.mjpegUrl)
}

/**
 * Keeps a map of cameraId → resolved src. Call `refresh(camera)` on mount/reconnect; proxied
 * cameras get a fresh ticket each time, since tickets expire.
 */
export function useCameraSources() {
  const sources = ref<Record<number, string>>({})
  const errors = ref<Record<number, string>>({})

  async function refresh(camera: CameraStream) {
    if (!camera.id) return
    try {
      sources.value[camera.id] = await resolveCameraStreamSrc(camera)
      delete errors.value[camera.id]
    } catch (e: any) {
      errors.value[camera.id] = e?.message ?? 'Could not get camera ticket'
      sources.value[camera.id] = ''
    }
  }

  function srcFor(camera: CameraStream) {
    if (!camera.id) return ''
    return sources.value[camera.id] ?? (isProxiedCameraSource(camera.sourceType) ? '' : camera.streamURL)
  }

  return { sources, errors, refresh, srcFor }
}
