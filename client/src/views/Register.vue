<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '@/stores/auth';
import { useThemeStore } from '@/stores/theme';
import { useConfig } from '@/composables/useConfig';
import { errorText } from '@/composables/useApi';
import { roleFromEmail, nameFromEmail } from '@/utils/emailRole';
import { STREAMS, streamLabel } from '@/i18n';
import AuthShell from '@/components/AuthShell.vue';
import EmailRoleHint from '@/components/EmailRoleHint.vue';
import Icon from '@/components/Icon.vue';

const { t, locale } = useI18n();
const auth = useAuthStore();
const theme = useThemeStore();
const config = useConfig();
const router = useRouter();

// No role field: the email address decides the role.
const form = reactive({ name: '', email: '', password: '', stream: '', birthday: '' });
const errors = reactive({});
const formError = ref('');
const busy = ref(false);
const pendingApproval = ref(false); // only when RECRUITER_APPROVAL is on

const detected = computed(() => roleFromEmail(form.email, config.capacitiDomain));
const role = computed(() => detected.value.role || null);
// Only candidates choose a stream.
const needsStream = computed(() => role.value === 'candidate');

// name.surname@... fills in the name until the person types their own.
let nameTouched = false;
const markNameTouched = () => { nameTouched = true; };
watch(() => form.email, (e) => {
  if (!nameTouched) form.name = nameFromEmail(e);
});

function validate() {
  for (const k of Object.keys(errors)) delete errors[k];
  if (form.name.trim().length < 2) errors.name = t('validation.nameRequired');
  if (detected.value.error) errors.email = t(detected.value.error);
  if (form.password.length < 10 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) errors.password = t('validation.passwordWeak');
  if (needsStream.value && !form.stream) errors.stream = t('validation.streamRequired');
  return Object.keys(errors).length === 0;
}

function focusFirstError() {
  const first = ['email', 'name', 'password', 'stream', 'birthday'].find((k) => errors[k]);
  if (first) document.getElementById(`reg-${first}`)?.focus();
}

async function submit() {
  formError.value = '';
  if (!validate()) {
    formError.value = t('errors.validation');
    focusFirstError();
    return;
  }
  busy.value = true;
  try {
    const data = await auth.register({
      name: form.name,
      email: form.email,
      password: form.password,
      stream: needsStream.value ? form.stream : null,
      birthday: form.birthday || null,
      language: locale.value,
      theme: theme.theme,
    });
    // Signed in already: the dashboard route opens this role's dashboard.
    if (data.user) router.push('/dashboard');
    else pendingApproval.value = true;
  } catch (e) {
    const fields = e.fields || {};
    Object.assign(errors, fields);
    formError.value = errorText(e);
    focusFirstError();
  } finally {
    busy.value = false;
  }
}

const describe = (field, ...extra) => [errors[field] ? `reg-${field}-err` : null, ...extra].filter(Boolean).join(' ') || undefined;
</script>

<template>
  <AuthShell :title="t('auth.registerTitle')" :subtitle="pendingApproval ? '' : t('auth.registerSubtitle')">
    <section v-if="pendingApproval" class="rounded-card border border-line bg-surface-alt p-5" role="status">
      <span class="flex h-12 w-12 items-center justify-center rounded-full bg-accent-bg text-accent" aria-hidden="true"><Icon name="clock" :size="22" /></span>
      <h2 class="mt-3 text-title text-ink">{{ t('auth.pendingTitle') }}</h2>
      <p class="mt-1 text-small text-muted">{{ t('auth.pendingBody') }}</p>
      <RouterLink to="/login" class="mt-4 inline-block text-small font-semibold">{{ t('auth.loginLink') }} ›</RouterLink>
    </section>

    <template v-else>
      <form class="space-y-4" novalidate @submit.prevent="submit">
        <div v-if="formError" class="rounded-ctl border border-bad bg-bad/10 px-3 py-2 text-small text-bad" role="alert">{{ formError }}</div>

        <div>
          <label for="reg-email" class="label">{{ t('auth.email') }}</label>
          <input
            id="reg-email"
            v-model.trim="form.email"
            type="email"
            autocomplete="email"
            autocapitalize="none"
            spellcheck="false"
            class="input"
            :aria-invalid="!!errors.email"
            :aria-describedby="describe('email', 'reg-email-role')"
          />
          <p v-if="errors.email" id="reg-email-err" class="field-error">{{ errors.email }}</p>
          <EmailRoleHint id="reg-email-role" :email="form.email" />
        </div>

        <div>
          <label for="reg-name" class="label">{{ t('auth.name') }}</label>
          <input id="reg-name" v-model="form.name" autocomplete="name" class="input" :aria-invalid="!!errors.name" :aria-describedby="describe('name')" @input="markNameTouched" />
          <p v-if="errors.name" id="reg-name-err" class="field-error">{{ errors.name }}</p>
        </div>

        <div>
          <label for="reg-password" class="label">{{ t('auth.password') }}</label>
          <input id="reg-password" v-model="form.password" type="password" autocomplete="new-password" class="input" :aria-invalid="!!errors.password" :aria-describedby="describe('password', 'reg-password-hint')" />
          <p id="reg-password-hint" class="hint">{{ t('auth.passwordHint') }}</p>
          <p v-if="errors.password" id="reg-password-err" class="field-error">{{ errors.password }}</p>
        </div>

        <div v-if="needsStream">
          <label for="reg-stream" class="label">{{ t('auth.stream') }}</label>
          <select id="reg-stream" v-model="form.stream" class="input" :aria-invalid="!!errors.stream" :aria-describedby="describe('stream')">
            <option value="" disabled>{{ t('auth.selectStream') }}</option>
            <option v-for="s in STREAMS" :key="s" :value="s">{{ streamLabel(s) }}</option>
          </select>
          <p v-if="errors.stream" id="reg-stream-err" class="field-error">{{ errors.stream }}</p>
        </div>

        <div>
          <label for="reg-birthday" class="label">{{ t('auth.birthday') }} <span class="font-normal text-muted">({{ t('app.optional') }})</span></label>
          <input id="reg-birthday" v-model="form.birthday" type="date" class="input" :aria-invalid="!!errors.birthday" :aria-describedby="describe('birthday', 'reg-birthday-hint')" />
          <p id="reg-birthday-hint" class="hint">{{ t('auth.birthdayHint') }}</p>
          <p v-if="errors.birthday" id="reg-birthday-err" class="field-error">{{ errors.birthday }}</p>
        </div>

        <button type="submit" class="btn-primary w-full" :disabled="busy">{{ busy ? t('auth.creating') : t('auth.createAccount') }} <span aria-hidden="true">›</span></button>
      </form>
      <p class="mt-6 text-small text-muted">
        {{ t('auth.haveAccount') }} <RouterLink to="/login" class="font-semibold">{{ t('auth.loginLink') }}</RouterLink>
      </p>
    </template>
  </AuthShell>
</template>
