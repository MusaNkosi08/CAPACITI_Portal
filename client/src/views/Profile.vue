<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useThemeStore } from '@/stores/theme';
import { errorText, fileToDataUrl } from '@/composables/useApi';
import { useToast } from '@/composables/useToast';
import { roleLabel, streamLabel } from '@/i18n';
import Avatar from '@/components/Avatar.vue';
import Icon from '@/components/Icon.vue';
import LanguageSwitcher from '@/components/LanguageSwitcher.vue';

const { t } = useI18n();
const auth = useAuthStore();
const theme = useThemeStore();
const toast = useToast();
const router = useRouter();

const form = reactive({ name: auth.user.name, birthday: auth.user.birthday || '' });
const prefs = reactive({ ...auth.user.notificationPrefs });
const errors = reactive({});
const busy = ref(false);
const avatarError = ref('');
const avatarInput = ref(null);
const PREFS = ['birthdays', 'feed', 'stage', 'interviews', 'scorecards'];

async function saveDetails() {
  for (const k of Object.keys(errors)) delete errors[k];
  if (form.name.trim().length < 2) errors.name = t('validation.nameRequired');
  if (Object.keys(errors).length) return;
  busy.value = true;
  try {
    await auth.update({ name: form.name, birthday: form.birthday || null, notificationPrefs: { ...prefs } });
    toast.success(t('profile.saved'));
  } catch (e) {
    Object.assign(errors, e.fields || {});
    if (!Object.keys(e.fields || {}).length) toast.error(errorText(e));
  } finally {
    busy.value = false;
  }
}

async function onAvatar(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  avatarError.value = '';
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { avatarError.value = t('errors.imageType'); return; }
  if (file.size > 2 * 1024 * 1024) { avatarError.value = t('errors.fileTooLargeMb', { mb: 2 }); return; }
  try {
    await auth.update({ avatar: await fileToDataUrl(file) });
    toast.success(t('profile.saved'));
  } catch (err) {
    avatarError.value = errorText(err);
  }
}
async function removeAvatar() {
  try {
    await auth.update({ avatar: null });
    toast.success(t('profile.saved'));
  } catch (err) {
    avatarError.value = errorText(err);
  }
}

async function setTheme(v) {
  theme.set(v);
  await auth.update({ theme: v }).catch(() => {});
}

async function restartTour() {
  await auth.update({ tourCompleted: false });
  toast.info(t('profile.tourRestarted'));
  router.push('/dashboard');
}

async function logout() {
  await auth.logout();
  toast.info(t('auth.loggedOut'));
  router.push('/login');
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <header>
      <h1 class="text-display">{{ t('profile.title') }}</h1>
      <p class="mt-1 text-muted">{{ t('profile.subtitle') }}</p>
    </header>

    <section class="card card-pad" aria-labelledby="av-h">
      <h2 id="av-h" class="section-title">{{ t('profile.avatar') }}</h2>
      <div class="mt-4 flex flex-wrap items-center gap-4">
        <Avatar :name="auth.user.name" :src="auth.user.avatar" :size="80" :decorative="false" />
        <div>
          <div class="flex flex-wrap gap-2">
            <input ref="avatarInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="sr-only" tabindex="-1" aria-hidden="true" @change="onAvatar" />
            <button type="button" class="btn-primary btn-sm" aria-describedby="av-hint" @click="avatarInput.click()"><Icon name="upload" :size="16" /> {{ t('profile.uploadAvatar') }}</button>
            <button v-if="auth.user.avatar" type="button" class="btn-secondary btn-sm" @click="removeAvatar">{{ t('profile.removeAvatar') }}</button>
          </div>
          <p id="av-hint" class="hint">{{ t('profile.avatarHint') }}</p>
          <p v-if="avatarError" class="field-error" role="alert">{{ avatarError }}</p>
        </div>
      </div>
    </section>

    <form class="card card-pad space-y-4" novalidate @submit.prevent="saveDetails">
      <h2 class="section-title">{{ t('profile.details') }}</h2>
      <dl class="flex flex-wrap gap-6 text-small">
        <div><dt class="text-muted">{{ t('profile.roleLabel') }}</dt><dd class="font-semibold text-ink">{{ roleLabel(auth.user.role) }}</dd></div>
        <div v-if="auth.user.stream"><dt class="text-muted">{{ t('profile.streamLabel') }}</dt><dd class="font-semibold text-ink">{{ streamLabel(auth.user.stream) }}</dd></div>
      </dl>
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label for="pf-name" class="label">{{ t('auth.name') }}</label>
          <input id="pf-name" v-model="form.name" class="input" autocomplete="name" :aria-invalid="!!errors.name" :aria-describedby="errors.name ? 'pf-name-err' : undefined" />
          <p v-if="errors.name" id="pf-name-err" class="field-error" aria-live="polite">{{ errors.name }}</p>
        </div>
        <div>
          <label for="pf-email" class="label">{{ t('auth.email') }}</label>
          <input id="pf-email" :value="auth.user.email" type="email" class="input bg-surface-alt text-muted" readonly aria-describedby="pf-email-hint" />
          <p id="pf-email-hint" class="hint">{{ t('auth.emailLocked') }}</p>
        </div>
        <div>
          <label for="pf-bday" class="label">{{ t('auth.birthday') }}</label>
          <input id="pf-bday" v-model="form.birthday" type="date" class="input" aria-describedby="pf-bday-hint" />
          <p id="pf-bday-hint" class="hint">{{ t('auth.birthdayHint') }}</p>
        </div>
      </div>

      <fieldset class="pt-2">
        <legend class="section-title">{{ t('profile.prefsTitle') }}</legend>
        <p class="mt-1 text-small text-muted">{{ t('profile.prefsHint') }}</p>
        <div class="mt-3 grid gap-2 sm:grid-cols-2">
          <label v-for="p in PREFS" :key="p" class="flex items-center gap-2 rounded-ctl border border-line px-3 py-2 text-small text-ink hover:bg-surface-alt">
            <input v-model="prefs[p]" type="checkbox" class="h-4 w-4 accent-[#D3372E]" /> {{ t(`profile.prefs.${p}`) }}
          </label>
        </div>
      </fieldset>

      <button type="submit" class="btn-primary" :disabled="busy">{{ busy ? t('app.saving') : t('app.save') }}</button>
    </form>

    <section class="card card-pad space-y-4" aria-labelledby="ap-h">
      <h2 id="ap-h" class="section-title">{{ t('profile.appearance') }}</h2>
      <fieldset>
        <legend class="label">{{ t('profile.theme') }}</legend>
        <div class="flex gap-2">
          <label v-for="v in ['light', 'dark']" :key="v" class="flex cursor-pointer items-center gap-2 rounded-ctl border px-4 py-2 text-small font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-capaciti-coral" :class="theme.theme === v ? 'border-accent bg-accent-bg text-accent' : 'border-line text-ink'">
            <input type="radio" name="theme" :value="v" :checked="theme.theme === v" class="sr-only" @change="setTheme(v)" />
            <Icon :name="v === 'dark' ? 'moon' : 'sun'" :size="16" /> {{ t(`profile.${v}`) }}
          </label>
        </div>
      </fieldset>
      <LanguageSwitcher show-label />
      <div class="flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="button" class="btn-secondary btn-sm" @click="restartTour"><Icon name="play" :size="16" /> {{ t('profile.restartTour') }}</button>
        <button type="button" class="btn-ghost btn-sm" @click="logout"><Icon name="logout" :size="16" /> {{ t('nav.logout') }}</button>
      </div>
    </section>
  </div>
</template>
