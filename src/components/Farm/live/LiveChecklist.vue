<template>
  <v-dialog
    v-model="open"
    max-width="520"
    scrollable
  >
    <template #activator="{ props: dialog }">
      <slot
        name="activator"
        :props="dialog"
      >
        <v-btn
          v-bind="dialog"
          :size="size ?? 'small'"
          variant="text"
          icon="checklist"
          title="What to check before printing"
          :aria-label="`Print checklist for ${unitRef}`"
        />
      </slot>
    </template>
    <v-card>
      <v-card-title>Before printing {{ unitRef }}</v-card-title>
      <v-progress-linear
        v-if="busy"
        indeterminate
      />
      <v-card-text
        v-if="list"
        class="lc-body"
      >
        <section v-if="list.checks">
          <h3>{{ list.product ?? 'This product' }}</h3>
          <template v-if="!editing">
            <v-checkbox
              v-for="c in list.checks"
              :key="c"
              :model-value="list.done.includes(c)"
              :label="c"
              :disabled="busy"
              density="compact"
              hide-details
              @update:model-value="tick(c)"
            />
            <p
              v-if="!list.checks.length"
              class="lc-sub"
            >No checks for this product yet, such as supports or a brim.</p>
            <p
              v-if="list.done.length && list.doneAt"
              class="lc-sub"
            >Last ticked {{ list.doneBy ? `by ${list.doneBy} ` : '' }}{{ new Date(list.doneAt).toLocaleString() }}. A new
              file version has to be checked again.</p>
            <v-btn
              size="small"
              variant="text"
              prepend-icon="edit"
              @click="edit"
            >{{ list.checks.length ? 'Change the checks' : 'Add checks' }}</v-btn>
          </template>
          <template v-else>
            <v-textarea
              v-model="draft"
              label="One check per line"
              hint="For every unit of this product"
              persistent-hint
              auto-grow
              rows="3"
              variant="outlined"
              density="compact"
            />
            <div class="lc-buttons">
              <v-btn
                size="small"
                variant="text"
                @click="editing = false"
              >Cancel</v-btn>
              <v-btn
                size="small"
                color="primary"
                :loading="busy"
                @click="save"
              >Save</v-btn>
            </div>
          </template>
        </section>
        <section v-if="list.website?.enabled && list.website.checks.length">
          <h3>Every product, from the website</h3>
          <p class="lc-sub">The artist ticks these there when uploading the print file. Change them in the website's
            Operations settings.</p>
          <ul>
            <li
              v-for="c in list.website.checks"
              :key="c.text"
            >{{ c.text }}<details v-if="c.help">
              <summary>How</summary>{{ c.help }}
            </details></li>
          </ul>
        </section>
      </v-card-text>
      <v-card-text v-else-if="error">{{ error }}</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="open = false">Close</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { HeartfeltService, type UnitChecklist } from '@/backend/heartfelt.service'

const props = defineProps<{ unitRef: string; size?: string }>()

const open = ref(false)
const busy = ref(false)
const editing = ref(false)
const draft = ref('')
const error = ref('')
const list = ref<UnitChecklist>()

watch(open, (shown) => {
  if (!shown) return
  editing.value = false
  void run(() => HeartfeltService.checklist(props.unitRef))
})

async function run(action: () => Promise<UnitChecklist>) {
  busy.value = true
  error.value = ''
  try {
    list.value = await action()
    return true
  } catch {
    // The request itself already told what went wrong
    error.value = 'Could not load the checklist. Try again in a moment.'
    return false
  } finally {
    busy.value = false
  }
}

function tick(check: string) {
  const done = list.value!.done
  const checks = done.includes(check) ? done.filter((c) => c !== check) : [...done, check]
  void run(() => HeartfeltService.setChecksDone(props.unitRef, checks))
}

function edit() {
  draft.value = list.value!.checks!.join('\n')
  editing.value = true
}

async function save() {
  const checks = draft.value.split('\n').map((c) => c.trim()).filter(Boolean)
  if (await run(() => HeartfeltService.setProductChecks(props.unitRef, checks))) editing.value = false
}
</script>

<style scoped>
.lc-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.lc-body h3 {
  font-size: 0.95rem;
  font-weight: 600;
}

.lc-body ul {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding-left: 18px;
}

.lc-body details {
  white-space: pre-line;
  font-size: 0.8rem;
  opacity: 0.8;
}

.lc-sub {
  font-size: 0.8rem;
  opacity: 0.7;
}

.lc-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
</style>
