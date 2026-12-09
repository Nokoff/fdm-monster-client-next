<template>
  <section
    class="lv-rq"
    aria-label="Ready to print queue"
  >
    <header class="lv-rq-head">
      <h2 class="lv-rq-title">Up next: Ready to Print</h2>
      <span class="lv-rq-count">{{ entries.length }} figurine{{ entries.length === 1 ? '' : 's' }} waiting</span>
      <v-spacer />
      <span
        v-if="!wall"
        class="lv-rq-hint"
      >In the website's order: express, then ship-by date</span>
    </header>

    <div
      v-if="!entries.length"
      class="lv-rq-empty"
    >Nothing at Ready to Print on the website right now.</div>

    <ol
      v-else
      class="lv-rq-list"
    >
      <li
        v-for="(e, i) in shown"
        :key="e.ref"
        class="lv-rq-row"
      >
        <span class="lv-rq-pos">{{ i + 1 }}</span>
        <img
          v-if="images[e.ref]"
          :src="images[e.ref]"
          :alt="e.itemName ?? e.ref"
          class="lv-rq-img"
        />
        <span
          v-else
          class="lv-rq-img is-empty"
        />
        <div class="lv-rq-body">
          <div
            class="lv-rq-name"
            :title="`${e.customerName} · ${e.ref}${e.itemName ? ` · ${e.itemName}` : ''}`"
          >
            <span class="lv-rq-order">#{{ e.orderNumber }} {{ shortUnit(e.ref) }}</span>
            <span class="lv-rq-cust">{{ e.customerName }}</span>
          </div>
          <div class="lv-rq-badges">
            <LiveStatusBadge
              v-if="e.express"
              label="Express"
              tone="red"
              icon="bolt"
            />
            <LiveStatusBadge
              v-if="e.reprint"
              label="Reprint"
              tone="amber"
              icon="replay"
            />
            <LiveStatusBadge
              v-if="e.needsSlicing"
              label="Needs slicing"
              tone="amber"
              icon="layers"
            />
            <LiveStatusBadge
              v-if="!e.fileReady"
              :label="fileStateText(e.fileState)"
              :tone="e.fileState === 'error' || e.fileState === 'print_fix' ? 'red' : 'grey'"
              icon="cloud_download"
            />
            <span
              v-if="assignedTo[e.ref]"
              class="lv-rq-meta is-next"
            >Next on {{ assignedTo[e.ref] }}</span>
            <LiveStatusBadge
              v-if="e.routeProblem"
              :label="e.routeProblem"
              tone="red"
              icon="report"
            />
            <span
              v-if="e.goesTo"
              class="lv-rq-meta is-route"
              title="Set by the colour routing table: 1 colour, 2-4 colours and 5+ colours each go to their own printer"
            >→ {{ e.goesTo }}</span>
            <span
              v-if="e.colours"
              class="lv-rq-meta"
            >{{ e.colours }} colour{{ e.colours === 1 ? '' : 's' }}</span>
            <span
              v-if="e.shipBy"
              class="lv-rq-meta"
            >Ship by {{ e.shipBy }}</span>
          </div>
        </div>
        <div
          v-if="!wall"
          class="lv-rq-actions"
        >
          <v-btn
            v-if="e.operationsUrl"
            :href="e.operationsUrl"
            target="_blank"
            rel="noopener noreferrer"
            size="small"
            variant="text"
            icon="open_in_new"
            title="Open this unit on the website (needs a website sign-in)"
            :aria-label="`Open ${e.ref} on the website`"
          />
          <v-btn
            size="small"
            variant="tonal"
            prepend-icon="download"
            :disabled="!e.fileReady"
            :loading="downloading === e.ref"
            :title="e.fileReady ? 'Download the 3MF print file' : fileStateText(e.fileState)"
            :aria-label="`Download the 3MF for ${e.ref}`"
            @click="emit('download', e.ref)"
          >3MF</v-btn>
        </div>
      </li>
    </ol>

    <div
      v-if="entries.length > limit"
      class="lv-rq-more"
    >
      <v-btn
        v-if="!wall"
        size="small"
        variant="text"
        @click="expanded = !expanded"
      >{{ expanded ? 'Show fewer' : `Show all ${entries.length}` }}</v-btn>
      <span v-else>+{{ entries.length - limit }} more</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import LiveStatusBadge from './LiveStatusBadge.vue'
import { fileStateText, shortUnit, type ReadyQueueEntry } from './live-model'

const props = defineProps<{
  entries: ReadyQueueEntry[]
  /** Unit ref → name of the printer it is suggested for next */
  assignedTo: Record<string, string>
  images: Record<string, string>
  downloading: string | null
  wall?: boolean
}>()

const emit = defineEmits<{ download: [ref: string] }>()

const expanded = ref(false)
const limit = computed(() => (props.wall ? 8 : 10))
const shown = computed(() => (expanded.value && !props.wall ? props.entries : props.entries.slice(0, limit.value)))

</script>

<style scoped>
.lv-rq {
  margin-top: 16px;
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  border-radius: 10px;
  padding: 10px 12px;
}

.lv-rq-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 8px;
}

.lv-rq-title {
  font-size: 0.95rem;
  font-weight: 600;
  margin: 0;
}

.lv-rq-count,
.lv-rq-hint {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-rq-empty {
  font-size: 0.85rem;
  color: var(--lv-text-2);
  padding: 6px 0;
}

.lv-rq-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 6px 12px;
}

.lv-rq-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--lv-surface-2);
  border: 1px solid var(--lv-border);
  min-width: 0;
}

.lv-rq-pos {
  flex: none;
  width: 22px;
  text-align: center;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--lv-text-3);
  font-variant-numeric: tabular-nums;
}

.lv-rq-img {
  width: 44px;
  height: 44px;
  flex: none;
  object-fit: contain;
  border-radius: 6px;
  background: var(--lv-surface-3);
  border: 1px solid var(--lv-border);
}

.lv-rq-body {
  flex: 1;
  min-width: 0;
}

.lv-rq-name {
  font-size: 0.85rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-rq-order {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lv-rq-cust {
  margin-left: 6px;
  color: var(--lv-text-2);
}

.lv-rq-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 3px;
}

.lv-rq-meta {
  font-size: 0.72rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-rq-meta.is-route {
  color: var(--lv-text);
  font-weight: 600;
}

.lv-rq-meta.is-next {
  color: var(--lv-blue);
  font-weight: 600;
}

.lv-rq-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.lv-rq-more {
  margin-top: 6px;
  font-size: 0.8rem;
  color: var(--lv-text-2);
}

@media (max-width: 600px) {
  .lv-rq-list {
    grid-template-columns: 1fr;
  }
}
</style>
