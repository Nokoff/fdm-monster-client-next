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
                Welcome! Please register your account
              </v-toolbar-title>
            </div>

            <v-col
              cols="12"
              md="12"
            >
              <RegistrationForm class="registration-card" />
            </v-col>
          </v-row>
        </div>
      </v-container>
    </v-col>
  </v-row>
</template>

<script lang="ts" setup>
import RegistrationForm from './RegistrationForm.vue'
</script>

<style lang="scss">
.rose-glow {
  background: radial-gradient(ellipse 60% 55% at 50% 30%, rgba(var(--v-theme-primary), 0.14), transparent);
}

.registration-card {
  max-width: 475px;
  margin: 0 auto;
}
</style>
