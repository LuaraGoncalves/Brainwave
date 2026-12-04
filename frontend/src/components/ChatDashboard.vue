<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import AnalyticsChart from './AnalyticsChart.vue'
import {
  askQuestion,
  createReport,
  downloadFile,
  exportReportUrl,
  exportUrl,
  getOverview,
  getSalesSample,
  listAlerts,
  listChatHistory,
  listChatMessages,
  listDatasets,
  listReports,
  listSavedAnalyses,
  saveAnalysis,
  updateAlertStatus,
  uploadSalesCsv,
  type AlertInfo,
  type AnalysisResponse,
  type DatasetInfo,
  type OverviewResponse,
  type ReportInfo,
  type SavedAnalysisInfo,
  type SeriesPoint,
} from '../services/api'
import { formatCell, formatCurrency, formatNumber } from '../utils/format'

type ChatMessage = {
  id: number
  role: 'ai' | 'user'
  text: string
  analysis?: AnalysisResponse
}

type Toast = { id: number; text: string; tone: 'success' | 'error' }

const emit = defineEmits<{ ready: [] }>()

const SUGGESTIONS = [
  'Qual produto vendeu mais?',
  'Mostre o faturamento por regiao',
  'Como foi o faturamento mensal?',
  'Qual categoria teve maior receita?',
  'Mostre o ticket medio por categoria',
]

const QUICK_PRESETS = [
  { label: 'Produtos', question: 'Qual produto vendeu mais?' },
  { label: 'Regiões', question: 'Mostre o faturamento por regiao' },
  { label: 'Mensal', question: 'Como foi o faturamento mensal?' },
  { label: 'Categorias', question: 'Qual categoria teve maior receita?' },
]

const WELCOME: ChatMessage = {
  id: 0,
  role: 'ai',
  text: 'Olá! Pergunte qualquer coisa sobre o dataset de vendas. Eu devolvo SQL seguro, tabela, gráfico e insights.',
}

const question = ref('')
const isTyping = ref(false)
const isLoading = ref(true)
const chatId = ref<number | null>(null)
const datasets = ref<DatasetInfo[]>([])
const sampleRows = ref<Record<string, string | number>[]>([])
const overview = ref<OverviewResponse | null>(null)
const alerts = ref<AlertInfo[]>([])
const reports = ref<ReportInfo[]>([])
const savedAnalyses = ref<SavedAnalysisInfo[]>([])
const isUploading = ref(false)
const isDragging = ref(false)
const isGeneratingReport = ref(false)
const isSaving = ref(false)
const loadError = ref('')
const activeTab = ref<'chart' | 'table' | 'sql'>('chart')
const breakdown = ref<'region' | 'category'>('region')
const selectedMessageId = ref<number | null>(null)
const chatScroller = ref<HTMLElement | null>(null)
const toasts = ref<Toast[]>([])
const chatHistory = ref<ChatMessage[]>([WELCOME])

const analysisMessages = computed(() => chatHistory.value.filter((msg) => msg.analysis))

const activeAnalysis = computed(() => {
  const selected = analysisMessages.value.find((msg) => msg.id === selectedMessageId.value)
  return (selected ?? analysisMessages.value[analysisMessages.value.length - 1])?.analysis
})

const activeChart = computed(() => {
  if (activeAnalysis.value?.chart) return activeAnalysis.value.chart
  const monthly = overview.value?.monthly_revenue ?? []
  if (!monthly.length) return null
  return {
    type: 'line',
    title: 'Receita mensal',
    labels: monthly.map((point) => point.label),
    values: monthly.map((point) => point.value),
  }
})

const defaultInsights = computed(() => {
  const [revenue, orders, ticket, region] = overview.value?.metrics ?? []
  if (!revenue || !orders || !ticket || !region) {
    return ['Faça uma pergunta para gerar insights.', 'O SQL é exibido junto com a tabela e o gráfico.', 'Somente consultas SELECT são permitidas.']
  }
  return [
    `Receita acumulada de ${revenue.value} em ${orders.value} pedidos.`,
    `Ticket médio de ${ticket.value} por pedido.`,
    `${region.value} é a região líder. ${region.helper}.`,
  ]
})

const insights = computed(() => activeAnalysis.value?.insights?.length ? activeAnalysis.value.insights : defaultInsights.value)

const metricCards = computed(() => {
  const metrics = overview.value?.metrics ?? []
  const icons = ['revenue', 'orders', 'ticket', 'region']
  return metrics.map((metric, index) => ({ ...metric, icon: icons[index] ?? 'revenue' }))
})

const sparkline = computed(() => {
  const values = overview.value?.monthly_revenue.map((point) => point.value) ?? []
  if (values.length < 2) return ''
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  return values.map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / range) * 24}`).join(' ')
})

const monthlyTrend = computed(() => {
  const values = overview.value?.monthly_revenue ?? []
  if (values.length < 2) return null
  const last = values[values.length - 1]?.value ?? 0
  const previous = values[values.length - 2]?.value
  if (!previous) return null
  return ((last - previous) / previous) * 100
})

const breakdownSeries = computed<SeriesPoint[]>(() => {
  if (!overview.value) return []
  return breakdown.value === 'region' ? overview.value.revenue_by_region : overview.value.revenue_by_category
})

const breakdownTotal = computed(() => breakdownSeries.value.reduce((sum, point) => sum + point.value, 0))

const openAlerts = computed(() => alerts.value.filter((alert) => alert.status !== 'resolved').length)

const showSuggestions = computed(() => chatHistory.value.length <= 1 && !isTyping.value)

function notify(text: string, tone: Toast['tone'] = 'success') {
  const id = Date.now() + Math.random()
  toasts.value.push({ id, text, tone })
  setTimeout(() => {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }, 4000)
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

async function scrollChatToBottom() {
  await nextTick()
  chatScroller.value?.scrollTo({ top: chatScroller.value.scrollHeight, behavior: 'smooth' })
}

async function bootstrap() {
  await refreshData()
  try {
    const history = await listChatHistory()
    const firstChat = history[0]
    if (!firstChat) return
    chatId.value = firstChat.id
    const messages = await listChatMessages(firstChat.id)
    if (!messages.length) return
    chatHistory.value = [WELCOME, ...messages.map((message, index): ChatMessage => ({
      id: message.id || index + 1,
      role: message.role === 'user' ? 'user' : 'ai',
      text: message.content,
      analysis: message.chart ? {
        chat_id: firstChat.id,
        question: message.content,
        answer: message.content,
        sql: message.sql || '',
        columns: message.result?.[0] ? Object.keys(message.result[0]) : [],
        rows: message.result || [],
        chart: message.chart,
        insights: [],
      } : undefined,
    }))]
    scrollChatToBottom()
  } catch {
    // Chat history is optional; the dashboard still works without it.
  }
}

async function refreshData() {
  loadError.value = ''
  try {
    const [datasetList, sample, overviewData, alertList, reportList, savedList] = await Promise.all([
      listDatasets(),
      getSalesSample(),
      getOverview(),
      listAlerts(),
      listReports(),
      listSavedAnalyses(),
    ])
    datasets.value = datasetList
    sampleRows.value = sample
    overview.value = overviewData
    alerts.value = alertList
    reports.value = reportList
    savedAnalyses.value = savedList
  } catch (err) {
    loadError.value = errorMessage(err, 'Não foi possível carregar os dados.')
  } finally {
    isLoading.value = false
  }
}

async function sendMessage(text = question.value) {
  const userMsg = text.trim()
  if (!userMsg || isTyping.value) return
  chatHistory.value.push({ id: Date.now(), role: 'user', text: userMsg })
  question.value = ''
  isTyping.value = true
  scrollChatToBottom()

  try {
    const analysis = await askQuestion(userMsg, chatId.value)
    chatId.value = analysis.chat_id
    const id = Date.now()
    chatHistory.value.push({ id, role: 'ai', text: analysis.answer, analysis })
    selectedMessageId.value = id
    activeTab.value = 'chart'
  } catch (err) {
    chatHistory.value.push({ id: Date.now(), role: 'ai', text: errorMessage(err, 'Erro ao consultar a API.') })
  } finally {
    isTyping.value = false
    scrollChatToBottom()
  }
}

function focusAnalysis(message: ChatMessage) {
  selectedMessageId.value = message.id
  document.getElementById('dashboard')?.scrollIntoView({ behavior: 'smooth' })
}

async function copySql() {
  if (!activeAnalysis.value?.sql) return
  try {
    await navigator.clipboard.writeText(activeAnalysis.value.sql)
    notify('SQL copiado para a área de transferência.')
  } catch {
    notify('Não foi possível copiar o SQL.', 'error')
  }
}

async function exportSalesCsv() {
  try {
    await downloadFile(exportUrl(), 'brainwave-sales.csv')
  } catch (err) {
    notify(errorMessage(err, 'Erro ao exportar CSV.'), 'error')
  }
}

async function generateReport() {
  isGeneratingReport.value = true
  try {
    const report = await createReport(`Resumo executivo ${reports.value.length + 1}`)
    reports.value = [report, ...reports.value]
    notify('Relatório gerado.')
  } catch (err) {
    notify(errorMessage(err, 'Erro ao gerar relatório.'), 'error')
  } finally {
    isGeneratingReport.value = false
  }
}

async function saveActiveAnalysis() {
  const analysis = activeAnalysis.value
  if (!analysis) return
  isSaving.value = true
  try {
    const saved = await saveAnalysis({
      title: analysis.chart?.title || 'Análise salva',
      question: analysis.question,
      sql: analysis.sql,
      chart: analysis.chart,
      insights: analysis.insights,
    })
    savedAnalyses.value = [saved, ...savedAnalyses.value]
    notify('Análise salva.')
  } catch (err) {
    notify(errorMessage(err, 'Erro ao salvar análise.'), 'error')
  } finally {
    isSaving.value = false
  }
}

function rerunSaved(analysis: SavedAnalysisInfo) {
  document.getElementById('chat')?.scrollIntoView({ behavior: 'smooth' })
  sendMessage(analysis.question)
}

async function resolveAlert(alert: AlertInfo) {
  try {
    const updated = await updateAlertStatus(alert.id, 'resolved')
    alerts.value = alerts.value.map((item) => item.id === updated.id ? updated : item)
    notify('Alerta marcado como resolvido.')
  } catch (err) {
    notify(errorMessage(err, 'Erro ao atualizar alerta.'), 'error')
  }
}

async function downloadReport(report: ReportInfo) {
  try {
    await downloadFile(exportReportUrl(report.id), `brainwave-report-${report.id}.csv`)
  } catch (err) {
    notify(errorMessage(err, 'Erro ao baixar relatório.'), 'error')
  }
}

async function importFile(file: File | undefined) {
  if (!file || isUploading.value) return
  if (!file.name.toLowerCase().endsWith('.csv')) {
    notify('Envie um arquivo .csv.', 'error')
    return
  }
  isUploading.value = true
  try {
    const result = await uploadSalesCsv(file, true)
    notify(`${result.imported_rows} linhas importadas de ${file.name}.`)
    await refreshData()
  } catch (err) {
    notify(errorMessage(err, 'Erro ao importar CSV.'), 'error')
  } finally {
    isUploading.value = false
  }
}

function handleUpload(event: Event) {
  const input = event.target as HTMLInputElement
  importFile(input.files?.[0])
  input.value = ''
}

function handleDrop(event: DragEvent) {
  isDragging.value = false
  importFile(event.dataTransfer?.files?.[0])
}

function alertProgress(alert: AlertInfo) {
  if (!alert.threshold) return 0
  return Math.min((alert.current_value / alert.threshold) * 100, 100)
}

function formatAlertValue(alert: AlertInfo, value: number) {
  return alert.metric === 'revenue' ? formatCurrency(value) : formatNumber(value)
}

const SEVERITY_LABEL: Record<string, string> = { success: 'Meta', warning: 'Atenção', danger: 'Crítico', info: 'Info' }

onMounted(async () => {
  emit('ready')
  await bootstrap()
})
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-6">
      <div id="dashboard" class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p class="section-kicker">Visão geral</p>
          <h1 class="mt-2 font-display text-3xl text-brain-ivory md:text-4xl">Analytics Dashboard</h1>
          <p class="mt-2 max-w-xl text-sm text-brain-muted">Pergunte em português, confira o SQL gerado e acompanhe os indicadores do seu dataset de vendas.</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="chip"><span class="live-dot" aria-hidden="true"></span>Somente leitura</span>
          <button type="button" class="btn-ghost" :disabled="isLoading" @click="refreshData">
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h5M20 20v-5h-5M5.5 15A7 7 0 0 0 18 17.5M18.5 9A7 7 0 0 0 6 6.5" /></svg>
            Atualizar
          </button>
        </div>
      </div>

      <p v-if="loadError" class="alert-error" role="alert">
        {{ loadError }}
        <button type="button" class="ml-2 underline" @click="refreshData">Tentar novamente</button>
      </p>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <template v-if="isLoading">
          <div v-for="n in 4" :key="n" class="metric-card">
            <div class="skeleton h-3 w-24"></div>
            <div class="skeleton mt-5 h-8 w-36"></div>
            <div class="skeleton mt-4 h-3 w-40"></div>
          </div>
        </template>
        <article v-for="(metric, index) in metricCards" v-else :key="metric.label" class="metric-card">
          <div class="flex items-center justify-between">
            <span class="metric-label">{{ metric.label }}</span>
            <span class="metric-icon" aria-hidden="true">
              <svg v-if="metric.icon === 'revenue'" viewBox="0 0 24 24"><path d="M12 3v18M17 7.5C17 5.6 14.8 4.5 12 4.5S7 5.6 7 7.5 9.2 10.5 12 11s5 1.6 5 3.5-2.2 3-5 3-5-1.1-5-3" /></svg>
              <svg v-else-if="metric.icon === 'orders'" viewBox="0 0 24 24"><path d="M4 7h16l-1.5 11a2 2 0 0 1-2 1.7h-9a2 2 0 0 1-2-1.7L4 7Zm4 0V5a4 4 0 0 1 8 0v2" /></svg>
              <svg v-else-if="metric.icon === 'ticket'" viewBox="0 0 24 24"><path d="M4 8a2 2 0 0 0 0 4v4h16v-4a2 2 0 0 1 0-4V4H4v4Zm6-4v12" /></svg>
              <svg v-else viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" /></svg>
            </span>
          </div>
          <div class="flex items-end justify-between gap-3">
            <strong class="metric-value">{{ metric.value }}</strong>
            <svg v-if="index === 0 && sparkline" class="sparkline" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
              <polyline :points="sparkline" fill="none" stroke="#d4ad67" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            </svg>
          </div>
          <div class="flex items-end justify-between gap-3">
            <small class="metric-helper">{{ metric.helper }}</small>
            <span v-if="index === 0 && monthlyTrend !== null" class="trend" :class="monthlyTrend >= 0 ? 'up' : 'down'">
              {{ monthlyTrend >= 0 ? '▲' : '▼' }} {{ Math.abs(monthlyTrend).toFixed(1) }}%
            </span>
          </div>
        </article>
      </div>

      <div class="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div class="space-y-6 xl:col-span-8">
          <section class="glass-card">
          <div class="card-header flex-col items-stretch md:flex-row md:items-center">
            <div class="min-w-0">
              <p class="section-kicker">{{ activeAnalysis ? 'Análise atual' : 'Visão geral' }}</p>
              <h2 class="section-title truncate">{{ activeChart?.title || 'Performance comercial' }}</h2>
              <p v-if="activeAnalysis" class="mt-1 truncate text-xs text-brain-muted">“{{ activeAnalysis.question }}”</p>
            </div>
            <div class="flex flex-wrap gap-2" role="group" aria-label="Perguntas rápidas">
              <button
                v-for="preset in QUICK_PRESETS"
                :key="preset.label"
                type="button"
                class="btn-ghost"
                :disabled="isTyping"
                @click="sendMessage(preset.question)"
              >{{ preset.label }}</button>
            </div>
          </div>

          <div v-if="activeAnalysis" class="tabs mt-5" role="tablist" aria-label="Visualização da análise">
            <button type="button" role="tab" :aria-selected="activeTab === 'chart'" :class="{ active: activeTab === 'chart' }" @click="activeTab = 'chart'">Gráfico</button>
            <button type="button" role="tab" :aria-selected="activeTab === 'table'" :class="{ active: activeTab === 'table' }" @click="activeTab = 'table'">
              Tabela <span class="tab-count">{{ activeAnalysis.rows.length }}</span>
            </button>
            <button type="button" role="tab" :aria-selected="activeTab === 'sql'" :class="{ active: activeTab === 'sql' }" @click="activeTab = 'sql'">SQL</button>
          </div>

          <div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div class="min-w-0">
              <div v-if="isLoading || isTyping" class="flex h-[300px] items-end gap-4 px-10 pb-6">
                <div v-for="n in 6" :key="n" class="skeleton flex-1" :style="{ height: `${30 + ((n * 37) % 60)}%` }"></div>
              </div>

              <template v-else-if="!activeAnalysis || activeTab === 'chart'">
                <AnalyticsChart
                  v-if="activeChart && activeChart.values.length"
                  :key="activeChart.title + activeChart.values.join()"
                  :type="activeChart.type"
                  :labels="activeChart.labels"
                  :values="activeChart.values"
                />
                <p v-else class="empty-state flex h-[300px] items-center justify-center">
                  Nenhum dado para exibir. Importe um CSV ou faça uma pergunta.
                </p>
              </template>

              <div v-else-if="activeTab === 'table'" class="table-box">
                <table>
                  <thead>
                    <tr>
                      <th v-for="column in activeAnalysis.columns" :key="column" scope="col">{{ column }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rowIndex) in activeAnalysis.rows" :key="rowIndex">
                      <td v-for="column in activeAnalysis.columns" :key="column">{{ formatCell(row[column], column) }}</td>
                    </tr>
                  </tbody>
                </table>
                <p v-if="!activeAnalysis.rows.length" class="p-6 text-center text-xs text-brain-muted">A consulta não retornou linhas.</p>
              </div>

              <div v-else class="sql-box">
                <div class="flex items-center justify-between">
                  <span class="section-kicker">SQL gerado</span>
                  <button type="button" class="btn-link" @click="copySql">Copiar</button>
                </div>
                <pre><code>{{ activeAnalysis.sql }}</code></pre>
              </div>
            </div>

            <aside id="insights" class="insight-panel">
              <p class="section-kicker">Insights</p>
              <ul class="mt-4 space-y-4">
                <li v-for="(insight, index) in insights" :key="insight" class="flex gap-3">
                  <span class="insight-index">{{ index + 1 }}</span>
                  <span>{{ insight }}</span>
                </li>
              </ul>
              <div v-if="activeAnalysis" class="mt-6 flex flex-wrap gap-2 border-t border-brain-line/40 pt-4">
                <button type="button" class="btn-ghost" :disabled="isSaving" @click="saveActiveAnalysis">
                  {{ isSaving ? 'Salvando...' : 'Salvar análise' }}
                </button>
                <button v-if="activeAnalysis.sql" type="button" class="btn-ghost" @click="copySql">Copiar SQL</button>
              </div>
            </aside>
          </div>
          </section>

        <section id="chat" class="glass-card">
          <div class="card-header">
            <div>
              <p class="section-kicker">Chat analítico</p>
              <h2 class="section-title">Pergunte aos dados</h2>
            </div>
            <span class="chip"><span class="live-dot" aria-hidden="true"></span>SQL seguro</span>
          </div>

          <div ref="chatScroller" class="chat-scroller mt-5" aria-live="polite">
            <div v-for="msg in chatHistory" :key="msg.id" class="flex gap-3" :class="msg.role === 'user' ? 'flex-row-reverse' : ''">
              <span class="avatar" :class="msg.role" aria-hidden="true">{{ msg.role === 'user' ? 'V' : 'B' }}</span>
              <div class="chat-bubble" :class="[msg.role, { selected: msg.analysis && activeAnalysis === msg.analysis }]">
                <p>{{ msg.text }}</p>
                <button v-if="msg.analysis" type="button" class="btn-link mt-2 inline-flex items-center gap-1" @click="focusAnalysis(msg)">
                  Ver gráfico e SQL
                  <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M7 17 17 7M8 7h9v9" /></svg>
                </button>
              </div>
            </div>
            <div v-if="isTyping" class="flex gap-3">
              <span class="avatar ai" aria-hidden="true">B</span>
              <div class="chat-bubble ai typing" aria-label="Analisando dados">
                <span></span><span></span><span></span>
              </div>
            </div>
          </div>

          <div v-if="showSuggestions" class="mt-4 flex flex-wrap gap-2">
            <button v-for="suggestion in SUGGESTIONS" :key="suggestion" type="button" class="suggestion" @click="sendMessage(suggestion)">
              {{ suggestion }}
            </button>
          </div>

          <form class="composer mt-5" @submit.prevent="sendMessage()">
            <label for="question" class="sr-only">Sua pergunta</label>
            <input
              id="question"
              v-model="question"
              type="text"
              autocomplete="off"
              placeholder="Ex: qual categoria teve maior receita?"
              :disabled="isTyping"
            >
            <button type="submit" class="send-btn" :disabled="isTyping || !question.trim()" aria-label="Enviar pergunta">
              <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        </section>
        </div>

        <aside class="space-y-6 xl:col-span-4">
          <section class="glass-card">
            <div class="card-header">
              <div>
                <p class="section-kicker">Distribuição</p>
                <h2 class="section-title">Receita por {{ breakdown === 'region' ? 'região' : 'categoria' }}</h2>
              </div>
              <div class="segmented" role="tablist" aria-label="Agrupar receita por">
                <button type="button" role="tab" :aria-selected="breakdown === 'region'" :class="{ active: breakdown === 'region' }" @click="breakdown = 'region'">Região</button>
                <button type="button" role="tab" :aria-selected="breakdown === 'category'" :class="{ active: breakdown === 'category' }" @click="breakdown = 'category'">Categoria</button>
              </div>
            </div>
            <ul class="mt-5 space-y-4">
              <template v-if="isLoading">
                <li v-for="n in 4" :key="n"><div class="skeleton h-3 w-full"></div></li>
              </template>
              <li v-for="point in breakdownSeries" v-else :key="point.label">
                <div class="flex items-baseline justify-between gap-3 text-sm">
                  <span class="truncate text-brain-ivory">{{ point.label }}</span>
                  <span class="shrink-0 text-xs text-brain-muted">
                    {{ formatCurrency(point.value) }}
                    <b class="ml-1 font-medium text-brain-gold">{{ breakdownTotal ? Math.round((point.value / breakdownTotal) * 100) : 0 }}%</b>
                  </span>
                </div>
                <div class="progress mt-2"><span :style="{ width: `${breakdownSeries[0]?.value ? (point.value / breakdownSeries[0].value) * 100 : 0}%` }"></span></div>
              </li>
              <li v-if="!isLoading && !breakdownSeries.length" class="empty-state">Sem dados de vendas.</li>
            </ul>
          </section>

          <section class="glass-card">
            <div class="card-header">
              <div>
                <p class="section-kicker">Alertas</p>
                <h2 class="section-title">Monitoramento</h2>
              </div>
              <span class="chip">{{ openAlerts }} {{ openAlerts === 1 ? 'ativo' : 'ativos' }}</span>
            </div>
            <div class="mt-5 space-y-3">
              <article v-for="alert in alerts" :key="alert.id" class="list-card" :class="{ resolved: alert.status === 'resolved' }">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="severity" :class="alert.severity">{{ SEVERITY_LABEL[alert.severity] ?? alert.severity }}</span>
                    <strong class="mt-2">{{ alert.title }}</strong>
                    <span>Atual {{ formatAlertValue(alert, alert.current_value) }} · regra {{ alert.operator }} {{ formatAlertValue(alert, alert.threshold) }}</span>
                  </div>
                  <button v-if="alert.status !== 'resolved'" type="button" class="btn-link shrink-0" @click="resolveAlert(alert)">Resolver</button>
                  <span v-else class="shrink-0 text-[11px] uppercase tracking-wider text-brain-muted">✓ Resolvido</span>
                </div>
                <div class="progress mt-3" :class="alert.severity"><span :style="{ width: `${alertProgress(alert)}%` }"></span></div>
              </article>
              <p v-if="!isLoading && !alerts.length" class="empty-state">Nenhum alerta configurado.</p>
            </div>
          </section>

          <section class="glass-card">
            <p class="section-kicker">Análises salvas</p>
            <h2 class="section-title">Histórico reutilizável</h2>
            <div class="mt-5 space-y-2">
              <button
                v-for="analysis in savedAnalyses.slice(0, 5)"
                :key="analysis.id"
                type="button"
                class="list-card interactive w-full text-left"
                :disabled="isTyping"
                :title="`Executar novamente: ${analysis.question}`"
                @click="rerunSaved(analysis)"
              >
                <strong>{{ analysis.title }}</strong>
                <span class="truncate">{{ analysis.question }}</span>
              </button>
              <p v-if="!savedAnalyses.length" class="empty-state">Salve uma análise para encontrá-la aqui e executá-la de novo com um clique.</p>
            </div>
          </section>
        </aside>
      </div>
    </section>


    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <section id="datasets" class="glass-card">
        <div class="card-header">
          <div>
            <p class="section-kicker">Datasets</p>
            <h2 class="section-title">Fontes ativas</h2>
          </div>
          <button type="button" class="btn-ghost" @click="exportSalesCsv">
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14" /></svg>
            Exportar CSV
          </button>
        </div>

        <label
          class="upload-box mt-5"
          :class="{ dragging: isDragging, busy: isUploading }"
          @dragover.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop.prevent="handleDrop"
        >
          <input type="file" accept=".csv,text/csv" class="sr-only" :disabled="isUploading" @change="handleUpload">
          <svg class="mx-auto h-6 w-6 text-brain-gold" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0-4 4m4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" /></svg>
          <strong>{{ isUploading ? 'Importando...' : 'Arraste um CSV ou clique para enviar' }}</strong>
          <small>Substitui o dataset atual. Colunas: order_date, region, category, product, quantity, unit_price</small>
        </label>

        <div class="mt-4 space-y-3">
          <article v-for="dataset in datasets" :key="dataset.id" class="list-card">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <strong>{{ dataset.name }}</strong>
                <span>{{ dataset.description }}</span>
              </div>
              <span class="chip shrink-0">{{ dataset.source }}</span>
            </div>
            <div v-if="dataset.columns?.length" class="mt-3 flex flex-wrap gap-1">
              <code v-for="column in dataset.columns" :key="column" class="column-tag">{{ column }}</code>
            </div>
          </article>
        </div>
      </section>

      <section id="reports" class="glass-card">
        <div class="card-header">
          <div>
            <p class="section-kicker">Relatórios</p>
            <h2 class="section-title">Executivos</h2>
          </div>
          <button type="button" class="btn-ghost" :disabled="isGeneratingReport" @click="generateReport">
            {{ isGeneratingReport ? 'Gerando...' : '+ Gerar' }}
          </button>
        </div>
        <div class="mt-5 space-y-3">
          <article v-for="report in reports.slice(0, 4)" :key="report.id" class="list-card">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <strong>{{ report.title }}</strong>
                <span class="line-clamp-2">{{ report.summary }}</span>
              </div>
              <span class="chip shrink-0">{{ report.period }}</span>
            </div>
            <button type="button" class="btn-link mt-3" @click="downloadReport(report)">Baixar CSV</button>
          </article>
          <p v-if="!reports.length" class="empty-state">Nenhum relatório gerado ainda. Clique em “Gerar” para criar um resumo executivo.</p>
        </div>
      </section>

      <section class="glass-card">
        <p class="section-kicker">Amostra</p>
        <h2 class="section-title">Últimas vendas</h2>
        <div class="mt-4 max-h-[420px] overflow-auto pr-1">
          <table class="sample-table">
            <tbody>
              <tr v-for="(row, index) in sampleRows" :key="`${row.product}-${row.order_date}-${index}`">
                <td>
                  <strong>{{ row.product }}</strong>
                  <span>{{ row.region }} · {{ row.order_date }}</span>
                </td>
                <td>{{ formatCurrency(Number(row.revenue || 0)) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="!isLoading && !sampleRows.length" class="empty-state">Nenhuma venda importada.</p>
        </div>
      </section>
    </div>

    <div class="toasts" aria-live="polite">
      <TransitionGroup name="toast">
        <p v-for="toast in toasts" :key="toast.id" class="toast" :class="toast.tone" role="status">{{ toast.text }}</p>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.metric-card {
  background: linear-gradient(180deg, rgba(22, 21, 16, 0.94), rgba(12, 12, 9, 0.94));
  border: 1px solid rgba(202, 163, 92, 0.22);
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 148px;
  overflow: hidden;
  padding: 20px 22px;
  position: relative;
  transition: border-color 0.2s, transform 0.2s;
}

.metric-card:hover {
  border-color: rgba(202, 163, 92, 0.42);
  transform: translateY(-2px);
}

.metric-label {
  color: #d8bd82;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.metric-icon {
  background: rgba(202, 163, 92, 0.1);
  border-radius: 10px;
  display: grid;
  height: 32px;
  place-items: center;
  width: 32px;
}

.metric-icon svg {
  fill: none;
  height: 16px;
  stroke: #f2d493;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
  width: 16px;
}

.metric-value {
  color: #fff7e6;
  font-family: Fraunces, Georgia, serif;
  font-size: clamp(26px, 2.6vw, 34px);
  font-weight: 400;
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-helper {
  color: #9a927f;
  font-size: 12px;
  line-height: 1.4;
}

.trend {
  border-radius: 999px;
  flex: none;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
}

.trend.up {
  background: rgba(74, 222, 128, 0.1);
  color: #86efac;
}

.trend.down {
  background: rgba(248, 113, 113, 0.1);
  color: #fca5a5;
}

.sparkline {
  flex: none;
  height: 30px;
  margin-bottom: 4px;
  width: 84px;
}

.live-dot {
  animation: pulse 2s ease-in-out infinite;
  background: #86efac;
  border-radius: 999px;
  height: 6px;
  width: 6px;
}

@keyframes pulse {
  50% {
    opacity: 0.35;
  }
}

.tabs,
.segmented {
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(202, 163, 92, 0.18);
  border-radius: 999px;
  display: inline-flex;
  gap: 2px;
  padding: 3px;
}

.tabs button,
.segmented button {
  border-radius: 999px;
  color: #9a927f;
  font-size: 12px;
  font-weight: 500;
  padding: 6px 14px;
  transition: background 0.2s, color 0.2s;
}

.segmented button {
  padding: 4px 10px;
}

.tabs button:hover,
.segmented button:hover {
  color: #fff7e6;
}

.tabs button.active,
.segmented button.active {
  background: rgba(202, 163, 92, 0.18);
  color: #fff7e6;
}

.tab-count {
  background: rgba(202, 163, 92, 0.18);
  border-radius: 999px;
  font-size: 10px;
  margin-left: 4px;
  padding: 1px 6px;
}

.insight-panel {
  background: rgba(0, 0, 0, 0.22);
  border: 1px solid rgba(202, 163, 92, 0.18);
  border-radius: 12px;
  padding: 18px;
}

.insight-panel li {
  color: #d5c9ad;
  font-size: 13px;
  line-height: 1.55;
}

.insight-index {
  border: 1px solid rgba(202, 163, 92, 0.34);
  border-radius: 999px;
  color: #f2d493;
  display: grid;
  flex: none;
  font-size: 10px;
  height: 20px;
  margin-top: 1px;
  place-items: center;
  width: 20px;
}

.sql-box {
  background: rgba(0, 0, 0, 0.32);
  border: 1px solid rgba(202, 163, 92, 0.18);
  border-radius: 12px;
  min-height: 300px;
  padding: 18px;
}

.sql-box pre {
  color: #f6e7c4;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 13px;
  line-height: 1.7;
  margin-top: 14px;
  white-space: pre-wrap;
  word-break: break-word;
}

.table-box {
  border: 1px solid rgba(202, 163, 92, 0.18);
  border-radius: 12px;
  max-height: 300px;
  overflow: auto;
}

.table-box table {
  border-collapse: collapse;
  width: 100%;
}

.table-box th {
  background: #14130e;
  color: #d8bd82;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.12em;
  position: sticky;
  text-transform: uppercase;
  top: 0;
}

.table-box th,
.table-box td {
  border-bottom: 1px solid rgba(202, 163, 92, 0.12);
  padding: 11px 14px;
  text-align: left;
}

.table-box td {
  color: #d5c9ad;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.table-box tbody tr:hover td {
  background: rgba(202, 163, 92, 0.05);
}

.progress {
  background: rgba(202, 163, 92, 0.1);
  border-radius: 999px;
  height: 6px;
  overflow: hidden;
}

.progress span {
  background: linear-gradient(90deg, #a98143, #f2d493);
  border-radius: inherit;
  display: block;
  height: 100%;
  transition: width 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.progress.success span {
  background: linear-gradient(90deg, #3f8f5d, #86efac);
}

.progress.warning span {
  background: linear-gradient(90deg, #a16207, #fcd34d);
}

.progress.danger span {
  background: linear-gradient(90deg, #991b1b, #fca5a5);
}

.severity {
  border-radius: 999px;
  display: inline-block;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  padding: 2px 8px;
  text-transform: uppercase;
}

.severity.success {
  background: rgba(74, 222, 128, 0.12);
  color: #86efac;
}

.severity.warning {
  background: rgba(252, 211, 77, 0.12);
  color: #fcd34d;
}

.severity.danger {
  background: rgba(248, 113, 113, 0.12);
  color: #fca5a5;
}

.severity.info {
  background: rgba(202, 163, 92, 0.12);
  color: #f2d493;
}

.list-card {
  border: 1px solid rgba(202, 163, 92, 0.16);
  border-radius: 12px;
  display: block;
  padding: 14px;
  transition: background 0.2s, border-color 0.2s;
}

.list-card.interactive:not(:disabled):hover {
  background: rgba(202, 163, 92, 0.06);
  border-color: rgba(202, 163, 92, 0.36);
}

.list-card.resolved {
  opacity: 0.6;
}

.list-card strong {
  color: #fff7e6;
  display: block;
  font-size: 13px;
  font-weight: 600;
}

.list-card span:not(.chip):not(.severity) {
  color: #9a927f;
  display: block;
  font-size: 12px;
  line-height: 1.45;
  margin-top: 3px;
}

.column-tag {
  background: rgba(202, 163, 92, 0.08);
  border-radius: 6px;
  color: #c9bea8;
  font-family: 'JetBrains Mono', ui-monospace, monospace;
  font-size: 10px;
  padding: 2px 6px;
}

.chat-scroller {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-height: 420px;
  min-height: 160px;
  overflow-y: auto;
  padding-right: 6px;
}

.avatar {
  border-radius: 999px;
  display: grid;
  flex: none;
  font-size: 12px;
  font-weight: 600;
  height: 32px;
  place-items: center;
  width: 32px;
}

.avatar.ai {
  background: linear-gradient(135deg, #f2d493, #b88a43);
  color: #090907;
}

.avatar.user {
  background: #24221a;
  border: 1px solid rgba(202, 163, 92, 0.3);
  color: #f2d493;
}

.chat-bubble {
  border: 1px solid rgba(202, 163, 92, 0.16);
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.55;
  max-width: min(78%, 640px);
  padding: 12px 16px;
  transition: border-color 0.2s;
}

.chat-bubble.ai {
  background: rgba(0, 0, 0, 0.28);
  border-top-left-radius: 4px;
  color: #ddd2b8;
}

.chat-bubble.user {
  background: rgba(202, 163, 92, 0.14);
  border-top-right-radius: 4px;
  color: #fff7e6;
}

.chat-bubble.selected {
  border-color: rgba(242, 212, 147, 0.55);
}

.chat-bubble.typing {
  align-items: center;
  display: flex;
  gap: 5px;
  padding: 16px 18px;
}

.chat-bubble.typing span {
  animation: bounce 1.2s ease-in-out infinite;
  background: #d4ad67;
  border-radius: 999px;
  height: 6px;
  width: 6px;
}

.chat-bubble.typing span:nth-child(2) {
  animation-delay: 0.15s;
}

.chat-bubble.typing span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes bounce {
  0%, 60%, 100% {
    opacity: 0.4;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-4px);
  }
}

.suggestion {
  background: rgba(202, 163, 92, 0.06);
  border: 1px solid rgba(202, 163, 92, 0.2);
  border-radius: 999px;
  color: #d5c9ad;
  font-size: 12px;
  padding: 7px 14px;
  transition: background 0.2s, color 0.2s;
}

.suggestion:hover {
  background: rgba(202, 163, 92, 0.14);
  color: #fff7e6;
}

.composer {
  align-items: center;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(202, 163, 92, 0.26);
  border-radius: 999px;
  display: flex;
  gap: 8px;
  padding: 6px 6px 6px 20px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.composer:focus-within {
  border-color: rgba(242, 212, 147, 0.7);
  box-shadow: 0 0 0 3px rgba(212, 173, 103, 0.12);
}

.composer input {
  background: transparent;
  color: #fff7e6;
  flex: 1;
  font-size: 14px;
  min-width: 0;
  outline: none;
  padding: 8px 0;
}

.composer input::placeholder {
  color: rgba(154, 146, 127, 0.7);
}

.send-btn {
  align-items: center;
  background: linear-gradient(135deg, #f2d493, #b88a43);
  border-radius: 999px;
  color: #090907;
  display: flex;
  flex: none;
  height: 42px;
  justify-content: center;
  transition: transform 0.2s;
  width: 42px;
}

.send-btn:not(:disabled):hover {
  transform: translateX(2px);
}

.upload-box {
  border: 1px dashed rgba(202, 163, 92, 0.34);
  border-radius: 12px;
  cursor: pointer;
  display: block;
  padding: 20px 16px;
  text-align: center;
  transition: background 0.2s, border-color 0.2s;
}

.upload-box:hover,
.upload-box.dragging,
.upload-box:focus-within {
  background: rgba(202, 163, 92, 0.08);
  border-color: rgba(242, 212, 147, 0.62);
}

.upload-box.busy {
  cursor: progress;
  opacity: 0.7;
}

.upload-box strong {
  color: #fff7e6;
  display: block;
  font-size: 13px;
  font-weight: 600;
  margin-top: 8px;
}

.upload-box small {
  color: #9a927f;
  display: block;
  font-size: 11px;
  line-height: 1.5;
  margin-top: 4px;
}

.sample-table {
  border-collapse: collapse;
  width: 100%;
}

.sample-table td {
  border-bottom: 1px solid rgba(202, 163, 92, 0.12);
  padding: 11px 0;
}

.sample-table strong {
  color: #fff7e6;
  display: block;
  font-size: 13px;
  font-weight: 500;
}

.sample-table span {
  color: #9a927f;
  font-size: 11px;
}

.sample-table td:last-child {
  color: #f2d493;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.toasts {
  bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: fixed;
  right: 24px;
  z-index: 50;
}

.toast {
  backdrop-filter: blur(12px);
  background: rgba(23, 22, 15, 0.94);
  border: 1px solid rgba(202, 163, 92, 0.4);
  border-left-width: 3px;
  border-radius: 10px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
  color: #fff7e6;
  font-size: 13px;
  max-width: 340px;
  padding: 12px 16px;
}

.toast.success {
  border-left-color: #86efac;
}

.toast.error {
  border-left-color: #fca5a5;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.25s, transform 0.25s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
