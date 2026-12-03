<script setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/composables/useApi';
import { useSSE, useLive } from '@/composables/useSSE';
import { STAGES, stageLabel, streamLabel } from '@/i18n';
import Avatar from '@/components/Avatar.vue';
import StagePill from '@/components/StagePill.vue';
import EmptyState from '@/components/EmptyState.vue';

const { t } = useI18n();
const auth = useAuthStore();
const all = ref([]);
const loaded = ref(false);
const query = ref('');
const stage = ref('');

async function load() {
  const path = auth.role === 'recruiter' ? '/candidates/work-ready' : '/candidates';
  all.value = (await api(path)).candidates;
  loaded.value = true;
}
onMounted(() => load().catch(() => { loaded.value = true; }));
useSSE('candidate:updated', () => load().catch(() => {}));
useLive(['user:updated'], load);

const list = computed(() =>
  all.value.filter((c) =>
    (!stage.value || c.stage === stage.value) &&
    (!query.value || c.name.toLowerCase().includes(query.value.toLowerCase()))
  )
);
const emptyTitle = computed(() => (auth.role === 'recruiter' ? t('recruiter.listEmptyTitle') : t('tdc.pipelineEmptyTitle')));
const emptyBody = computed(() => (auth.role === 'recruiter' ? t('recruiter.listEmptyBody') : t('tdc.pipelineEmptyBody')));
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-display">{{ t('nav.candidates') }}</h1>
      <p v-if="auth.role === 'recruiter'" class="mt-1 text-muted">{{ t('recruiter.subtitle') }}</p>
      <p v-else-if="auth.role === 'tech_team'" class="mt-1 text-muted">{{ t('tech.subtitle') }}</p>
      <p v-else class="mt-1 text-muted">{{ t('tdc.subtitle') }}</p>
    </header>

    <div class="card card-pad">
      <div v-if="all.length" class="mb-4 flex flex-wrap gap-3">
        <div class="min-w-[200px] flex-1">
          <label for="cl-q" class="sr-only">{{ t('auth.name') }}</label>
          <input id="cl-q" v-model="query" type="search" class="input" :placeholder="t('auth.name')" />
        </div>
        <div v-if="auth.role !== 'recruiter'">
          <label for="cl-stage" class="sr-only">{{ t('statusBar.title') }}</label>
          <select id="cl-stage" v-model="stage" class="input">
            <option value="">{{ t('app.all') }}</option>
            <option v-for="s in STAGES" :key="s" :value="s">{{ stageLabel(s) }}</option>
          </select>
        </div>
      </div>

      <ul v-if="list.length" class="divide-y divide-line" aria-live="polite">
        <li v-for="c in list" :key="c.id">
          <RouterLink :to="`/candidates/${c.id}`" class="flex items-center gap-3 rounded-ctl px-2 py-3 no-underline hover:bg-surface-alt">
            <Avatar :name="c.name" :src="c.avatar" :size="40" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-ink">{{ c.name }}</p>
              <p class="truncate text-small text-muted">{{ streamLabel(c.stream) }} · {{ t('detail.idLabel', { id: c.id }) }}</p>
            </div>
            <StagePill :stage="c.stage" />
            <span class="text-accent" aria-hidden="true">›</span>
          </RouterLink>
        </li>
      </ul>
      <EmptyState v-else-if="loaded" icon="users" :title="all.length ? t('app.none') : emptyTitle" :body="all.length ? '' : emptyBody" />
    </div>
  </div>
</template>
