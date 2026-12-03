<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfig } from '@/composables/useConfig';
import { roleFromEmail, emailExamples } from '@/utils/emailRole';
import { roleLabel } from '@/i18n';

// Shows, as you type, which role the address will sign you in as.
// The server makes the real decision; this is instant feedback only.
const props = defineProps({
  email: { type: String, default: '' },
  id: { type: String, required: true },
  showExamples: { type: Boolean, default: true },
});
const { t } = useI18n();
const config = useConfig();

const typedDomain = computed(() => props.email.includes('@') && props.email.split('@')[1].includes('.'));
const result = computed(() => (typedDomain.value ? roleFromEmail(props.email, config.capacitiDomain) : null));
const examples = computed(() => emailExamples(config.capacitiDomain));
</script>

<template>
  <div :id="id" class="mt-2 text-small" aria-live="polite">
    <p v-if="result && result.role" class="inline-flex items-center gap-1.5 rounded-pill bg-accent-bg px-3 py-1 font-semibold text-accent">
      <span aria-hidden="true">›</span> {{ t('auth.roleDetected', { role: roleLabel(result.role) }) }}
    </p>
    <p v-else-if="result && result.error" class="text-bad">{{ t(result.error) }}</p>
    <details v-if="showExamples" class="mt-2 text-muted" :open="!result || !!result.error">
      <summary class="cursor-pointer font-medium">{{ t('auth.emailFormatTitle') }}</summary>
      <ul class="chev-list mt-1.5 space-y-1">
        <li>{{ t('roles.candidate') }}: <code class="text-ink">{{ examples.candidate }}</code></li>
        <li>{{ t('roles.tech_team') }}: <code class="text-ink">{{ examples.techteam }}</code></li>
        <li>{{ t('roles.tdc') }}: <code class="text-ink">{{ examples.tdc }}</code></li>
        <li>{{ t('roles.recruiter') }}: <code class="text-ink">{{ examples.recruiter }}</code> <span class="block text-tiny">{{ t('auth.recruiterFormatNote') }}</span></li>
      </ul>
    </details>
  </div>
</template>
