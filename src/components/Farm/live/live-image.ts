import { inject, type InjectionKey } from 'vue'

/** Opens the Live page's picture viewer for a model preview */
export type OpenLiveImage = (src: string, title?: string) => void

export const LIVE_IMAGE_KEY: InjectionKey<OpenLiveImage> = Symbol('live-image')

/** Returns a function that enlarges a picture; does nothing when no viewer is provided (e.g. outside the Live page) */
export function useLiveImage(): OpenLiveImage {
  return inject(LIVE_IMAGE_KEY, () => {})
}

/**
 * Whether a loaded preview shows nothing: no size, fully transparent, or one flat colour (an unsliced project can
 * carry a blank plate image). Unit previews are blob URLs, so the canvas can read them; if it cannot, the image counts.
 */
export function isEmptyImage(img: HTMLImageElement): boolean {
  if (!img.naturalWidth || !img.naturalHeight) return true
  try {
    const size = 24
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(img, 0, 0, size, size)
    const data = ctx.getImageData(0, 0, size, size).data
    let opaque = 0
    let min = 255
    let max = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue
      opaque++
      const lum = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000
      min = Math.min(min, lum)
      max = Math.max(max, lum)
    }
    return opaque === 0 || max - min < 6
  } catch {
    return false
  }
}
