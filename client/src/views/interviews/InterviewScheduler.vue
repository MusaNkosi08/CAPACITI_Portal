<script setup>
import { reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import Modal from '@/components/Modal.vue';

// Handoff 2: one POST writes the interview and pushes live events to the
// candidate and the TDC who released them.
const props = defineProps({
  open: { type: Boolean, default: false },
  candidate: { type: Object, default: null },
});
const emit = defineEmits(['close', 'scheduled']);
const { t } = useI18n();
const toast = useToast();

const form = reactive({ scheduledAt: '', location: '', notes: '' });
const errors = reactive({});
const formError = ref('');
const busy = ref(false);

function minLocal() {
  const d = new Date(Date.now() + 60 * 60000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

watch(() => props.open, (on) => {
  if (!on) return;
  Object.assign(form, { scheduledAt: '', location: '', notes: '' });
  for (const k of Object.keys(errors)) delete errors[k];
  formError.value = '';
});

async function submit() {
  for (const k of Object.keys(errors)) delete errors[k];
  formError.value = '';
  if (!form.scheduledAt) errors.scheduledAt = t('validation.dateTimeInvalid');
  else if (new Date(form.scheduledAt).getTime() < Date.now()) errors.scheduledAt = t('validation.dateInPast');
  if (form.location.trim().length < 2) errors.location = t('validation.locationRequired');
  if (Object.keys(errors).length) { formError.value = t('errors.validation'); return; }
  busy.value = true;
  try {
    // Send an ISO instant so every viewer sees the right local time.
    const { interview } = await api('/interviews', {
      method: 'POST',
      body: { candidateId: props.candidate.id, scheduledAt: new Date(form.scheduledAt).toISOString(), location: form.location, notes: form.notes },
    });
    toast.success(t('interviews.scheduled', { name: props.candidate.name }));
    emit('scheduled', interview);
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
  <Modal :open="open" :title="t('interviews.title')" :description="candidate ? t('interviews.with', { name: candidate.name }) : ''" @close="emit('close')">
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <p v-if="formError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ formError }}</p>
      <div>
        <label for="iv-at" class="label">{{ t('interviews.dateTime') }}</label>
        <input id="iv-at" v-model="form.scheduledAt" type="datetime-local" :min="minLocal()" class="input" :aria-invalid="!!errors.scheduledAt" :aria-describedby="errors.scheduledAt ? 'iv-at-err' : undefined" />
        <p v-if="errors.scheduledAt" id="iv-at-err" class="field-error">{{ errors.scheduledAt }}</p>
      </div>
      <div>
        <label for="iv-loc" class="label">{{ t('interviews.location') }}</label>
        <input id="iv-loc" v-model="form.location" class="input" :placeholder="t('interviews.locationPlaceholder')" :aria-invalid="!!errors.location" :aria-describedby="errors.location ? 'iv-loc-err' : undefined" />
        <p v-if="errors.location" id="iv-loc-err" class="field-error">{{ errors.location }}</p>
      </div>
      <div>
        <label for="iv-notes" class="label">{{ t('interviews.notes') }} <span class="font-normal text-muted">({{ t('app.optional') }})</span></label>
        <textarea id="iv-notes" v-model="form.notes" rows="3" class="input" />
      </div>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t('app.cancel') }}</button>
        <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? t('app.saving') : t('interviews.submit') }}</button>
      </div>
    </form>
  </Modal>
</template>
