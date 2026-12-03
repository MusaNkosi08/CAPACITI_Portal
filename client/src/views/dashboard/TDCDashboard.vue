<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { STAGES, STREAMS, stageLabel, streamLabel, formatDateTime } from '@/i18n';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';
import Avatar from '@/components/Avatar.vue';
import ScorecardCard from '@/components/ScorecardCard.vue';
import ReleaseDialog from '@/components/ReleaseDialog.vue';
import PendingRecruiters from '@/components/PendingRecruiters.vue';

const { t } = useI18n();
const toast = useToast();

const candidates = ref([]);
const queue = ref([]);
const activity = ref([]);
const loadError = ref(false);

const columns = computed(() => STAGES.map((s) => ({ stage: s, items: candidates.value.filter((c) => c.stage === s) })));

async function loadCandidates() { candidates.value = (await api('/candidates')).candidates; }
async function loadQueue() { queue.value = (await api('/scorecards?pending=1')).scorecards; }
async function loadActivity() { activity.value = (await api('/candidates/activity')).activity; }
const refreshAll = () => Promise.all([loadCandidates(), loadQueue(), loadActivity()]);

onMounted(() => refreshAll().catch(() => { loadError.value = true; }));
useSSE('candidate:updated', () => { loadCandidates().catch(() => {}); loadActivity().catch(() => {}); });
useSSE('scorecard:updated', () => { loadQueue().catch(() => {}); loadActivity().catch(() => {}); });
useSSE('interview:scheduled', () => loadActivity().catch(() => {}));
useSSE('interview:updated', () => loadActivity().catch(() => {}));
useLive(['user:updated', 'practice:updated'], refreshAll);

// ---- Release ----
const releaseOpen = ref(false);
const releasing = ref(null);
function openRelease(c) { releasing.value = c; releaseOpen.value = true; }

// ---- Skills gap ----
const skills = reactive({ candidateId: null, notes: '', tags: [], draft: '' });
const skillsBusy = ref(false);
watch(() => skills.candidateId, (id) => {
  const c = candidates.value.find((x) => x.id === id);
  skills.notes = c ? c.skillsGapNotes || '' : '';
  skills.tags = c ? [...(c.skillsGapTags || [])] : [];
  skills.draft = '';
});
watch(candidates, (list) => {
  if (!skills.candidateId && list.length) skills.candidateId = list[0].id;
});
function addTag() {
  const tag = skills.draft.trim();
  if (tag && !skills.tags.includes(tag)) skills.tags.push(tag);
  skills.draft = '';
}
async function saveSkills() {
  if (!skills.candidateId) return;
  if (skills.draft.trim()) addTag();
  skillsBusy.value = true;
  try {
    await api(`/candidates/${skills.candidateId}/skills-gap`, { method: 'PATCH', body: { notes: skills.notes, tags: skills.tags } });
    toast.success(t('tdc.skillsSaved'));
    await loadCandidates();
  } catch (e) {
    toast.error(errorText(e));
  } finally {
    skillsBusy.value = false;
  }
}

// ---- Scheduler ----
const ev = reactive({ title: '', date: '', type: 'bootcamp', audience: 'all', stream: STREAMS[0], candidateId: null });
const evErrors = reactive({});
const evBusy = ref(false);
async function schedule() {
  for (const k of Object.keys(evErrors)) delete evErrors[k];
  if (ev.title.trim().length < 2) evErrors.title = t('validation.titleRequired');
  if (!ev.date) evErrors.date = t('validation.dateTimeInvalid');
  if (ev.audience === 'candidate' && !ev.candidateId) evErrors.candidateId = t('validation.candidateRequired');
  if (Object.keys(evErrors).length) return;
  evBusy.value = true;
  try {
    await api('/events', {
      method: 'POST',
      body: {
        title: ev.title,
        date: ev.date,
        type: ev.type,
        stream: ev.audience === 'stream' ? ev.stream : null,
        candidateId: ev.audience === 'candidate' ? ev.candidateId : null,
      },
    });
    toast.success(t('tdc.schedSaved'));
    ev.title = '';
    ev.date = '';
  } catch (e) {
    Object.assign(evErrors, e.fields || {});
    if (!Object.keys(e.fields || {}).length) toast.error(errorText(e));
  } finally {
    evBusy.value = false;
  }
}

const ACT_ICON = { stage: 'chevronUp', scorecard: 'check', interview: 'briefcase', release: 'shield' };
function activityText(a) {
  if (a.type === 'stage') return t('tdc.activity.stage', { actor: a.actor, candidate: a.candidate, from: stageLabel(a.a), to: stageLabel(a.b) });
  return t(`tdc.activity.${a.type}`, { actor: a.actor, candidate: a.candidate });
}
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('tdc.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('tdc.subtitle') }}</p>
    </header>
    <p v-if="loadError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ t('app.loadError') }}</p>

    <PendingRecruiters />

    <!-- Pipeline board -->
    <section class="card card-pad" data-tour="pipeline" aria-labelledby="pl-h">
      <h2 id="pl-h" class="section-title">{{ t('tdc.pipelineTitle') }}</h2>
      <div v-if="candidates.length" class="-mx-5 mt-4 overflow-x-auto px-5 pb-2">
        <div class="grid min-w-[980px] grid-cols-5 gap-3">
          <section v-for="col in columns" :key="col.stage" class="rounded-card bg-surface-alt p-3" :aria-label="`${stageLabel(col.stage)} (${col.items.length})`">
            <h3 class="mb-3 flex items-center justify-between text-small font-semibold text-ink">
              <span><span class="text-accent" aria-hidden="true">› </span>{{ stageLabel(col.stage) }}</span>
              <span class="pill bg-surface text-muted">{{ col.items.length }}</span>
            </h3>
            <ul class="space-y-2">
              <li v-for="c in col.items" :key="c.id" class="rounded-ctl border border-line bg-surface p-3 shadow-soft">
                <div class="flex items-start gap-2">
                  <Avatar :name="c.name" :src="c.avatar" :size="30" />
                  <div class="min-w-0">
                    <RouterLink :to="`/candidates/${c.id}`" class="block truncate text-small font-semibold text-ink no-underline hover:underline" :aria-label="t('tdc.open', { name: c.name })">{{ c.name }}</RouterLink>
                    <p class="truncate text-tiny text-muted">{{ streamLabel(c.stream) }}</p>
                  </div>
                </div>
                <p class="mt-2 text-tiny text-muted"><Icon name="clock" :size="12" class="mr-1 inline" />{{ t('tdc.daysInStage', { n: c.daysInStage }) }}</p>
                <div v-if="col.stage === 'Work Ready'" class="mt-2">
                  <span v-if="c.releasedToRecruiter" class="pill bg-good/15 text-good"><Icon name="check" :size="12" /> {{ t('tdc.released') }}</span>
                  <button v-else type="button" class="btn-primary btn-sm w-full" @click="openRelease(c)">{{ t('tdc.release') }}</button>
                </div>
              </li>
              <li v-if="!col.items.length" class="py-4 text-center text-tiny text-muted">{{ t('tdc.columnEmpty') }}</li>
            </ul>
          </section>
        </div>
      </div>
      <EmptyState v-else icon="users" :title="t('tdc.pipelineEmptyTitle')" :body="t('tdc.pipelineEmptyBody')" />
    </section>

    <div class="grid gap-6 lg:grid-cols-2">
      <!-- Feedback queue -->
      <section class="card card-pad" data-tour="feedback-queue" aria-labelledby="fq-h">
        <h2 id="fq-h" class="section-title">{{ t('tdc.feedbackQueueTitle') }}</h2>
        <div v-if="queue.length" class="mt-4 max-h-[640px] space-y-3 overflow-y-auto pr-1">
          <ScorecardCard v-for="s in queue" :key="s.id" :scorecard="s" show-candidate can-feedback can-share @updated="loadQueue" />
        </div>
        <EmptyState v-else compact icon="chat" :title="t('tdc.feedbackQueueEmptyTitle')" :body="t('tdc.feedbackQueueEmptyBody')" />
      </section>

      <div class="space-y-6">
        <!-- Skills gap -->
        <section class="card card-pad" data-tour="skills" aria-labelledby="sk-h">
          <h2 id="sk-h" class="section-title">{{ t('tdc.skillsTitle') }}</h2>
          <form v-if="candidates.length" class="mt-4 space-y-3" @submit.prevent="saveSkills">
            <div>
              <label for="sk-cand" class="label">{{ t('tdc.skillsCandidate') }}</label>
              <select id="sk-cand" v-model="skills.candidateId" class="input">
                <option v-for="c in candidates" :key="c.id" :value="c.id">{{ c.name }} · {{ stageLabel(c.stage) }}</option>
              </select>
            </div>
            <div>
              <label for="sk-notes" class="label">{{ t('tdc.skillsNotes') }}</label>
              <textarea id="sk-notes" v-model="skills.notes" rows="3" class="input" />
            </div>
            <div>
              <label for="sk-tag" class="label">{{ t('tdc.skillsTags') }}</label>
              <ul v-if="skills.tags.length" class="mb-2 flex flex-wrap gap-1.5">
                <li v-for="tag in skills.tags" :key="tag" class="pill bg-accent-bg text-accent">
                  {{ tag }}
                  <button type="button" class="ml-0.5 rounded-full hover:text-ink" :aria-label="t('tdc.skillsRemoveTag', { tag })" @click="skills.tags = skills.tags.filter((x) => x !== tag)">
                    <Icon name="close" :size="12" />
                  </button>
                </li>
              </ul>
              <div class="flex gap-2">
                <input id="sk-tag" v-model="skills.draft" class="input" aria-describedby="sk-tag-hint" @keydown.enter.prevent="addTag" />
                <button type="button" class="btn-secondary whitespace-nowrap" @click="addTag">{{ t('tdc.skillsAddTag') }}</button>
              </div>
              <p id="sk-tag-hint" class="hint">{{ t('tdc.skillsTagsHint') }}</p>
            </div>
            <button type="submit" class="btn-primary btn-sm" :disabled="skillsBusy">{{ skillsBusy ? t('app.saving') : t('app.save') }}</button>
          </form>
          <EmptyState v-else compact icon="tag" :title="t('tdc.skillsEmpty')" />
        </section>

        <!-- Scheduler -->
        <section class="card card-pad" data-tour="scheduler" aria-labelledby="sc-h">
          <h2 id="sc-h" class="section-title">{{ t('tdc.schedTitle') }}</h2>
          <form class="mt-4 grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="schedule">
            <div class="sm:col-span-2">
              <label for="ev-title" class="label">{{ t('tdc.schedEventTitle') }}</label>
              <input id="ev-title" v-model="ev.title" class="input" :aria-invalid="!!evErrors.title" :aria-describedby="evErrors.title ? 'ev-title-err' : undefined" />
              <p v-if="evErrors.title" id="ev-title-err" class="field-error" aria-live="polite">{{ evErrors.title }}</p>
            </div>
            <div>
              <label for="ev-date" class="label">{{ t('tdc.schedDate') }}</label>
              <input id="ev-date" v-model="ev.date" type="datetime-local" class="input" :aria-invalid="!!evErrors.date" :aria-describedby="evErrors.date ? 'ev-date-err' : undefined" />
              <p v-if="evErrors.date" id="ev-date-err" class="field-error" aria-live="polite">{{ evErrors.date }}</p>
            </div>
            <div>
              <label for="ev-type" class="label">{{ t('tdc.schedType') }}</label>
              <select id="ev-type" v-model="ev.type" class="input">
                <option v-for="ty in ['bootcamp', 'upskilling', 'cohort_start']" :key="ty" :value="ty">{{ t(`tdc.schedTypes.${ty}`) }}</option>
              </select>
            </div>
            <div>
              <label for="ev-aud" class="label">{{ t('tdc.schedAudience') }}</label>
              <select id="ev-aud" v-model="ev.audience" class="input">
                <option value="all">{{ t('tdc.schedAudienceAll') }}</option>
                <option value="stream">{{ t('tdc.schedAudienceStream') }}</option>
                <option value="candidate" :disabled="!candidates.length">{{ t('tdc.schedAudienceCandidate') }}</option>
              </select>
            </div>
            <div v-if="ev.audience === 'stream'">
              <label for="ev-stream" class="label">{{ t('auth.stream') }}</label>
              <select id="ev-stream" v-model="ev.stream" class="input">
                <option v-for="s in STREAMS" :key="s" :value="s">{{ streamLabel(s) }}</option>
              </select>
            </div>
            <div v-else-if="ev.audience === 'candidate'">
              <label for="ev-cand" class="label">{{ t('tdc.skillsCandidate') }}</label>
              <select id="ev-cand" v-model="ev.candidateId" class="input" :aria-invalid="!!evErrors.candidateId" :aria-describedby="evErrors.candidateId ? 'ev-cand-err' : undefined">
                <option :value="null" disabled>{{ t('scorecards.selectCandidate') }}</option>
                <option v-for="c in candidates" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
              <p v-if="evErrors.candidateId" id="ev-cand-err" class="field-error" aria-live="polite">{{ evErrors.candidateId }}</p>
            </div>
            <div class="sm:col-span-2">
              <button type="submit" class="btn-primary btn-sm" :disabled="evBusy"><Icon name="calendar" :size="16" /> {{ t('tdc.schedSubmit') }}</button>
            </div>
          </form>
        </section>
      </div>
    </div>

    <!-- Activity -->
    <section class="card card-pad" data-tour="activity" aria-labelledby="ac-h">
      <h2 id="ac-h" class="section-title">{{ t('tdc.activityTitle') }}</h2>
      <ul v-if="activity.length" class="mt-4 divide-y divide-line" aria-live="polite">
        <li v-for="a in activity" :key="a.id" class="flex items-start gap-3 py-3">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-bg text-accent"><Icon :name="ACT_ICON[a.type]" :size="16" /></span>
          <div class="flex-1">
            <RouterLink :to="`/candidates/${a.candidateId}`" class="text-small text-ink no-underline hover:underline">{{ activityText(a) }}</RouterLink>
            <p class="text-tiny text-muted">{{ formatDateTime(a.at) }}<template v-if="a.type === 'interview'"> · {{ formatDateTime(a.a) }}</template></p>
          </div>
        </li>
      </ul>
      <EmptyState v-else compact icon="sparkle" :title="t('tdc.activityEmptyTitle')" :body="t('tdc.activityEmptyBody')" />
    </section>

    <ReleaseDialog :open="releaseOpen" :candidate="releasing" @close="releaseOpen = false" @released="loadCandidates" />
  </div>
</template>
