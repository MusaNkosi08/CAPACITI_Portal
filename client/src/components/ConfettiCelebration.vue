<script setup>
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/composables/useApi';
import { useConfetti } from '@/composables/useConfetti';
import { useSSE } from '@/composables/useSSE';
import Icon from './Icon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const { burstOnce } = useConfetti();
const cards = ref([]); // { key, name, self }

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function celebrate(person) {
  const key = `${person.id}-${person.date || today()}`;
  if (cards.value.some((c) => c.key === key)) return;
  try { if (sessionStorage.getItem(`capaciti.bdaycard.${key}`)) return; } catch { /* ignore */ }
  cards.value.push({ key, name: person.name, self: person.isSelf });
  // Confetti fires once per session per birthday; reduced motion gets the card only.
  burstOnce(key);
}

function dismiss(card) {
  cards.value = cards.value.filter((c) => c.key !== card.key);
  try { sessionStorage.setItem(`capaciti.bdaycard.${card.key}`, '1'); } catch { /* ignore */ }
}

onMounted(async () => {
  try {
    const { birthdays } = await api('/users/birthdays/today');
    for (const b of birthdays) celebrate(b);
  } catch { /* non-critical */ }
});

// A cohort-mate registered or the midnight job ran while we're online.
useSSE('birthday', (p) => {
  if (!auth.user || p.userId === auth.user.id) return;
  if (auth.user.role === 'candidate' && p.stream !== auth.user.stream) return;
  celebrate({ id: p.userId, name: p.name, date: p.date, isSelf: false });
});
</script>

<template>
  <div v-if="cards.length" class="space-y-3" role="region" :aria-label="t('birthday.cardTitle')">
    <div
      v-for="card in cards"
      :key="card.key"
      class="relative overflow-hidden rounded-card border border-accent/40 bg-accent-bg p-4 pr-12 animate-slide-up"
      role="status"
    >
      <span class="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 select-none text-[64px] font-black leading-none text-accent/15" aria-hidden="true">›››</span>
      <div class="flex items-start gap-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cta text-white"><Icon name="cake" /></span>
        <div>
          <p class="text-tiny font-semibold uppercase tracking-wider text-accent"><span aria-hidden="true">‹ </span>{{ t('birthday.cardTitle') }}<span aria-hidden="true"> ›</span></p>
          <p class="mt-0.5 font-semibold text-ink">{{ card.self ? t('birthday.self', { name: card.name }) : t('birthday.message', { name: card.name }) }}</p>
          <RouterLink v-if="!card.self" to="/feed" class="mt-1 inline-block text-small font-semibold">{{ t('birthday.toFeed') }} ›</RouterLink>
        </div>
      </div>
      <button type="button" class="icon-btn absolute right-2 top-2 !h-8 !w-8" :aria-label="t('app.dismiss')" @click="dismiss(card)"><Icon name="close" :size="16" /></button>
    </div>
  </div>
</template>
