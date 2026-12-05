<template>
  <BaseDialog
    :id="dialog.dialogId"
    max-width="700px"
    @escape="closeDialog()"
  >
    <v-card
      rounded="lg"
      color="surface"
    >
      <v-card-title class="d-flex align-center pa-5">
        <v-avatar
          color="primary"
          size="48"
          class="mr-3"
        >
          <v-icon size="28">videocam</v-icon>
        </v-avatar>
        <div>
          <div class="text-h6 font-weight-bold">
            {{ isUpdating ? 'Update Camera Stream' : 'Add New Camera Stream' }}
          </div>
          <div class="text-caption text-medium-emphasis">
            {{ isUpdating ? 'Modify camera stream settings' : 'Connect a new camera to your printer farm' }}
          </div>
        </div>
      </v-card-title>

      <v-card-text class="pa-6">
        <v-form ref="formRef">
          <!-- Camera Name -->
          <v-text-field
            v-model="cameraStream.name"
            label="Camera Name"
            placeholder="e.g., Front Camera, Ender 3 Cam"
            prepend-inner-icon="label"
            variant="outlined"
            density="comfortable"
            :rules="[rules.required]"
            class="mb-2"
            hint="Give your camera a descriptive name"
            persistent-hint
          />

          <!-- Camera source (farm fork) -->
          <div class="text-subtitle-2 font-weight-bold mb-2">Camera source</div>
          <v-btn-toggle
            v-model="cameraStream.sourceType"
            mandatory
            divided
            color="primary"
            variant="outlined"
            density="comfortable"
            class="mb-2 source-toggle"
          >
            <v-btn value="url">
              <v-icon start>link</v-icon>
              MJPEG URL
            </v-btn>
            <v-btn value="bambu">
              <v-icon start>videocam</v-icon>
              Bambu LAN camera
            </v-btn>
            <v-btn value="snapmaker">
              <v-icon start>videocam</v-icon>
              Snapmaker U1
            </v-btn>
          </v-btn-toggle>
          <div class="text-caption text-medium-emphasis mb-4">{{ sourceHint }}</div>

          <!-- Stream URL -->
          <v-text-field
            v-if="!isProxied"
            v-model="cameraStream.streamURL"
            label="Stream URL (MJPEG)"
            placeholder="http://192.168.1.100:8080/webcam/?action=stream"
            prepend-inner-icon="link"
            variant="outlined"
            density="comfortable"
            :rules="[rules.required, rules.url]"
            class="mb-2"
            hint="MJPEG stream URL from OctoPrint, Klipper, or IP camera"
            persistent-hint
          />

          <!-- Printer Association (Optional) -->
          <v-select
            v-model="cameraStream.printerId"
            :items="printerOptions"
            :label="isProxied ? 'Printer' : 'Associate with Printer (Optional)'"
            placeholder="Select a printer"
            prepend-inner-icon="print"
            variant="outlined"
            density="comfortable"
            :clearable="!isProxied"
            :rules="isProxied ? [rules.requiredPrinter] : []"
            class="mb-2"
            :hint="isProxied ? 'The camera of this printer is streamed through the farm server' : 'Link this camera to a specific printer'"
            :no-data-text="isProxied ? 'No matching printers. Add the printer first.' : 'No printers'"
            persistent-hint
          />

          <!-- Camera Settings Section -->
          <v-divider class="my-4" />
          <div class="text-subtitle-2 font-weight-bold mb-3">
            <v-icon start size="small">tune</v-icon>
            Camera Settings
          </div>

          <!-- Aspect Ratio -->
          <v-select
            v-model="cameraStream.aspectRatio"
            :items="aspectRatioOptions"
            label="Aspect Ratio"
            prepend-inner-icon="aspect_ratio"
            variant="outlined"
            density="comfortable"
            class="mb-2"
            hint="Camera aspect ratio"
            persistent-hint
          />

          <!-- Rotation -->
          <v-select
            v-model="cameraStream.rotationClockwise"
            :items="rotationOptions"
            label="Rotation (Clockwise)"
            prepend-inner-icon="rotate_right"
            variant="outlined"
            density="comfortable"
            class="mb-2"
            hint="Rotate the camera feed"
            persistent-hint
          />

          <!-- Flip Options -->
          <div class="d-flex gap-4 mb-2">
            <v-checkbox
              v-model="cameraStream.flipHorizontal"
              label="Flip Horizontal"
              density="compact"
              hide-details
            />
            <v-checkbox
              v-model="cameraStream.flipVertical"
              label="Flip Vertical"
              density="compact"
              hide-details
            />
          </div>

          <!-- Preview Section -->
          <v-alert
            v-if="isProxied && !previewSrc"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-4"
          >
            <div class="text-caption">
              The live preview appears after the camera is saved. The server opens a single connection to the
              printer and shares it with every viewer.
            </div>
          </v-alert>
          <v-card
            v-if="previewSrc"
            variant="outlined"
            class="mt-4"
            rounded="lg"
            color="surface"
          >
            <div class="d-flex align-center justify-space-between pa-3 preview-header">
              <div class="d-flex align-center">
                <v-icon
                  size="small"
                  class="mr-2"
                >preview</v-icon>
                <span class="text-subtitle-2 font-weight-medium">Stream Preview</span>
              </div>
              <v-btn
                size="small"
                variant="text"
                color="primary"
                @click="retryLoadImage"
              >
                <v-icon start>refresh</v-icon>
                Reconnect
              </v-btn>
            </div>
            <v-card-text class="pa-0">
              <div class="camera-preview-container">
                <img
                  alt="Camera stream"
                  v-show="!imageError && !imageLoading"
                  :key="imageRetryKey"
                  :src="previewSrc"
                  class="camera-preview"
                  :style="cameraPreviewStyle"
                  @error="handleImageError"
                  @load="handleImageLoad"
                />
                <div
                  v-if="imageLoading && !imageError"
                  class="camera-preview-loading"
                >
                  <v-progress-circular
                    indeterminate
                    color="primary"
                    size="64"
                  />
                  <div class="text-body-2 mt-4">Connecting to camera...</div>
                </div>
                <div
                  v-if="imageError"
                  class="camera-preview-error"
                >
                  <v-icon
                    size="64"
                    color="error"
                  >error_outline</v-icon>
                  <div class="text-body-2 font-weight-bold mt-2">Unable to load camera stream</div>
                  <div class="text-caption text-medium-emphasis mt-1">
                    {{ isProxied ? 'Check the printer is online and its camera is enabled' : 'Check the URL and try again' }}
                  </div>
                </div>
              </div>
            </v-card-text>
          </v-card>

          <!-- Help Alert -->
          <v-alert
            v-if="!isProxied"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-4"
          >
            <div class="text-caption">
              <strong>Tip:</strong> Most 3D printer cameras use MJPEG streams. Common URLs:
              <ul class="mt-2 ml-4">
                <li><code>http://[ip]:8080/webcam/?action=stream</code> (OctoPrint/Klipper)</li>
                <li><code>http://[ip]/mjpeg_stream</code> (IP cameras)</li>
              </ul>
            </div>
          </v-alert>
        </v-form>
      </v-card-text>

      <v-divider />

      <v-card-actions class="pa-4">
        <v-spacer />
        <v-btn
          variant="text"
          @click="close"
        >
          Cancel
        </v-btn>
        <v-btn
          color="primary"
          variant="elevated"
          :loading="saving"
          :disabled="!isFormValid"
          @click="isUpdating ? updateCamera() : createCamera()"
        >
          <v-icon start>{{ isUpdating ? 'save' : 'add' }}</v-icon>
          {{ isUpdating ? 'Update Camera' : 'Add Camera' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </BaseDialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { DialogName } from '@/components/Generic/Dialogs/dialog.constants'
import { useDialog } from '@/shared/dialog.composable'
import {
  CameraSourceType,
  CameraStream,
  CameraWithPrinter,
  isProxiedCameraSource
} from '@/models/camera-streams/camera-stream'
import { resolveCameraStreamSrc } from '@/shared/camera-source.composable'
import { isBambuType, isMoonrakerType } from '@/shared/printer-types.constants'
import { CameraStreamService } from '@/backend/camera-stream.service'
import { useQueryClient } from '@tanstack/vue-query'
import { usePrinterStore } from '@/store/printer.store'

const queryClient = useQueryClient()
const dialog = useDialog(DialogName.AddOrUpdateCameraDialog)
const printerStore = usePrinterStore()

const formRef = ref()
const saving = ref(false)
const imageError = ref(false)
const imageLoading = ref(true)
const imageRetryKey = ref(0)

const cameraStream = ref<CameraStream>({
  name: '',
  streamURL: '',
  printerId: undefined,
  aspectRatio: '16:9',
  rotationClockwise: 0,
  flipHorizontal: false,
  flipVertical: false,
  sourceType: 'url'
})

const isProxied = computed(() => isProxiedCameraSource(cameraStream.value.sourceType))
const proxiedPreviewSrc = ref('')
const previewSrc = computed(() => (isProxied.value ? proxiedPreviewSrc.value : cameraStream.value.streamURL))

const sourceHint = computed(() => {
  switch (cameraStream.value.sourceType) {
    case 'bambu':
      return 'Built-in camera of a Bambu A1/P1 printer in LAN mode. Uses the access code of the printer.'
    case 'snapmaker':
      return 'Built-in camera of a Snapmaker U1 on stock firmware. The server keeps the camera awake. With the Paxx extended firmware you can use its MJPEG URL instead.'
    default:
      return 'Any MJPEG stream the browser can reach directly (OctoPrint, Crowsnest, IP cameras, Paxx firmware).'
  }
})

// Aspect ratio options
const aspectRatioOptions = [
  { title: '16:9 (Widescreen)', value: '16:9' },
  { title: '4:3 (Standard)', value: '4:3' },
  { title: '1:1 (Square)', value: '1:1' },
  { title: '21:9 (Ultrawide)', value: '21:9' }
]

// Rotation options
const rotationOptions = [
  { title: 'None (0°)', value: 0 },
  { title: '90° Clockwise', value: 90 },
  { title: '180° Clockwise', value: 180 },
  { title: '270° Clockwise', value: 270 }
]

// Validation rules
const rules = {
  required: (v: string) => !!v || 'This field is required',
  requiredPrinter: (v?: number) => (v !== undefined && v !== null) || 'Select the printer this camera belongs to',
  url: (v: string) => {
    if (!v) return true
    try {
      new URL(v)
      return true
    } catch {
      return 'Please enter a valid URL'
    }
  }
}

// Printer options for dropdown
const printerOptions = computed(() => {
  const sourceType = cameraStream.value.sourceType
  return printerStore.printers
    .filter((printer) => {
      if (sourceType === 'bambu') return isBambuType(printer.printerType)
      if (sourceType === 'snapmaker') return isMoonrakerType(printer.printerType)
      return true
    })
    .map((printer) => ({
      title: printer.name,
      value: printer.id
    }))
})

function suggestedSourceForPrinter(printerId?: number): CameraSourceType | undefined {
  const printer = printerStore.printers.find((p) => p.id === printerId)
  if (!printer) return undefined
  if (isBambuType(printer.printerType)) return 'bambu'
  return undefined
}

// Picking a Bambu printer without a URL switches to its built-in camera
watch(
  () => cameraStream.value.printerId,
  (printerId) => {
    if (cameraStream.value.sourceType === 'url' && !cameraStream.value.streamURL?.trim()) {
      const suggestion = suggestedSourceForPrinter(printerId)
      if (suggestion) cameraStream.value.sourceType = suggestion
    }
  }
)

// Drop a printer that does not match the newly chosen source
watch(
  () => cameraStream.value.sourceType,
  () => {
    if (!isProxied.value) return
    const stillValid = printerOptions.value.some((o) => o.value === cameraStream.value.printerId)
    if (!stillValid) {
      cameraStream.value.printerId = printerOptions.value.length === 1 ? printerOptions.value[0].value : undefined
    }
  }
)

// Form validation - Allow saving even if preview fails to load
const isFormValid = computed(() => {
  if (!cameraStream.value.name?.trim()) return false
  if (isProxied.value) {
    return cameraStream.value.printerId !== undefined && cameraStream.value.printerId !== null
  }
  return !!cameraStream.value.streamURL?.trim()
})

// Computed style for camera preview with transformations
const cameraPreviewStyle = computed(() => {
  const transforms = []

  if (cameraStream.value.rotationClockwise) {
    transforms.push(`rotate(${cameraStream.value.rotationClockwise}deg)`)
  }

  const scaleX = cameraStream.value.flipHorizontal ? -1 : 1
  const scaleY = cameraStream.value.flipVertical ? -1 : 1

  if (scaleX !== 1 || scaleY !== 1) {
    transforms.push(`scale(${scaleX}, ${scaleY})`)
  }

  return {
    transform: transforms.join(' ')
  }
})

const isDialogUpdate = () => dialog.context()?.addOrUpdate === 'update'

const isUpdating = computed(() => {
  return isDialogUpdate()
})

// Handle image loading errors
function handleImageError() {
  imageError.value = true
  imageLoading.value = false
}

function handleImageLoad() {
  imageError.value = false
  imageLoading.value = false
}

// Retry loading the camera stream
async function retryLoadImage() {
  imageError.value = false
  imageLoading.value = true
  imageRetryKey.value++
  await loadProxiedPreview()
}

async function loadProxiedPreview() {
  const cameraId = dialog.context()?.cameraId
  proxiedPreviewSrc.value = ''
  if (!isDialogUpdate() || !cameraId || !isProxied.value) return
  try {
    proxiedPreviewSrc.value = await resolveCameraStreamSrc({ ...cameraStream.value, id: cameraId })
  } catch {
    imageError.value = true
    imageLoading.value = false
  }
}

// Watch for dialog context changes
watch(
  () => dialog.context(),
  (context) => {
    imageError.value = false
    imageLoading.value = true
    imageRetryKey.value = 0

    if (!context || context?.addOrUpdate !== 'update') {
      cameraStream.value.streamURL = ''
      cameraStream.value.name = ''
      cameraStream.value.printerId = undefined
      cameraStream.value.aspectRatio = '16:9'
      cameraStream.value.rotationClockwise = 0
      cameraStream.value.flipHorizontal = false
      cameraStream.value.flipVertical = false
      cameraStream.value.sourceType = 'url'
      proxiedPreviewSrc.value = ''
      return
    }

    const stream = queryClient
      .getQueryData<CameraWithPrinter[]>(['cameraStream'])
      ?.find(
        (cameraStream) => cameraStream.cameraStream.id === context.cameraId
      )

    if (stream) {
      cameraStream.value.name = stream.cameraStream.name || ''
      cameraStream.value.streamURL = stream.cameraStream.streamURL || ''
      cameraStream.value.printerId = stream.cameraStream.printerId
      cameraStream.value.aspectRatio = stream.cameraStream.aspectRatio || '16:9'
      cameraStream.value.rotationClockwise = stream.cameraStream.rotationClockwise ?? 0
      cameraStream.value.flipHorizontal = stream.cameraStream.flipHorizontal ?? false
      cameraStream.value.flipVertical = stream.cameraStream.flipVertical ?? false
      cameraStream.value.sourceType = stream.cameraStream.sourceType ?? 'url'
      void loadProxiedPreview()
    }
  }
)

function closeDialog() {
  dialog.closeDialog()
}

async function createCamera() {
  if (!formRef.value?.validate()) return

  saving.value = true
  try {
    await CameraStreamService.createCameraStream({
      streamURL: isProxied.value ? '' : cameraStream.value.streamURL,
      name: cameraStream.value.name,
      printerId: cameraStream.value.printerId,
      aspectRatio: cameraStream.value.aspectRatio,
      rotationClockwise: cameraStream.value.rotationClockwise,
      flipHorizontal: cameraStream.value.flipHorizontal,
      flipVertical: cameraStream.value.flipVertical,
      sourceType: cameraStream.value.sourceType
    })
    await queryClient.refetchQueries({ queryKey: ['cameraStream'] })
    dialog.closeDialog()
  } catch (error) {
    console.error('Failed to create camera:', error)
  } finally {
    saving.value = false
  }
}

async function updateCamera() {
  if (!formRef.value?.validate()) return

  const cameraId = dialog.context()?.cameraId
  if (!cameraId) {
    console.error('No camera ID provided')
    return
  }

  saving.value = true
  try {
    await CameraStreamService.updateCameraStream(cameraId, {
      streamURL: isProxied.value ? '' : cameraStream.value.streamURL,
      name: cameraStream.value.name,
      printerId: cameraStream.value.printerId,
      aspectRatio: cameraStream.value.aspectRatio,
      rotationClockwise: cameraStream.value.rotationClockwise,
      flipHorizontal: cameraStream.value.flipHorizontal,
      flipVertical: cameraStream.value.flipVertical,
      sourceType: cameraStream.value.sourceType
    })
    await queryClient.refetchQueries({ queryKey: ['cameraStream'] })
    dialog.closeDialog()
  } catch (error) {
    console.error('Failed to update camera:', error)
  } finally {
    saving.value = false
  }
}

function close() {
  dialog.closeDialog()
}
</script>

<style scoped>
.camera-preview-container {
  position: relative;
  width: 100%;
  min-height: 300px;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.camera-preview {
  width: 100%;
  height: auto;
  display: block;
}

.camera-preview-loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  padding: 20px;
}

.camera-preview-error {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  padding: 20px;
}

code {
  background: rgba(var(--v-theme-on-surface), 0.1);
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 0.875em;
}

.source-toggle {
  flex-wrap: wrap;
  height: auto !important;
}

.preview-header {
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  color: rgba(var(--v-theme-on-secondary));
}
</style>
