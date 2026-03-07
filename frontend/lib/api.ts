const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

async function getAuthHeader(): Promise<Record<string, string>> {
  if (typeof window === 'undefined') return {}
  try {
    const { supabase } = await import('./supabase')
    const session = await supabase.auth.getSession()
    const token = session?.data?.session?.access_token
    if (token) return { Authorization: `Bearer ${token}` }
  } catch {}
  return {}
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const authHeader = await getAuthHeader()
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeader, ...options.headers },
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(error.detail || `API error ${res.status}`)
  }
  return res.json()
}

export const projectsApi = {
  list: () => request<Project[]>('/projects'),
  create: (data: { title: string; description?: string; goal?: string; tone?: string; depth?: string }) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  get: (id: string) => request<Project>(`/projects/${id}`),
  update: (id: string, data: Partial<Project>) =>
    request<Project>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request(`/projects/${id}`, { method: 'DELETE' }),
  exportVideo: (id: string) => request(`/projects/${id}/export/video`, { method: 'POST' }),
  directorReview: (id: string, evaluationPrompt?: string) =>
    request(`/projects/${id}/director-review`, {
      method: 'POST',
      body: JSON.stringify({ evaluation_prompt: evaluationPrompt || null }),
    }),
}

export const documentsApi = {
  upload: async (projectId: string, file?: File, scriptText?: string) => {
    const authHeader = await getAuthHeader()
    const formData = new FormData()
    formData.append('project_id', projectId)
    if (file) formData.append('file', file)
    if (scriptText) formData.append('script_text', scriptText)
    const res = await fetch(`${API_URL}/documents/upload`, {
      method: 'POST', headers: authHeader, body: formData,
    })
    if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`)
    return res.json()
  },
}

export const scenesApi = {
  list: (projectId: string) => request<Scene[]>(`/scenes/${projectId}`),
  get: (sceneId: string) => request<Scene>(`/scenes/scene/${sceneId}`),
  update: (projectId: string, sceneId: string, data: Partial<Scene>) =>
    request<Scene>(`/scenes/${projectId}/${sceneId}`, { method: 'PUT', body: JSON.stringify(data) }),
  regenerate: (data: RegenerateRequest) =>
    request('/scenes/regenerate', { method: 'POST', body: JSON.stringify(data) }),
  batchRegenerate: (data: BatchRegenerateRequest) =>
    request('/scenes/batch-regenerate', { method: 'POST', body: JSON.stringify(data) }),
  reorder: (projectId: string, scenes: { scene_id: string; order_index: number }[]) =>
    request<Scene[]>(`/scenes/${projectId}/reorder/all`, { method: 'PUT', body: JSON.stringify({ scenes }) }),
  getHistory: (sceneId: string) => request<SceneVersion[]>(`/scenes/${sceneId}/history`),
  restoreVersion: (sceneId: string, versionId: string) =>
    request<Scene>(`/scenes/${sceneId}/restore/${versionId}`, { method: 'POST' }),
  split: (sceneId: string, splitAt?: number) =>
    request(`/scenes/${sceneId}/split`, { method: 'POST', body: JSON.stringify({ split_at: splitAt ?? -1 }) }),
  merge: (sceneId1: string, sceneId2: string) =>
    request(`/scenes/${sceneId1}/merge`, { method: 'POST', body: JSON.stringify({ scene_id_2: sceneId2 }) }),
  delete: (sceneId: string) =>
    request(`/scenes/scene/${sceneId}`, { method: 'DELETE' }),
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Project {
  id: string
  title: string
  description?: string
  status: 'draft' | 'processing' | 'ready' | 'error'
  goal?: string
  tone?: string
  depth?: string
  export_url?: string
  export_status?: string
  suggestions?: string        // JSON array
  director_report?: string    // JSON object
  created_at: string
  updated_at: string
  scene_count: number
}

export interface Scene {
  id: string
  project_id: string
  order_index: number
  title?: string
  summary?: string
  script?: string
  visual_prompt?: string
  image_url?: string
  audio_url?: string
  video_url?: string
  infographic_url?: string
  status: 'pending' | 'processing' | 'ready' | 'error'
  source_text?: string
  source_index?: number
  source_total?: number
  tone?: string
  depth?: string
  voice?: string
  scene_type?: 'narrative' | 'conceptual' | 'data' | 'methodological'
  image_source?: 'ai' | 'extracted' | 'diagram'
  fact_check_result?: string
  fact_check_done?: boolean
  pipeline_log?: string       // JSON array of log entries
  script_confidence?: number
  visual_confidence?: number
  parser_done: boolean
  planner_done: boolean
  script_done: boolean
  visual_done: boolean
  image_done: boolean
  voice_done: boolean
  video_done: boolean
  created_at: string
  updated_at: string
}

export interface SceneVersion {
  id: string
  scene_id: string
  stage: string
  content?: string
  instruction?: string
  created_at: string
}

export interface RegenerateRequest {
  project_id: string
  scene_id: string
  regenerate_script?: boolean
  regenerate_visual?: boolean
  regenerate_image?: boolean
  regenerate_voice?: boolean
  regenerate_video?: boolean
  edit_instruction?: string
}

export interface BatchRegenerateRequest {
  project_id: string
  regenerate_script?: boolean
  regenerate_visual?: boolean
  regenerate_image?: boolean
  regenerate_voice?: boolean
  regenerate_video?: boolean
  edit_instruction?: string
}

export interface PipelineLogEntry {
  stage: string
  reasoning: string
  model: string
  timestamp: string
}

export interface DirectorIssue {
  type: string
  scenes_affected: number[]
  description: string
  suggestion: string
  action: string
}

export interface DirectorReport {
  overall_assessment: string
  confidence: number
  issues: DirectorIssue[]
}

export interface Suggestion {
  scene_id: string
  type: string
  message: string
  action: string
  priority: 'high' | 'medium' | 'low'
}

export const TONE_OPTIONS = [
  { value: 'conversational', label: '💬 Conversational' },
  { value: 'formal',         label: '🎓 Formal' },
  { value: 'technical',      label: '⚙️ Technical' },
  { value: 'simplified',     label: '✨ Simplified' },
]

export const DEPTH_OPTIONS = [
  { value: 'beginner',     label: '🌱 Beginner' },
  { value: 'intermediate', label: '📚 Intermediate' },
  { value: 'expert',       label: '🔬 Expert' },
]

export const VOICE_OPTIONS = [
  { value: 'nova',    label: 'Nova — Warm Female' },
  { value: 'alloy',   label: 'Alloy — Clear Female' },
  { value: 'echo',    label: 'Echo — Natural Male' },
  { value: 'fable',   label: 'Fable — British Female' },
  { value: 'onyx',    label: 'Onyx — Deep Male' },
  { value: 'shimmer', label: 'Shimmer — Bright Female' },
]

export const SCENE_TYPE_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  narrative:      { label: 'Narrative',      color: '#38bdf8', bg: 'rgba(56,189,248,0.12)',  icon: '📖' },
  conceptual:     { label: 'Conceptual',     color: '#a78bfa', bg: 'rgba(167,139,250,0.12)', icon: '💡' },
  data:           { label: 'Data',           color: '#4ade80', bg: 'rgba(74,222,128,0.12)',  icon: '📊' },
  methodological: { label: 'Methodological', color: '#fb923c', bg: 'rgba(251,146,60,0.12)',  icon: '⚙️' },
}

// Compute text diff: returns array of {text, type: 'same'|'added'|'removed'}
export function computeDiff(oldText: string, newText: string): {text: string; type: 'same'|'added'|'removed'}[] {
  if (!oldText) return [{ text: newText, type: 'added' }]
  if (!newText) return [{ text: oldText, type: 'removed' }]

  const oldSents = oldText.match(/[^.!?]+[.!?]+/g) || [oldText]
  const newSents = newText.match(/[^.!?]+[.!?]+/g) || [newText]

  const result: {text: string; type: 'same'|'added'|'removed'}[] = []

  // Simple LCS-based diff at sentence level
  const oldSet = new Set(oldSents.map(s => s.trim()))
  const newSet = new Set(newSents.map(s => s.trim()))

  oldSents.forEach(s => {
    if (newSet.has(s.trim())) result.push({ text: s, type: 'same' })
    else result.push({ text: s, type: 'removed' })
  })
  newSents.forEach(s => {
    if (!oldSet.has(s.trim())) result.push({ text: s, type: 'added' })
  })

  return result
}
