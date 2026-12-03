<script setup>
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { api, errorText } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { formatDate } from '@/i18n';
import Modal from './Modal.vue';

// Handoff 1: the TDC releases a Work Ready candidate and decides which
// scorecards the recruiter may see.
const props = defineProps({
  open: { type: Boolean, default: false },
  candidate: { type: Object, default: null },
});
const emit = defineEmits(['close', 'released']);
const { t } = useI18n();
const toast = useToast();

const scorecards = ref([]);
const chosen = ref([]);
const busy = ref(false);
const error = ref('');

watch(() => props.open, async (on) => {
  if (!on || !props.candidate) return;
  error.value = '';
  scorecards.value = [];
  try {
    scorecards.value = (await api(`/scorecards?candidateId=${props.candidate.id}`)).scorecards;
    chosen.value = scorecards.value.filter((s) => s.tdcFeedback).map((s) => s.id);
  } catch (e) {
    error.value = errorText(e);
  }
});

async function release() {
  busy.value = true;
  error.value = '';
  try {
    const { candidate } = await api(`/candidates/${props.candidate.id}/release`, { method: 'POST', body: { sharedScorecardIds: chosen.value } });
    toast.success(t('tdc.releaseDone', { name: props.candidate.name }));
    emit('released', candidate);
    emit('close');
  } catch (e) {
    error.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal :open="open" :title="candidate ? t('tdc.releaseTitle', { name: candidate.name }) : ''" :description="t('tdc.releaseBody')" @close="emit('close')">
    <p v-if="error" class="mb-3 rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ error }}</p>
    <fieldset v-if="scorecards.length">
      <legend class="label">{{ t('scorecards.share') }}</legend>
      <ul class="space-y-2">
        <li v-for="s in scorecards" :key="s.id">
          <label class="flex items-start gap-3 rounded-ctl border border-line p-3 hover:bg-surface-alt">
            <input v-model="chosen" type="checkbox" :value="s.id" class="mt-1 h-4 w-4 accent-[#D3372E]" />
            <span>
              <span class="block text-small font-semibold text-ink">{{ formatDate(s.presentationDate) }} · {{ t('scorecards.average', { score: s.average }) }}</span>
              <span class="block text-tiny text-muted">{{ t('scorecards.submittedBy', { name: s.submittedBy }) }}</span>
              <span v-if="s.tdcFeedback" class="mt-1 block text-tiny text-ink">{{ t('scorecards.tdcFeedback') }}: {{ s.tdcFeedback }}</span>
            </span>
          </label>
        </li>
      </ul>
    </fieldset>
    <p v-else class="text-small text-muted">{{ t('tdc.releaseNoScorecards') }}</p>
    <div class="mt-5 flex justify-end gap-2">
      <button type="button" class="btn-secondary" @click="emit('close')">{{ t('app.cancel') }}</button>
      <button type="button" class="btn-primary" :disabled="busy" @click="release"><span aria-hidden="true">›</span> {{ t('tdc.releaseConfirm') }}</button>
    </div>
  </Modal>
</template>
