<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useConfig } from '@/composables/useConfig';
import { errorText } from '@/composables/useApi';
import AuthShell from '@/components/AuthShell.vue';
import EmailRoleHint from '@/components/EmailRoleHint.vue';

const { t } = useI18n();
const auth = useAuthStore();
const config = useConfig();
const router = useRouter();
const route = useRoute();

const form = reactive({ email: '', password: '' });
const busy = ref(false);
const formError = ref('');

async function submit() {
  formError.value = '';
  if (!form.email || !form.password) {
    formError.value = t('errors.loginMissing');
    return;
  }
  busy.value = true;
  try {
    // The role is whatever the server stored from the verified address;
    // the dashboard route then opens that role's dashboard.
    await auth.login(form.email, form.password);
    const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') && !route.query.next.startsWith('//') ? route.query.next : '/dashboard';
    router.push(next);
  } catch (e) {
    formError.value = errorText(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthShell :title="t('auth.loginTitle')" :subtitle="t('auth.loginSubtitle')">
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div v-if="formError" id="login-error" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">
        {{ formError }}
      </div>
      <div>
        <label for="login-email" class="label">{{ t('auth.email') }}</label>
        <input
          id="login-email"
          v-model.trim="form.email"
          type="email"
          autocomplete="email"
          autocapitalize="none"
          spellcheck="false"
          class="input"
          required
          :aria-invalid="formError ? 'true' : 'false'"
          :aria-describedby="['login-email-role', formError ? 'login-error' : ''].filter(Boolean).join(' ')"
        />
        <EmailRoleHint id="login-email-role" :email="form.email" :show-examples="false" />
      </div>
      <div>
        <label for="login-password" class="label">{{ t('auth.password') }}</label>
        <input id="login-password" v-model="form.password" type="password" autocomplete="current-password" class="input" required :aria-invalid="formError ? 'true' : 'false'" :aria-describedby="formError ? 'login-error' : undefined" />
      </div>
      <button type="submit" class="btn-primary w-full" :disabled="busy">{{ busy ? t('auth.signingIn') : t('auth.signIn') }} <span aria-hidden="true">›</span></button>
    </form>
    <p class="mt-6 text-small text-muted">
      {{ t('auth.noAccount') }} <RouterLink to="/register" class="font-semibold">{{ t('auth.registerLink') }}</RouterLink>
    </p>
    <p v-if="config.demoMode" class="mt-6 rounded-ctl bg-surface-alt px-3 py-2 text-small text-muted">
      <span class="text-accent" aria-hidden="true">› </span>{{ t('auth.seedHint', { email: `tdc.lead@tdc.${config.capacitiDomain}`, password: 'Password123!' }) }}
    </p>
  </AuthShell>
</template>
