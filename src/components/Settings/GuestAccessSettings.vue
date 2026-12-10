<template>
  <v-card>
    <v-card-text>
      <SettingSection
        title="Guest access"
        tooltip="Users with only the Guest role see the pages you open here. View shows the page without its buttons; Use also lets them press them."
        :usecols="false"
      >
        <v-alert
          v-if="!profileStore.isAdmin"
          color="warning"
          variant="tonal"
          density="compact"
        >
          <strong>Admin role required.</strong> Only admins can change what guests see.
        </v-alert>

        <template v-else>
          <v-alert
            color="info"
            variant="tonal"
            density="compact"
            class="mb-4"
          >
            <div class="text-body-2">
              For users with only the <strong>Guest</strong> role. Admins and operators always see every page.
              <strong>Hidden</strong> takes the page off a guest's menu. <strong>View</strong> shows it read-only.
              <strong>Use</strong> also lets them use the page's own buttons (listed under each page). Adding, deleting or
              setting up printers, cameras and users always stays with staff. Changes apply straight away.
            </div>
          </v-alert>

          <div class="ga-actions mb-3">
            <v-btn
              size="small"
              variant="text"
              :disabled="saving"
              @click="setAll('none')"
            >Hide all</v-btn>
            <v-btn
              size="small"
              variant="text"
              :disabled="saving"
              @click="setAll('view')"
            >View all</v-btn>
            <v-btn
              size="small"
              variant="text"
              :disabled="saving"
              @click="resetDefaults"
            >Default (Live view only)</v-btn>
          </div>

          <div class="ga-list">
            <div
              v-for="page in APP_PAGES"
              :key="page.key"
              class="ga-row"
            >
              <v-icon
                :icon="page.icon"
                size="20"
                class="ga-icon"
              />
              <div class="ga-text">
                <div class="ga-title">{{ page.title }}</div>
                <div class="ga-hint">Use: {{ page.useHint }}</div>
              </div>
              <v-btn-toggle
                :model-value="guestAccess.pages[page.key]"
                mandatory
                density="compact"
                variant="outlined"
                divided
                :disabled="saving"
                :aria-label="`Guest access to ${page.title}`"
                @update:model-value="(level: GuestAccessLevel) => save({ [page.key]: level })"
              >
                <v-btn
                  value="none"
                  size="small"
                >Hidden</v-btn>
                <v-btn
                  value="view"
                  size="small"
                >View</v-btn>
                <v-btn
                  value="use"
                  size="small"
                >Use</v-btn>
              </v-btn-toggle>
            </div>
          </div>
        </template>
      </SettingSection>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useProfileStore } from '@/store/profile.store'
import { useGuestAccessStore } from '@/store/guest-access.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import {
  APP_PAGES,
  DEFAULT_GUEST_PAGE_ACCESS,
  type GuestAccessLevel,
  type GuestPageAccess
} from '@/shared/guest-pages'

const profileStore = useProfileStore()
const guestAccess = useGuestAccessStore()
const snackbar = useSnackbar()
const saving = ref(false)

onMounted(() => guestAccess.load())

async function save(pages: Partial<GuestPageAccess>) {
  saving.value = true
  try {
    await guestAccess.save(pages)
    snackbar.info('Guest access saved')
  } catch (e) {
    console.error(e)
    snackbar.error('Could not save guest access')
    await guestAccess.load()
  } finally {
    saving.value = false
  }
}

function setAll(level: GuestAccessLevel) {
  return save(Object.fromEntries(APP_PAGES.map((p) => [p.key, level])) as GuestPageAccess)
}

function resetDefaults() {
  return save({ ...DEFAULT_GUEST_PAGE_ACCESS })
}
</script>

<style scoped>
.ga-actions {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.ga-list {
  display: flex;
  flex-direction: column;
  max-width: 900px;
}

.ga-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 4px;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.ga-icon {
  opacity: 0.7;
}

.ga-text {
  flex: 1;
  min-width: 0;
}

.ga-title {
  font-weight: 600;
}

.ga-hint {
  font-size: 0.8rem;
  opacity: 0.65;
}
</style>
