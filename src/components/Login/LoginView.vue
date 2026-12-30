<template>
  <v-row
    class="position-relative rose-glow"
    no-gutters
  >
    <v-col
      cols="12"
      lg="12"
    >
      <v-container>
        <div
          class="d-flex align-center"
          style="min-height: calc(100vh - 148px)"
        >
          <v-row
            justify="center"
            class="align-content-center"
          >
            <div class="pt-6 pl-6 d-flex flex-column align-center">
              <Logo />

              <v-toolbar-title class="text-uppercase text-primary">
                <strong>Print Farm</strong>
              </v-toolbar-title>

              <v-toolbar-title class="mt-lg-6 mt-sm-5 mb-md-5">
                {{ greeting() }}! Sign in to see the farm
              </v-toolbar-title>
            </div>

            <v-col
              cols="12"
              md="12"
            >
              <LoginForm class="login-card" />
            </v-col>
          </v-row>
        </div>
      </v-container>
    </v-col>
  </v-row>
</template>

<script lang="ts" setup>
import { greeting } from '@/shared/branding.constants'
import LoginForm from './LoginForm.vue'
</script>

<style lang="scss">
.rose-glow {
  background: radial-gradient(ellipse 60% 55% at 50% 30%, rgba(var(--v-theme-primary), 0.14), transparent);
}

.login-card {
  max-width: 475px;
  margin: 0 auto;
}

.blur-logo {
  position: absolute;
  filter: blur(18px);
  bottom: 0;
  transform: inherit;
}
</style>
