<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ChatDashboard from './components/ChatDashboard.vue'
import AuthView from './components/AuthView.vue'
import { SESSION_EXPIRED_EVENT, hasToken, logout } from './services/api'

const authenticated = ref(hasToken())
const sessionNotice = ref('')
const activeSection = ref('dashboard')

const navLinks = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'chat', label: 'Chat' },
  { id: 'datasets', label: 'Datasets' },
  { id: 'reports', label: 'Relatórios' },
]

function onAuthenticated() {
  sessionNotice.value = ''
  authenticated.value = true
}

function onSessionExpired() {
  authenticated.value = false
  sessionNotice.value = 'Sua sessão expirou. Entre novamente para continuar.'
}

function signOut() {
  logout()
  authenticated.value = false
}

let observer: IntersectionObserver | null = null

function observeSections() {
  observer?.disconnect()
  observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting)
    const first = visible[0]
    if (first) activeSection.value = first.target.id
  }, { rootMargin: '-35% 0px -55% 0px' })
  requestAnimationFrame(() => {
    navLinks.forEach(({ id }) => {
      const el = document.getElementById(id)
      if (el) observer?.observe(el)
    })
  })
}

onMounted(() => {
  window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired)
})

onBeforeUnmount(() => {
  window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired)
  observer?.disconnect()
})
</script>

<template>
  <div class="min-h-screen text-brain-ivory">
    <header class="sticky top-0 z-30 border-b border-brain-line/40 bg-brain-dark/75 backdrop-blur-xl">
      <nav class="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 md:px-10">
        <a href="#dashboard" class="flex items-center gap-3" aria-label="Brainwave BI, início">
          <span class="logo-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64" class="h-5 w-5">
              <path d="M12 44h40M14 37l10-10 9 6 17-17" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span>
            <span class="block font-display text-lg leading-none tracking-[0.14em] text-brain-gold">BRAINWAVE</span>
            <span class="mt-1 block text-[10px] uppercase tracking-[0.32em] text-brain-muted">BI Assistant</span>
          </span>
        </a>

        <div v-if="authenticated" class="hidden items-center gap-1 rounded-full border border-brain-line/60 bg-brain-panel/80 p-1 md:flex">
          <a
            v-for="link in navLinks"
            :key="link.id"
            :href="`#${link.id}`"
            class="nav-pill"
            :class="{ active: activeSection === link.id }"
            :aria-current="activeSection === link.id ? 'true' : undefined"
          >{{ link.label }}</a>
        </div>

        <div v-if="authenticated" class="flex items-center gap-2">
          <a href="#chat" class="btn-primary hidden sm:inline-flex">
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 10h8M8 14h5m-9 6 2.5-3H19a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14Z" /></svg>
            Consultar dados
          </a>
          <button type="button" class="btn-ghost" @click="signOut">Sair</button>
        </div>
      </nav>
    </header>

    <main class="mx-auto max-w-[1440px] px-5 pb-16 pt-8 md:px-10">
      <template v-if="!authenticated">
        <p v-if="sessionNotice" class="alert-error mx-auto mb-6 max-w-5xl" role="status">{{ sessionNotice }}</p>
        <AuthView @authenticated="onAuthenticated" />
      </template>
      <ChatDashboard v-else @ready="observeSections" />
    </main>

    <footer class="border-t border-brain-line/30 py-6 text-center text-xs text-brain-muted">
      Brainwave BI · FastAPI, Vue 3 e PostgreSQL · Somente consultas de leitura
    </footer>
  </div>
</template>

<style scoped>
.logo-mark {
  background: linear-gradient(135deg, #1d1b14, #0d0d0a);
  border: 1px solid rgba(202, 163, 92, 0.4);
  border-radius: 10px;
  box-shadow: 0 0 24px rgba(202, 163, 92, 0.18);
  color: #f2d493;
  display: grid;
  height: 38px;
  place-items: center;
  width: 38px;
}
</style>
