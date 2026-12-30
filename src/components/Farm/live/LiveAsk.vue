<template>
  <v-menu
    v-if="status?.configured"
    v-model="open"
    :close-on-content-click="false"
    :attach="attach"
  >
    <template #activator="{ props: menu }">
      <v-btn
        v-bind="menu"
        size="small"
        variant="tonal"
        prepend-icon="forum"
        title="Ask Claude about the farm"
        :loading="!!asking && !open"
      >Ask</v-btn>
    </template>
    <v-card class="la-card">
      <div
        ref="logRef"
        class="la-log"
        aria-live="polite"
      >
        <template v-if="!turns.length && !asking">
          <div class="la-hint">Ask Claude about the farm. For example:</div>
          <v-btn
            v-for="e in EXAMPLES"
            :key="e"
            size="small"
            variant="tonal"
            class="la-example"
            @click="ask(e)"
          >{{ e }}</v-btn>
        </template>
        <template
          v-for="(t, i) in turns"
          :key="i"
        >
          <div class="la-question">{{ t.question }}</div>
          <div class="la-answer">{{ t.answer }}</div>
        </template>
        <template v-if="asking">
          <div class="la-question">{{ asking }}</div>
          <div class="la-hint"><v-progress-circular
            indeterminate
            size="14"
            width="2"
            class="mr-2"
          />Looking at the farm…</div>
        </template>
        <div
          v-if="error"
          class="la-error"
          role="alert"
        >{{ error }}</div>
      </div>
      <v-text-field
        ref="fieldRef"
        v-model="draft"
        label="Your question"
        density="compact"
        variant="outlined"
        hide-details
        maxlength="1000"
        append-inner-icon="send"
        :readonly="!!asking"
        @click:append-inner="ask(draft)"
        @keydown.enter="ask(draft)"
      />
      <div class="la-foot">
        <span>Claude can make mistakes. It can only look, not change anything. {{ status.left }} of {{ status.limit }} questions left today.</span>
        <v-btn
          v-if="turns.length"
          size="x-small"
          variant="text"
          :disabled="!!asking"
          @click="clear"
        >Start over</v-btn>
      </div>
    </v-card>
  </v-menu>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { FarmAiService, type FarmAiStatus, type FarmAiTurn } from '@/backend/farm-ai.service'

defineProps<{ attach?: HTMLElement }>()

const EXAMPLES = ['What should I do first?', 'Will every order ship on time?', 'What keeps going wrong this week?']
/** Earlier questions sent along, so a follow-up makes sense without the cost growing all day */
const REMEMBERED = 5

const status = ref<FarmAiStatus | null>(null)
const open = ref(false)
const turns = ref<FarmAiTurn[]>([])
const draft = ref('')
/** The question being answered */
const asking = ref('')
const error = ref('')
const logRef = ref<HTMLElement | null>(null)
const fieldRef = ref<{ focus?: () => void } | null>(null)

onMounted(load)

// Ready to type as soon as it opens. The menu takes the focus itself first.
watch(open, (isOpen) => {
  if (isOpen) setTimeout(() => fieldRef.value?.focus?.(), 100)
})

async function load() {
  try {
    status.value = await FarmAiService.status()
  } catch {
    // Without the AI the page works as before
  }
}

async function ask(text: string) {
  const question = text.trim()
  if (!question || asking.value) return
  asking.value = question
  draft.value = ''
  error.value = ''
  void showEnd()
  try {
    const reply = await FarmAiService.ask(question, turns.value.slice(-REMEMBERED))
    if (reply.answer) turns.value.push({ question, answer: reply.answer })
    else error.value = reply.error ?? 'No answer came back'
  } catch {
    error.value = 'The farm server did not answer. Try again.'
  }
  // Ready to send again
  if (error.value) draft.value = question
  asking.value = ''
  void showEnd()
  // Also counts questions asked on another screen
  void load()
}

function clear() {
  turns.value = []
  error.value = ''
}

async function showEnd() {
  await nextTick()
  if (logRef.value) logRef.value.scrollTop = logRef.value.scrollHeight
}
</script>

<style scoped>
.la-card {
  width: min(460px, 94vw);
  padding: 12px 14px;
}

.la-log {
  max-height: min(52vh, 520px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
}

.la-question {
  align-self: flex-end;
  max-width: 85%;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(var(--v-theme-primary), 0.18);
}

.la-question,
.la-answer {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.la-hint,
.la-foot {
  opacity: 0.7;
}

.la-example {
  text-transform: none;
}

.la-error {
  color: rgb(var(--v-theme-error));
}

.la-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 0.75rem;
}
</style>
