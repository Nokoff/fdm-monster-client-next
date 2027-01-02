<template>
  <div
    ref="rootRef"
    class="live-root"
    :class="{ 'live-wall': wall, 'is-fullscreen': isFullscreen, 'is-classic': classic, 'farm-layout': !classic }"
    @keydown.esc="onEscape"
  >
    <!-- Keep the controls mounted so open dialogs and sound settings survive layout changes. -->
    <div class="lv-toolbar">
      <!-- The wall screen has no menu or top bar, so it carries the brand itself -->
      <img
        v-if="wall && !classic"
        alt=""
        class="lv-brand"
        :src="imgLogo"
      />
      <h1 class="lv-title">{{ classic ? 'Live' : wall ? 'Heartfelt Print Farm' : 'Print farm' }}</h1>
      <span
        class="lv-fresh"
        :class="`fresh-${freshness.state}`"
        :title="freshness.title"
        role="status"
      >
        <span class="lv-fresh-dot" />{{ freshness.label }}
      </span>
      <span class="lv-clock">{{ clock }}</span>

      <v-spacer />

      <v-btn
        v-if="updateReady"
        size="small"
        variant="tonal"
        color="info"
        prepend-icon="refresh"
        title="A new version of the print farm is installed. Reload this page to use it."
        @click="reloadApp()"
      >Update ready</v-btn>
      <v-btn v-if="!classic && !wall" variant="tonal" prepend-icon="tune"
        :aria-expanded="toolsOpen" aria-controls="farm-tools" @click="toolsOpen = !toolsOpen"
      >{{ xs ? 'More' : 'Tools & automation' }}</v-btn>
      <v-btn v-if="!classic && !wall && !xs" variant="tonal" prepend-icon="tv" @click="enterWall">Wall view</v-btn>
      <div id="farm-tools" v-show="classic || wall || toolsOpen" class="farm-tools">
      <!-- Each question costs money, so guests do not get it -->
      <LiveAsk
        v-if="!wall && !guestAccess.isGuest"
        :attach="isFullscreen ? rootRef ?? undefined : undefined"
      />
      <LiveRound v-if="!wall && !guestAccess.isGuest" />
      <LiveDay
        v-if="!wall && !guestAccess.isGuest"
        :attach="isFullscreen ? rootRef ?? undefined : undefined"
      />
      <LiveAssembly
        v-if="!wall && !guestAccess.isGuest"
        :printers="printers"
        :attach="isFullscreen ? rootRef ?? undefined : undefined"
      />
      <LiveWeek
        v-if="!wall && !guestAccess.isGuest"
        :printers="printers"
        :attach="isFullscreen ? rootRef ?? undefined : undefined"
      />
      <LivePatterns
        v-if="!wall && !guestAccess.isGuest"
        :printers="printers"
        :attach="isFullscreen ? rootRef ?? undefined : undefined"
      />
      <LiveSoundMenu
        v-if="!wall || classic"
        :prefs="soundPrefs"
        :blocked="soundBlocked"
        :supported="soundSupported"
        :attach="isFullscreen ? rootRef : undefined"
        :alert-settings="alertSettings"
        :can-change-alerts="!readonly"
        @alert-settings="setAlertSettings"
        @test="testSound"
      />

      <template v-if="!wall">
        <!-- The three auto-resume switches share one menu, so the toolbar stays on one line -->
        <v-menu
          :close-on-content-click="false"
          :attach="isFullscreen ? rootRef ?? undefined : undefined"
        >
          <template #activator="{ props: menu }">
            <button
              v-bind="menu"
              type="button"
              class="lv-plr lv-auto"
              :class="{ 'is-on': autoResumeOn > 0 }"
              :title="autoResumeTitle"
            >
              <v-icon
                icon="autorenew"
                size="small"
                class="lv-ai-icon"
                aria-hidden="true"
              />
              <span class="lv-plr-label">Auto-resume</span>
              <span class="lv-plr-heads">· {{ autoResumeOn ? `${autoResumeOn} of 3 on` : 'off' }}</span>
              <v-icon
                icon="expand_more"
                size="small"
                aria-hidden="true"
              />
            </button>
          </template>
          <v-card
            class="lv-view-menu lv-auto-menu"
            min-width="340"
            max-width="440"
          >
            <div class="lv-auto-item">
                <div
                  class="lv-auto-head"
                  :title="powerLossTitle"
                >
                  <v-switch
                    :model-value="powerLoss.enabled"
                    :loading="powerLossSaving"
                    :disabled="readonly || !powerLossLoaded || powerLossSaving"
                    color="success"
                    density="compact"
                    hide-details
                    inset
                    aria-label="Auto-resume after power loss"
                    @update:model-value="setPowerLoss(!!$event)"
                  />
                  <span class="lv-auto-name">After power loss</span>
                </div>
              <LiveResumeDelay
                :seconds="powerLoss.delaySeconds"
                :disabled="readonly || !powerLossLoaded || powerLossSaving"
                label="Seconds to wait before acting after a power loss"
                @change="setPowerLossDelay"
              />
              <div class="lv-tangle-note">Snapmaker U1 / Klipper printers are restarted and their saved print resumed. Gives up after 3 restarts.<template v-if="powerLoss.events.length"> Last: {{ powerLossLast }}.</template></div>
            </div>
            <div class="lv-auto-item">
                <div
                  class="lv-auto-head"
                  :title="tangleTitle"
                >
                  <v-switch
                    :model-value="tangle.enabled"
                    :loading="tangleSaving"
                    :disabled="readonly || !tangleLoaded || tangleSaving"
                    color="success"
                    density="compact"
                    hide-details
                    inset
                    aria-label="Auto-resume false tangle alerts"
                    @update:model-value="setTangle(!!$event)"
                  />
                  <span class="lv-auto-name">False tangle alerts</span>
                </div>
                <div
                  v-if="!tangle.printers.length"
                  class="lv-tangle-empty"
                >No Klipper printers</div>
                <div
                  v-for="hp in tangle.printers"
                  :key="hp.printerId"
                  class="lv-tangle-row"
                >
                  <span class="lv-tangle-name">{{ hp.name }}</span>
                  <v-btn-toggle
                    :model-value="hp.extruders"
                    multiple
                    density="compact"
                    variant="outlined"
                    divided
                    :disabled="readonly || tangleSaving"
                    :aria-label="`Toolheads for tangle auto-resume on ${hp.name}`"
                    @update:model-value="setTangleHeads(hp.printerId, $event)"
                  >
                    <v-btn
                      v-for="n in [0, 1, 2, 3]"
                      :key="n"
                      :value="n"
                      size="small"
                      :title="`Toolhead ${n + 1} on the printer (T${n}, extruder[${n}])`"
                    >T{{ n }}</v-btn>
                  </v-btn-toggle>
                </div>
                <LiveResumeDelay
                  :seconds="tangle.delaySeconds"
                  :disabled="readonly || !tangleLoaded || tangleSaving"
                  label="Seconds to wait before resuming after a tangle alert"
                  @change="setTangleDelay"
                />
                <div class="lv-tangle-note">Only pauses that come straight after a tangle alert on a chosen toolhead are resumed. Stops after 30 in an hour per printer.</div>
            </div>
            <div class="lv-auto-item">
                <div
                  class="lv-auto-head"
                  :title="feederTitle"
                >
                  <v-switch
                    :model-value="feeder.enabled"
                    :loading="feederSaving"
                    :disabled="readonly || !feederLoaded || feederSaving"
                    color="success"
                    density="compact"
                    hide-details
                    inset
                    aria-label="Auto-resume false feeder wheel speed faults"
                    @update:model-value="setFeeder(!!$event)"
                  />
                  <span class="lv-auto-name">False feeder wheel speed faults</span>
                </div>
                <div
                  v-if="!feeder.printers.length"
                  class="lv-tangle-empty"
                >No Klipper printers</div>
                <div
                  v-for="hp in feeder.printers"
                  :key="hp.printerId"
                  class="lv-tangle-row"
                >
                  <span class="lv-tangle-name">{{ hp.name }}</span>
                  <v-btn-toggle
                    :model-value="hp.extruders"
                    multiple
                    density="compact"
                    variant="outlined"
                    divided
                    :disabled="readonly || feederSaving"
                    :aria-label="`Toolheads for feeder fault auto-resume on ${hp.name}`"
                    @update:model-value="setFeederHeads(hp.printerId, $event)"
                  >
                    <v-btn
                      v-for="n in [0, 1, 2, 3]"
                      :key="n"
                      :value="n"
                      size="small"
                      :title="`Toolhead ${n + 1} on the printer (T${n}, extruder[${n}])`"
                    >T{{ n }}</v-btn>
                  </v-btn-toggle>
                </div>
                <LiveResumeDelay
                  :seconds="feeder.delaySeconds"
                  :disabled="readonly || !feederLoaded || feederSaving"
                  label="Seconds to wait before resuming after a feeder fault"
                  @change="setFeederDelay"
                />
                <div class="lv-tangle-note">"The feeder detects an abnormal encoder wheel speed during filament loading." Only pauses that come straight after it on a chosen toolhead are resumed. Stops after 30 in an hour per printer.</div>
            </div>
          </v-card>
        </v-menu>

        <div
          v-if="aiPrinters.length"
          class="lv-plr lv-ai"
          :class="{ 'is-on': aiSpaghettiOn.length > 0 }"
          :title="aiTitle"
        >
          <v-icon
            icon="visibility"
            size="small"
            class="lv-ai-icon"
          />
          <span class="lv-plr-label">AI detection</span>
          <span class="lv-plr-heads">{{ aiSummary }}</span>
          <v-menu
            :close-on-content-click="false"
            @update:model-value="(open: boolean) => open && loadAi()"
          >
            <template #activator="{ props: menu }">
              <v-btn
                v-bind="menu"
                icon="tune"
                size="x-small"
                variant="text"
                title="Switch the camera AI checks on each printer"
                aria-label="Choose AI detection per printer"
              />
            </template>
            <v-card
              class="lv-view-menu"
              min-width="340"
            >
              <div class="lv-menu-label">Camera AI checks on each printer</div>
              <div
                v-for="ap in aiPrinters"
                :key="ap.printerId"
                class="lv-tangle-row"
              >
                <span class="lv-tangle-name">{{ ap.name }}</span>
                <span
                  v-if="!ap.detection"
                  class="lv-ai-offline"
                >{{ ap.error ?? 'Not reachable' }}</span>
                <span
                  v-else
                  class="lv-ai-controls"
                >
                  <v-btn-toggle
                    :model-value="aiChecks(ap)"
                    multiple
                    density="compact"
                    variant="outlined"
                    color="success"
                    divided
                    :disabled="readonly || aiSaving === ap.printerId || !ap.detection.enabled"
                    @update:model-value="setAiChecks(ap, $event)"
                  >
                    <v-btn
                      value="spaghetti"
                      size="small"
                      title="Pause the print when the camera sees spaghetti"
                    >Spaghetti</v-btn>
                    <v-btn
                      value="bedCheck"
                      size="small"
                      title="Check the bed is clear before a print starts"
                    >Bed check</v-btn>
                  </v-btn-toggle>
                  <v-switch
                    :model-value="ap.detection.enabled"
                    :loading="aiSaving === ap.printerId"
                    :disabled="readonly || aiSaving === ap.printerId"
                    color="success"
                    density="compact"
                    hide-details
                    inset
                    :title="ap.detection.enabled ? 'AI detection on: switch off every camera check' : 'AI detection off on this printer'"
                    :aria-label="`AI detection on ${ap.name}`"
                    @update:model-value="setAi(ap, { enabled: !!$event })"
                  />
                </span>
              </div>
              <div class="lv-tangle-note">Set on the printer itself, as on its screen, and takes effect straight away, also mid-print. The switch turns all its camera checks off or on.</div>
            </v-card>
          </v-menu>
        </div>


        <v-menu :close-on-content-click="false">
          <template #activator="{ props: menu }">
            <v-btn
              v-bind="menu"
              size="small"
              variant="tonal"
              prepend-icon="tune"
              class="lv-view-btn"
            >View</v-btn>
          </template>
          <v-card
            class="lv-view-menu"
            min-width="280"
          >
            <div class="lv-menu-label">Live theme</div>
            <v-btn-toggle
              v-model="prefs.theme"
              aria-label="Live theme"
              density="compact"
              variant="outlined"
              divided
              mandatory
              class="w-100"
            >
              <v-btn value="modern" size="small" class="flex-grow-1">Modern</v-btn>
              <v-btn value="classic" size="small" class="flex-grow-1">Classic</v-btn>
            </v-btn-toggle>
            <div class="lv-menu-label">Printer type</div>
            <v-select
              v-model="prefs.type"
              :items="typeOptions"
              item-title="title"
              item-value="value"
              density="compact"
              variant="outlined"
              hide-details
            />
            <div class="lv-menu-label">Sort</div>
            <v-select
              v-model="prefs.sort"
              :items="SORTS"
              item-title="title"
              item-value="value"
              density="compact"
              variant="outlined"
              hide-details
            />
            <div class="lv-menu-label">Density</div>
            <v-btn-toggle
              v-model="prefs.density"
              density="compact"
              variant="outlined"
              divided
              mandatory
              class="w-100"
            >
              <v-btn
                v-for="d in DENSITIES"
                :key="d.value"
                :value="d.value"
                size="small"
                class="flex-grow-1"
              >{{ d.title }}</v-btn>
            </v-btn-toggle>
            <template v-if="!xs">
              <div class="lv-menu-label">Columns</div>
              <v-btn-toggle
                v-model="prefs.columns"
                density="compact"
                variant="outlined"
                divided
                mandatory
                class="w-100"
              >
                <v-btn
                  :value="0"
                  size="small"
                  title="Fit as many as the screen allows"
                >Auto</v-btn>
                <v-btn
                  v-for="n in [1, 2, 3, 4, 5, 6]"
                  :key="n"
                  :value="n"
                  size="small"
                >{{ n }}</v-btn>
              </v-btn-toggle>
            </template>
          </v-card>
        </v-menu>

        <v-btn
          v-if="classic && !xs"
          size="small"
          variant="tonal"
          prepend-icon="tv"
          title="Wall screen: fullscreen, large figures, no controls"
          @click="enterWall"
        >Wall</v-btn>
        <v-btn
          v-if="!xs"
          size="small"
          variant="tonal"
          prepend-icon="videocam"
          :href="$router.resolve('/stream').href"
          target="_blank"
          title="Stream view: a screen for viewers at home, to capture in OBS and stream to YouTube"
        >Stream</v-btn>
      </template>
      <template v-else>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="videocam"
          v-if="!classic"
          :aria-pressed="wallCameras"
          @click="wallCameras = !wallCameras"
        >Cameras</v-btn>
        <v-btn
          size="small"
          variant="tonal"
          prepend-icon="close"
          @click="exitWall"
        >Exit wall screen</v-btn>
      </template>
      </div>
    </div>

    <LiveOverviewStrip
      v-if="loaded"
      class="lv-section"
      :printers="printers"
      :alerts-by-printer="alertsByPrinter"
      :queue-count="queueCount"
      :with-work="withWork"
      :now="now"
      :active-filter="wall ? 'all' : prefs.filter"
      :classic="classic"
      :wall="wall && !classic"
      @filter="setFilter"
    />

    <div v-if="!wall && !classic && (prefs.filter !== 'all' || prefs.type !== null)" class="lv-filter-bar">
      <v-btn size="x-small" variant="text" prepend-icon="close" @click="clearFilters">Clear printer filters</v-btn>
    </div>

    <LiveAlertPanel
      v-if="loaded"
      class="lv-section"
      :alerts="allAlerts"
      :acks="acks"
      :first-seen="firstSeen"
      :classic="classic"
      :wall="wall"
      :can-snooze="!readonly"
      :snoozing="snoozing"
      @ack="ack"
      @unack="unack"
      @snooze="snoozeAlert"
      @unsnooze="unsnoozeAlert"
      @goto="gotoPrinter"
    />

    <div class="lv-workspace">
      <section class="lv-printers" aria-label="Printers">
        <!-- Single-printer focus -->
        <div
          v-if="focused"
          class="lv-focus lv-section"
        >
          <div class="lv-focus-bar">
            <v-btn
              size="small"
              variant="text"
              prepend-icon="arrow_back"
              @click="focusId = null"
            >All printers</v-btn>
            <v-spacer />
            <span
              v-if="focusIndex >= 0"
              class="lv-focus-pos"
            >{{ focusIndex + 1 }} / {{ visible.length }}</span>
            <v-btn
              size="small"
              variant="text"
              icon="chevron_left"
              aria-label="Previous printer"
              :disabled="visible.length < (focusIndex < 0 ? 1 : 2)"
              @click="stepFocus(-1)"
            />
            <v-btn
              size="small"
              variant="text"
              icon="chevron_right"
              aria-label="Next printer"
              :disabled="visible.length < (focusIndex < 0 ? 1 : 2)"
              @click="stepFocus(1)"
            />
          </div>
          <LivePrinterCard
            v-bind="cardProps(focused)"
            layout="focus"
            :density="'detailed'"
            :classic="classic"
            v-on="cardEvents(focused)"
          />
        </div>

        <!-- Grid -->
        <div v-else class="farm-groups">
          <section v-for="group in printerGroups" :key="group.kind" :class="'farm-' + group.kind">
            <button v-if="group.kind === 'idle' || group.kind === 'offline'" type="button"
              class="farm-group-toggle" :aria-expanded="!folded[group.kind]"
              @click="toggleGroup(group.kind)"
            >{{ group.kind === 'idle' ? 'Idle' : 'Offline' }} ({{ group.items.length }})
              <v-icon>{{ folded[group.kind] ? 'expand_more' : 'expand_less' }}</v-icon>
            </button>
            <div v-show="!folded[group.kind] || draggingRef" class="lv-grid"
              :class="{ 'is-stale': freshness.state === 'stale' }"
              :style="group.kind === 'custom' || prefs.columns ? gridStyle : undefined">
              <LivePrinterCard
                v-for="p in group.items"
                :id="`live-printer-${p.printerId}`"
                :key="p.printerId"
                v-bind="cardProps(p)"
                :density="wall ? 'standard' : prefs.density"
                :wall="wall"
                :classic="classic"
                :summary="group.kind === 'idle' || group.kind === 'offline'"
                :class="{ 'show-wall-camera': wall && wallCameras }"
                v-on="cardEvents(p)"
              />
            </div>
          </section>
        </div>

        <div
          v-if="loaded && !lastOkAt"
          class="lv-empty"
          role="status"
        >{{ pollError ?? 'Server not reachable' }}. Trying again every few seconds.</div>
        <div
          v-else-if="loaded && !printers.length"
          class="lv-empty"
        >No printers yet. Add them on the Printers page.</div>
        <div
          v-else-if="loaded && !visible.length && !focused"
          class="lv-empty"
        >
          No printers match this filter.
          <v-btn
            size="small"
            variant="text"
            @click="clearFilters"
          >Show all</v-btn>
        </div>
      </section>

      <aside
        v-if="readyQueueAvailable"
        class="lv-queue"
        :class="{ 'is-collapsed': queueCollapsed && !wall && !classic }"
        aria-label="Print queue"
      >
        <v-btn
          v-if="!wall && !classic"
          class="lv-queue-toggle"
          size="small"
          variant="text"
          :prepend-icon="queueCollapsed ? 'expand_more' : 'expand_less'"
          :aria-expanded="!queueCollapsed"
          aria-controls="live-ready-queue"
          @click="queuePanelOpen = queueCollapsed"
        >{{ queueCollapsed ? `Queue · ${upNextEntries.length}${readyQueueStale ? ' · Stale' : ''}` : 'Collapse queue' }}</v-btn>
        <!-- Website units at Ready to Print, in the order to print them -->
        <p v-if="readyQueueStale && (!queueCollapsed || wall || classic)" class="lv-queue-stale" role="status">
          Website unavailable. Showing the last retrieved queue.
        </p>
        <LiveReadyQueue
          :modern="!classic"
          id="live-ready-queue"
          v-show="!queueCollapsed || wall || classic"
          v-model:expanded="readyQueueExpanded"
          :entries="upNextEntries"
          :shown="visibleReadyEntries"
          :assigned-to="assignedTo"
          :images="unitImages"
          :downloading="downloading"
          :wall="wall"
          :printers="sendTargets"
          :dragging-ref="draggingRef"
          :dragging-sent="draggingSent"
          :busy="sendingRef"
          :readonly="readonly || readyQueueStale"
          :now="now"
          @download="downloadRef"
          @send="(ref: string, printerId: number) => void markSent(ref, printerId)"
          @unsend="(ref: string) => void markSent(ref, null)"
          @drag-start="(ref: string) => (draggingRef = ref)"
          @drag-end="draggingRef = null"
        />
        <!-- Paid units still before Ready to Print on the website -->
        <LiveNotReadyQueue
          v-show="!queueCollapsed || wall || classic"
          v-model:expanded="notReadyExpanded"
          :entries="notReadyEntries"
          :images="unitImages"
          :wall="wall"
          :readonly="readonly"
          :now="now"
        />
      </aside>
    </div>

    <nav v-if="!classic && !wall" class="farm-nav" aria-label="Print farm shortcuts">
      <button type="button" @click="jumpTo('farm')"><v-icon>home</v-icon>Farm</button>
      <button v-if="readyQueueAvailable" type="button" @click="jumpTo('queue')"><v-icon>layers</v-icon>Queue</button>
      <button v-if="loaded" type="button" @click="jumpTo('alerts')"><v-icon>warning_amber</v-icon>Alerts</button>
      <button type="button" @click="jumpTo('tools')"><v-icon>more_horiz</v-icon>More</button>
    </nav>

    <!-- Printer event history -->
    <v-dialog
      :model-value="eventLogTarget !== null"
      max-width="720"
      :attach="isFullscreen ? rootRef ?? undefined : undefined"
      @update:model-value="(v: boolean) => !v && closeEventLog()"
    >
      <v-card v-if="eventLogTarget" class="lv-enlarged">
        <div class="lv-enlarged-head">
          <div>
            <strong>{{ eventLogTarget.name }} event log</strong>
            <div class="text-caption text-medium-emphasis">Recent events captured while the server is running</div>
          </div>
          <v-spacer />
          <v-btn icon="refresh" size="small" variant="text" aria-label="Refresh event log" :loading="eventLogLoading" @click="loadPrinterEventLog()" />
          <v-btn icon="close" size="small" variant="text" aria-label="Close event log" @click="closeEventLog()" />
        </div>
        <div class="pa-4">
          <v-select v-model="eventLogFilter" :items="eventLogFilters" label="Filter events" density="compact" variant="outlined" hide-details class="mb-3" />
          <div v-if="eventLogError" class="text-error text-body-2">{{ eventLogError }}</div>
          <div v-else-if="eventLogLoading && !printerEventLogs.length" class="text-body-2 text-medium-emphasis">Loading events…</div>
          <div v-else-if="!filteredPrinterEventLogs.length" class="text-body-2 text-medium-emphasis py-4 text-center">
            {{ printerEventLogs.length ? 'No events match this filter.' : 'No recent events recorded for this printer.' }}
          </div>
          <v-list v-else lines="two" density="compact" class="lv-event-log">
            <v-list-item v-for="entry in filteredPrinterEventLogs" :key="entry.id">
              <template #prepend><v-icon :color="eventLogColor(entry.type)">{{ eventLogIcon(entry.type) }}</v-icon></template>
              <v-list-item-title>{{ entry.title }}</v-list-item-title>
              <v-list-item-subtitle>
                {{ new Date(entry.timestamp).toLocaleString() }}<template v-if="entry.detail"> · {{ entry.detail }}</template>
              </v-list-item-subtitle>
            </v-list-item>
          </v-list>
        </div>
      </v-card>
    </v-dialog>

    <!-- Enlarged camera -->
    <v-dialog
      :model-value="enlargeId !== null"
      max-width="1400"
      :attach="isFullscreen ? rootRef ?? undefined : undefined"
      @update:model-value="(v: boolean) => !v && closeEnlarge()"
    >
      <v-card
        v-if="enlarged"
        class="lv-enlarged"
      >
        <div class="lv-enlarged-head">
          <strong>{{ enlarged.name }}</strong>
          <span
            v-if="enlarged.progress !== null && (enlarged.state === 'printing' || enlarged.state === 'paused')"
            class="lv-enlarged-meta"
          >{{ Math.floor(enlarged.progress) }}%<template v-if="enlarged.remainingSeconds !== null"> · {{ duration(enlarged.remainingSeconds) }} left</template></span>
          <v-spacer />
          <v-btn
            icon="close"
            size="small"
            variant="text"
            aria-label="Close"
            @click="closeEnlarge()"
          />
        </div>
        <div
          v-if="enlargedSrc && !enlargedFailed"
          class="lv-enlarged-view"
          :class="{ 'is-zoomed': zoom.scale > 1, 'is-panning': zoomDrag !== null }"
          title="Scroll to zoom, drag to pan, double-click to reset"
          @wheel.prevent="onZoomWheel"
          @pointerdown="onZoomPointerDown"
          @pointermove="onZoomPointerMove"
          @pointerup="onZoomPointerUp"
          @pointercancel="onZoomPointerUp"
          @dblclick="resetZoom()"
        >
          <img
            ref="enlargedImg"
            :src="enlargedSrc"
            :alt="`${enlarged.name} camera`"
            class="lv-enlarged-img"
            draggable="false"
            :style="{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }"
            @error="enlargedFailed = true"
          />
          <span
            v-if="zoom.scale > 1"
            class="lv-zoom-chip"
          >{{ zoom.scale.toFixed(1) }}×</span>
          <!-- Why the printer stopped, as on its card, but along the top so the bed stays in view -->
          <div
            v-if="enlargedBand"
            class="lv-enlarged-band"
            :class="{ 'is-amber': enlarged.printerState !== 'error' && enlarged.state !== 'error' }"
            role="alert"
          >
            <strong>{{ enlargedBand.title }}</strong>
            <span>{{ enlargedBand.message }}</span>
          </div>
        </div>
        <div
          v-else
          class="lv-empty"
        >{{ enlargedLoading ? 'Connecting to camera…' : 'Camera not available' }}</div>
      </v-card>
    </v-dialog>

    <!-- Enlarged model picture (thumbnails on the cards and in Up next) -->
    <v-dialog
      :model-value="imageView !== null"
      max-width="900"
      :attach="isFullscreen ? rootRef ?? undefined : undefined"
      @update:model-value="(v: boolean) => !v && (imageView = null)"
    >
      <v-card
        v-if="imageView"
        class="lv-enlarged"
      >
        <div class="lv-enlarged-head">
          <strong>{{ imageView.title || 'Model preview' }}</strong>
          <v-spacer />
          <v-btn
            icon="close"
            size="small"
            variant="text"
            aria-label="Close"
            @click="imageView = null"
          />
        </div>
        <img
          :src="imageView.src"
          :alt="imageView.title || 'Model preview'"
          class="lv-image-view"
          draggable="false"
          @click="imageView = null"
        />
      </v-card>
    </v-dialog>

    <!-- Stop confirmation -->
    <v-dialog
      :model-value="stopTarget !== null"
      :persistent="stopping"
      max-width="440"
      @update:model-value="(v: boolean) => !v && (stopTarget = null)"
    >
      <v-card v-if="stopTarget">
        <v-card-title class="text-subtitle-1 font-weight-bold">Stop the print on {{ stopTarget.name }}?</v-card-title>
        <v-card-text class="text-body-2">
          <div v-if="stopTarget.fileName">{{ cleanFileName(stopTarget.fileName) }}<template v-if="stopTarget.progress !== null"> · {{ Math.floor(stopTarget.progress) }}% done</template></div>
          <div class="mt-2">The print is cancelled on the printer and cannot be resumed.</div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            variant="text"
            :disabled="stopping"
            @click="stopTarget = null"
          >Close</v-btn>
          <v-btn
            color="error"
            variant="flat"
            :loading="stopping"
            @click="confirmStop"
          >Stop print</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar
      v-model="actionErrorShown"
      color="error"
      timeout="10000"
    >{{ actionError }}</v-snackbar>
    <v-snackbar
      :key="bedUndo?.printerId"
      :model-value="!!bedUndo"
      :timeout="BED_UNDO_MS"
      @update:model-value="(shown: boolean) => shown || (bedUndo = null)"
    >
      {{ bedUndo?.name }}: bed marked clear
      <template #actions>
        <v-btn
          variant="flat"
          color="primary"
          @click="undoBedCleared"
        >Undo</v-btn>
      </template>
    </v-snackbar>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import imgLogo from '@/assets/logo.svg'
import { socketState } from '@/shared/socketio.service'
import {
  FarmService,
  type AiDetectionPrinter,
  type AiDetectionState,
  type AlertSnooze,
  type LiveAlertSettings,
  type LivePrinter,
  type PowerLossResumeStatus,
  type SnoozeFor,
  type TangleResumeStatus,
} from '@/backend/farm.service'
import { resolveCameraStreamSrc } from '@/shared/camera-source.composable'
import { useCameraStills } from '@/shared/camera-stills.composable'
import { useLiveThumbnails } from '@/shared/live-thumbnails.composable'
import { isProxiedCameraSource } from '@/models/camera-streams/camera-stream'
import { PrintersService } from '@/backend'
import { HeartfeltService, type HeartfeltOrder, type NextPrintSuggestion, type OrderRisk } from '@/backend/heartfelt.service'
import { useGlobalQueueQuery } from '@/queries/global-queue.query'
import { usePrinterStore } from '@/store/printer.store'
import { useGuestAccessStore } from '@/store/guest-access.store'
import { useFileExplorer } from '@/shared/file-explorer.composable'
import { getPrinterTypeName } from '@/shared/printer-types.constants'
import LiveOverviewStrip from './live/LiveOverviewStrip.vue'
import LiveAlertPanel from './live/LiveAlertPanel.vue'
import LivePrinterCard from './live/LivePrinterCard.vue'
import LiveReadyQueue from './live/LiveReadyQueue.vue'
import LiveNotReadyQueue from './live/LiveNotReadyQueue.vue'
import LiveAsk from './live/LiveAsk.vue'
import LivePatterns from './live/LivePatterns.vue'
import LiveAssembly from './live/LiveAssembly.vue'
import LiveDay from './live/LiveDay.vue'
import LiveRound from './live/LiveRound.vue'
import LiveWeek from './live/LiveWeek.vue'
import LiveSoundMenu from './live/LiveSoundMenu.vue'
import LiveResumeDelay from './live/LiveResumeDelay.vue'
import {
  announcements,
  createAlertWatcher,
  useAlertPlayer,
  useSoundPrefs,
  soundCategory,
  SAMPLE_SPEECH,
  type SoundCategory
} from './live/alert-sounds'
import {
  alertsOf,
  atRiskAlert,
  atRiskId,
  needsSomeoneNow,
  cleanFileName,
  clockTime,
  displayStatus,
  duration,
  heldAlerts,
  needsBedCleared,
  pauseError,
  SEVERITY_RANK,
  readyQueue,
  notReadyQueue,
  worstSeverity,
  type LiveAlert,
  type ReadyQueueEntry
} from './live/live-model'
import { useAlertAcks, useLivePrefs, type LiveFilter, type LiveSort } from './live/live-prefs'
import { LIVE_IMAGE_KEY } from './live/live-image'
import { useSnackbar } from '@/shared/snackbar.composable'
import { reloadApp, useAppUpdate } from '@/shared/app-update.composable'

const rootRef = ref<HTMLElement>()

type PrinterEventLogEntry = { id: string; timestamp: number; type: string; title: string; detail?: string }
const eventLogTarget = ref<{ printerId: number; name: string } | null>(null)
const printerEventLogs = ref<PrinterEventLogEntry[]>([])
const eventLogLoading = ref(false)
const eventLogError = ref('')
const eventLogFilter = ref('all')
let eventLogRefreshTimer: number | undefined
const eventLogFilters = [
  { title: 'All events', value: 'all' },
  { title: 'Pauses', value: 'paused' },
  { title: 'Resumes', value: 'resumed' },
  { title: 'Errors and connection loss', value: 'error' },
  { title: 'Connection restored', value: 'status' },
  { title: 'Print started', value: 'started' },
  { title: 'Print completed', value: 'completed' },
  { title: 'Print stopped', value: 'stopped' }
]
const filteredPrinterEventLogs = computed(() => eventLogFilter.value === 'all'
  ? printerEventLogs.value
  : printerEventLogs.value.filter(entry => entry.type === eventLogFilter.value))

// Thumbnails anywhere on the page enlarge in one shared viewer
const imageView = ref<{ src: string; title?: string } | null>(null)
provide(LIVE_IMAGE_KEY, (src: string, title?: string) => {
  if (src) imageView.value = { src, title }
})
const { xs, width } = useDisplay()
const queuePanelOpen = ref(true)
const queueCollapsed = computed(() => !queuePanelOpen.value)
const printers = ref<LivePrinter[]>([])
const loaded = ref(false)
const pollError = ref<string | null>(null)
const lastOkAt = ref<number | null>(null)
/** When the first poll of the current run of failures started */
const failingSince = ref<number | null>(null)
const now = ref(Date.now())
const tick = ref(Date.now())
const prefs = useLivePrefs()
const classic = computed(() => prefs.theme === 'classic')
const { acks, ack, unack, prune } = useAlertAcks()
const printerStore = usePrinterStore()
// Guests at "view" (Settings > Guest access) see everything but change nothing
const guestAccess = useGuestAccessStore()
const readonly = computed(() => !guestAccess.canUse('live'))
const fileExplorer = useFileExplorer()
const queueQuery = useGlobalQueueQuery()
const queueCount = computed(() => (queueQuery.isSuccess.value ? (queueQuery.data.value?.totalJobs ?? null) : null))

const SORTS: { value: LiveSort; title: string }[] = [
  { value: 'default', title: 'Default (stable order)' },
  { value: 'name', title: 'Name' },
  { value: 'remaining', title: 'Time remaining' },
  { value: 'progress', title: 'Progress' },
  { value: 'severity', title: 'Alert severity' }
]
const DENSITIES = [
  { value: 'compact', title: 'Compact' },
  { value: 'standard', title: 'Standard' },
  { value: 'detailed', title: 'Detailed' }
] as const

// ---------------------------------------------------------------------------------------------------------------
// Polling
// ---------------------------------------------------------------------------------------------------------------

let pollTimer: ReturnType<typeof setInterval> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined
let tickTimer: ReturnType<typeof setInterval> | undefined
/** When a directly linked camera stopped loading; relayed ones are retried by useCameraStills */
const cameraFailed = reactive<Record<number, number>>({})
const CAMERA_RETRY_MS = 30_000
const { thumbnails, update: updateThumbnail } = useLiveThumbnails()
const cameraStills = useCameraStills()

/** Counts settings saved from this page: an answer asked for before a save must not put the old value back */
let settingSaves = 0

/** Loads a setting unless it is being changed here; null when the answer is out of date */
async function loadSetting<T>(load: () => Promise<T>, saving: () => boolean): Promise<T | null> {
  if (saving()) return null
  const saves = settingSaves
  const value = await load()
  return saves === settingSaves ? value : null
}

// ---- auto-resume after power loss (farm-wide switch; the server does the watching) ----------------
const powerLoss = ref<PowerLossResumeStatus>({ enabled: false, delaySeconds: 20, events: [] })
const powerLossLoaded = ref(false)
const powerLossSaving = ref(false)
const POWER_LOSS_ACTION: Record<string, string> = {
  restart: 'restarted',
  restore: 'resumed',
  'gave-up': 'gave up on',
  error: 'failed on',
}
const powerLossLast = computed(() => {
  const e = powerLoss.value.events[0]
  return e ? `${POWER_LOSS_ACTION[e.action] ?? e.action} ${e.printerName} at ${clockTime(Date.parse(e.at))}` : ''
})
const powerLossTitle = computed(() => {
  const head = powerLoss.value.enabled
    ? 'On: after a power cut, Snapmaker U1 / Klipper printers are restarted and their saved print is resumed (as if you pressed Resume on the screen). Waits ' + powerLoss.value.delaySeconds + ' s first; gives up after 3 restarts.'
    : 'Off: printers that lost power wait for you to resume them on their screen.'
  const recent = powerLoss.value.events.slice(0, 5).map((e) => `${clockTime(Date.parse(e.at))} ${e.printerName}: ${e.message}`)
  return [head, ...recent].join('\n')
})

async function loadPowerLoss() {
  try {
    const status = await loadSetting(() => FarmService.getPowerLossResume(), () => powerLossSaving.value)
    if (!status) return
    powerLoss.value = status
    powerLossLoaded.value = true
  } catch {
    // keep the last known state; the main poll reports an unreachable server
  }
}

async function setPowerLossDelay(seconds: number) {
  settingSaves++
  powerLossSaving.value = true
  try {
    powerLoss.value = await FarmService.setPowerLossResumeDelay(seconds)
  } catch {
    showActionError('Could not change the wait for auto-resume after power loss')
  } finally {
    powerLossSaving.value = false
  }
}

async function setPowerLoss(enabled: boolean) {
  settingSaves++
  powerLossSaving.value = true
  try {
    powerLoss.value = await FarmService.setPowerLossResume(enabled)
  } catch {
    showActionError('Could not change auto-resume after power loss')
  } finally {
    powerLossSaving.value = false
  }
}

/** How many of the three auto-resume switches are on, and what each does, for the toolbar's one menu button */
const autoResumeOn = computed(() => [powerLoss.value.enabled, tangle.value.enabled, feeder.value.enabled].filter(Boolean).length)
const autoResumeTitle = computed(() =>
  [
    `Power loss: ${powerLoss.value.enabled ? 'on' : 'off'}`,
    `Tangle alerts: ${tangle.value.enabled ? 'on' : 'off'} ${tangleSummary.value}`,
    `Feeder faults: ${feeder.value.enabled ? 'on' : 'off'} ${feederSummary.value}`
  ].join('\n')
)

// ---- auto-resume of false filament tangle alerts (farm-wide switch, toolheads per printer) -----------
const tangle = ref<TangleResumeStatus>({ enabled: false, delaySeconds: 15, printers: [], events: [] })
const tangleLoaded = ref(false)
const tangleSaving = ref(false)
const tangleSummary = computed(() => {
  const chosen = tangle.value.printers.filter((p) => p.extruders.length)
  if (!chosen.length) return '· no toolheads chosen'
  return '· ' + chosen.map((p) => `${p.name} ${p.extruders.map((n) => `T${n}`).join('/')}`).join(', ')
})
const tangleTitle = computed(() => {
  const head = tangle.value.enabled
    ? `On: a print paused by a filament tangle alert on a chosen toolhead is resumed ${tangle.value.delaySeconds} s later (for toolheads that give false alerts). Other pauses are left alone; stops after 30 in an hour per printer.`
    : 'Off: prints paused by a tangle alert wait for you.'
  const recent = tangle.value.events.slice(0, 5).map((e) => `${clockTime(Date.parse(e.at))} ${e.printerName}: ${e.message}`)
  return [head, ...recent].join('\n')
})

async function loadTangle() {
  try {
    const status = await loadSetting(() => FarmService.getTangleResume(), () => tangleSaving.value)
    if (!status) return
    tangle.value = status
    tangleLoaded.value = true
  } catch {
    // keep the last known state
  }
}

async function setTangleDelay(seconds: number) {
  settingSaves++
  tangleSaving.value = true
  try {
    tangle.value = await FarmService.setTangleResumeDelay(seconds)
  } catch {
    showActionError('Could not change the wait for auto-resume of tangle alerts')
  } finally {
    tangleSaving.value = false
  }
}

async function setTangle(enabled: boolean) {
  settingSaves++
  tangleSaving.value = true
  try {
    tangle.value = await FarmService.setTangleResume(enabled)
  } catch {
    showActionError('Could not change auto-resume of tangle alerts')
  } finally {
    tangleSaving.value = false
  }
}

async function setTangleHeads(printerId: number, extruders: number[]) {
  settingSaves++
  tangleSaving.value = true
  try {
    tangle.value = await FarmService.setTangleResumeToolheads(printerId, extruders ?? [])
  } catch {
    showActionError('Could not save the toolheads for tangle auto-resume')
  } finally {
    tangleSaving.value = false
  }
}

// ---- auto-resume of false U1 feeder wheel speed faults (own switch, own toolheads per printer) -------
const feeder = ref<TangleResumeStatus>({ enabled: false, delaySeconds: 15, printers: [], events: [] })
const feederLoaded = ref(false)
const feederSaving = ref(false)
const feederSummary = computed(() => {
  const chosen = feeder.value.printers.filter((p) => p.extruders.length)
  if (!chosen.length) return '· no toolheads chosen'
  return '· ' + chosen.map((p) => `${p.name} ${p.extruders.map((n) => `T${n}`).join('/')}`).join(', ')
})
const feederTitle = computed(() => {
  const head = feeder.value.enabled
    ? `On: a print paused by "The feeder detects an abnormal encoder wheel speed during filament loading" on a chosen toolhead is resumed ${feeder.value.delaySeconds} s later (for toolheads that give false faults). Other pauses are left alone; stops after 30 in an hour per printer.`
    : 'Off: prints paused by a feeder wheel speed fault wait for you.'
  const recent = feeder.value.events.slice(0, 5).map((e) => `${clockTime(Date.parse(e.at))} ${e.printerName}: ${e.message}`)
  return [head, ...recent].join('\n')
})

async function loadFeeder() {
  try {
    const status = await loadSetting(() => FarmService.getFeederResume(), () => feederSaving.value)
    if (!status) return
    feeder.value = status
    feederLoaded.value = true
  } catch {
    // keep the last known state
  }
}

async function setFeederDelay(seconds: number) {
  settingSaves++
  feederSaving.value = true
  try {
    feeder.value = await FarmService.setFeederResumeDelay(seconds)
  } catch {
    showActionError('Could not change the wait for auto-resume of feeder faults')
  } finally {
    feederSaving.value = false
  }
}

async function setFeeder(enabled: boolean) {
  settingSaves++
  feederSaving.value = true
  try {
    feeder.value = await FarmService.setFeederResume(enabled)
  } catch {
    showActionError('Could not change auto-resume of feeder faults')
  } finally {
    feederSaving.value = false
  }
}

async function setFeederHeads(printerId: number, extruders: number[]) {
  settingSaves++
  feederSaving.value = true
  try {
    feeder.value = await FarmService.setFeederResumeToolheads(printerId, extruders ?? [])
  } catch {
    showActionError('Could not save the toolheads for feeder fault auto-resume')
  } finally {
    feederSaving.value = false
  }
}

// ---- the Snapmaker U1's camera AI checks, set on each printer ---------------------------------------
type AiCheck = 'spaghetti' | 'bedCheck'
/** Printers with AI detection; ones that answered without it (not a U1) are left out */
const aiPrinters = ref<AiDetectionPrinter[]>([])
const aiSaving = ref<number | null>(null)
let aiLoadedAt = 0
/** Each load asks every printer, so refresh it now and then rather than on every poll */
const AI_REFRESH_MS = 60_000
const aiSpaghettiOn = computed(() => aiPrinters.value.filter((p) => p.detection?.enabled && p.detection.spaghetti))
const aiSummary = computed(() => {
  const known = aiPrinters.value.filter((p) => p.detection)
  const on = aiSpaghettiOn.value
  if (!known.length) return '· printers not reachable'
  if (!on.length) return '· spaghetti off'
  if (on.length === known.length) return known.length === 1 ? '· spaghetti on' : `· spaghetti on all ${known.length}`
  return '· spaghetti on ' + on.map((p) => p.name).join(', ')
})
const aiTitle = computed(() =>
  [
    "The printers' own camera checks: spaghetti detection pauses a print when the camera sees spaghetti; bed check looks for a clear bed before a print.",
    ...aiPrinters.value.map((p) => {
      const d = p.detection
      if (!d) return `${p.name}: ${p.error ?? 'not reachable'}`
      if (!d.enabled) return `${p.name}: AI detection off`
      return `${p.name}: spaghetti ${d.spaghetti ? 'on' : 'off'}, bed check ${d.bedCheck ? 'on' : 'off'}`
    }),
  ].join('\n'),
)

function aiChecks(p: AiDetectionPrinter): AiCheck[] {
  const checks: AiCheck[] = []
  if (p.detection?.spaghetti) checks.push('spaghetti')
  if (p.detection?.bedCheck) checks.push('bedCheck')
  return checks
}

async function loadAi() {
  aiLoadedAt = Date.now()
  try {
    const answer = await loadSetting(() => FarmService.getAiDetection(), () => aiSaving.value !== null)
    if (answer) aiPrinters.value = answer.printers.filter((p) => !p.unsupported)
  } catch {
    // keep the last known state
  }
}

async function setAi(p: AiDetectionPrinter, change: Partial<AiDetectionState>) {
  settingSaves++
  aiSaving.value = p.printerId
  try {
    const updated = await FarmService.setAiDetection(p.printerId, change)
    aiPrinters.value = aiPrinters.value.map((x) => (x.printerId === updated.printerId ? updated : x))
  } catch {
    showActionError(`Could not change AI detection on ${p.name}`)
  } finally {
    aiSaving.value = null
  }
}

function setAiChecks(p: AiDetectionPrinter, checks: AiCheck[] | null) {
  const next = checks ?? []
  const change: Partial<AiDetectionState> = {}
  if (next.includes('spaghetti') !== !!p.detection?.spaghetti) change.spaghetti = next.includes('spaghetti')
  if (next.includes('bedCheck') !== !!p.detection?.bedCheck) change.bedCheck = next.includes('bedCheck')
  if (Object.keys(change).length) void setAi(p, change)
}

/** A poll that takes longer than this is given up on, so one hung request can't freeze the page */
const POLL_TIMEOUT_MS = 15_000
/** One slow or missed poll is normal on a busy server: the alert waits until polls have failed for this long */
const SERVER_ALERT_AFTER_MS = 30_000
let polling = false

async function poll() {
  // One poll at a time: a slow server must not collect a pile of requests
  if (polling) return
  polling = true
  const startedAt = Date.now()
  try {
    try {
      printers.value = await FarmService.listLive(POLL_TIMEOUT_MS)
      pollError.value = null
      failingSince.value = null
      lastOkAt.value = Date.now()
    } catch (e) {
      console.warn('[LiveView] poll failed', e)
      failingSince.value ??= startedAt
      // The HTTP client hides timeouts behind a generic message, so tell them apart by how long it took
      pollError.value = Date.now() - startedAt >= POLL_TIMEOUT_MS - 500 ? 'Server too slow to answer' : 'Server not reachable'
      // Before the first answer there are no alerts yet: what the first one brings was there all along
      if (lastOkAt.value) soundNewAlerts()
      return
    } finally {
      loaded.value = true
    }
    // The data is in. A problem in the follow-up work must not make fresh data look stale.
    try {
      for (const p of printers.value) {
        void updateThumbnail(p)
        if (cameraFailed[p.printerId] && Date.now() - cameraFailed[p.printerId] >= CAMERA_RETRY_MS) delete cameraFailed[p.printerId]
      }
      closeOutdatedStop()
      cameraStills.watchCameras(
        printers.value.flatMap((p) => (p.online && p.camera && isProxiedCameraSource(p.camera.sourceType) ? [p.camera.id] : [])),
      )
      // The first alerts must include these: what is there when the page opens stays quiet and keeps its acknowledgement
      if (!atRiskAt) await Promise.race([Promise.all([loadAtRisk(), loadFarmAlerts()]), new Promise((resolve) => setTimeout(resolve, 3000))])
      trackAlerts()
      soundNewAlerts()
      void loadNextPrints()
      void loadReadyQueue()
      void loadAtRisk()
      void loadFarmAlerts()
      void loadPowerLoss()
      void loadTangle()
      void loadFeeder()
      if (Date.now() - aiLoadedAt >= AI_REFRESH_MS) void loadAi()
    } catch (e) {
      console.error('[LiveView] processing live data failed', e)
    }
  } finally {
    polling = false
  }
}

/** Timers stall in a hidden tab or a sleeping PC: catch up as soon as the page is looked at again */
function onVisibilityChange() {
  if (document.visibilityState === 'visible') {
    tick.value = Date.now()
    void poll()
  }
}

/** The poll error, once it has lasted long enough to report. With no data to show at all, at once. */
const serverOutage = computed(() => {
  if (!lastOkAt.value) return pollError.value
  if (failingSince.value === null) return null
  return tick.value - failingSince.value >= SERVER_ALERT_AFTER_MS ? pollError.value : null
})

/** Data age: live, delayed (a poll or two missed) or stale (server unreachable or long silent) */
const freshness = computed(() => {
  if (!lastOkAt.value) {
    return { state: pollError.value ? 'stale' : 'live', label: pollError.value ?? 'Connecting…', title: '' }
  }
  const age = Math.max(0, Math.round((tick.value - lastOkAt.value) / 1000))
  const at = clockTime(lastOkAt.value)
  if (serverOutage.value || age > 45) {
    return {
      state: 'stale',
      label: `Stale · last update ${at}`,
      title: `${serverOutage.value ?? 'No update'} since ${at}: what you see may be out of date`
    }
  }
  if (age > 12) return { state: 'delayed', label: `Delayed · ${age}s ago`, title: `Last update ${at}` }
  return { state: 'live', label: 'Live', title: `Updates every 5 s · last update ${at}` }
})

const clock = computed(() => clockTime(now.value))

// ---------------------------------------------------------------------------------------------------------------
// Next prints (website integration)
// ---------------------------------------------------------------------------------------------------------------

const nextPrints = ref<Record<number, NextPrintSuggestion[]>>({})
const nextPrintsAvailable = ref(false)
let nextPrintsAt = 0
let nextPrintsRequest = 0
let nextPrintsFailures = 0
const unitImages = reactive<Record<string, string>>({})
const unitImageRequests = new Map<string, { fileId: string | null; retryAt: number }>()
const downloading = ref<string | null>(null)

async function loadNextPrints() {
  const wantsOne = printers.value.some((p) => p.enabled && p.online && p.state !== 'error')
  if (!wantsOne || Date.now() - nextPrintsAt < 20_000) return
  nextPrintsAt = Date.now()
  const request = ++nextPrintsRequest
  try {
    const suggestions = await HeartfeltService.nextPrints()
    if (request !== nextPrintsRequest) return
    nextPrints.value = suggestions
    nextPrintsAvailable.value = true
    nextPrintsFailures = 0
  } catch {
    // One missed answer keeps the suggestions; several in a row means the website integration is off or down
    if (request !== nextPrintsRequest || ++nextPrintsFailures < 3) return
    nextPrints.value = {}
    nextPrintsAvailable.value = false
  }
}

async function loadUnitImage(ref: string, fileId: string | null) {
  const previous = unitImageRequests.get(ref)
  if (previous?.fileId === fileId && previous.retryAt > Date.now()) return
  if (previous?.fileId && previous.fileId !== fileId && unitImages[ref]) {
    URL.revokeObjectURL(unitImages[ref])
    delete unitImages[ref]
  }
  const request = { fileId, retryAt: Infinity }
  unitImageRequests.set(ref, request)
  try {
    const url = await HeartfeltService.thumbnailUrl(ref)
    if (unitImageRequests.get(ref) !== request) {
      URL.revokeObjectURL(url)
      return
    }
    if (unitImages[ref]) URL.revokeObjectURL(unitImages[ref])
    unitImages[ref] = url
    request.retryAt = fileId ? Infinity : Date.now() + 5 * 60_000
  } catch {
    request.retryAt = Date.now() + 60_000
  }
}

function suggestionFor(p: LivePrinter) {
  return nextPrints.value[p.printerId]?.[0] ?? null
}

async function downloadFile(s: NextPrintSuggestion) {
  await downloadRef(s.ref)
}

async function downloadRef(ref: string) {
  downloading.value = ref
  try {
    await HeartfeltService.downloadFile(ref)
  } catch {
    showActionError(`Could not download the 3MF for ${ref}`)
  } finally {
    downloading.value = null
  }
}

// ---- Ready-to-print queue: the website's units waiting for a printer --------------------------------------

const webOrders = ref<HeartfeltOrder[]>([])
const readyQueueAvailable = ref(false)
const readyQueueStale = ref(false)
const readyQueueExpanded = ref(false)
let webOrdersAt = 0
/** Counts units marked sent here, before and after each save */
let sentChanges = 0

async function loadReadyQueue() {
  if (Date.now() - webOrdersAt < 20_000) return
  webOrdersAt = Date.now()
  const changes = sentChanges
  try {
    const orders = await HeartfeltService.orders(true)
    if (changes !== sentChanges || sendingRef.value) {
      // A unit was sent meanwhile, and this answer may not know: ask again at the next poll
      webOrdersAt = 0
      return
    }
    webOrders.value = orders
    readyQueueAvailable.value = true
    readyQueueStale.value = false
  } catch {
    readyQueueStale.value = readyQueueAvailable.value
    if (readyQueueStale.value) draggingRef.value = null
  }
}

// ---- Orders that will miss their ship-by date -----------------------------------------------------------------

const atRisk = ref<OrderRisk[]>([])
const atRiskAlertId = ref('')
let atRiskAt = 0
let atRiskFailures = 0

async function loadAtRisk() {
  if (Date.now() - atRiskAt < 60_000) return
  atRiskAt = Date.now()
  try {
    const forecast = await HeartfeltService.atRisk()
    // With the whole farm off every order would look late; the printers' own alerts say what is wrong
    const risks = forecast.workingPrinters ? forecast.orders : []
    if (risks.length) atRiskAlertId.value = atRiskId(risks, [atRiskAlertId.value, ...Object.keys(acks)])
    atRisk.value = risks
    atRiskFailures = 0
  } catch {
    // One missed answer keeps the last forecast
    if (++atRiskFailures >= 3) atRisk.value = []
  }
}

const unitsOnPrinters = computed(
  () => new Set(printers.value.flatMap((p) => (p.order ?? p.lastPrint?.order)?.units.map((u) => u.ref) ?? []))
)

const readyQueueEntries = computed(() => readyQueue(webOrders.value, unitsOnPrinters.value))

/** Paid units the website has not put at Ready to Print yet, listed under the queue */
const notReadyEntries = computed(() => notReadyQueue(webOrders.value, unitsOnPrinters.value))
const notReadyExpanded = ref(false)
const visibleNotReady = computed(() =>
  notReadyExpanded.value && !wall.value ? notReadyEntries.value : notReadyEntries.value.slice(0, wall.value ? 6 : 8)
)

// ---- Sent from the slicer: Ready to Print units dropped on a printer card ---------------------------------

/** Units the operator sent to a printer from the slicer, by printer id (only printers on this page) */
const sentByPrinter = computed(() => {
  const ids = new Set(printers.value.map((p) => p.printerId))
  const out = new Map<number, ReadyQueueEntry[]>()
  for (const e of readyQueueEntries.value) {
    if (e.sentToPrinterId === null || !ids.has(e.sentToPrinterId)) continue
    const list = out.get(e.sentToPrinterId) ?? []
    list.push(e)
    out.set(e.sentToPrinterId, list)
  }
  return out
})

/** The Up next list: everything not yet sent to a printer on this page */
const upNextEntries = computed(() => {
  const sent = new Set([...sentByPrinter.value.values()].flat().map((e) => e.ref))
  return readyQueueEntries.value.filter((e) => !sent.has(e.ref))
})

/**
 * The printers with something to print: a unit sent to them, a next print, or a queued job they can take. The server
 * matches prints to printers by model and colour range, so a waiting multicolour unit asks nothing of a P1S.
 */
const withWork = computed(
  () =>
    new Set(
      printers.value
        .filter((p) => suggestionFor(p) || sentByPrinter.value.has(p.printerId) || (p.queuedJobs ?? 0) > 0)
        .map((p) => p.printerId)
    )
)

const sendTargets = computed(() =>
  printers.value.filter((p) => p.enabled).map((p) => ({ id: p.printerId, name: p.name }))
)

const draggingRef = ref<string | null>(null)
const draggingSent = computed(
  () => !!draggingRef.value && readyQueueEntries.value.some((e) => e.ref === draggingRef.value && e.sentToPrinterId)
)
const sendingRef = ref<string | null>(null)
// A row that left the queue mid-drag never reports the end of it, and the drop targets would stay over the cards
watch(readyQueueEntries, (entries) => {
  if (draggingRef.value && !entries.some((e) => e.ref === draggingRef.value)) draggingRef.value = null
})

/** Records (or with null, clears) the printer a unit was sent to from the slicer; shows it at once */
async function markSent(unitRef: string, printerId: number | null) {
  draggingRef.value = null
  if (readyQueueStale.value) return
  const unit = webOrders.value.flatMap((o) => o.units).find((u) => u.ref === unitRef)
  if (!unit) return
  const before = unit.sentToPrinterId ?? null
  if (before === printerId) return
  unit.sentToPrinterId = printerId
  sendingRef.value = unitRef
  sentChanges++
  try {
    await HeartfeltService.setSentTo(unitRef, printerId)
    // The printer it went to needs no other suggestion, and the unit is no one else's next print
    nextPrintsAt = 0
    void loadNextPrints()
  } catch {
    unit.sentToPrinterId = before
    showActionError(
      printerId === null ? `Could not put ${unitRef} back in Up next` : `Could not mark ${unitRef} as sent`
    )
  } finally {
    sentChanges++
    sendingRef.value = null
  }
}

/** Unit ref → the printer the Print next suggestion lines it up for */
const assignedTo = computed(() => {
  const names = new Map(printers.value.map((p) => [p.printerId, p.name]))
  const out: Record<string, string> = {}
  for (const [id, list] of Object.entries(nextPrints.value)) {
    const s = list[0]
    if (s) out[s.ref] = names.get(Number(id)) ?? `printer ${id}`
  }
  return out
})

// ---------------------------------------------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------------------------------------------

const alertsByPrinter = computed(() => new Map(printers.value.map((p) => [p.printerId, alertsOf(p)])))

const allAlerts = computed<LiveAlert[]>(() => {
  const list = [...alertsByPrinter.value.values()].flat()
  const late = atRiskAlert(atRisk.value, now.value, atRiskAlertId.value)
  if (late) list.unshift(late)
  list.unshift(...farmAlerts.value)
  if (serverOutage.value) {
    list.unshift({
      id: 'server',
      severity: 'critical',
      kind: 'hardware',
      printerId: null,
      printerName: 'Server',
      orderNumber: null,
      unit: null,
      title: serverOutage.value,
      detail: lastOkAt.value ? `Showing data from ${clockTime(lastOkAt.value)}` : null,
      action: 'Check the print farm server is running and reachable',
      url: null
    })
  }
  return list
})

/** Alerts that make no sound and are not counted: acknowledged on this screen, or snoozed on all of them */
const quiet = computed<Record<string, number>>(() => ({
  ...acks,
  ...Object.fromEntries(allAlerts.value.flatMap((a) => (a.snooze ? [[a.id, Date.parse(a.snooze.at)]] : [])))
}))

const snoozing = ref<string | null>(null)

async function changeSnooze(id: string, change: () => Promise<{ snooze: AlertSnooze | null }>, failed: string) {
  snoozing.value = id
  try {
    const { snooze } = await change()
    // Shown at once; the next answers from the server say the same
    farmAlerts.value = farmAlerts.value.map((a) => (a.id === id ? { ...a, snooze } : a))
    printers.value = printers.value.map((p) =>
      p.alerts?.some((a) => a.id === id)
        ? { ...p, alerts: p.alerts.map((a) => (a.id === id ? { ...a, snooze } : a)) }
        : p
    )
    farmAlertsAt = 0
  } catch {
    showActionError(failed)
  } finally {
    snoozing.value = null
  }
}

const snoozeAlert = (id: string, length: SnoozeFor, reason: string) =>
  changeSnooze(id, () => FarmService.snoozeAlert(id, length, reason), 'Could not snooze the alert. It may be over already.')
const unsnoozeAlert = (id: string) =>
  changeSnooze(id, () => FarmService.unsnoozeAlert(id), 'Could not end the snooze')

/** When each alert started, or when this screen first saw it where the server does not say */
const firstSeen = reactive<Record<string, number>>({})

function trackAlerts() {
  const ids = new Set(allAlerts.value.map((a) => a.id))
  for (const a of allAlerts.value) {
    if (a.since) firstSeen[a.id] = Date.parse(a.since)
    else firstSeen[a.id] ??= Date.now()
  }
  // A printer that drops off for a moment still has the same issues when it is back
  const held = heldAlerts(ids)
  for (const id of [...Object.keys(firstSeen), ...Object.keys(acks)]) if (held(id)) ids.add(id)
  for (const id of Object.keys(firstSeen)) if (!ids.has(id) && id !== 'server') delete firstSeen[id]
  // Resolved alerts lose their acknowledgement, so the same issue coming back shows again
  prune(ids)
}

// ---- The farm's own alerts (low utilisation) and when they count ---------------------------------------------

const farmAlerts = ref<LiveAlert[]>([])
const alertSettings = ref<LiveAlertSettings>({ lowUseBelow: 50, lowUseMinutes: 10, remindMinutes: 30 })
let alertSettingsSaving = false
let farmAlertsAt = 0
let farmAlertsFailures = 0

async function loadFarmAlerts() {
  if (Date.now() - farmAlertsAt < 15_000) return
  farmAlertsAt = Date.now()
  try {
    const answer = await loadSetting(() => FarmService.getLiveAlerts(), () => alertSettingsSaving)
    if (!answer) return
    farmAlerts.value = answer.alerts.filter((a) => a.printerId === null)
    alertSettings.value = answer.settings
    farmAlertsFailures = 0
  } catch {
    // One missed answer keeps the last alerts
    if (++farmAlertsFailures >= 3) farmAlerts.value = []
  }
}

async function setAlertSettings(change: Partial<LiveAlertSettings>) {
  settingSaves++
  alertSettingsSaving = true
  try {
    alertSettings.value = (await FarmService.setLiveAlertSettings(change)).settings
    farmAlertsAt = 0
  } catch {
    showActionError('Could not change the low utilisation alert')
  } finally {
    alertSettingsSaving = false
  }
  void loadFarmAlerts()
}

/** The browser tab says how many printers need someone, for when Live is behind another tab */
const pageTitle = document.title
watch(
  () => allAlerts.value.filter((a) => needsSomeoneNow(a) && !quiet.value[a.id]).length,
  (n) => (document.title = `${n ? `(${n}) ` : ''}Live · ${pageTitle}`),
  { immediate: true }
)

// ---- Alert sounds -------------------------------------------------------------------------------------------

const soundPrefs = useSoundPrefs()
const {
  supported: soundSupported,
  blocked: soundBlocked,
  unlock: unlockSound,
  play,
  stop: stopSound
} = useAlertPlayer(soundPrefs)
const watchAlerts = createAlertWatcher()

/** Seconds until a pause on this printer may be resumed by itself; null when it won't be */
function autoResumeDelay(printerId: number) {
  const delays = [tangle.value, feeder.value]
    .filter((s) => s.enabled && s.printers.some((p) => p.printerId === printerId && p.extruders.length))
    .map((s) => s.delaySeconds)
  return delays.length ? Math.max(...delays) : null
}

function soundNewAlerts() {
  // Kept up to date while sound is off too, so switching it on does not replay old alerts
  const due = watchAlerts(allAlerts.value, quiet.value, Date.now(), autoResumeDelay)
  if (!soundPrefs.enabled) return
  const wanted = due.filter((a) => soundPrefs.categories[soundCategory(a)!])
  if (wanted.length) play(soundCategory(wanted[0])!, announcements(wanted))
}

async function testSound(category: SoundCategory) {
  stopSound()
  await unlockSound()
  play(category, [SAMPLE_SPEECH[category]])
}

watch(
  () => soundPrefs.enabled,
  (on) => on || stopSound()
)

/** Browsers only allow sound after someone has touched the page */
function onUserGesture(e: Event) {
  // Pressing anywhere means no drag is under way, whatever the last one reported
  if (e.type === 'pointerdown') draggingRef.value = null
  if (soundPrefs.enabled) void unlockSound()
}

// ---- New version of the app ---------------------------------------------------------------------------------

/**
 * A wall screen nobody touches reloads by itself. Not when that would cost something only a person can put back:
 * browsers drop fullscreen, and keep sound off until the page is clicked. Then the button waits, as on a normal page.
 */
const { updateReady } = useAppUpdate(() => {
  const soundOn = soundPrefs.enabled && !soundBlocked.value
  if (wall.value && !document.fullscreenElement && !soundOn) reloadApp()
})

// ---------------------------------------------------------------------------------------------------------------
// Filter, sort, layout
// ---------------------------------------------------------------------------------------------------------------

function matchesFilter(p: LivePrinter, f: LiveFilter) {
  const s = displayStatus(p)
  switch (f) {
    case 'printing':
      return s === 'printing' || s === 'heating'
    case 'finished':
      return needsBedCleared(s)
    case 'idle':
      return s === 'idle'
    case 'paused':
      return s === 'paused'
    case 'offline':
      return s === 'offline' || s === 'disabled' || s === 'unknown'
    case 'attention':
      return (alertsByPrinter.value.get(p.printerId) ?? []).some((a) => a.severity !== 'info')
    default:
      return true
  }
}

const typeOptions = computed(() => [
  { title: 'All types', value: null },
  ...[...new Set(printers.value.map((p) => p.printerType))].map((t) => ({ title: getPrinterTypeName(t), value: t }))
])

function severityRank(p: LivePrinter) {
  const open = (alertsByPrinter.value.get(p.printerId) ?? []).filter((a) => !quiet.value[a.id])
  const w = worstSeverity(open)
  return w === null ? 9 : SEVERITY_RANK[w]
}

const visible = computed(() => {
  // The wall screen never filters or re-orders: positions stay put
  if (wall.value) return printers.value
  const list = printers.value.filter(
    (p) => matchesFilter(p, prefs.filter) && (prefs.type === null || p.printerType === prefs.type)
  )
  const order = new Map(printers.value.map((p, i) => [p.printerId, i]))
  const stable = (a: LivePrinter, b: LivePrinter) => order.get(a.printerId)! - order.get(b.printerId)!
  const byNullLast = (x: number | null, y: number | null) => (x === null ? (y === null ? 0 : 1) : y === null ? -1 : x - y)
  const sorters: Record<LiveSort, (a: LivePrinter, b: LivePrinter) => number> = {
    default: stable,
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || stable(a, b),
    remaining: (a, b) => byNullLast(a.remainingSeconds, b.remainingSeconds) || stable(a, b),
    // Furthest along first
    progress: (a, b) =>
      byNullLast(a.progress === null ? null : -a.progress, b.progress === null ? null : -b.progress) || stable(a, b),
    severity: (a, b) => severityRank(a) - severityRank(b) || stable(a, b)
  }
  return [...list].sort(sorters[prefs.sort])
})

const toolsOpen = ref(false)
type FarmGroup = 'active' | 'idle' | 'offline' | 'custom'
const folded = reactive<Record<FarmGroup, boolean>>({ active: false, idle: width.value < 700, offline: width.value < 700, custom: false })

function toggleGroup(group: FarmGroup) {
  folded[group] = !folded[group]
}

// Reuse the existing filtered order and card components, including their drag targets.
const printerGroups = computed(() => {
  const groups: Record<FarmGroup, LivePrinter[]> = { active: [], idle: [], offline: [], custom: [] }
  for (const printer of visible.value) {
    const status = displayStatus(printer)
    if (classic.value || (!wall.value && prefs.sort !== 'default')) groups.custom.push(printer)
    else if (status === 'idle') groups.idle.push(printer)
    else if (matchesFilter(printer, 'offline')) groups.offline.push(printer)
    else groups.active.push(printer)
  }
  return (Object.keys(groups) as FarmGroup[]).filter(kind => groups[kind].length)
    .map(kind => ({ kind, items: groups[kind] }))
})

async function jumpTo(target: 'farm' | 'queue' | 'alerts' | 'tools') {
  toolsOpen.value = target === 'tools' && !toolsOpen.value
  if (target === 'queue') queuePanelOpen.value = true
  if (target === 'farm') {
    focusId.value = null
    clearFilters()
  }
  await nextTick()
  const root = rootRef.value
  const node = target === 'queue' ? root?.querySelector('.lv-queue')
    : target === 'alerts' ? root?.querySelector('.lv-alerts') : root
  node?.scrollIntoView({ block: 'start' })
}

/** The narrowest a printer card stays usable; columns are only dropped once cards reach this */
const MIN_CARD_PX = 240

const gridStyle = computed(() => {
  if (wall.value) {
    return {
      gridTemplateColumns: prefs.columns
        ? `repeat(${prefs.columns}, minmax(0, 1fr))`
        : 'repeat(auto-fill, minmax(min(380px, 100%), 1fr))'
    }
  }
  // Most cards on a row: the chosen number, else four at Standard, else as many as fit
  const most = prefs.columns || (prefs.density === 'standard' ? 4 : 0)
  const min = !prefs.columns && prefs.density === 'detailed' ? 420 : MIN_CARD_PX
  const share = most ? `max(${min}px, (100% - ${most - 1} * var(--lv-gap)) / ${most})` : `${min}px`
  return { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${share}), 1fr))` }
})

function setFilter(f: LiveFilter) {
  if (f === 'offline' || f === 'idle') folded[f] = false
  if (wall.value) return
  prefs.filter = prefs.filter === f ? 'all' : f
}

function clearFilters() {
  prefs.filter = 'all'
  prefs.type = null
}

// ---------------------------------------------------------------------------------------------------------------
// Focus, enlarge, wall
// ---------------------------------------------------------------------------------------------------------------

const focusId = ref<number | null>(null)
const focused = computed(() => printers.value.find((p) => p.printerId === focusId.value) ?? null)
const focusIndex = computed(() => visible.value.findIndex((p) => p.printerId === focusId.value))

function stepFocus(step: number) {
  const list = visible.value
  if (!list.length) return
  const i = focusIndex.value < 0 ? 0 : (focusIndex.value + step + list.length) % list.length
  focusId.value = list[i].printerId
}

function gotoPrinter(printerId: number) {
  folded.idle = false
  folded.offline = false
  if (focusId.value !== null) {
    focusId.value = printerId
    return
  }
  if (!visible.value.some((p) => p.printerId === printerId)) clearFilters()
  requestAnimationFrame(() => {
    const card = document.getElementById(`live-printer-${printerId}`)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'center' })
    card?.animate?.(
      [{ boxShadow: 'inset 0 0 0 2px var(--lv-blue)' }, { boxShadow: 'inset 0 0 0 2px transparent' }],
      { duration: 1600, easing: 'steps(1, end)' }
    )
  })
}

const enlargeId = ref<number | null>(null)
const enlarged = computed(() => printers.value.find((p) => p.printerId === enlargeId.value) ?? null)
const enlargedBand = computed(() => (enlarged.value ? pauseError(enlarged.value) : null))
const enlargedSrc = ref('')
const enlargedFailed = ref(false)
const enlargedLoading = ref(false)

const enlargedImg = ref<HTMLImageElement | null>(null)

// Wheel zoom on the enlarged camera: zooms toward the cursor, drag pans, double-click resets
const MAX_ZOOM = 8
const zoom = reactive({ scale: 1, x: 0, y: 0 })
const zoomDrag = ref<{ px: number; py: number; x: number; y: number } | null>(null)

function resetZoom() {
  zoom.scale = 1
  zoom.x = 0
  zoom.y = 0
  zoomDrag.value = null
}

/** Keeps the zoomed picture covering the viewport (no empty edges) */
function clampZoom(el: HTMLElement) {
  const { width, height } = el.getBoundingClientRect()
  zoom.x = Math.min(0, Math.max(width * (1 - zoom.scale), zoom.x))
  zoom.y = Math.min(0, Math.max(height * (1 - zoom.scale), zoom.y))
}

function onZoomWheel(e: WheelEvent) {
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const cx = e.clientX - rect.left
  const cy = e.clientY - rect.top
  const next = Math.min(MAX_ZOOM, Math.max(1, zoom.scale * Math.exp(-e.deltaY * 0.0015)))
  if (next === zoom.scale) return
  // Keep the point under the cursor fixed while the scale changes
  const ratio = next / zoom.scale
  zoom.x = cx - (cx - zoom.x) * ratio
  zoom.y = cy - (cy - zoom.y) * ratio
  zoom.scale = next
  if (next <= 1.001) resetZoom()
  else clampZoom(el)
}

function onZoomPointerDown(e: PointerEvent) {
  if (zoom.scale <= 1 || e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  zoomDrag.value = { px: e.clientX, py: e.clientY, x: zoom.x, y: zoom.y }
}

function onZoomPointerMove(e: PointerEvent) {
  const d = zoomDrag.value
  if (!d) return
  zoom.x = d.x + (e.clientX - d.px)
  zoom.y = d.y + (e.clientY - d.py)
  clampZoom(e.currentTarget as HTMLElement)
}

function onZoomPointerUp() {
  zoomDrag.value = null
}

/** The enlarged view is the only place with live video: it opens a stream with its own camera ticket */
async function openEnlarge(p: LivePrinter) {
  resetZoom()
  enlargeId.value = p.printerId
  enlargedSrc.value = ''
  await loadEnlarged(p)
}

// Browsers keep showing the last picture of a stream that was cut off, without an error: connect it again
watch(() => socketState.connected, (connected) => connected && enlarged.value && void loadEnlarged(enlarged.value))

async function loadEnlarged(p: LivePrinter) {
  enlargedFailed.value = false
  if (!p.camera) return
  enlargedLoading.value = true
  try {
    const src = await resolveCameraStreamSrc({
      id: p.camera.id,
      sourceType: p.camera.sourceType,
      streamURL: p.camera.streamURL ?? ''
    })
    if (enlargeId.value === p.printerId) enlargedSrc.value = src
  } catch {
    if (enlargeId.value === p.printerId) enlargedFailed.value = true
  } finally {
    enlargedLoading.value = false
  }
}

function closeEnlarge() {
  enlargeId.value = null
  resetZoom()
  // Removing the picture alone can leave a browser still downloading the stream
  enlargedImg.value?.removeAttribute('src')
  enlargedSrc.value = ''
}

/** `/live?wall=1` opens the wall screen, for a TV that starts by itself; the address follows the button */
const wall = ref(new URLSearchParams(window.location.search).get('wall') === '1')
watch(wall, (on) => {
  const url = new URL(window.location.href)
  if (on) url.searchParams.set('wall', '1')
  else url.searchParams.delete('wall')
  window.history.replaceState(window.history.state, '', url)
})
const wallCameras = ref(true)
const isFullscreen = ref(false)
const readyQueueLimit = computed(() => (wall.value ? 8 : 10))
const visibleReadyEntries = computed(() =>
  readyQueueExpanded.value && !wall.value
    ? upNextEntries.value
    : upNextEntries.value.slice(0, readyQueueLimit.value)
)

watch([visibleReadyEntries, readyQueueEntries, visibleNotReady, nextPrints, now], () => {
  const candidates = new Map<string, string | null>(
    readyQueueEntries.value.map((entry) => [entry.ref, entry.fileStorageId])
  )
  const shown = new Set(visibleReadyEntries.value.map((entry) => entry.ref))
  for (const entry of visibleNotReady.value) {
    shown.add(entry.ref)
    if (!candidates.has(entry.ref)) candidates.set(entry.ref, null)
  }
  for (const entry of readyQueueEntries.value) {
    if (entry.sentToPrinterId) shown.add(entry.ref)
  }
  for (const [suggestion] of Object.values(nextPrints.value)) {
    if (!suggestion) continue
    shown.add(suggestion.ref)
    if (!candidates.has(suggestion.ref)) candidates.set(suggestion.ref, null)
  }
  for (const ref of unitImageRequests.keys()) {
    if (candidates.has(ref)) continue
    unitImageRequests.delete(ref)
    if (unitImages[ref]) URL.revokeObjectURL(unitImages[ref])
    delete unitImages[ref]
  }
  for (const ref of shown) void loadUnitImage(ref, candidates.get(ref) ?? null)
})

async function enterWall() {
  wall.value = true
  focusId.value = null
  try {
    if (!document.fullscreenElement) await rootRef.value?.requestFullscreen()
  } catch {
    // fullscreen refused: the wall layout still works in the window
  }
}

async function exitWall() {
  wall.value = false
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
}

function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
  // Leaving fullscreen (Esc) also leaves the wall screen
  if (!isFullscreen.value) wall.value = false
}

function onEscape() {
  if (enlargeId.value !== null || stopTarget.value) return
  if (focusId.value !== null) focusId.value = null
}

// ---------------------------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------------------------

function cameraSrc(p: LivePrinter) {
  if (!p.camera) return ''
  // Cards show stills of relayed cameras; live video is kept for the enlarged view
  if (isProxiedCameraSource(p.camera.sourceType)) return cameraStills.frames.value[p.camera.id] ?? ''
  return p.camera.streamURL ?? ''
}

function retryCamera(p: LivePrinter) {
  if (!p.camera) return
  delete cameraFailed[p.printerId]
  cameraStills.retry(p.camera.id)
}

function cardProps(p: LivePrinter) {
  const s = suggestionFor(p)
  return {
    printer: p,
    hasWork: withWork.value.has(p.printerId),
    alerts: alertsByPrinter.value.get(p.printerId) ?? [],
    now: now.value,
    cameraSrc: cameraSrc(p),
    cameraFailed: !!cameraFailed[p.printerId] || !!(p.camera && cameraStills.down.value[p.camera.id]),
    thumbnail: thumbnails[p.printerId],
    nextPrintsAvailable: nextPrintsAvailable.value,
    suggestion: s,
    suggestionImage: s ? unitImages[s.ref] || undefined : undefined,
    busy: !!controlBusy[p.printerId],
    downloading: !!s && downloading.value === s.ref,
    canViewPrinter: !!printerStore.printer(p.printerId),
    sent: sentByPrinter.value.get(p.printerId) ?? [],
    sentImages: unitImages,
    sentBusy: sendingRef.value,
    dragging: !!draggingRef.value,
    readonly: readonly.value,
    unloading: !!unloadBusy[p.printerId],
    clearingBed: !!bedClearBusy[p.printerId]
  }
}

function cardEvents(p: LivePrinter) {
  return {
    'camera-error': () => (cameraFailed[p.printerId] = Date.now()),
    'retry-camera': () => retryCamera(p),
    'toggle-pause': () => togglePause(p),
    unload: (extruders: number[]) => void unloadForSwap(p, extruders),
    'bed-cleared': () => void markBedCleared(p),
    stop: () => {
      if (!stopping.value) stopTarget.value = p
    },
    focus: () => (focusId.value = p.printerId),
    enlarge: () => void openEnlarge(p),
    'view-printer': () => viewPrinter(p),
    'view-logs': () => void openEventLog(p),
    download: () => {
      const s = suggestionFor(p)
      if (s) void downloadFile(s)
    },
    'drop-unit': (unitRef: string) => void markSent(unitRef, p.printerId),
    unsend: (unitRef: string) => void markSent(unitRef, null),
    'unit-drag-start': (unitRef: string) => (draggingRef.value = unitRef),
    'unit-drag-end': () => (draggingRef.value = null)
  }
}

async function openEventLog(p: LivePrinter) {
  if (eventLogRefreshTimer) window.clearInterval(eventLogRefreshTimer)
  eventLogTarget.value = { printerId: p.printerId, name: p.name }
  eventLogFilter.value = 'all'
  printerEventLogs.value = []
  eventLogError.value = ''
  void loadPrinterEventLog()
  eventLogRefreshTimer = window.setInterval(() => void loadPrinterEventLog(), 5000)
}

function closeEventLog() {
  if (eventLogRefreshTimer) window.clearInterval(eventLogRefreshTimer)
  eventLogRefreshTimer = undefined
  eventLogTarget.value = null
  printerEventLogs.value = []
  eventLogError.value = ''
}

async function loadPrinterEventLog() {
  const target = eventLogTarget.value
  if (!target) return
  eventLogLoading.value = true
  try {
    const entries = await PrintersService.getPrinterEventLog(target.printerId)
    if (eventLogTarget.value !== target) return
    printerEventLogs.value = entries
    eventLogError.value = ''
  } catch {
    if (eventLogTarget.value === target) eventLogError.value = 'Could not load this printer’s event log.'
  } finally {
    if (eventLogTarget.value === target) eventLogLoading.value = false
  }
}

function eventLogIcon(type: string) {
  return ({ paused: 'pause_circle', resumed: 'play_circle', started: 'print', completed: 'task_alt', error: 'error', stopped: 'stop_circle' } as Record<string, string>)[type] ?? 'info'
}

function eventLogColor(type: string) {
  return ({ paused: 'warning', resumed: 'success', started: 'info', completed: 'success', error: 'error', stopped: 'medium-emphasis' } as Record<string, string>)[type] ?? 'medium-emphasis'
}

function viewPrinter(p: LivePrinter) {
  const dto = printerStore.printer(p.printerId)
  if (dto) fileExplorer.openFileExplorer(dto)
}

const snackbar = useSnackbar()
const actionError = ref('')
const actionErrorShown = ref(false)
function showActionError(message: string) {
  actionError.value = message
  actionErrorShown.value = true
}

const controlBusy = reactive<Record<number, boolean>>({})
async function togglePause(p: LivePrinter) {
  const resume = p.state === 'paused'
  controlBusy[p.printerId] = true
  try {
    if (resume) await PrintersService.resumePrintJob(p.printerId)
    else await PrintersService.pausePrintJob(p.printerId)
    // Show the new state straight away; the next poll confirms it
    const live = printers.value.find((x) => x.printerId === p.printerId)
    if (live) live.state = resume ? 'printing' : 'paused'
    setTimeout(poll, 1500)
  } catch (error) {
    const reason = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
    showActionError(`Could not ${resume ? 'resume' : 'pause'} ${p.name}${reason ? `: ${reason}` : ''}`)
  } finally {
    controlBusy[p.printerId] = false
  }
}

/** Unloads the toolheads whose spools the next print swaps; the printer heats, pulls the filament back and cools */
const unloadBusy = reactive<Record<number, boolean>>({})
async function unloadForSwap(p: LivePrinter, extruders: number[]) {
  if (unloadBusy[p.printerId] || !extruders.length) return
  unloadBusy[p.printerId] = true
  try {
    const { extruders: started, skipped } = await FarmService.unloadFilaments(p.printerId, extruders)
    const heads = (list: number[]) => list.map((i) => `T${i}`).join(', ')
    snackbar.openInfoMessage({
      title: `${p.name}: unloading ${started.length ? heads(started) : 'nothing'}`,
      subtitle: skipped.length ? `${heads(skipped)} already empty` : 'Load the new spools once the heads are empty'
    })
    setTimeout(() => {
      void poll()
      nextPrintsAt = 0
      void loadNextPrints()
    }, 5000)
  } catch (error) {
    const reason = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
    showActionError(`Could not unload ${p.name}${reason ? `: ${reason}` : ''}`)
  } finally {
    unloadBusy[p.printerId] = false
  }
}

/** Someone emptied a finished printer's plate: the card stops asking for it and dispatch may use the printer */
const bedClearBusy = reactive<Record<number, boolean>>({})
async function markBedCleared(p: LivePrinter) {
  if (bedClearBusy[p.printerId]) return
  bedClearBusy[p.printerId] = true
  try {
    await FarmService.setBedClear(p.printerId, true)
    // Shown at once; the next poll confirms it
    const live = printers.value.find((x) => x.printerId === p.printerId)
    if (live) live.bedClear = true
    bedUndo.value = { printerId: p.printerId, name: p.name }
    nextPrintsAt = 0
    void loadNextPrints()
  } catch (error) {
    const reason = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
    showActionError(`Could not mark ${p.name}'s bed clear${reason ? `: ${reason}` : ''}`)
  } finally {
    bedClearBusy[p.printerId] = false
  }
}

/** Pressed on the wrong card. The server sends nothing to the printer in the first 15 seconds. */
const BED_UNDO_MS = 12_000
const bedUndo = ref<{ printerId: number; name: string } | null>(null)
async function undoBedCleared() {
  const undo = bedUndo.value
  if (!undo) return
  bedUndo.value = null
  try {
    await FarmService.setBedClear(undo.printerId, false)
    const live = printers.value.find((x) => x.printerId === undo.printerId)
    if (live) live.bedClear = false
    nextPrintsAt = 0
    void loadNextPrints()
  } catch {
    showActionError(`Could not undo: ${undo.name}'s bed is still marked clear. Mark it not clear on the Farm page.`)
  }
}

const stopTarget = ref<LivePrinter | null>(null)
const stopping = ref(false)

/** The question was about a print that has ended meanwhile: a late "Stop" must not hit the next one */
function closeOutdatedStop() {
  const asked = stopTarget.value
  if (!asked || stopping.value) return
  const live = printers.value.find((p) => p.printerId === asked.printerId)
  // A printer that is offline for a moment may still have the job
  if (live && !live.online) return
  if (live && (live.state === 'printing' || live.state === 'paused') && live.fileName === asked.fileName) return
  stopTarget.value = null
  showActionError(`The print on ${asked.name} has already ended`)
}

async function confirmStop() {
  const p = stopTarget.value
  if (!p || stopping.value) return
  stopping.value = true
  try {
    await PrintersService.stopPrintJob(p.printerId)
    stopTarget.value = null
  } catch (error) {
    stopTarget.value = null
    // The server passes on the printer's own reason when it refuses the stop
    const reason = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
    showActionError(
      reason
        ? `${p.name}: ${reason}`
        : `Stop could not be confirmed for ${p.name}. Check the printer before trying again.`
    )
  } finally {
    stopping.value = false
    setTimeout(poll, 1500)
  }
}

onMounted(async () => {
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  document.addEventListener('pointerdown', onUserGesture)
  document.addEventListener('keydown', onUserGesture)
  if (soundPrefs.enabled) void unlockSound()
  await poll()
  pollTimer = setInterval(poll, 5000)
  clockTimer = setInterval(() => (now.value = Date.now()), 15000)
  tickTimer = setInterval(() => (tick.value = Date.now()), 1000)
})

onUnmounted(() => {
  if (eventLogRefreshTimer) window.clearInterval(eventLogRefreshTimer)
  clearInterval(pollTimer)
  clearInterval(clockTimer)
  clearInterval(tickTimer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  document.removeEventListener('pointerdown', onUserGesture)
  document.removeEventListener('keydown', onUserGesture)
  stopSound()
  document.title = pageTitle
  unitImageRequests.clear()
  Object.values(unitImages).forEach((u) => URL.revokeObjectURL(u))
})
</script>

<style>
/* Design tokens for the Live page and its components (not scoped: the child components read them) */
.live-root {
  --lv-green: #3fb950;
  --lv-blue: #58a6ff;
  --lv-amber: #d29922;
  --lv-orange: #f0883e;
  --lv-teal: #2fb5a8;
  --lv-red: #f85149;
  --lv-grey: #9aa4b0;
  --lv-muted: #6b7480;
  --lv-bg: #0e1115;
  --lv-surface: #161a20;
  --lv-surface-2: #1d222a;
  --lv-surface-3: #262c35;
  --lv-border: rgba(240, 246, 252, 0.09);
  --lv-border-strong: rgba(240, 246, 252, 0.22);
  --lv-text: #e6eaef;
  --lv-text-2: #9aa4b0;
  --lv-text-3: #6b7480;
}

.live-root:not(.is-classic) {
  --lv-green: #58ea93;
  --lv-amber: #ffc54f;
  --lv-red: #ff7483;
  --lv-text: #f5f8ff;
  --lv-text-2: #becde0;
  --lv-text-3: #a3b5cc;
  --lv-border: #304259;
  --lv-bg: #070f1c;
  --lv-surface: #111e30;
  --lv-surface-2: #192536;
}

.v-theme--light .live-root {
  --lv-green: #1a7f37;
  --lv-blue: #0969da;
  --lv-amber: #9a6700;
  --lv-orange: #bc4c00;
  --lv-teal: #0f766e;
  --lv-red: #cf222e;
  --lv-grey: #57606a;
  --lv-muted: #8c959f;
  --lv-bg: #f4f5f7;
  --lv-surface: #ffffff;
  --lv-surface-2: #f6f8fa;
  --lv-surface-3: #e7eaee;
  --lv-border: rgba(31, 35, 40, 0.12);
  --lv-border-strong: rgba(31, 35, 40, 0.3);
  --lv-text: #1f2328;
  --lv-text-2: #59636e;
  --lv-text-3: #8c959f;
}

.live-root .v-btn {
  text-transform: none;
  letter-spacing: normal;
}

.live-root .tone-green {
  --lv-tone: var(--lv-green);
}
.live-root .tone-blue {
  --lv-tone: var(--lv-blue);
}
.live-root .tone-amber {
  --lv-tone: var(--lv-amber);
}
.live-root .tone-orange {
  --lv-tone: var(--lv-orange);
}
.live-root .tone-teal {
  --lv-tone: var(--lv-teal);
}
.live-root .tone-red {
  --lv-tone: var(--lv-red);
}
.live-root .tone-grey {
  --lv-tone: var(--lv-grey);
}
.live-root .tone-muted {
  --lv-tone: var(--lv-muted);
}
</style>

<style scoped>
.live-root {
  min-height: 100%;
  padding: 12px 16px 24px;
  background: var(--lv-bg);
  color: var(--lv-text);
}

.live-root.is-fullscreen {
  overflow-y: auto;
}

.lv-section {
  margin-bottom: 8px;
}

.lv-toolbar {
  display: flex;
  align-items: center;
  position: sticky;
  top: var(--v-layout-top, 0px);
  z-index: 6;
  gap: 6px;
  margin-bottom: 8px;
  min-height: 46px;
  padding-inline: 4px;
  background: var(--lv-bg);
  border-bottom: 1px solid var(--lv-border);
  overflow-x: auto;
  white-space: nowrap;
}

.is-classic .lv-toolbar {
  position: static;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-bottom: 12px;
  min-height: 36px;
  padding-inline: 0;
  background: transparent;
  border-bottom: 0;
  overflow: visible;
  white-space: normal;
}

.is-classic .lv-section {
  margin-bottom: 12px;
}

.is-classic :is(.lv-workspace, .lv-printers, .lv-queue) {
  display: contents;
}

.is-classic .lv-queue :deep(.lv-rq) {
  margin-top: 16px;
}

.is-fullscreen .lv-toolbar {
  top: 0;
}

.lv-toolbar > :not(.v-spacer) {
  flex-shrink: 0;
}

.lv-workspace {
  display: grid;
  gap: 10px;
}

.lv-printers,
.lv-queue {
  min-width: 0;
}

.lv-queue-toggle {
  color: var(--lv-text-2);
}

.lv-filter-bar {
  margin: -4px 0 4px;
}

.lv-queue-stale {
  margin: 0 0 6px;
  padding: 6px 8px;
  font-size: 0.75rem;
  color: var(--lv-amber);
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  border-radius: 6px;
}

.lv-queue :deep(.lv-rq) {
  margin-top: 0;
}

.farm-tools { display: contents; }
.farm-layout .lv-toolbar {
  flex-wrap: wrap;
  overflow: visible;
  gap: 10px;
  padding-block: 6px;
}
.farm-layout:not(.live-wall) .farm-tools {
  flex: 1 1 100%;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  max-height: 45dvh;
  overflow-y: auto;
}
.farm-tools > * { max-width: 100%; }
.farm-layout .lv-title { font-weight: 750; font-size: 1.45rem; }
.farm-layout .lv-workspace { grid-template-columns: minmax(0, 1fr); }
.farm-groups { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.farm-group-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  font-weight: 600;
}
.farm-idle .farm-group-toggle { color: var(--lv-amber); }
.farm-layout .lv-printers { container: printers / inline-size; }
.farm-groups .lv-grid { grid-template-columns: minmax(0, 1fr); }
@container printers (min-width: 640px) {
  .farm-groups .lv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .farm-active .lv-card:only-child { grid-column: 1 / -1; }
}
@container printers (min-width: 1120px) {
  .farm-idle .lv-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .farm-idle, .farm-offline { display: grid; grid-template-columns: 126px minmax(0, 1fr); gap: 8px; }
  .farm-group-toggle { align-self: center; justify-content: space-between; }
}
@container printers (min-width: 1380px) {
  .farm-active .lv-grid:has(> :nth-child(3)) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .farm-active .lv-grid:has(> :nth-child(4)) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.farm-layout .lv-queue, .farm-layout :deep(.lv-alerts) { scroll-margin-top: calc(var(--v-layout-top, 0px) + 80px); }
.farm-layout .lv-queue { container: queue / inline-size; }
.farm-layout :deep(.lv-rq-actions) { flex-wrap: wrap; }
.farm-layout :deep(.lv-rq-hint), .farm-layout :deep(.lv-nr-hint) { font-size: .78rem; }
.farm-layout :deep(.lv-rq-review.v-btn) {
  background: #ff97c3;
  color: #20121b;
  font-weight: 700;
}
.farm-layout :deep(.lv-rq-review .lv-rq-btn-text) { display: inline; }
.farm-layout :deep(.lv-nr-row) { padding-block: 9px; }
.farm-layout :deep(.lv-nr-body) { flex: 1; }
.farm-layout :deep(.lv-alerts:not(.is-calm)) { border-color: var(--lv-amber); }
.farm-layout :deep(.lv-alerts:has(.tone-red)) { border-color: var(--lv-red); }
.farm-layout :deep(.lv-stat[data-stat=idle]:not(.is-zero)) { --lv-tone: var(--lv-amber); }
.farm-layout :deep(.lv-stat[data-stat=offline]) { --lv-tone: var(--lv-text-2); }
.farm-layout :deep(.lv-rq-img), .farm-layout :deep(.lv-nr-img) {
  width: 100px;
  border-radius: 10px;
  opacity: 1;
}
.farm-layout :deep(.lv-rq-img:not(.is-head)), .farm-layout :deep(.lv-nr-img) { height: 100px; }
@container queue (min-width: 1440px) {
  .farm-layout :deep(.lv-nr-list) { display: grid; grid-template-columns: repeat(auto-fit, minmax(265px, 1fr)); }
}
@media (min-width: 1600px) {
  .farm-layout .lv-queue:not(.is-collapsed):has(.lv-rq):has(.lv-nr) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    align-items: start;
    gap: 12px;
  }
  .lv-queue-toggle, .lv-queue-stale { grid-column: 1 / -1; justify-self: start; }
}
.farm-nav { display: none; }
@media (max-width: 699px) {
  .farm-layout:not(.live-wall) { padding-bottom: calc(85px + env(safe-area-inset-bottom)); }
  .farm-layout .lv-clock { display: none; }
  .farm-groups { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .farm-active, .farm-custom, .farm-groups section:has([aria-expanded=true].farm-group-toggle),
  .farm-groups section:has(.is-drop-ready) { grid-column: 1 / -1; }
  .farm-group-toggle {
    min-height: 48px;
    background: var(--lv-surface);
    border: 1px solid var(--lv-border);
    border-radius: 10px;
    justify-content: space-between;
    width: 100%;
    padding: 0 12px;
    margin-bottom: 6px;
  }
  .farm-layout .lv-toolbar { gap: 4px; }
  .farm-layout .lv-title { font-size: 1.1rem; }
  .farm-layout :deep(.lv-rq-img), .farm-layout :deep(.lv-nr-img) { width: 80px; }
  .farm-layout :deep(.lv-rq-img:not(.is-head)), .farm-layout :deep(.lv-nr-img) { height: 80px; }
  .farm-nav {
    position: fixed;
    z-index: 8;
    inset: auto 0 0;
    display: flex;
    background: var(--lv-bg);
    border-top: 1px solid var(--lv-border);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .farm-nav button {
    flex: 1;
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 10px;
    font-size: .8rem;
  }
  .farm-nav button:is(:hover, :focus-visible) { color: #f783b8; }
}

.lv-brand {
  height: 32px;
  width: 32px;
}

.lv-title {
  font-size: 1.15rem;
  font-weight: 600;
  margin: 0;
}

.lv-fresh {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.75rem;
  color: var(--lv-text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--lv-border);
}

.lv-fresh-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--lv-green);
}

.fresh-delayed {
  color: var(--lv-amber);
}

.fresh-delayed .lv-fresh-dot {
  background: var(--lv-amber);
}

.fresh-stale {
  color: var(--lv-red);
  border-color: color-mix(in srgb, var(--lv-red) 45%, transparent);
}

.fresh-stale .lv-fresh-dot {
  background: var(--lv-red);
}

.lv-clock {
  font-size: 0.8rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-plr {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px 0 4px;
  border-radius: 8px;
  background: var(--lv-surface);
  border: 1px solid var(--lv-border);
  font-size: 0.8rem;
  color: var(--lv-text-2);
  white-space: nowrap;
}

.lv-plr.is-on {
  color: var(--lv-text);
}

.lv-plr :deep(.v-switch .v-selection-control) {
  min-height: 0;
}

.lv-plr-heads {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-tangle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 6px 0;
}

.lv-tangle-name {
  font-size: 0.85rem;
}

.lv-tangle-empty,
.lv-tangle-note {
  font-size: 0.75rem;
  color: var(--lv-text-2);
  margin-top: 8px;
  white-space: normal;
}

.lv-ai-icon {
  margin-left: 6px;
  opacity: 0.7;
}

.lv-ai-controls {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.lv-ai-offline {
  font-size: 0.75rem;
  color: var(--lv-text-2);
}

.lv-auto {
  cursor: pointer;
}

.lv-auto:hover {
  background: var(--lv-surface-2);
}

.lv-auto:focus-visible {
  outline: 2px solid var(--lv-blue);
}

.lv-auto-item + .lv-auto-item {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--lv-border);
}

.lv-auto-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.lv-auto-head :deep(.v-switch) {
  flex: none;
}

.lv-auto-name {
  font-size: 0.9rem;
  font-weight: 600;
}

.lv-plr-last {
  color: var(--lv-text-2);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lv-view-menu {
  padding: 4px 14px 14px;
}

.lv-menu-label {
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.6;
  margin: 10px 0 4px;
}

.lv-grid {
  --lv-gap: clamp(6px, 0.7vw, 12px);
  display: grid;
  gap: var(--lv-gap);
  /* Match the tallest printer in each row and allow long swap plans to grow. */
  align-items: stretch;
}

/* Data that stopped updating: dim the cards so nobody trusts a frozen picture */
.lv-grid.is-stale {
  opacity: 0.55;
  filter: grayscale(0.6);
}

.lv-focus-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
}

.lv-focus-pos {
  font-size: 0.8rem;
  color: var(--lv-text-2);
  font-variant-numeric: tabular-nums;
}

.lv-empty {
  text-align: center;
  color: var(--lv-text-2);
  padding: 48px 0;
}

.lv-enlarged {
  background: #0b0d10 !important;
}

.lv-enlarged-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 8px 6px 16px;
  color: #e6eaef;
}

.lv-enlarged-meta {
  font-size: 0.9rem;
  color: #9aa4b0;
  font-variant-numeric: tabular-nums;
}

.lv-enlarged-view {
  position: relative;
  overflow: hidden;
  touch-action: none;
}

.lv-enlarged-band {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: center;
  gap: 2px 12px;
  padding: 10px 16px;
  color: #fff;
  background: rgba(190, 30, 30, 0.92);
  font-size: 1.2rem;
  pointer-events: none;
}

.lv-enlarged-band.is-amber {
  color: #1a1300;
  background: rgba(210, 153, 34, 0.94);
}

.lv-enlarged-view.is-zoomed {
  cursor: grab;
}

.lv-enlarged-view.is-panning {
  cursor: grabbing;
}

.lv-enlarged-img {
  display: block;
  width: 100%;
  max-height: 82vh;
  object-fit: contain;
  transform-origin: 0 0;
  user-select: none;
}

.lv-image-view {
  display: block;
  width: 100%;
  height: min(78vh, 800px);
  object-fit: contain;
  cursor: zoom-out;
}

.lv-zoom-chip {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.6);
  color: #e6eaef;
  font-size: 0.8rem;
  pointer-events: none;
}

/* Wall screen */
.live-wall {
  padding: 16px 20px;
}

.live-wall .lv-title {
  font-size: 1.4rem;
}

.live-wall .lv-clock {
  font-size: 1.1rem;
}

/* Smaller screens give the margins to the cards */
@media (max-width: 1439.98px) {
  .live-root {
    padding: 8px 8px 16px;
  }
}

</style>
