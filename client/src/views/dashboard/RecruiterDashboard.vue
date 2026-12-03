<script setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { OFFER_STATUSES, formatDateTime, offerLabel, streamLabel } from '@/i18n';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';
import Avatar from '@/components/Avatar.vue';
import InterviewScheduler from '../interviews/InterviewScheduler.vue';

const { t } = useI18n();
const toast = useToast();

const candidates = ref([]);
const interviews = ref([]);
const loadError = ref(false);

const columns = computed(() => OFFER_STATUSES.map((s) => ({ status: s, items: interviews.value.filter((i) => i.status === s) })));

async function loadCandidates() { candidates.value = (await api('/candidates/work-ready')).candidates; }
async function loadInterviews() { interviews.value = (await api('/interviews')).interviews; }

onMounted(() => Promise.all([loadCandidates(), loadInterviews()]).catch(() => { loadError.value = true; }));
// A TDC release (or withdrawal) shows up here instantly.
useSSE('candidate:updated', () => loadCandidates().catch(() => {}));
useSSE('interview:scheduled', () => loadInterviews().catch(() => {}));
useSSE('interview:updated', () => loadInterviews().catch(() => {}));
useLive(['user:updated'], () => Promise.all([loadCandidates(), loadInterviews()]));

const schedOpen = ref(false);
const schedFor = ref(null);
function openSchedule(c) { schedFor.value = c; schedOpen.value = true; }

async function move(i, status) {
  try {
    await api(`/interviews/${i.id}/status`, { method: 'PATCH', body: { status } });
    toast.success(t('recruiter.statusUpdated', { status: offerLabel(status) }));
    await loadInterviews();
  } catch (e) {
    toast.error(errorText(e));
  }
}
const nextStatus = (s) => OFFER_STATUSES[OFFER_STATUSES.indexOf(s) + 1];
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('recruiter.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('recruiter.subtitle') }}</p>
    </header>
    <p v-if="loadError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ t('app.loadError') }}</p>

    <section class="card card-pad" data-tour="work-ready" aria-labelledby="wr-h">
      <h2 id="wr-h" class="section-title">{{ t('recruiter.listTitle') }}</h2>
      <ul v-if="candidates.length" class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite">
        <li v-for="c in candidates" :key="c.id" class="flex flex-col rounded-card border border-line bg-surface p-4">
          <div class="flex items-center gap-3">
            <Avatar :name="c.name" :src="c.avatar" :size="44" />
            <div class="min-w-0">
              <p class="truncate font-semibold text-ink">{{ c.name }}</p>
              <p class="truncate text-small text-muted">{{ streamLabel(c.stream) }}</p>
            </div>
          </div>
          <p class="mt-3 flex flex-wrap gap-2 text-tiny">
            <span class="pill bg-accent-bg text-accent">› {{ t('stages.workReady') }}</span>
            <span class="pill bg-surface-alt text-ink"><Icon name="code" :size="12" /> {{ t('recruiter.projectsCount', { n: c.projectCount }) }}</span>
            <span v-if="c.hasCv" class="pill bg-surface-alt text-ink"><Icon name="file" :size="12" /> {{ t('detail.cvTitle') }}</span>
          </p>
          <div class="mt-4 flex gap-2">
            <RouterLink :to="`/candidates/${c.id}`" class="btn-secondary btn-sm flex-1 no-underline">{{ t('recruiter.viewProfile') }}</RouterLink>
            <button type="button" class="btn-primary btn-sm flex-1" @click="openSchedule(c)">{{ t('recruiter.schedule') }}</button>
          </div>
        </li>
      </ul>
      <EmptyState v-else icon="briefcase" :title="t('recruiter.listEmptyTitle')" :body="t('recruiter.listEmptyBody')" />
    </section>

    <section class="card card-pad" data-tour="offers" aria-labelledby="of-h">
      <h2 id="of-h" class="section-title">{{ t('recruiter.pipelineTitle') }}</h2>
      <div v-if="interviews.length" class="-mx-5 mt-4 overflow-x-auto px-5 pb-2">
        <div class="grid min-w-[820px] grid-cols-4 gap-3">
          <section v-for="col in columns" :key="col.status" class="rounded-card bg-surface-alt p-3" :aria-label="`${offerLabel(col.status)} (${col.items.length})`">
            <h3 class="mb-3 flex items-center justify-between text-small font-semibold">
              <span><span class="text-accent" aria-hidden="true">› </span>{{ offerLabel(col.status) }}</span>
              <span class="pill bg-surface text-muted">{{ col.items.length }}</span>
            </h3>
            <ul class="space-y-2">
              <li v-for="i in col.items" :key="i.id" class="rounded-ctl border border-line bg-surface p-3">
                <p class="text-small font-semibold text-ink">{{ i.candidateName }}</p>
                <p class="mt-0.5 text-tiny text-muted">{{ t('interviews.at', { date: formatDateTime(i.scheduledAt), location: i.location }) }}</p>
                <div v-if="nextStatus(i.status)" class="mt-2 flex flex-wrap gap-1.5">
                  <button type="button" class="btn-primary btn-sm" @click="move(i, nextStatus(i.status))">{{ t('recruiter.moveTo', { status: offerLabel(nextStatus(i.status)) }) }} ›</button>
                  <button type="button" class="btn-ghost btn-sm" @click="move(i, 'declined')">{{ t('recruiter.decline') }}</button>
                </div>
              </li>
              <li v-if="!col.items.length" class="py-4 text-center text-tiny text-muted">{{ t('recruiter.columnEmpty') }}</li>
            </ul>
          </section>
        </div>
      </div>
      <EmptyState v-else compact icon="briefcase" :title="t('recruiter.pipelineEmptyTitle')" :body="t('recruiter.pipelineEmptyBody')" />
    </section>

    <InterviewScheduler :open="schedOpen" :candidate="schedFor" @close="schedOpen = false" @scheduled="loadInterviews" />
  </div>
</template>
