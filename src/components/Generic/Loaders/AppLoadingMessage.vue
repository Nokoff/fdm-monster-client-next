<script setup lang="ts">
import GridLoader from "@/components/Generic/Loaders/GridLoader.vue";
import imgLogo from '@/assets/logo.svg'
import { useOverlayStore } from "@/store/overlay.store";

const appLoaderStore = useOverlayStore();
</script>

<template>
  <div v-if="appLoaderStore.loading" class="d-flex flex-column align-center">
    <img
      alt=""
      class="mb-6"
      height="96"
      :src="imgLogo"
      width="96"
    />
    <GridLoader
      :size="20"
      color="rgb(var(--v-theme-primary))"
    />
    <div
      class="mt-8"
    >
      {{ appLoaderStore.overlayMessage }}
    </div>
  </div>
</template>

<style scoped>

</style>
