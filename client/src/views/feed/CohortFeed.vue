<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { api, errorText, fileToDataUrl } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { useSSE, useLive } from '@/composables/useSSE';
import { STREAMS, streamLabel, roleLabel, formatDateTime } from '@/i18n';
import Avatar from '@/components/Avatar.vue';
import EmptyState from '@/components/EmptyState.vue';
import Icon from '@/components/Icon.vue';

const { t } = useI18n();
const auth = useAuthStore();
const toast = useToast();

const posts = ref([]);
const loaded = ref(false);
const pending = ref(0);
const canPost = computed(() => auth.role === 'tech_team' || auth.role === 'tdc');

async function load() {
  posts.value = (await api('/feed')).posts;
  pending.value = 0;
  loaded.value = true;
}
onMounted(() => load().catch(() => { loaded.value = true; }));

// Don't shift the page under the reader: new posts wait behind a button
// unless the feed is empty or the reader is at the top.
useSSE('feed:new', () => {
  if (!posts.value.length || window.scrollY < 200) load().catch(() => {});
  else pending.value += 1;
});
useSSE('feed:like', ({ id, likes }) => {
  const p = posts.value.find((x) => x.id === id);
  if (p) p.likes = likes;
});
// Someone changed their name or photo, or the stream reconnected.
useLive(['user:updated'], load);

// Composer
const form = reactive({ content: '', stream: '', image: null });
const error = ref('');
const busy = ref(false);
async function onImage(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  error.value = '';
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { error.value = t('errors.imageType'); return; }
  if (file.size > 2 * 1024 * 1024) { error.value = t('errors.fileTooLargeMb', { mb: 2 }); return; }
  form.image = await fileToDataUrl(file);
}
async function submit() {
  error.value = '';
  if (form.content.trim().length < 2) { error.value = t('validation.postRequired'); return; }
  busy.value = true;
  try {
    await api('/feed', { method: 'POST', body: { content: form.content, stream: form.stream || null, image: form.image } });
    toast.success(t('feed.posted'));
    form.content = '';
    form.image = null;
    await load();
  } catch (e) {
    error.value = e.fields?.content || errorText(e);
  } finally {
    busy.value = false;
  }
}

async function like(p) {
  try {
    const r = await api(`/feed/${p.id}/like`, { method: 'POST' });
    p.likes = r.likes;
    p.likedByMe = r.likedByMe;
  } catch (e) {
    toast.error(errorText(e));
  }
}
const imageInput = ref(null);
function showNew() {
  load().catch(() => {});
  window.scrollTo({ top: 0 });
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-6">
    <header>
      <h1 class="text-display">{{ t('feed.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('feed.subtitle') }}</p>
    </header>

    <form v-if="canPost" class="card card-pad space-y-3" novalidate @submit.prevent="submit">
      <label for="feed-content" class="label">{{ t('feed.composeLabel') }}</label>
      <textarea
        id="feed-content"
        v-model="form.content"
        rows="3"
        maxlength="2000"
        class="input"
        :placeholder="t('feed.placeholder')"
        :aria-invalid="!!error"
        :aria-describedby="error ? 'feed-err' : undefined"
      />
      <div v-if="form.image" class="relative inline-block">
        <img :src="form.image" :alt="t('feed.imagePreview')" class="max-h-40 rounded-ctl border border-line" />
        <button type="button" class="icon-btn absolute right-1 top-1 !h-8 !w-8 bg-surface" :aria-label="t('feed.removeImage')" @click="form.image = null"><Icon name="close" :size="16" /></button>
      </div>
      <p v-if="error" id="feed-err" class="field-error" role="alert">{{ error }}</p>
      <div class="flex flex-wrap items-center gap-2">
        <input ref="imageInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="sr-only" tabindex="-1" aria-hidden="true" @change="onImage" />
        <button type="button" class="btn-ghost btn-sm" @click="imageInput.click()"><Icon name="image" :size="16" /> {{ t('feed.addImage') }}</button>
        <label for="feed-stream" class="sr-only">{{ t('feed.audience') }}</label>
        <select id="feed-stream" v-model="form.stream" class="rounded-ctl border border-line bg-surface px-2 py-1.5 text-small text-ink">
          <option value="">{{ t('streams.all') }}</option>
          <option v-for="s in STREAMS" :key="s" :value="s">{{ streamLabel(s) }}</option>
        </select>
        <button type="submit" class="btn-primary btn-sm ml-auto" :disabled="busy">{{ busy ? t('feed.posting') : t('feed.post') }} <span aria-hidden="true">›</span></button>
      </div>
    </form>
    <p v-else class="text-small text-muted"><span class="text-accent" aria-hidden="true">› </span>{{ t('feed.whoCanPost') }}</p>

    <button v-if="pending" type="button" class="btn-secondary w-full" @click="showNew">{{ t('feed.newPosts') }} ({{ pending }})</button>

    <ul v-if="posts.length" class="space-y-4">
      <li v-for="p in posts" :key="p.id">
        <article class="card card-pad">
          <header class="flex items-center gap-3">
            <Avatar :name="p.author.name" :src="p.author.avatar" :size="40" />
            <div class="min-w-0 flex-1">
              <p class="font-semibold text-ink">{{ p.author.name }}</p>
              <p class="text-tiny text-muted">{{ roleLabel(p.author.role) }} · {{ formatDateTime(p.createdAt) }}</p>
            </div>
            <span class="pill bg-surface-alt text-ink">{{ streamLabel(p.stream) }}</span>
          </header>
          <p class="mt-3 whitespace-pre-wrap text-ink">{{ p.content }}</p>
          <img v-if="p.image" :src="p.image" :alt="t('feed.postImageAlt', { name: p.author.name })" class="mt-3 max-h-96 w-full rounded-ctl border border-line object-cover" loading="lazy" />
          <footer class="mt-3 flex items-center">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-small font-semibold"
              :class="p.likedByMe ? 'bg-accent-bg text-accent' : 'text-muted hover:bg-surface-alt'"
              :aria-pressed="p.likedByMe ? 'true' : 'false'"
              :aria-label="p.likedByMe ? t('feed.unlike') : t('feed.like')"
              @click="like(p)"
            >
              <Icon name="heart" :size="16" /> <span aria-hidden="true">{{ p.likes }}</span>
            </button>
            <span class="sr-only" aria-live="polite">{{ t('feed.likes', { n: p.likes }) }}</span>
          </footer>
        </article>
      </li>
    </ul>
    <div v-else-if="loaded" class="card"><EmptyState icon="feed" :title="t('feed.emptyTitle')" :body="t('feed.emptyBody')" /></div>
  </div>
</template>
