import { PrinterDto } from '@/models/printers/printer.model'

/**
 * Farm fork camera sources:
 * - url: browser loads the MJPEG URL directly
 * - bambu: server proxies the Bambu A1/P1 LAN camera of the linked printer
 * - snapmaker: server keeps the Snapmaker U1 (stock firmware) camera awake and proxies it
 */
export type CameraSourceType = 'url' | 'bambu' | 'snapmaker'

export function isProxiedCameraSource(sourceType?: string) {
  return sourceType === 'bambu' || sourceType === 'snapmaker'
}

export interface CreateCameraStreamDto {
  streamURL: string
  name?: string
  printerId?: number
  aspectRatio?: string
  rotationClockwise?: number
  flipHorizontal?: boolean
  flipVertical?: boolean
  sourceType?: CameraSourceType
}

export interface CameraStream {
  id?: number
  printerId?: number
  streamURL: string
  name?: string
  aspectRatio?: string
  rotationClockwise?: number
  flipHorizontal?: boolean
  flipVertical?: boolean
  sourceType?: CameraSourceType
}

export interface CameraWithPrinter {
  printer: PrinterDto
  cameraStream: CameraStream
}

export interface CameraTicketDto {
  ticket: string
  expiresAt: number
  mjpegUrl: string
  snapshotUrl: string
}
