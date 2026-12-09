import { inject, type InjectionKey } from 'vue'

/** Opens the Live page's picture viewer for a model preview */
export type OpenLiveImage = (src: string, title?: string) => void

export const LIVE_IMAGE_KEY: InjectionKey<OpenLiveImage> = Symbol('live-image')

/** Returns a function that enlarges a picture; does nothing when no viewer is provided (e.g. outside the Live page) */
export function useLiveImage(): OpenLiveImage {
  return inject(LIVE_IMAGE_KEY, () => {})
}
