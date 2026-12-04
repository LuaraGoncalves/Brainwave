const API_URL = import.meta.env.VITE_API_URL || '/api/v1'
const TOKEN_KEY = 'brainwave_token'

export const SESSION_EXPIRED_EVENT = 'brainwave:session-expired'

export function hasToken() {
  return Boolean(localStorage.getItem(TOKEN_KEY))
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY)
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function handleUnauthorized(response: Response) {
  if (response.status === 401 && hasToken()) {
    localStorage.removeItem(TOKEN_KEY)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
}

export type ChartPayload = {
  type: string
  title: string
  labels: string[]
  values: number[]
}

export type AnalysisResponse = {
  chat_id: number
  question: string
  answer: string
  sql: string
  columns: string[]
  rows: Record<string, string | number>[]
  chart: ChartPayload | null
  insights: string[]
}

export type DatasetInfo = {
  id: number
  name: string
  source: string
  table_name: string
  description: string
  columns: string[]
}

export type MetricCard = {
  label: string
  value: string | number
  helper: string
}

export type SeriesPoint = {
  label: string
  value: number
}

export type OverviewResponse = {
  metrics: MetricCard[]
  monthly_revenue: SeriesPoint[]
  revenue_by_region: SeriesPoint[]
  revenue_by_category: SeriesPoint[]
  top_products: SeriesPoint[]
}

export type AlertInfo = {
  id: number
  title: string
  metric: string
  operator: string
  threshold: number
  current_value: number
  severity: string
  status: string
}

export type ReportInfo = {
  id: number
  title: string
  period: string
  summary: string
  payload: OverviewResponse
}

export type ChatSummary = { id: number; title: string; created_at: string }
export type MessageInfo = { id: number; role: string; content: string; sql?: string | null; result?: Record<string, string | number>[] | null; chart?: ChartPayload | null; created_at: string }
export type SavedAnalysisInfo = { id: number; title: string; question: string; sql: string; chart: ChartPayload | null; insights: string[]; created_at: string }

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  for (const [key, value] of Object.entries(authHeaders())) headers.set(key, value)

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers })
  } catch {
    throw new Error('Não foi possível conectar à API. Verifique se o backend está rodando.')
  }
  if (!response.ok) {
    handleUnauthorized(response)
    const error = await response.json().catch(() => ({ detail: 'Erro inesperado' }))
    const detail = Array.isArray(error.detail) ? error.detail[0]?.msg : error.detail
    throw new Error(detail || 'Erro inesperado')
  }
  return response.json()
}

export async function downloadFile(url: string, filename: string) {
  const response = await fetch(url, { headers: authHeaders() })
  if (!response.ok) {
    handleUnauthorized(response)
    throw new Error('Não foi possível baixar o arquivo.')
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
}

export async function login(email: string, password: string) {
  const data = await request<{ access_token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  localStorage.setItem(TOKEN_KEY, data.access_token)
  return data
}

export async function register(email: string, password: string) {
  const data = await request<{ access_token: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  localStorage.setItem(TOKEN_KEY, data.access_token)
  return data
}

export function askQuestion(question: string, chatId?: number | null) {
  return request<AnalysisResponse>('/chat/ask', {
    method: 'POST',
    body: JSON.stringify({ question, chat_id: chatId }),
  })
}

export function listChatHistory() {
  return request<ChatSummary[]>('/chat/history')
}

export function listChatMessages(chatId: number) {
  return request<MessageInfo[]>(`/chat/${chatId}/messages`)
}

export function listDatasets() {
  return request<DatasetInfo[]>('/datasets')
}

export function getSalesSample() {
  return request<Record<string, string | number>[]>('/datasets/sales/sample')
}

export function uploadSalesCsv(file: File, replace = true) {
  const formData = new FormData()
  formData.append('file', file)
  return request<{ imported_rows: number; replace: boolean }>(`/datasets/sales/upload?replace=${replace}`, {
    method: 'POST',
    body: formData,
  })
}

export function getOverview() {
  return request<OverviewResponse>('/analytics/overview')
}

export function listAlerts() {
  return request<AlertInfo[]>('/alerts')
}

export function listReports() {
  return request<ReportInfo[]>('/reports')
}

export function exportReportUrl(reportId: number) {
  return `${API_URL}/reports/${reportId}/export`
}

export function saveAnalysis(payload: { title: string; question: string; sql: string; chart: ChartPayload | null; insights: string[] }) {
  return request<SavedAnalysisInfo>('/analytics/saved', { method: 'POST', body: JSON.stringify(payload) })
}

export function listSavedAnalyses() {
  return request<SavedAnalysisInfo[]>('/analytics/saved')
}

export function updateAlertStatus(alertId: number, status: string) {
  return request<AlertInfo>(`/alerts/${alertId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
}

export function createReport(title = 'Resumo executivo', period = '2026-H1') {
  return request<ReportInfo>('/reports', {
    method: 'POST',
    body: JSON.stringify({ title, period }),
  })
}

export function exportUrl() {
  return `${API_URL}/datasets/sales/export`
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
}
