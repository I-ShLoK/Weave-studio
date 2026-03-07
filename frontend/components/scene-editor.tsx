'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  RotateCcw, Save, ChevronDown, ChevronUp, History, Check,
  AlertTriangle, Minus, RefreshCw, Loader2, X, Clock, Wand2,
  GitCompare, Cpu, Split, Merge, Pencil, BookOpen
} from 'lucide-react'
import {
  scenesApi, type Scene, type SceneVersion, type PipelineLogEntry,
  TONE_OPTIONS, DEPTH_OPTIONS, VOICE_OPTIONS, SCENE_TYPE_CONFIG, computeDiff
} from '@/lib/api'

interface SceneEditorProps {
  scene: Scene
  projectTone?: string
  projectDepth?: string
  onUpdate: (scene: Scene) => void
  onRegenStart?: () => void
  onSplit?: (sceneId: string) => void
  onMerge?: (sceneId: string) => void
  adjacentScene?: Scene | null
}

// ── Fact check badge ──────────────────────────────────────────────────────────
function FactBadge({ item }: { item: { claim: string; verdict: string; confidence: number } }) {
  const [expanded, setExpanded] = useState(false)
  const cfg = {
    supported:   { bg: 'rgba(74,222,128,0.08)',  border: 'rgba(74,222,128,0.2)',  text: '#4ade80', icon: <Check className="w-3.5 h-3.5 flex-shrink-0" />,          label: 'Supported' },
    inferred:    { bg: 'rgba(250,204,21,0.08)',   border: 'rgba(250,204,21,0.2)',  text: '#facc15', icon: <Minus className="w-3.5 h-3.5 flex-shrink-0" />,          label: 'Inferred' },
    unsupported: { bg: 'rgba(230,57,70,0.08)',    border: 'rgba(230,57,70,0.2)',   text: '#E63946', icon: <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />,  label: 'Not in source' },
  }
  const c = cfg[item.verdict as keyof typeof cfg] || cfg.inferred
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${c.border}`, background: c.bg }}>
      <button className="w-full flex items-center gap-3 px-3 py-2.5 text-left" onClick={() => setExpanded(e => !e)}>
        <span style={{ color: c.text }}>{c.icon}</span>
        <span className="flex-1 text-xs font-medium text-white truncate">{item.claim}</span>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded flex-shrink-0"
          style={{ background: 'rgba(255,255,255,0.06)', color: c.text }}>{c.label}</span>
        {expanded
          ? <ChevronUp className="w-3 h-3 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.3)' }} />
          : <ChevronDown className="w-3 h-3 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.3)' }} />}
      </button>
      {expanded && (
        <div className="px-3 pb-2.5 pt-0 text-xs" style={{ color: 'rgba(255,255,255,0.45)', borderTop: `1px solid ${c.border}` }}>
          <p className="pt-2 leading-relaxed italic">"{item.claim}"</p>
          <p className="mt-1.5 font-mono text-[10px]" style={{ color: 'rgba(255,255,255,0.25)' }}>
            Confidence: {Math.round(item.confidence * 100)}%
          </p>
        </div>
      )}
    </div>
  )
}

// ── Diff viewer ────────────────────────────────────────────────────────────────
function DiffViewer({ oldText, newText, onClose }: { oldText: string; newText: string; onClose: () => void }) {
  const diffs = computeDiff(oldText, newText)
  const added = diffs.filter(d => d.type === 'added').length
  const removed = diffs.filter(d => d.type === 'removed').length

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}>
      <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
        className="w-full max-w-2xl rounded-2xl overflow-hidden"
        style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', maxHeight: '80vh' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4" style={{ color: '#E63946' }} />
            <h3 className="font-semibold text-white">Script Changes</h3>
            <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: 'rgba(74,222,128,0.12)', color: '#4ade80' }}>+{added}</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: 'rgba(230,57,70,0.12)', color: '#E63946' }}>-{removed}</span>
          </div>
          <button onClick={onClose} style={{ color: 'rgba(255,255,255,0.4)' }}><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto p-5 space-y-2" style={{ maxHeight: 'calc(80vh - 64px)' }}>
          {diffs.map((d, i) => (
            <div key={i} className="text-sm leading-relaxed px-3 py-2 rounded-lg"
              style={{
                background: d.type === 'added' ? 'rgba(74,222,128,0.08)'
                          : d.type === 'removed' ? 'rgba(230,57,70,0.08)'
                          : 'transparent',
                border: d.type === 'added' ? '1px solid rgba(74,222,128,0.15)'
                       : d.type === 'removed' ? '1px solid rgba(230,57,70,0.15)'
                       : '1px solid transparent',
                color: d.type === 'added' ? '#4ade80'
                     : d.type === 'removed' ? '#E63946'
                     : 'rgba(255,255,255,0.5)',
                textDecoration: d.type === 'removed' ? 'line-through' : 'none',
              }}>
              {d.type !== 'same' && (
                <span className="mr-2 font-mono text-xs">{d.type === 'added' ? '+' : '−'}</span>
              )}
              {d.text}
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  )
}

// ── Version History ───────────────────────────────────────────────────────────
function HistoryDrawer({ sceneId, onClose, onRestore }: { sceneId: string; onClose: () => void; onRestore: () => void }) {
  const [versions, setVersions] = useState<SceneVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [restoring, setRestoring] = useState<string | null>(null)

  useEffect(() => {
    scenesApi.getHistory(sceneId).then(v => { setVersions(v); setLoading(false) })
  }, [sceneId])

  const stageCfg: Record<string, { color: string; bg: string }> = {
    script:        { color: '#E63946', bg: 'rgba(230,57,70,0.15)' },
    visual_prompt: { color: '#a78bfa', bg: 'rgba(167,139,250,0.15)' },
    image:         { color: '#38bdf8', bg: 'rgba(56,189,248,0.15)' },
    audio:         { color: '#4ade80', bg: 'rgba(74,222,128,0.15)' },
    video:         { color: '#fb923c', bg: 'rgba(251,146,60,0.15)' },
  }

  const handleRestore = async (versionId: string) => {
    setRestoring(versionId)
    try { await scenesApi.restoreVersion(sceneId, versionId); onRestore(); onClose() }
    catch (e) { console.error(e) }
    finally { setRestoring(null) }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-4 sm:pb-0"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
        className="w-full max-w-lg rounded-2xl overflow-hidden"
        style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', maxHeight: '70vh' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex items-center gap-2">
            <History className="w-4 h-4" style={{ color: '#E63946' }} />
            <h3 className="font-semibold text-white">Version History</h3>
          </div>
          <button onClick={onClose} style={{ color: 'rgba(255,255,255,0.4)' }}><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto" style={{ maxHeight: 'calc(70vh - 60px)' }}>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'rgba(255,255,255,0.3)' }} />
            </div>
          ) : versions.length === 0 ? (
            <div className="text-center py-12">
              <Clock className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgba(255,255,255,0.1)' }} />
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>No version history yet</p>
            </div>
          ) : (
            <div className="p-4 space-y-2">
              {versions.map(v => {
                const cfg = stageCfg[v.stage] || { color: '#888', bg: 'rgba(255,255,255,0.08)' }
                const preview = v.content?.startsWith('http')
                  ? '🔗 Media file'
                  : v.content?.slice(0, 80) + (v.content && v.content.length > 80 ? '…' : '')
                return (
                  <div key={String(v.id)} className="rounded-xl overflow-hidden"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <div className="flex items-center gap-3 p-3">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded flex-shrink-0"
                        style={{ background: cfg.bg, color: cfg.color }}>{v.stage}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white truncate">{preview}</p>
                        <p className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
                          {new Date(v.created_at).toLocaleString()}
                        </p>
                      </div>
                      <button onClick={() => handleRestore(String(v.id))} disabled={!!restoring}
                        className="flex items-center gap-1 text-xs px-3 py-1.5 rounded flex-shrink-0 disabled:opacity-40 transition-all"
                        style={{ background: 'rgba(230,57,70,0.12)', color: '#E63946', border: '1px solid rgba(230,57,70,0.2)' }}>
                        {restoring === String(v.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                        Restore
                      </button>
                    </div>
                    {v.instruction && (
                      <div className="px-3 pb-2.5 text-[10px] font-mono"
                        style={{ color: 'rgba(255,255,255,0.3)', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <span className="mt-2 block">✏️ "{v.instruction}"</span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

// ── AI Reasoning log ──────────────────────────────────────────────────────────
function ReasoningLog({ logs }: { logs: PipelineLogEntry[] }) {
  const agentColors: Record<string, string> = {
    'Parser Agent': '#38bdf8', 'Planner Agent': '#a78bfa', 'Script Agent': '#E63946',
    'Visual Agent': '#fb923c', 'Image Agent': '#facc15', 'Voice Agent': '#4ade80',
    'Video Agent': '#f472b6', 'Fact Checker Agent': '#34d399',
  }
  return (
    <div className="space-y-2">
      {logs.map((log, i) => {
        const color = agentColors[log.stage] || '#888'
        return (
          <div key={i} className="flex gap-3 p-3 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="flex-shrink-0 w-1.5 rounded-full mt-1 self-stretch" style={{ background: color, opacity: 0.6 }} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-mono font-semibold" style={{ color }}>{log.stage}</span>
                <span className="text-[9px] font-mono" style={{ color: 'rgba(255,255,255,0.2)' }}>
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>{log.reasoning}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Paragraph block script editor ─────────────────────────────────────────────
function ScriptBlocks({
  script, factChecks, onChange
}: {
  script: string
  factChecks: {claim: string; verdict: string; confidence: number}[]
  onChange: (s: string) => void
}) {
  // Split into paragraphs (by double newline or every 2-3 sentences)
  const splitIntoParagraphs = (text: string): string[] => {
    const byNewline = text.split(/\n{2,}/).filter(p => p.trim())
    if (byNewline.length >= 2) return byNewline

    // Split by sentences, group 2-3 per block
    const sents = text.match(/[^.!?]+[.!?]+/g) || [text]
    const groups: string[] = []
    for (let i = 0; i < sents.length; i += 2) {
      groups.push(sents.slice(i, i + 2).join(' ').trim())
    }
    return groups.length ? groups : [text]
  }

  const [blocks, setBlocks] = useState<string[]>(() => splitIntoParagraphs(script))
  const [editingIdx, setEditingIdx] = useState<number | null>(null)

  useEffect(() => {
    setBlocks(splitIntoParagraphs(script))
  }, [script])

  const updateBlock = (idx: number, value: string) => {
    const next = [...blocks]
    next[idx] = value
    setBlocks(next)
    onChange(next.join('\n\n'))
  }

  // Match fact checks to blocks
  const getBlockVerdict = (blockText: string): string => {
    const words = blockText.toLowerCase().split(' ')
    for (const fc of factChecks) {
      const claimWords = fc.claim.toLowerCase().split(' ')
      const overlap = claimWords.filter(w => words.includes(w)).length
      if (overlap >= 3) return fc.verdict
    }
    return 'none'
  }

  const verdictBorder: Record<string, string> = {
    supported:   'rgba(74,222,128,0.3)',
    inferred:    'rgba(250,204,21,0.25)',
    unsupported: 'rgba(230,57,70,0.35)',
    none:        'rgba(255,255,255,0.07)',
  }
  const verdictBg: Record<string, string> = {
    supported:   'rgba(74,222,128,0.03)',
    inferred:    'rgba(250,204,21,0.03)',
    unsupported: 'rgba(230,57,70,0.04)',
    none:        'transparent',
  }

  return (
    <div className="space-y-2">
      {blocks.map((block, idx) => {
        const verdict = getBlockVerdict(block)
        const isEditing = editingIdx === idx
        return (
          <div key={idx} className="rounded-xl overflow-hidden transition-all"
            style={{
              border: `1px solid ${isEditing ? 'rgba(230,57,70,0.3)' : verdictBorder[verdict]}`,
              background: isEditing ? 'rgba(230,57,70,0.04)' : verdictBg[verdict],
            }}>
            {isEditing ? (
              <div>
                <textarea
                  value={block}
                  onChange={e => updateBlock(idx, e.target.value)}
                  onBlur={() => setEditingIdx(null)}
                  autoFocus
                  rows={Math.max(3, Math.ceil(block.length / 80))}
                  className="w-full px-4 py-3 text-sm leading-relaxed focus:outline-none resize-none"
                  style={{ background: 'transparent', color: 'rgba(255,255,255,0.9)' }}
                />
              </div>
            ) : (
              <button className="w-full text-left px-4 py-3 group" onClick={() => setEditingIdx(idx)}>
                <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.75)' }}>{block}</p>
                <div className="flex items-center justify-between mt-2">
                  {verdict !== 'none' && (
                    <span className="text-[9px] font-mono" style={{
                      color: verdict === 'supported' ? '#4ade80'
                           : verdict === 'unsupported' ? '#E63946' : '#facc15'
                    }}>
                      {verdict === 'supported' ? '✓ supported' : verdict === 'unsupported' ? '⚠ not in source' : '~ inferred'}
                    </span>
                  )}
                  <span className="text-[9px] font-mono opacity-0 group-hover:opacity-100 transition-opacity ml-auto"
                    style={{ color: 'rgba(255,255,255,0.3)' }}>
                    <Pencil className="w-2.5 h-2.5 inline mr-1" />click to edit
                  </span>
                </div>
              </button>
            )}
          </div>
        )
      })}
      <button
        onClick={() => { const next = [...blocks, '']; setBlocks(next); onChange(next.join('\n\n')); setEditingIdx(next.length - 1) }}
        className="w-full py-2 rounded-xl text-xs transition-all"
        style={{ border: '1px dashed rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.25)' }}>
        + Add paragraph
      </button>
    </div>
  )
}

// ── Main Editor ───────────────────────────────────────────────────────────────
export function SceneEditor({ scene, projectTone, projectDepth, onUpdate, onRegenStart, onSplit, onMerge, adjacentScene }: SceneEditorProps) {
  const [script, setScript]               = useState(scene.script || '')
  const [visualPrompt, setVisualPrompt]   = useState(scene.visual_prompt || '')
  const [title, setTitle]                 = useState(scene.title || '')
  const [summary, setSummary]             = useState(scene.summary || '')
  const [editingTitle, setEditingTitle]   = useState(false)
  const [editingSummary, setEditingSummary] = useState(false)
  const [tone, setTone]                   = useState(scene.tone || projectTone || 'conversational')
  const [depth, setDepth]                 = useState(scene.depth || projectDepth || 'intermediate')
  const [voice, setVoice]                 = useState(scene.voice || 'nova')
  const [editInstruction, setEditInstruction] = useState('')
  const [saving, setSaving]               = useState(false)
  const [saved, setSaved]                 = useState(false)
  const [showHistory, setShowHistory]     = useState(false)
  const [showSource, setShowSource]       = useState(false)
  const [showReasoning, setShowReasoning] = useState(false)
  const [regenStages, setRegenStages]     = useState<Set<string>>(new Set())
  const [regenerating, setRegenerating]   = useState(false)
  const [diffData, setDiffData]           = useState<{old: string; new: string} | null>(null)
  const prevScriptRef = useRef(scene.script || '')

  useEffect(() => {
    setScript(scene.script || '')
    setVisualPrompt(scene.visual_prompt || '')
    setTitle(scene.title || '')
    setSummary(scene.summary || '')
    setTone(scene.tone || projectTone || 'conversational')
    setDepth(scene.depth || projectDepth || 'intermediate')
    setVoice(scene.voice || 'nova')
    prevScriptRef.current = scene.script || ''
  }, [scene.id])

  // Sync incoming prop updates (from polling) when user hasn't made local edits
  useEffect(() => {
    setScript(s => s === prevScriptRef.current ? (scene.script || '') : s)
    setVisualPrompt(scene.visual_prompt || '')
    setTitle(scene.title || '')
    setSummary(scene.summary || '')
    prevScriptRef.current = scene.script || ''
  }, [scene.script, scene.visual_prompt, scene.title, scene.summary])

  const factChecks = (() => {
    try { return scene.fact_check_result ? JSON.parse(scene.fact_check_result) : [] }
    catch { return [] }
  })()

  const logs: PipelineLogEntry[] = (() => {
    try { return scene.pipeline_log ? JSON.parse(scene.pipeline_log) : [] }
    catch { return [] }
  })()

  const typeConfig = SCENE_TYPE_CONFIG[scene.scene_type || 'narrative']
  const isDirty = script !== scene.script || visualPrompt !== scene.visual_prompt
    || title !== scene.title || summary !== scene.summary

  const handleSave = async () => {
    setSaving(true)
    try {
      const updated = await scenesApi.update(scene.project_id, scene.id, {
        script, visual_prompt: visualPrompt, tone, depth, voice, title, summary
      })
      onUpdate(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) { console.error(e) }
    finally { setSaving(false) }
  }

  const toggleStage = (stage: string) => {
    setRegenStages(prev => {
      const next = new Set(prev)
      next.has(stage) ? next.delete(stage) : next.add(stage)
      return next
    })
  }

  const handleRegen = async () => {
    if (!regenStages.size) return
    setRegenerating(true)
    onRegenStart?.()   // ← tell parent to start polling immediately
    const prevScript = scene.script || ''
    try {
      const flags: Record<string, boolean> = {}
      regenStages.forEach(s => { flags[s] = true })
      await scenesApi.regenerate({
        project_id: scene.project_id, scene_id: scene.id,
        regenerate_script: !!flags.script,
        regenerate_visual: !!flags.visual,
        regenerate_image:  !!flags.image,
        regenerate_voice:  !!flags.voice,
        regenerate_video:  !!flags.video,
        edit_instruction:  editInstruction.trim(),
      })
      setRegenStages(new Set())
      setEditInstruction('')

      const poll = async (attempts = 0): Promise<void> => {
        if (attempts > 60) { setRegenerating(false); return }
        await new Promise(r => setTimeout(r, 2000))
        const scenes = await scenesApi.list(scene.project_id)
        const updated = scenes.find(s => s.id === scene.id)
        if (updated) {
          if (updated.status === 'ready' || updated.status === 'error') {
            onUpdate(updated)
            setRegenerating(false)
            // Show diff if script changed
            if (updated.script && updated.script !== prevScript && flags.script) {
              setDiffData({ old: prevScript, new: updated.script })
            }
          } else { poll(attempts + 1) }
        }
      }
      poll()
    } catch (e) { console.error(e); setRegenerating(false) }
  }

  const confDot = (score?: number) => {
    if (!score) return null
    const color = score >= 0.8 ? '#4ade80' : score >= 0.5 ? '#facc15' : '#E63946'
    return <span className="inline-block w-2 h-2 rounded-full ml-1.5 flex-shrink-0"
      style={{ background: color }} title={`Confidence: ${Math.round(score * 100)}%`} />
  }

  const stages = [
    { key: 'script', label: 'Script' },
    { key: 'visual', label: 'Visual' },
    { key: 'image',  label: 'Image' },
    { key: 'voice',  label: 'Voice' },
    { key: 'video',  label: 'Video' },
  ]

  return (
    <div className="space-y-5">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold text-white"
            style={{ background: '#E63946' }}>
            {String(scene.order_index + 1).padStart(2, '0')}
          </span>
          <div className="flex-1 min-w-0">
            {editingTitle ? (
              <input value={title} onChange={e => setTitle(e.target.value)}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={e => { if (e.key === 'Enter') setEditingTitle(false) }}
                autoFocus
                className="text-base font-semibold text-white bg-transparent border-b focus:outline-none w-full"
                style={{ borderColor: 'rgba(230,57,70,0.4)' }} />
            ) : (
              <button className="text-base font-semibold text-white text-left group flex items-center gap-1.5 hover:opacity-80"
                onClick={() => setEditingTitle(true)}>
                {title || scene.title}
                <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity flex-shrink-0" />
              </button>
            )}
            <div className="flex items-center gap-2 mt-0.5">
              {scene.source_index !== undefined && scene.source_total && (
                <span className="text-[10px] font-mono" style={{ color: 'rgba(139,92,246,0.8)' }}>
                  §{scene.source_index + 1}/{scene.source_total}
                </span>
              )}
              {typeConfig && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{ background: typeConfig.bg, color: typeConfig.color }}>
                  {typeConfig.icon} {typeConfig.label}
                </span>
              )}
              {scene.image_source === 'extracted' && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{ background: 'rgba(74,222,128,0.1)', color: '#4ade80' }}>
                  📄 From doc
                </span>
              )}
              {scene.image_source === 'diagram' && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                  style={{ background: 'rgba(167,139,250,0.1)', color: '#a78bfa' }}>
                  🔷 Diagram
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {logs.length > 0 && (
            <button onClick={() => setShowReasoning(s => !s)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all"
              style={{
                background: showReasoning ? 'rgba(56,189,248,0.1)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${showReasoning ? 'rgba(56,189,248,0.3)' : 'rgba(255,255,255,0.08)'}`,
                color: showReasoning ? '#38bdf8' : 'rgba(255,255,255,0.4)',
              }}>
              <Cpu className="w-3 h-3" /> AI Log
            </button>
          )}
          <button onClick={() => setShowHistory(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.4)' }}>
            <History className="w-3 h-3" /> History
          </button>
          {isDirty && (
            <button onClick={handleSave} disabled={saving}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-all disabled:opacity-50"
              style={{ background: saved ? 'rgba(74,222,128,0.15)' : '#E63946', color: 'white' }}>
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : saved ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
              {saving ? 'Saving…' : saved ? 'Saved' : 'Save'}
            </button>
          )}
        </div>
      </div>

      {/* AI Reasoning Log */}
      <AnimatePresence>
        {showReasoning && logs.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <div className="rounded-xl p-3" style={{ background: 'rgba(56,189,248,0.04)', border: '1px solid rgba(56,189,248,0.12)' }}>
              <p className="text-[10px] font-mono tracking-widest mb-3" style={{ color: '#38bdf8' }}>
                AGENT REASONING LOG
              </p>
              <ReasoningLog logs={logs} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editable summary */}
      {editingSummary ? (
        <textarea value={summary} onChange={e => setSummary(e.target.value)}
          onBlur={() => setEditingSummary(false)} autoFocus rows={2}
          className="w-full text-sm leading-relaxed px-3 py-2 rounded-lg focus:outline-none resize-none"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(230,57,70,0.2)', color: 'rgba(255,255,255,0.7)' }} />
      ) : summary ? (
        <button className="text-sm leading-relaxed text-left w-full group flex items-start gap-2"
          style={{ color: 'rgba(255,255,255,0.4)' }}
          onClick={() => setEditingSummary(true)}>
          <span className="flex-1">{summary}</span>
          <Pencil className="w-3 h-3 mt-0.5 flex-shrink-0 opacity-0 group-hover:opacity-40 transition-opacity" />
        </button>
      ) : null}

      {/* Tone / Depth / Voice */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'TONE',  value: tone,  setter: setTone,  options: TONE_OPTIONS },
          { label: 'DEPTH', value: depth, setter: setDepth, options: DEPTH_OPTIONS },
          { label: 'VOICE', value: voice, setter: setVoice, options: VOICE_OPTIONS },
        ].map(({ label, value, setter, options }) => (
          <div key={label}>
            <label className="text-[10px] font-mono tracking-widest block mb-1" style={{ color: 'rgba(255,255,255,0.25)' }}>{label}</label>
            <select value={value} onChange={e => setter(e.target.value)}
              className="w-full text-xs rounded-lg px-2.5 py-2 focus:outline-none"
              style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)' }}>
              {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        ))}
      </div>

      <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)' }} />

      {/* Script — paragraph blocks */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <label className="text-[10px] font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>NARRATION SCRIPT</label>
          {confDot(scene.script_confidence)}
          {scene.script_confidence && (
            <span className="text-[9px] font-mono" style={{ color: 'rgba(255,255,255,0.2)' }}>
              {Math.round((scene.script_confidence || 0) * 100)}% confidence
            </span>
          )}
        </div>
        <ScriptBlocks script={script} factChecks={factChecks} onChange={setScript} />
      </div>

      {/* Fact checks */}
      {factChecks.length > 0 && (
        <div>
          <label className="text-[10px] font-mono tracking-widest block mb-2.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
            FACT CHECK AGENT · {factChecks.filter((f: any) => f.verdict === 'supported').length}/{factChecks.length} SUPPORTED
          </label>
          <div className="space-y-1.5">
            {factChecks.map((item: any, i: number) => <FactBadge key={i} item={item} />)}
          </div>
        </div>
      )}

      {/* Visual prompt */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <label className="text-[10px] font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>VISUAL PROMPT</label>
          {confDot(scene.visual_confidence)}
        </div>
        <textarea value={visualPrompt} onChange={e => setVisualPrompt(e.target.value)} rows={3}
          className="w-full rounded-xl px-4 py-3 text-xs font-mono leading-relaxed focus:outline-none resize-none transition-all"
          style={{ background: '#111', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.5)' }}
          onFocus={e => e.currentTarget.style.borderColor = 'rgba(230,57,70,0.3)'}
          onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'} />
      </div>

      {/* Source section */}
      {scene.source_text && (
        <div>
          <button onClick={() => setShowSource(s => !s)}
            className="flex items-center gap-2 text-xs w-full py-1.5 transition-all"
            style={{ color: 'rgba(139,92,246,0.55)' }}>
            <BookOpen className="w-3.5 h-3.5" />
            <span className="font-mono tracking-wider">SOURCE — SECTION {(scene.source_index || 0) + 1} OF {scene.source_total || 1}</span>
            {showSource ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
          </button>
          <AnimatePresence>
            {showSource && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                <p className="text-xs leading-relaxed p-3 rounded-xl mt-1"
                  style={{ background: 'rgba(139,92,246,0.04)', border: '1px solid rgba(139,92,246,0.1)', color: 'rgba(255,255,255,0.35)' }}>
                  {scene.source_text.slice(0, 600)}{scene.source_text.length > 600 ? '…' : ''}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Selective regen + edit instruction */}
      <div className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center gap-2 mb-3">
          <Wand2 className="w-3.5 h-3.5" style={{ color: '#E63946' }} />
          <p className="text-[10px] font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.3)' }}>AGENTIC EDIT</p>
        </div>

        {/* Edit instruction textarea */}
        <div className="mb-3">
          <textarea
            value={editInstruction}
            onChange={e => setEditInstruction(e.target.value)}
            rows={2}
            placeholder="Tell the AI what to change… e.g. 'Make this more formal and remove the water analogy'"
            className="w-full rounded-xl px-4 py-3 text-sm leading-relaxed focus:outline-none resize-none transition-all"
            style={{ background: '#111', border: '1px solid rgba(230,57,70,0.15)', color: 'rgba(255,255,255,0.8)',
                     '::placeholder': { color: 'rgba(255,255,255,0.2)' } } as any}
            onFocus={e => e.currentTarget.style.borderColor = 'rgba(230,57,70,0.4)'}
            onBlur={e => e.currentTarget.style.borderColor = 'rgba(230,57,70,0.15)'}
          />
          {editInstruction && (
            <p className="text-[10px] mt-1.5 font-mono" style={{ color: 'rgba(230,57,70,0.6)' }}>
              ✓ AI will apply this instruction during regeneration
            </p>
          )}
        </div>

        {/* Quick presets */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {[
            { label: '🎓 More formal', v: 'Rewrite in a more formal academic tone' },
            { label: '✨ Simpler',     v: 'Simplify — use shorter sentences and everyday language' },
            { label: '✂️ Shorter',     v: 'Make this 30% shorter while keeping all key points' },
            { label: '📊 Add data',    v: 'Include specific numbers or statistics from the source' },
          ].map(b => (
            <button key={b.label}
              onClick={() => { setEditInstruction(b.v); toggleStage('script') }}
              className="text-[11px] px-2.5 py-1 rounded-full transition-all"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.45)' }}>
              {b.label}
            </button>
          ))}
        </div>

        {/* Stage toggles */}
        <div className="flex gap-2 flex-wrap mb-3">
          {stages.map(s => (
            <button key={s.key} onClick={() => toggleStage(s.key)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              style={{
                background: regenStages.has(s.key) ? 'rgba(230,57,70,0.15)' : 'rgba(255,255,255,0.04)',
                border: regenStages.has(s.key) ? '1px solid rgba(230,57,70,0.4)' : '1px solid rgba(255,255,255,0.07)',
                color: regenStages.has(s.key) ? '#E63946' : 'rgba(255,255,255,0.4)',
              }}>
              {s.label}
            </button>
          ))}
        </div>

        {regenStages.size > 0 && (
          <p className="text-[10px] mb-3" style={{ color: 'rgba(255,255,255,0.25)' }}>
            Selecting Image or Voice will also regenerate Video automatically.
          </p>
        )}

        <button onClick={handleRegen} disabled={!regenStages.size || regenerating}
          className="w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-30"
          style={{ background: regenStages.size ? '#E63946' : 'rgba(255,255,255,0.04)', color: 'white' }}>
          {regenerating
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Agents working…</>
            : regenStages.size
              ? <><RefreshCw className="w-4 h-4" /> Regenerate {regenStages.size} stage{regenStages.size > 1 ? 's' : ''}{editInstruction ? ' with instruction' : ''}</>
              : 'Select stages above'}
        </button>
      </div>

      {/* Split / Merge */}
      <div className="flex gap-2">
        <button onClick={() => onSplit?.(scene.id)}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs transition-all"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.35)' }}>
          <Split className="w-3.5 h-3.5" /> Split Scene
        </button>
        {adjacentScene && (
          <button onClick={() => onMerge?.(scene.id)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs transition-all"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.35)' }}>
            <Merge className="w-3.5 h-3.5" /> Merge with Next
          </button>
        )}
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showHistory && (
          <HistoryDrawer sceneId={scene.id} onClose={() => setShowHistory(false)}
            onRestore={() => setShowHistory(false)} />
        )}
        {diffData && (
          <DiffViewer oldText={diffData.old} newText={diffData.new}
            onClose={() => setDiffData(null)} />
        )}
      </AnimatePresence>
    </div>
  )
}
