<script setup>
import { ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatDate } from '@/i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';

const props = defineProps({
  scorecard: { type: Object, required: true },
  canFeedback: { type: Boolean, default: false },
  canShare: { type: Boolean, default: false },
  showCandidate: { type: Boolean, default: false },
});
const emit = defineEmits(['updated']);
const { t } = useI18n();
const toast = useToast();
const CRITERIA = ['communication', 'technical', 'problemSolving', 'presentation', 'teamwork'];

const feedback = ref(props.scorecard.tdcFeedback || '');
const saving = ref(false);
const fieldError = ref('');
const fbId = useId();
const errId = useId();

async function saveFeedback() {
  fieldError.value = '';
  saving.value = true;
  try {
    const { scorecard } = await api(`/scorecards/${props.scorecard.id}/feedback`, { method: 'PATCH', body: { feedback: feedback.value } });
    toast.success(t('scorecards.feedbackSaved'));
    emit('updated', scorecard);
  } catch (e) {
    fieldError.value = e.fields?.feedback || errorText(e);
  } finally {
    saving.value = false;
  }
}

async function toggleShare() {
  try {
    const { scorecard } = await api(`/scorecards/${props.scorecard.id}/share`, { method: 'PATCH', body: { shared: !props.scorecard.sharedWithRecruiter } });
    toast.success(t('scorecards.sharedUpdated'));
    emit('updated', scorecard);
  } catch (e) {
    toast.error(errorText(e));
  }
}
</script>

<template>
  <article class="rounded-card border border-line bg-surface p-4">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p v-if="showCandidate" class="font-semibold text-ink">{{ scorecard.candidateName }}</p>
        <p class="text-small font-semibold text-ink">
          <span aria-hidden="true" class="text-accent">› </span>{{ formatDate(scorecard.presentationDate) }}
        </p>
        <p class="text-tiny text-muted">{{ t('scorecards.submittedBy', { name: scorecard.submittedBy }) }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span v-if="scorecard.average !== null" class="pill bg-accent-bg text-accent">{{ t('scorecards.average', { score: scorecard.average }) }}</span>
        <span v-if="canShare" class="pill" :class="scorecard.sharedWithRecruiter ? 'bg-good/15 text-good' : 'bg-surface-alt text-muted'">
          {{ scorecard.sharedWithRecruiter ? t('scorecards.shared') : t('scorecards.notShared') }}
        </span>
      </div>
    </header>

    <dl class="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
      <div v-for="k in CRITERIA" :key="k" class="flex items-center justify-between gap-3">
        <dt class="text-small text-muted">{{ t(`scorecards.criteria.${k}`) }}</dt>
        <dd class="flex items-center gap-0.5" :aria-label="t('scorecards.scoreOf', { label: t(`scorecards.criteria.${k}`), score: scorecard.scores[k] })">
          <span v-for="n in 5" :key="n" class="text-[15px] font-bold leading-none" :class="n <= scorecard.scores[k] ? 'text-accent' : 'text-line'" aria-hidden="true">›</span>
          <span class="ml-1 text-tiny font-semibold text-ink" aria-hidden="true">{{ scorecard.scores[k] }}</span>
        </dd>
      </div>
    </dl>

    <div v-if="scorecard.notes" class="mt-3">
      <p class="text-tiny font-semibold uppercase tracking-wider text-muted">{{ t('scorecards.notes') }}</p>
      <p class="mt-0.5 whitespace-pre-wrap text-small text-ink">{{ scorecard.notes }}</p>
    </div>

    <div class="mt-3 rounded-ctl bg-surface-alt p-3">
      <p class="text-tiny font-semibold uppercase tracking-wider text-muted">{{ t('scorecards.tdcFeedback') }}</p>
      <form v-if="canFeedback" class="mt-1.5" @submit.prevent="saveFeedback">
        <label :for="fbId" class="sr-only">{{ t('scorecards.writeFeedback') }}</label>
        <textarea
          :id="fbId"
          v-model="feedback"
          rows="2"
          class="input"
          :placeholder="t('scorecards.feedbackPlaceholder')"
          :aria-invalid="fieldError ? 'true' : 'false'"
          :aria-describedby="fieldError ? errId : undefined"
        />
        <p v-if="fieldError" :id="errId" class="field-error" aria-live="polite">{{ fieldError }}</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="submit" class="btn-primary btn-sm" :disabled="saving">{{ saving ? t('app.saving') : t('scorecards.saveFeedback') }}</button>
          <button v-if="canShare" type="button" class="btn-secondary btn-sm" @click="toggleShare">
            {{ scorecard.sharedWithRecruiter ? t('scorecards.unshare') : t('scorecards.share') }}
          </button>
        </div>
      </form>
      <p v-else class="mt-0.5 whitespace-pre-wrap text-small" :class="scorecard.tdcFeedback ? 'text-ink' : 'text-muted italic'">
        {{ scorecard.tdcFeedback || t('scorecards.noFeedbackYet') }}
      </p>
    </div>
  </article>
</template>
