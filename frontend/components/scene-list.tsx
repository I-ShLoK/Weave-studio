'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence, Reorder } from 'framer-motion'
import {
  CheckCircle2, Loader2, AlertCircle, Clock, GripVertical,
  RefreshCw, MoreVertical, Trash2, Split, GitMerge
} from 'lucide-react'
import type { Scene } from '@/lib/api'
import { SCENE_TYPE_CONFIG } from '@/lib/api'

interface SceneListProps {
  scenes: Scene[]
  selectedId: string | null
  onSelect: (scene: Scene) => void
  onReorder?: (scenes: Scene[]) => void
  onRetry?: (scene: Scene) => void
  onDelete?: (scene: Scene) => void
  onSplit?: (scene: Scene) => void
  onMerge?: (scene: Scene) => void
  suggestions?: { scene_id: string; type: string; message: string; priority: string }[]
}

const STAGE_LABELS = [
  { key: 'parser_done',  label: 'Parsing' },
  { key: 'planner_done', label: 'Planning' },
  { key: 'script_done',  label: 'Scripting' },
  { key: 'visual_done',  label: 'Visuals' },
  { key: 'image_done',   label: 'Image' },
  { key: 'voice_done',   label: 'Voice' },
  { key: 'video_done',   label: 'Video' },
] as const

function StageBar({ scene }: { scene: Scene }) {
  const stageValues = [scene.parser_done, scene.planner_done, scene.script_done,
    scene.visual_done, scene.image_done, scene.voice_done, scene.video_done]
  const done = stageValues.filter(Boolean).length
  const pct = Math.round((done / stageValues.length) * 100)
  const isProcessing = scene.status === 'processing' || scene.status === 'pending'
  const color = scene.status === 'error' ? '#E63946' : scene.status === 'ready' ? '#4ade80' : '#facc15'

  // Find the active stage: first not-done stage when processing
  const activeStageLabel = isProcessing
    ? STAGE_LABELS.find((s) => !scene[s.key as keyof Scene])?.label ?? 'Processing'
    : null

  return (
    <div>
      <div className="mt-1.5 h-0.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
        <motion.div className="h-full rounded-full" style={{ background: color }}
          initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
      </div>
      {activeStageLabel && (
        <div className="flex items-center gap-1 mt-1">
          <span className="w-1 h-1 rounded-full animate-pulse flex-shrink-0" style={{ background: '#facc15' }} />
          <span className="text-[9px] font-mono" style={{ color: 'rgba(250,204,21,0.7)' }}>
            {activeStageLabel}…
          </span>
        </div>
      )}
    </div>
  )
}

function StatusIcon({ status }: { status: string }) {
  if (status === 'ready')     return <CheckCircle2 className="w-3 h-3 flex-shrink-0" style={{ color: '#4ade80' }} />
  if (status === 'processing' || status === 'pending')
                              return <Loader2 className="w-3 h-3 flex-shrink-0 animate-spin" style={{ color: '#facc15' }} />
  if (status === 'error')     return <AlertCircle className="w-3 h-3 flex-shrink-0" style={{ color: '#E63946' }} />
  return <Clock className="w-3 h-3 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.15)' }} />
}

function ContextMenu({ scene, nextScene, onDelete, onSplit, onMerge, onClose }: {
  scene: Scene
  nextScene?: Scene
  onDelete?: () => void
  onSplit?: () => void
  onMerge?: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  const items = [
    onSplit ? { icon: <Split className="w-3 h-3" />, label: 'Split scene', color: 'rgba(255,255,255,0.6)', action: onSplit } : null,
    onMerge && nextScene ? { icon: <GitMerge className="w-3 h-3" />, label: `Merge with next`, color: 'rgba(255,255,255,0.6)', action: onMerge } : null,
    'divider' as const,
    onDelete ? { icon: <Trash2 className="w-3 h-3" />, label: 'Delete scene', color: '#E63946', action: onDelete } : null,
  ].filter(Boolean)

  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: -4 }} transition={{ duration: 0.1 }}
      className="absolute right-1 top-7 z-50 w-44 rounded-xl py-1 shadow-2xl"
      style={{ background: '#1c1c1c', border: '1px solid rgba(255,255,255,0.12)' }}
      onClick={e => e.stopPropagation()}>
      {items.map((item, i) =>
        item === 'divider' ? (
          <div key={i} className="my-1" style={{ height: 1, background: 'rgba(255,255,255,0.07)' }} />
        ) : item ? (
          <button key={i} onClick={() => { item.action(); onClose() }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left transition-colors"
            style={{ color: item.color }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            {item.icon} {item.label}
          </button>
        ) : null
      )}
    </motion.div>
  )
}

export function SceneList({ scenes, selectedId, onSelect, onReorder, onRetry, onDelete, onSplit, onMerge, suggestions = [] }: SceneListProps) {
  const [dragging, setDragging] = useState(false)
  const [items, setItems] = useState<Scene[]>(scenes)
  const [openMenu, setOpenMenu] = useState<string | null>(null)

  if (!dragging && JSON.stringify(scenes.map(s => s.id)) !== JSON.stringify(items.map(s => s.id))) {
    setItems(scenes)
  }

  if (scenes.length === 0) return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <Loader2 className="w-5 h-5 animate-spin mb-2" style={{ color: 'rgba(255,255,255,0.1)' }} />
      <p className="text-xs" style={{ color: 'rgba(255,255,255,0.15)' }}>Generating…</p>
    </div>
  )

  const processingScenes = scenes.filter(s => s.status === 'processing' || s.status === 'pending')
  const readyScenes      = scenes.filter(s => s.status === 'ready')
  const isBatch          = processingScenes.length > 1

  return (
    <Reorder.Group axis="y" values={items} onReorder={v => { setItems(v); onReorder?.(v) }} className="py-1">
      {/* Batch progress banner */}
      <AnimatePresence>
        {isBatch && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mx-2 mb-1 px-2.5 py-2 rounded-lg"
            style={{ background: 'rgba(250,204,21,0.05)', border: '1px solid rgba(250,204,21,0.15)' }}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-mono" style={{ color: 'rgba(250,204,21,0.7)' }}>
                BATCH REGEN
              </span>
              <span className="text-[9px] font-mono" style={{ color: 'rgba(255,255,255,0.3)' }}>
                {readyScenes.length}/{scenes.length}
              </span>
            </div>
            <div className="h-0.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
              <motion.div className="h-full rounded-full" style={{ background: '#facc15' }}
                animate={{ width: `${Math.round((readyScenes.length / scenes.length) * 100)}%` }}
                transition={{ duration: 0.4 }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {items.map((scene, i) => {
          const isSelected = scene.id === selectedId
          const typeConfig = SCENE_TYPE_CONFIG[scene.scene_type || 'narrative']
          const sceneSugs = suggestions.filter(s => s.scene_id === scene.id)
          const hasHighSug = sceneSugs.some(s => s.priority === 'high')
          const nextScene = items[i + 1]

          return (
            <Reorder.Item key={scene.id} value={scene}
              onDragStart={() => setDragging(true)}
              onDragEnd={() => { setDragging(false); onReorder?.(items) }}
              initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8, height: 0 }} transition={{ delay: i * 0.02 }}>
              <div className="relative group" onClick={() => onSelect(scene)}>
                {/* Suggestion dot */}
                {sceneSugs.length > 0 && (
                  <div className="absolute top-2.5 right-7 w-1.5 h-1.5 rounded-full z-10"
                    style={{ background: hasHighSug ? '#E63946' : '#facc15' }} />
                )}

                <div className="flex items-start gap-2 px-2.5 py-2.5 cursor-pointer transition-all"
                  style={{
                    background: isSelected ? 'rgba(230,57,70,0.07)' : 'transparent',
                    borderLeft: `2px solid ${isSelected ? '#E63946' : 'transparent'}`,
                  }}>

                  <div className="flex-shrink-0 mt-0.5 cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-20 transition-opacity">
                    <GripVertical className="w-3 h-3 text-white" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <StatusIcon status={scene.status} />
                      <p className="text-xs font-medium truncate"
                        style={{ color: isSelected ? 'white' : 'rgba(255,255,255,0.7)' }}>
                        {scene.title || `Scene ${scene.order_index + 1}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 mb-1">
                      {scene.source_index !== undefined && scene.source_total && (
                        <p className="text-[9px] font-mono" style={{ color: 'rgba(139,92,246,0.6)' }}>
                          §{scene.source_index + 1}/{scene.source_total}
                        </p>
                      )}
                      {typeConfig && (
                        <span className="text-[9px] font-mono px-1 py-0.5 rounded"
                          style={{ background: typeConfig.bg, color: typeConfig.color }}>
                          {typeConfig.icon}
                        </span>
                      )}
                    </div>

                    {scene.summary && (
                      <p className="text-[10px] leading-snug line-clamp-2 mb-1"
                        style={{ color: 'rgba(255,255,255,0.2)' }}>
                        {scene.summary}
                      </p>
                    )}

                    <StageBar scene={scene} />

                    {scene.status === 'error' && onRetry && (
                      <button onClick={e => { e.stopPropagation(); onRetry(scene) }}
                        className="mt-1.5 flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded"
                        style={{ background: 'rgba(230,57,70,0.1)', color: '#E63946', border: '1px solid rgba(230,57,70,0.2)' }}>
                        <RefreshCw className="w-2.5 h-2.5" /> Retry
                      </button>
                    )}
                  </div>

                  {/* Context menu trigger */}
                  <button
                    onClick={e => { e.stopPropagation(); setOpenMenu(openMenu === scene.id ? null : scene.id) }}
                    className="flex-shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-40 hover:!opacity-100 transition-opacity mt-0.5"
                    style={{ color: 'rgba(255,255,255,0.5)' }}>
                    <MoreVertical className="w-3 h-3" />
                  </button>
                </div>

                {/* Context menu */}
                <AnimatePresence>
                  {openMenu === scene.id && (
                    <ContextMenu
                      scene={scene}
                      nextScene={nextScene}
                      onDelete={onDelete ? () => onDelete(scene) : undefined}
                      onSplit={onSplit ? () => onSplit(scene) : undefined}
                      onMerge={onMerge && nextScene ? () => onMerge(scene) : undefined}
                      onClose={() => setOpenMenu(null)}
                    />
                  )}
                </AnimatePresence>
              </div>
            </Reorder.Item>
          )
        })}
      </AnimatePresence>
    </Reorder.Group>
  )
}
