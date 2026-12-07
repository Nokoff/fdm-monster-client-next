<template>
  <!-- Phones: a slide-out menu opened from the top bar, so the rail does not eat the narrow screen -->
  <v-navigation-drawer
    v-if="xs"
    v-model="navDrawerOpen"
    temporary
  >
    <div class="d-flex align-center logo-container px-4 ga-3">
      <v-img
        alt="FDM Monster Logo"
        :src="imgLogo"
        class="logo-image flex-grow-0"
      />
      <span class="text-h6 text-uppercase"><span class="font-weight-light">FDM </span><strong>Monster</strong></span>
    </div>

    <v-divider />

    <v-list
      density="compact"
      nav
    >
      <v-list-item
        v-for="([icon, title, path], i) in items"
        :key="i"
        :to="path"
        :prepend-icon="icon"
        :title="title"
        router-link
        @click="navDrawerOpen = false"
      />
    </v-list>
  </v-navigation-drawer>

  <v-navigation-drawer
    v-else
    permanent
    rail
  >
    <div class="d-flex justify-center align-center logo-container">
      <v-img
        alt="FDM Monster Logo"
        :src="imgLogo"
        class="logo-image"
        transition="scale-transition"
      />
    </div>

    <v-divider />

    <v-list
      density="compact"
      nav
    >
      <v-tooltip
        v-for="([icon, title, path], i) in items"
        :key="i"
        location="end"
      >
        <template #activator="{ props }">
          <v-list-item
            v-bind="props"
            :to="path"
            :prepend-icon="icon"
            density="comfortable"
            router-link
          />
        </template>
        <span>{{ title }}</span>
      </v-tooltip>
    </v-list>
  </v-navigation-drawer>
</template>

<script lang="ts" setup>
import { useDisplay } from 'vuetify'
import imgLogo from '@/assets/logo.png'
import { navDrawerOpen } from '@/shared/nav-drawer'

const { xs } = useDisplay()

const items = [
  ['mdi:mdi-monitor-dashboard', 'Live', '/live'],
  ['dashboard', 'Dashboard', '/dashboard'],
  ['view_module', 'Printer Grid', '/printer-grid'],
  ['mdi:mdi-printer', 'Printers', '/printer-list'],
  ['mdi:mdi-tray-full', 'Farm', '/farm'],
  ['mdi:mdi-receipt-text-outline', 'Orders', '/orders'],
  ['mdi:mdi-web', 'Website orders', '/web-orders'],
  ['mdi:mdi-camera', 'Cameras', '/cameras'],
  ['mdi:mdi-history', 'Print Jobs', '/jobs'],
  ['mdi:mdi-folder', 'Files', '/files'],
  ['mdi:mdi-bug', 'Maintenance', '/maintenance-logs'],
  ['mdi:mdi-cog', 'Settings', '/settings']
]
</script>

<style scoped>
.logo-container {
  height: 64px;
}

.logo-image {
  width: 40px;
  max-width: 40px;
  max-height: 40px;
}
</style>
