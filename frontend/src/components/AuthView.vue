<script setup lang="ts">
import { ref } from 'vue'
import { login, register } from '../services/api'

const emit = defineEmits<{ authenticated: [] }>()
const isRegistering = ref(false)
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  if (!email.value || password.value.length < 8) {
    error.value = 'Use um e-mail válido e uma senha com pelo menos 8 caracteres.'
    return
  }
  loading.value = true
  try {
    if (isRegistering.value) await register(email.value, password.value)
    else await login(email.value, password.value)
    emit('authenticated')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Não foi possível autenticar.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="mx-auto max-w-md glass-card">
    <p class="section-kicker">Acesso seguro</p>
    <h2 class="section-title">{{ isRegistering ? 'Criar sua conta' : 'Entrar no Brainwave' }}</h2>
    <p class="mt-3 text-sm text-brain-muted">Use suas próprias credenciais para acessar suas análises.</p>
    <form class="mt-6 space-y-4" @submit.prevent="submit">
      <label class="block text-sm text-brain-muted">E-mail<input v-model="email" class="query-input mt-2 w-full" type="email" autocomplete="email" required></label>
      <label class="block text-sm text-brain-muted">Senha<input v-model="password" class="query-input mt-2 w-full" type="password" minlength="8" autocomplete="current-password" required></label>
      <p v-if="error" class="rounded-lg border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">{{ error }}</p>
      <button class="btn-primary w-full" :disabled="loading">{{ loading ? 'Aguarde...' : (isRegistering ? 'Criar conta' : 'Entrar') }}</button>
    </form>
    <button class="mt-5 text-sm text-brain-gold underline" @click="isRegistering = !isRegistering">
      {{ isRegistering ? 'Já tenho uma conta' : 'Criar uma conta nova' }}
    </button>
  </section>
</template>
