<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import Modal from '@/components/Modal.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  candidates: { type: Array, default: () => [] },
  candidateId: { type: Number, default: null },
});
const emit = defineEmits(['close', 'saved']);
const { t } = useI18n();
const toast = useToast();
const CRITERIA = ['communication', 'technical', 'problemSolving', 'presentation', 'teamwork'];

const today = () => new Date().toISOString().slice(0, 10);
const form = reactive({ candidateId: null, presentationDate: today(), notes: '', scores: {} });
const errors = reactive({});
const busy = ref(false);
const formError = ref('');

watch(() => props.open, (on) => {
  if (!on) return;
  form.candidateId = props.candidateId;
  form.presentationDate = today();
  form.notes = '';
  form.scores = Object.fromEntries(CRITERIA.map((k) => [k, 3]));
  for (const k of Object.keys(errors)) delete errors[k];
  formError.value = '';
});

const selected = computed(() => props.candidates.find((c) => c.id === form.candidateId));
const title = computed(() => (selected.value ? t('scorecards.submitFor', { name: selected.value.name }) : t('scorecards.submitTitle')));

async function submit() {
  for (const k of Object.keys(errors)) delete errors[k];
  formError.value = '';
  if (!form.candidateId) errors.candidateId = t('validation.candidateRequired');
  if (!form.presentationDate) errors.presentationDate = t('validation.dateInvalid');
  if (Object.keys(errors).length) { formError.value = t('errors.validation'); return; }
  busy.value = true;
  try {
    const { scorecard } = await api('/scorecards', { method: 'POST', body: { ...form } });
    toast.success(t('scorecards.saved'));
    emit('saved', scorecard);
    emit('close');
  } catch (e) {
    Object.assign(errors, e.fields || {});
    formError.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" :title="title" :description="t('scorecards.legend')" wide @close="emit('close')">
    <form class="space-y-5" novalidate @submit.prevent="submit">
      <p v-if="formError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ formError }}</p>

      <div class="grid gap-4 sm:grid-cols-2">
        <div v-if="!candidateId">
          <label for="sc-cand" class="label">{{ t('scorecards.candidate') }}</label>
          <select id="sc-cand" v-model="form.candidateId" class="input" :aria-invalid="!!errors.candidateId" :aria-describedby="errors.candidateId ? 'sc-cand-err' : undefined">
            <option :value="null" disabled>{{ t('scorecards.selectCandidate') }}</option>
            <option v-for="c in candidates" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <p v-if="errors.candidateId" id="sc-cand-err" class="field-error">{{ errors.candidateId }}</p>
        </div>
        <div>
          <label for="sc-date" class="label">{{ t('scorecards.presentationDate') }}</label>
          <input id="sc-date" v-model="form.presentationDate" type="date" class="input" :aria-invalid="!!errors.presentationDate" :aria-describedby="errors.presentationDate ? 'sc-date-err' : undefined" />
          <p v-if="errors.presentationDate" id="sc-date-err" class="field-error">{{ errors.presentationDate }}</p>
        </div>
      </div>

      <div class="space-y-3">
        <fieldset v-for="k in CRITERIA" :key="k" class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <legend class="float-left text-small font-semibold text-ink sm:w-40">{{ t(`scorecards.criteria.${k}`) }}</legend>
          <div class="flex gap-1.5">
            <label v-for="n in 5" :key="n" class="relative">
              <input v-model.number="form.scores[k]" type="radio" :name="`score-${k}`" :value="n" class="peer sr-only" />
              <span
                class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-ctl border text-[15px] font-semibold peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-capaciti-coral"
                :class="form.scores[k] === n ? 'border-transparent bg-cta text-white' : 'border-line bg-surface text-ink hover:bg-surface-alt'"
              >{{ n }}</span>
            </label>
          </div>
          <p v-if="errors[`score_${k}`]" class="field-error w-full">{{ errors[`score_${k}`] }}</p>
        </fieldset>
      </div>

      <div>
        <label for="sc-notes" class="label">{{ t('scorecards.notes') }}</label>
        <textarea id="sc-notes" v-model="form.notes" rows="3" class="input" :placeholder="t('scorecards.notesPlaceholder')" />
      </div>

      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t('app.cancel') }}</button>
        <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? t('app.saving') : t('scorecards.submit') }}</button>
      </div>
    </form>
  </Modal>
</template>
