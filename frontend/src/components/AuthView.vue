<script setup lang="ts">
import { ref } from 'vue'
import { login, register } from '../services/api'

const emit = defineEmits<{ authenticated: [] }>()
const isRegistering = ref(false)
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const error = ref('')
const loading = ref(false)

const features = [
  { title: 'Pergunte em português', text: 'Sem SQL: escreva a pergunta e receba a resposta com gráfico.' },
  { title: 'SQL seguro e auditável', text: 'Somente consultas SELECT, exibidas junto com o resultado.' },
  { title: 'Insights e relatórios', text: 'Alertas, análises salvas e exportação em CSV.' },
]

function toggleMode() {
  isRegistering.value = !isRegistering.value
  error.value = ''
}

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
  <section class="mx-auto grid max-w-5xl items-center gap-10 py-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-12">
    <div class="hidden lg:block">
      <p class="section-kicker">AI Data Analyst</p>
      <h2 class="mt-4 font-display text-5xl leading-[1.05] text-brain-ivory">
        Converse com seus dados de <em class="not-italic text-brain-gold">vendas</em>.
      </h2>
      <p class="mt-5 max-w-md text-base leading-7 text-brain-muted">
        O Brainwave transforma perguntas em consultas SQL seguras e devolve tabela, gráfico e insights em segundos.
      </p>
      <ul class="mt-10 space-y-5">
        <li v-for="(feature, index) in features" :key="feature.title" class="flex gap-4">
          <span class="feature-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <div>
            <strong class="block text-sm font-semibold text-brain-ivory">{{ feature.title }}</strong>
            <span class="mt-1 block text-sm text-brain-muted">{{ feature.text }}</span>
          </div>
        </li>
      </ul>
    </div>

    <div class="glass-card w-full p-7 md:p-9">
      <p class="section-kicker">Acesso seguro</p>
      <h2 class="mt-2 font-display text-3xl text-brain-ivory">
        {{ isRegistering ? 'Criar sua conta' : 'Bem-vindo de volta' }}
      </h2>
      <p class="mt-2 text-sm text-brain-muted">
        {{ isRegistering ? 'Comece a analisar seus dados em menos de um minuto.' : 'Entre para continuar suas análises.' }}
      </p>

      <form class="mt-8 space-y-5" novalidate @submit.prevent="submit">
        <label class="block">
          <span class="field-label">E-mail</span>
          <input v-model="email" class="text-input" type="email" autocomplete="email" placeholder="voce@empresa.com" required>
        </label>
        <label class="block">
          <span class="field-label">Senha</span>
          <span class="relative block">
            <input
              v-model="password"
              class="text-input pr-20"
              :type="showPassword ? 'text' : 'password'"
              minlength="8"
              :autocomplete="isRegistering ? 'new-password' : 'current-password'"
              placeholder="Mínimo de 8 caracteres"
              required
            >
            <button
              type="button"
              class="absolute right-3 top-1/2 mt-1 -translate-y-1/2 text-xs text-brain-muted hover:text-brain-ivory"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >{{ showPassword ? 'Ocultar' : 'Mostrar' }}</button>
          </span>
        </label>

        <p v-if="error" class="alert-error" role="alert">{{ error }}</p>

        <button class="btn-primary w-full py-3" :disabled="loading">
          <span v-if="loading" class="spinner" aria-hidden="true"></span>
          {{ loading ? 'Aguarde...' : (isRegistering ? 'Criar conta' : 'Entrar') }}
        </button>
      </form>

      <p class="mt-6 border-t border-brain-line/50 pt-5 text-center text-sm text-brain-muted">
        {{ isRegistering ? 'Já tem uma conta?' : 'Ainda não tem conta?' }}
        <button type="button" class="ml-1 font-medium text-brain-gold hover:underline" @click="toggleMode">
          {{ isRegistering ? 'Entrar' : 'Criar conta' }}
        </button>
      </p>
    </div>
  </section>
</template>

<style scoped>
.feature-index {
  border: 1px solid rgba(202, 163, 92, 0.34);
  border-radius: 999px;
  color: #f2d493;
  display: grid;
  flex: none;
  font-size: 11px;
  height: 34px;
  place-items: center;
  width: 34px;
}

.spinner {
  animation: spin 0.8s linear infinite;
  border: 2px solid rgba(9, 9, 7, 0.3);
  border-radius: 999px;
  border-top-color: #090907;
  height: 14px;
  width: 14px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
