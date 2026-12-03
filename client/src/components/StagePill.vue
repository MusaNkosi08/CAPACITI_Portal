<script setup>
import { computed } from 'vue';
import { stageLabel } from '@/i18n';

const props = defineProps({ stage: { type: String, required: true } });

const tone = computed(() => ({
  Enrolled: 'bg-surface-alt text-ink border border-line',
  'In Training': 'bg-warn/15 text-warn',
  'Work Ready': 'bg-accent-bg text-accent',
  Placed: 'bg-good/15 text-good',
  Completed: 'bg-ink text-surface',
}[props.stage] || 'bg-surface-alt text-ink'));
</script>

<template>
  <span class="pill" :class="tone"><span aria-hidden="true">›</span>{{ stageLabel(stage) }}</span>
</template>
