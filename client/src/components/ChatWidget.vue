<script setup>
import { nextTick, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { onKeyStroke } from '@vueuse/core';
import { useChatStore } from '@/stores/chat';
import Icon from './Icon.vue';
import { renderMarkdown } from '@/utils/markdown';
import { useConfig } from '@/composables/useConfig';

const { t } = useI18n();
const chat = useChatStore();
const open = ref(false);
const draft = ref('');
const log = ref(null);
const input = ref(null);
const launcher = ref(null);
const panelId = useId();
const inputId = useId();

async function scrollDown() {
  await nextTick();
  if (log.value) log.value.scrollTop = log.value.scrollHeight;
}
watch(() => chat.messages.map((m) => m.content.length + m.status).join(), scrollDown);

async function toggle() {
  open.value = !open.value;
  if (open.value) {
    await nextTick();
    input.value && input.value.focus();
    scrollDown();
  }
}

function close() {
  open.value = false;
  nextTick(() => launcher.value && launcher.value.focus());
}

onKeyStroke('Escape', () => { if (open.value) close(); });

async function submit(text, intent) {
  const value = (text ?? draft.value).trim();
  if (!value || chat.streaming) return;
  draft.value = '';
  await chat.send(value, intent);
}

const SUGGESTIONS = ['stages', 'scorecard', 'portfolio', 'interview', 'tech'];
const config = useConfig();
</script>

<template>
  <div class="fixed bottom-20 right-4 z-50 md:bottom-6 md:right-6">
    <div
      v-show="open"
      :id="panelId"
      role="dialog"
      :aria-label="t('chat.title')"
      class="mb-3 flex h-[min(70vh,540px)] w-[min(92vw,380px)] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-lift"
    >
      <header class="flex items-start gap-3 bg-capaciti-navy px-4 py-3 text-white">
        <span class="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-capaciti-coral-strong font-bold" aria-hidden="true">›</span>
        <div class="flex-1">
          <h2 class="text-[15px] font-semibold">{{ t('chat.title') }}</h2>
          <p class="text-tiny text-capaciti-muted-dark">{{ t('chat.subtitle') }}</p>
          <p class="mt-1 inline-flex items-center gap-1 rounded-pill bg-white/10 px-2 py-0.5 text-[11px] font-semibold">
            <span class="h-1.5 w-1.5 rounded-full" :class="config.aiConfigured ? 'bg-capaciti-success' : 'bg-capaciti-warning'" aria-hidden="true" />
            {{ config.aiConfigured ? t('chat.modeAi') : t('chat.modeOffline') }}
          </p>
        </div>
        <button v-if="chat.messages.length" type="button" class="rounded-ctl px-2 py-1 text-tiny font-semibold text-white hover:bg-white/10" @click="chat.clear()">{{ t('chat.clear') }}</button>
        <button type="button" class="flex h-8 w-8 items-center justify-center rounded-ctl hover:bg-white/10" :aria-label="t('chat.close')" @click="close"><Icon name="close" :size="18" /></button>
      </header>

      <div ref="log" class="flex-1 space-y-3 overflow-y-auto px-4 py-4" role="log" aria-live="polite" :aria-busy="chat.streaming ? 'true' : 'false'">
        <div class="flex gap-2">
          <div class="max-w-[85%] rounded-card rounded-tl-sm bg-surface-alt px-3 py-2 text-small text-ink">{{ t('chat.greeting') }}</div>
        </div>
        <div v-if="!chat.messages.length" class="flex flex-wrap gap-2 pt-1">
          <button v-for="s in SUGGESTIONS" :key="s" type="button" class="rounded-pill border border-line px-3 py-1 text-tiny font-semibold text-accent hover:bg-accent-bg" @click="submit(t(`chat.suggestions.${s}`), s)">
            {{ t(`chat.suggestions.${s}`) }}
          </button>
        </div>
        <div v-for="m in chat.messages" :key="m.id" class="flex" :class="m.role === 'user' ? 'justify-end' : ''">
          <div
            class="chat-bubble max-w-[88%] rounded-card px-3 py-2 text-small"
            :class="m.role === 'user' ? 'rounded-tr-sm bg-cta text-white' : 'rounded-tl-sm bg-surface-alt text-ink'"
          >
            <span class="sr-only">{{ m.role === 'user' ? t('chat.you') : t('chat.assistant') }}: </span>
            <template v-if="m.status === 'streaming' && !m.content">
              <span class="inline-flex items-center gap-1 text-muted"><span class="animate-pulse" aria-hidden="true">› › ›</span> {{ t('chat.thinking') }}</span>
            </template>
            <span v-else-if="m.role === 'user'" class="whitespace-pre-wrap">{{ m.content }}</span>
            <!-- renderMarkdown escapes all HTML first, so this is safe -->
            <div v-else class="space-y-2" v-html="renderMarkdown(m.content)" />
            <p v-if="m.role === 'assistant' && m.status === 'done' && m.mode === 'offline' && config.aiConfigured" class="mt-1 text-tiny text-muted">{{ t('chat.fellBack') }}</p>
            <div v-if="m.status === 'error'" class="mt-1 flex flex-wrap items-center gap-2 text-bad" role="alert">
              <span>{{ t(m.errorKey || 'chat.errorGeneric') }}</span>
              <button type="button" class="btn-secondary btn-sm" @click="chat.retry()">
                <Icon name="refresh" :size="14" /> {{ t('chat.retry') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <form class="border-t border-line p-3" @submit.prevent="submit()">
        <label :for="inputId" class="sr-only">{{ t('chat.inputLabel') }}</label>
        <div class="flex items-end gap-2">
          <textarea
            :id="inputId"
            ref="input"
            v-model="draft"
            rows="1"
            class="input max-h-28 resize-none"
            :placeholder="t('chat.placeholder')"
            @keydown.enter.exact.prevent="submit()"
          />
          <button type="submit" class="btn-primary !px-3" :disabled="!draft.trim() || chat.streaming" :aria-label="t('chat.send')">
            <Icon name="send" :size="18" />
          </button>
        </div>
        <div class="mt-2 flex items-center justify-between gap-2">
          <p class="text-tiny text-muted">{{ t('chat.disclaimer') }}</p>
          <button v-if="chat.streaming" type="button" class="shrink-0 text-tiny font-semibold text-accent hover:underline" @click="chat.stop()">{{ t('chat.stop') }}</button>
        </div>
      </form>
    </div>

    <div class="flex justify-end">
      <button
        ref="launcher"
        type="button"
        class="relative flex h-14 w-14 items-center justify-center rounded-full bg-cta text-white shadow-lift hover:brightness-110"
        :aria-label="open ? t('chat.close') : t('chat.open')"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="panelId"
        @click="toggle"
      >
        <!-- chevron speech bubble -->
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <path d="M4 5h20v14H12l-5 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
          <path d="M11 9.5 14.5 12 11 14.5M15.5 9.5 19 12l-3.5 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
  </div>
</template>
