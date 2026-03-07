'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Link from 'next/link'
import {
  Film, Upload, ChevronLeft, RefreshCw, Loader2, Sparkles,
  Download, Pencil, Check, X, Cpu, Zap, LayoutGrid, Bot
} from 'lucide-react'
import {
  projectsApi, scenesApi,
  type Project, type Scene, type DirectorReport, type Suggestion
} from '@/lib/api'
import { SceneList }      from '@/components/scene-list'
import { SceneEditor }    from '@/components/scene-editor'
import { UploadPanel }    from '@/components/upload-panel'
import { MediaPreview }   from '@/components/media-preview'
import { ExportModal }    from '@/components/export-modal'
import { PipelineGraph }  from '@/components/pipeline-graph'
import { DirectorPanel }  from '@/components/director-panel'
import { SuggestionsBar } from '@/components/suggestions-bar'

interface Props { params: { id: string } }

function StatusPill({ status }: { status: string }) {
  const cfg: Record<string, { color: string; bg: string }> = {
    ready:      { color: '#4ade80', bg: 'rgba(74,222,128,0.1)'  },
    processing: { color: '#facc15', bg: 'rgba(250,204,21,0.08)' },
    error:      { color: '#E63946', bg: 'rgba(230,57,70,0.1)'   },
    draft:      { color: 'rgba(255,255,255,0.3)', bg: 'rgba(255,255,255,0.05)' },
  }
  const c = cfg[status] || cfg.draft
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
      style={{ color: c.color, background: c.bg }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: c.color }} />
      {status}
    </span>
  )
}

function RenameInput({ value, onSave, onCancel }: { value: string; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, setV] = useState(value)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  return (
    <div className="flex items-center gap-2">
      <input ref={ref} value={v} onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') onSave(v); if (e.key === 'Escape') onCancel() }}
        className="rounded-lg px-2 py-1 text-sm font-semibold text-white focus:outline-none w-48"
        style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(230,57,70,0.4)' }} />
      <button onClick={() => onSave(v)} className="p-1 rounded" style={{ color: '#4ade80' }}><Check className="w-3.5 h-3.5" /></button>
      <button onClick={onCancel} className="p-1 rounded" style={{ color: 'rgba(255,255,255,0.3)' }}><X className="w-3.5 h-3.5" /></button>
    </div>
  )
}

export default function ProjectPage({ params }: Props) {
  const projectId = params.id

  const [project, setProject]               = useState<Project | null>(null)
  const [scenes, setScenes]                 = useState<Scene[]>([])
  const [selectedScene, setSelectedScene]   = useState<Scene | null>(null)
  const [loading, setLoading]               = useState(true)
  const [refreshing, setRefreshing]         = useState(false)
  const [showUpload, setShowUpload]         = useState(false)
  const [showExport, setShowExport]         = useState(false)
  const [showBatchMenu, setShowBatchMenu]   = useState(false)
  const [showDirector, setShowDirector]     = useState(false)
  const [directorLoading, setDirectorLoading] = useState(false)
  const [polling, setPolling]               = useState(false)
  const [renaming, setRenaming]             = useState(false)
  const [suggestions, setSuggestions]       = useState<Suggestion[]>([])
  const [directorReport, setDirectorReport] = useState<DirectorReport | null>(null)
  const selectedIdRef = useRef<string | null>(null)
  const pollingRef    = useRef(false)

  const loadingRef    = useRef(false)  // guard: never run two loadData calls at once

  const loadData = useCallback(async (silent = false) => {
    if (loadingRef.current) return          // already in flight — skip
    loadingRef.current = true
    if (!silent) setRefreshing(true)
    try {
      const [proj, sceneList] = await Promise.all([
        projectsApi.get(projectId),
        scenesApi.list(projectId),
      ])
      setProject(proj)
      setScenes(sceneList)
      setSelectedScene(prev => {
        const id = selectedIdRef.current
        if (!id && sceneList.length > 0) { selectedIdRef.current = sceneList[0].id; return sceneList[0] }
        const fresh = sceneList.find(s => s.id === id)
        return fresh ?? prev
      })

      if (proj.suggestions) {
        try { setSuggestions(JSON.parse(proj.suggestions)) } catch {}
      }
      if (proj.director_report) {
        try { setDirectorReport(JSON.parse(proj.director_report)) } catch {}
      }

      const busy = proj.status === 'processing' || sceneList.length === 0 ||
        sceneList.some(s => s.status === 'processing' || s.status === 'pending')
      pollingRef.current = busy
      setPolling(busy)
    } catch (err) { console.error(err) }
    finally { setLoading(false); if (!silent) setRefreshing(false); loadingRef.current = false }
  }, [projectId])

  useEffect(() => { loadData(true) }, [loadData])

  // Single persistent interval — checks pollingRef to avoid stale closure issues
  useEffect(() => {
    const iv = setInterval(() => { if (pollingRef.current) loadData(true) }, 2000)
    return () => clearInterval(iv)
  }, [loadData])

  // Called the instant regen is submitted — starts polling
  const handleRegenStart = useCallback(() => {
    pollingRef.current = true
    setPolling(true)
  }, [])

  const handleRename = async (title: string) => {
    if (!title.trim() || !project) return
    setRenaming(false)
    try {
      const updated = await projectsApi.update(projectId, { title })
      setProject(updated)
    } catch (e) { console.error(e) }
  }

  const handleSceneSelect = (scene: Scene) => {
    selectedIdRef.current = scene.id
    setSelectedScene(scene)
  }

  const handleSceneUpdate = (updated: Scene) => {
    setScenes(prev => prev.map(s => s.id === updated.id ? updated : s))
    setSelectedScene(updated)
  }

  const handleReorder = async (newOrder: Scene[]) => {
    setScenes(newOrder)
    try { await scenesApi.reorder(projectId, newOrder.map((s, i) => ({ scene_id: s.id, order_index: i }))) }
    catch (e) { console.error(e) }
  }

  const handleDelete = async (scene: Scene) => {
    if (!confirm(`Delete "${scene.title || `Scene ${scene.order_index + 1}`}"? This cannot be undone.`)) return
    try {
      await scenesApi.delete(scene.id)
      setScenes(prev => {
        const remaining = prev.filter(s => s.id !== scene.id)
        if (selectedScene?.id === scene.id) {
          const next = remaining[0] || null
          selectedIdRef.current = next?.id || null
          setSelectedScene(next)
        }
        return remaining
      })
    } catch (e) { console.error(e) }
  }

  const handleRetry = async (scene: Scene) => {
    try {
      await scenesApi.regenerate({
        project_id: projectId, scene_id: scene.id,
        regenerate_script: true, regenerate_visual: true,
        regenerate_image: true, regenerate_voice: true, regenerate_video: true,
      })
      handleRegenStart()
    } catch (e) { console.error(e) }
  }

  const handleBatchRegen = async (flags: Record<string, boolean>) => {
    setShowBatchMenu(false)
    try { await scenesApi.batchRegenerate({ project_id: projectId, ...flags }); handleRegenStart(); loadData(true) }
    catch (e) { console.error(e) }
  }

  const handleSplit = async (sceneId: string) => {
    try { await scenesApi.split(sceneId, -1); handleRegenStart() }
    catch (e) { console.error(e) }
  }

  const handleMerge = async (sceneId: string) => {
    const idx = scenes.findIndex(s => s.id === sceneId)
    const nextScene = scenes[idx + 1]
    if (!nextScene) return
    if (!confirm(`Merge "${scenes[idx]?.title}" with "${nextScene.title}"?`)) return
    try { await scenesApi.merge(sceneId, nextScene.id); handleRegenStart() }
    catch (e) { console.error(e) }
  }

  const handleDirectorReview = async (prompt?: string) => {
    setShowDirector(true)
    setDirectorLoading(true)
    try {
      await projectsApi.directorReview(projectId, prompt)
      let attempts = 0
      const poll = async (): Promise<void> => {
        if (attempts++ > 20) { setDirectorLoading(false); return }
        await new Promise(r => setTimeout(r, 1500))
        const proj = await projectsApi.get(projectId)
        if (proj.director_report) {
          try { setDirectorReport(JSON.parse(proj.director_report)); setDirectorLoading(false) }
          catch { poll() }
        } else { poll() }
      }
      poll()
    } catch (e) { console.error(e); setDirectorLoading(false) }
  }

  const handleDirectorAction = async (action: string, scenesAffected: number[], suggestion: string) => {
    setShowDirector(false)
    const affectedIds = scenesAffected.map(idx => scenes[idx - 1]?.id).filter(Boolean) as string[]
    if (action === 'regen_script' || action === 'adjust_tone') {
      for (const sid of affectedIds) {
        await scenesApi.regenerate({ project_id: projectId, scene_id: sid, regenerate_script: true, edit_instruction: suggestion })
      }
      handleRegenStart()
    } else if (action === 'split' && affectedIds[0]) {
      await scenesApi.split(affectedIds[0], -1)
      handleRegenStart()
    }
    loadData(true)
  }

  const handleSuggestionAction = async (suggestion: Suggestion) => {
    const scene = scenes.find(s => s.id === suggestion.scene_id)
    if (!scene) return
    if (suggestion.action === 'split') {
      await handleSplit(suggestion.scene_id)
    } else if (suggestion.action === 'regen_script') {
      await scenesApi.regenerate({ project_id: projectId, scene_id: suggestion.scene_id, regenerate_script: true, edit_instruction: suggestion.message })
      handleRegenStart()
    } else if (suggestion.action === 'review_facts') {
      handleSceneSelect(scene)
    }
    setSuggestions(prev => prev.filter(s => s !== suggestion))
  }

  if (loading) return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#E63946' }} />
        <p className="text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>Loading…</p>
      </div>
    </div>
  )

  const isProcessing = project?.status === 'processing' ||
    scenes.some(s => s.status === 'processing' || s.status === 'pending')
  const doneCount = scenes.filter(s => s.status === 'ready').length
  const hasReady  = scenes.some(s => s.image_url || s.video_url)
  const adjacentScene = selectedScene
    ? scenes.find(s => s.order_index === (selectedScene.order_index + 1))
    : null
  const activeSuggestions = suggestions.filter(s => scenes.some(sc => sc.id === s.scene_id))

  return (
    <div className="h-screen bg-[#0A0A0A] flex flex-col overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 flex items-center gap-3 px-4 h-12 border-b"
        style={{ background: '#0D0D0D', borderColor: 'rgba(255,255,255,0.06)' }}>

        <Link href="/dashboard" className="p-1 rounded transition-colors flex-shrink-0"
          style={{ color: 'rgba(255,255,255,0.3)' }}>
          <ChevronLeft className="w-4 h-4" />
        </Link>

        <div className="w-px h-4 flex-shrink-0" style={{ background: 'rgba(255,255,255,0.08)' }} />

        <div className="flex items-center gap-2 flex-shrink-0 min-w-0">
          <div className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0"
            style={{ background: '#E63946' }}>
            <Film className="w-3 h-3 text-white" />
          </div>
          {renaming ? (
            <RenameInput value={project?.title || ''} onSave={handleRename} onCancel={() => setRenaming(false)} />
          ) : (
            <div className="flex items-center gap-2 min-w-0 group">
              <span className="font-semibold text-sm text-white truncate max-w-[200px]">{project?.title}</span>
              <button onClick={() => setRenaming(true)} className="p-0.5 rounded flex-shrink-0 opacity-0 group-hover:opacity-60 transition-opacity"
                style={{ color: 'rgba(255,255,255,0.4)' }}>
                <Pencil className="w-3 h-3" />
              </button>
              {project && <StatusPill status={project.status} />}
            </div>
          )}
        </div>

        {/* Processing indicator */}
        {isProcessing && (
          <div className="flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-full flex-shrink-0"
            style={{ color: '#facc15', background: 'rgba(250,204,21,0.08)', border: '1px solid rgba(250,204,21,0.15)' }}>
            <Loader2 className="w-3 h-3 animate-spin" />
            {doneCount}/{scenes.length} ready
          </div>
        )}

        {activeSuggestions.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-full flex-shrink-0"
            style={{ color: '#facc15', background: 'rgba(250,204,21,0.06)', border: '1px solid rgba(250,204,21,0.15)' }}>
            <Zap className="w-3 h-3" />
            {activeSuggestions.length} suggestions
          </div>
        )}

        <div className="flex-1" />

        {/* Director review */}
        {scenes.length > 0 && doneCount > 0 && (
          <button onClick={handleDirectorReview}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all flex-shrink-0"
            style={{ background: 'rgba(230,57,70,0.08)', border: '1px solid rgba(230,57,70,0.2)', color: '#E63946' }}>
            <Bot className="w-3.5 h-3.5" /> Scene Director
          </button>
        )}

        {/* Batch regen */}
        {scenes.length > 0 && (
          <div className="relative flex-shrink-0">
            <button onClick={() => setShowBatchMenu(b => !b)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}>
              <LayoutGrid className="w-3.5 h-3.5" /> Batch
            </button>
            <AnimatePresence>
              {showBatchMenu && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                  className="absolute right-0 top-9 z-50 rounded-xl py-2 w-52 shadow-xl"
                  style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <p className="text-[10px] font-mono px-3 pb-2" style={{ color: 'rgba(255,255,255,0.3)' }}>ALL SCENES</p>
                  {[
                    { label: 'Regenerate All Scripts', flags: { regenerate_script: true } },
                    { label: 'Regenerate All Images',  flags: { regenerate_image: true } },
                    { label: 'Regenerate All Voices',  flags: { regenerate_voice: true } },
                    { label: 'Regenerate All Videos',  flags: { regenerate_video: true } },
                    { label: 'Full Pipeline Rerun',    flags: { regenerate_script: true, regenerate_visual: true, regenerate_image: true, regenerate_voice: true, regenerate_video: true } },
                  ].map(({ label, flags }) => (
                    <button key={label} onClick={() => handleBatchRegen(flags)}
                      className="w-full text-left px-3 py-2 text-sm transition-colors"
                      style={{ color: 'rgba(255,255,255,0.7)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(230,57,70,0.08)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      {label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        <button onClick={() => loadData(false)} disabled={refreshing}
          className="p-1.5 rounded-lg transition-all disabled:opacity-40 flex-shrink-0"
          style={{ color: 'rgba(255,255,255,0.3)' }}>
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>

        {hasReady && (
          <button onClick={() => setShowExport(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}>
            <Download className="w-3.5 h-3.5" /> Export
          </button>
        )}

        <button onClick={() => setShowUpload(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white flex-shrink-0"
          style={{ background: '#E63946' }}>
          <Upload className="w-3.5 h-3.5" /> Upload
        </button>
      </header>

      {/* ── Workspace ──────────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">

        {/* Left — Scene list */}
        <div className="w-52 flex-shrink-0 border-r overflow-y-auto"
          style={{ borderColor: 'rgba(255,255,255,0.06)', background: '#0D0D0D' }}>
          <div className="px-3 py-2 flex items-center justify-between sticky top-0 z-10"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: '#0D0D0D' }}>
            <span className="text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.25)' }}>
              SCENES ({scenes.length})
            </span>
            {isProcessing && (
              <span className="text-[9px] font-mono animate-pulse" style={{ color: '#facc15' }}>
                {doneCount}/{scenes.length}
              </span>
            )}
          </div>
          <SceneList
            scenes={scenes}
            selectedId={selectedScene?.id || null}
            onSelect={handleSceneSelect}
            onReorder={handleReorder}
            onRetry={handleRetry}
            onDelete={handleDelete}
            onSplit={(scene) => handleSplit(scene.id)}
            onMerge={(scene) => handleMerge(scene.id)}
            suggestions={activeSuggestions}
          />
        </div>

        {/* Middle — Editor */}
        <div className="flex-1 overflow-y-auto" style={{ padding: '20px 24px' }}>
          {selectedScene ? (
            <div className="space-y-5">
              <PipelineGraph scene={selectedScene} />

              {activeSuggestions.filter(s => s.scene_id === selectedScene.id).length > 0 && (
                <SuggestionsBar
                  suggestions={activeSuggestions.filter(s => s.scene_id === selectedScene.id)}
                  onDismiss={idx => {
                    const sceneSugs = activeSuggestions.filter(s => s.scene_id === selectedScene.id)
                    setSuggestions(prev => prev.filter(s => s !== sceneSugs[idx]))
                  }}
                  onAction={handleSuggestionAction}
                />
              )}

              <SceneEditor
                scene={selectedScene}
                projectTone={project?.tone}
                projectDepth={project?.depth}
                onUpdate={handleSceneUpdate}
                onRegenStart={handleRegenStart}
              />
            </div>
          ) : scenes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-8">
              {isProcessing ? (
                <>
                  <div className="relative mb-5">
                    <div className="w-14 h-14 rounded-full flex items-center justify-center"
                      style={{ background: 'rgba(250,204,21,0.08)', border: '1px solid rgba(250,204,21,0.15)' }}>
                      <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#facc15' }} />
                    </div>
                    <motion.div className="absolute inset-0 rounded-full"
                      animate={{ scale: [1, 1.4], opacity: [0.3, 0] }}
                      transition={{ repeat: Infinity, duration: 1.5 }}
                      style={{ border: '1px solid rgba(250,204,21,0.4)' }} />
                  </div>
                  <h3 className="font-semibold text-lg text-white mb-2">Pipeline running…</h3>
                  <p className="text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>Scenes will appear shortly</p>
                </>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-xl mb-5 flex items-center justify-center"
                    style={{ background: 'rgba(230,57,70,0.08)', border: '1px solid rgba(230,57,70,0.15)' }}>
                    <Sparkles className="w-6 h-6" style={{ color: '#E63946' }} />
                  </div>
                  <h3 className="font-semibold text-lg text-white mb-2">Ready to generate</h3>
                  <p className="text-sm mb-5" style={{ color: 'rgba(255,255,255,0.3)' }}>Upload a document to start the pipeline</p>
                  <button onClick={() => setShowUpload(true)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm"
                    style={{ background: '#E63946' }}>
                    <Upload className="w-4 h-4" /> Upload Document
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center">
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.2)' }}>← Select a scene</p>
            </div>
          )}
        </div>

        {/* Right — Media + AI Chat panel */}
        <div className="w-72 flex-shrink-0 border-l flex flex-col overflow-hidden"
          style={{ borderColor: 'rgba(255,255,255,0.06)', background: '#0D0D0D' }}>
          {selectedScene ? (
            <MediaPreview scene={selectedScene} />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
              <Film className="w-7 h-7 mb-2" style={{ color: 'rgba(255,255,255,0.05)' }} />
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.1)' }}>Select a scene</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Modals ──────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showUpload && (
          <UploadPanel projectId={projectId}
            onUploadComplete={() => { setShowUpload(false); handleRegenStart(); loadData(true) }}
            onClose={() => setShowUpload(false)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showExport && project && (
          <ExportModal scenes={scenes} project={project} onClose={() => setShowExport(false)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showDirector && (
          <DirectorPanel
            report={directorReport}
            scenes={scenes}
            onClose={() => setShowDirector(false)}
            onApplyAction={handleDirectorAction}
            loading={directorLoading}
            onRunCheck={handleDirectorReview}
          />
        )}
      </AnimatePresence>

      {showBatchMenu && <div className="fixed inset-0 z-40" onClick={() => setShowBatchMenu(false)} />}
    </div>
  )
}
