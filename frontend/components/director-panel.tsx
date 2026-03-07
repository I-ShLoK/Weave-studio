'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Loader2, Sparkles, ChevronDown, ChevronUp, Zap,
  AlertTriangle, CheckCircle2, Send, Shield, MessageSquare,
  BarChart2, Bot, ArrowRight
} from 'lucide-react'
import type { DirectorReport, DirectorIssue, Scene } from '@/lib/api'

interface DirectorPanelProps {
  report:          DirectorReport | null
  scenes:          Scene[]
  onClose:         () => void
  onApplyAction:   (action: string, scenesAffected: number[], suggestion: string) => void
  loading?:        boolean
  onRunCheck?:     (prompt: string) => void
}

const issueConfig: Record<string, { color: string; bg: string; border: string; icon: string }> = {
  pacing:             { color: '#facc15', bg: 'rgba(250,204,21,0.07)',  border: 'rgba(250,204,21,0.18)',  icon: '⏱' },
  tone_shift:         { color: '#fb923c', bg: 'rgba(251,146,60,0.07)',  border: 'rgba(251,146,60,0.18)',  icon: '🎭' },
  missing_visual:     { color: '#38bdf8', bg: 'rgba(56,189,248,0.07)',  border: 'rgba(56,189,248,0.18)',  icon: '🖼' },
  long_scene:         { color: '#E63946', bg: 'rgba(230,57,70,0.07)',   border: 'rgba(230,57,70,0.18)',   icon: '📏' },
  unsupported_claims: { color: '#f472b6', bg: 'rgba(244,114,182,0.07)', border: 'rgba(244,114,182,0.18)', icon: '⚠️' },
  redundancy:         { color: '#a78bfa', bg: 'rgba(167,139,250,0.07)', border: 'rgba(167,139,250,0.18)', icon: '🔁' },
  engagement:         { color: '#4ade80', bg: 'rgba(74,222,128,0.07)',  border: 'rgba(74,222,128,0.18)',  icon: '🎯' },
  clarity:            { color: '#38bdf8', bg: 'rgba(56,189,248,0.07)',  border: 'rgba(56,189,248,0.18)',  icon: '💡' },
}

const ACTION_LABELS: Record<string, string> = {
  split:         '✂️ Split scene',
  merge:         '🔗 Merge scenes',
  regen_script:  '✍️ Fix script',
  regen_visual:  '🖼 Fix visual',
  adjust_tone:   '🎭 Adjust tone',
  review_facts:  '🔍 Review facts',
}

const EVALUATIONS = [
  {
    id: 'quality',
    icon: <Sparkles className="w-4 h-4" />,
    label: 'Overall Quality & Flow',
    desc: 'Pacing, coherence, narrative structure',
    color: '#E63946',
    bg: 'rgba(230,57,70,0.07)',
    border: 'rgba(230,57,70,0.18)',
    prompt: 'Evaluate the overall quality, coherence, narrative flow, and pacing of all scenes. Identify issues and suggest concrete improvements.',
  },
  {
    id: 'facts',
    icon: <Shield className="w-4 h-4" />,
    label: 'Fact Accuracy',
    desc: 'Claims not backed by source material',
    color: '#f472b6',
    bg: 'rgba(244,114,182,0.07)',
    border: 'rgba(244,114,182,0.18)',
    prompt: 'Check all scenes for factual accuracy. Find claims that may not be supported by the source material and flag them.',
  },
  {
    id: 'tone',
    icon: <MessageSquare className="w-4 h-4" />,
    label: 'Tone & Style Consistency',
    desc: 'Inconsistent voice or register',
    color: '#fb923c',
    bg: 'rgba(251,146,60,0.07)',
    border: 'rgba(251,146,60,0.18)',
    prompt: 'Evaluate tone and style consistency across all scenes. Flag where the register, formality, or voice shifts unexpectedly.',
  },
  {
    id: 'engagement',
    icon: <BarChart2 className="w-4 h-4" />,
    label: 'Audience Engagement',
    desc: 'Hooks, transitions, retention signals',
    color: '#a78bfa',
    bg: 'rgba(167,139,250,0.07)',
    border: 'rgba(167,139,250,0.18)',
    prompt: 'Evaluate viewer engagement: opening hooks, scene transitions, call-to-actions, and whether the content holds attention throughout.',
  },
]

function IssueCard({ issue, scenes, onApply }: { issue: DirectorIssue; scenes: Scene[]; onApply: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const cfg = issueConfig[issue.type] || { color: '#facc15', bg: 'rgba(250,204,21,0.07)', border: 'rgba(250,204,21,0.18)', icon: '⚠️' }
  const affectedTitles = issue.scenes_affected.map(idx => scenes[idx - 1]?.title || `Scene ${idx}`).join(', ')

  return (
    <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${cfg.border}`, background: cfg.bg }}>
      <button className="w-full flex items-start gap-3 px-4 py-3 text-left" onClick={() => setExpanded(e => !e)}>
        <span className="text-base flex-shrink-0 mt-0.5">{cfg.icon}</span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white leading-snug">{issue.description}</p>
          <p className="text-xs mt-0.5" style={{ color: cfg.color }}>
            {issue.scenes_affected.length === 1 ? `Scene ${issue.scenes_affected[0]}` : `Scenes ${issue.scenes_affected.join(', ')}`}
            {affectedTitles && <span style={{ color: 'rgba(255,255,255,0.35)' }}> · {affectedTitles}</span>}
          </p>
        </div>
        {expanded
          ? <ChevronUp className="w-3.5 h-3.5 flex-shrink-0 mt-1" style={{ color: 'rgba(255,255,255,0.25)' }} />
          : <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 mt-1" style={{ color: 'rgba(255,255,255,0.25)' }} />}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} style={{ borderTop: `1px solid ${cfg.border}` }}>
            <div className="px-4 py-3 space-y-3">
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
                {issue.suggestion}
              </p>
              <button onClick={onApply}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                style={{ background: `${cfg.color}15`, color: cfg.color, border: `1px solid ${cfg.border}` }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = `${cfg.color}25`}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = `${cfg.color}15`}>
                <Zap className="w-3 h-3" />
                {ACTION_LABELS[issue.action] || 'Apply suggestion'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function DirectorPanel({ report, scenes, onClose, onApplyAction, loading, onRunCheck }: DirectorPanelProps) {
  const [view, setView]             = useState<'prompt'|'report'>('prompt')
  const [customInput, setCustomInput] = useState('')
  const [runningId, setRunningId]   = useState<string|null>(null)

  const issues       = report?.issues || []
  const confidence   = report?.confidence || 0
  const highPriority = issues.filter(i => ['unsupported_claims','long_scene','missing_visual'].includes(i.type))

  const handleRunPreset = (ev: typeof EVALUATIONS[0]) => {
    setRunningId(ev.id); setView('report')
    onRunCheck?.(ev.prompt)
    setTimeout(() => setRunningId(null), 800)
  }

  const handleCustom = () => {
    if (!customInput.trim()) return
    setView('report')
    onRunCheck?.(customInput.trim())
    setCustomInput('')
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <motion.div initial={{ y: 24, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0 }}
        className="w-full max-w-xl rounded-2xl overflow-hidden flex flex-col"
        style={{ background: '#0f0f13', border: '1px solid rgba(255,255,255,0.1)', maxHeight: '88vh' }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex-shrink-0 px-6 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(230,57,70,0.03)' }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(230,57,70,0.15)', border: '1px solid rgba(230,57,70,0.25)' }}>
              <Bot className="w-4 h-4" style={{ color: '#E63946' }} />
            </div>
            <div>
              <h2 className="font-semibold text-white text-sm">Scene Director</h2>
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                AI evaluation · {scenes.length} scene{scenes.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {report && (
              <div className="flex gap-0.5 rounded-lg overflow-hidden p-0.5" style={{ background: 'rgba(255,255,255,0.06)' }}>
                {(['prompt','report'] as const).map(v => (
                  <button key={v} onClick={() => setView(v)}
                    className="px-3 py-1 rounded-md text-xs transition-all capitalize"
                    style={{ background: view === v ? '#E63946' : 'transparent', color: view === v ? 'white' : 'rgba(255,255,255,0.4)' }}>
                    {v === 'prompt' ? 'Evaluate' : 'Report'}
                  </button>
                ))}
              </div>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg" style={{ color: 'rgba(255,255,255,0.3)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">

          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-16">
              <div className="relative mb-4">
                <div className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{ background: 'rgba(230,57,70,0.1)', border: '1px solid rgba(230,57,70,0.2)' }}>
                  <Loader2 className="w-5 h-5 animate-spin" style={{ color: '#E63946' }} />
                </div>
                <motion.div className="absolute inset-0 rounded-full"
                  animate={{ scale: [1,1.3], opacity: [0.3,0] }} transition={{ repeat: Infinity, duration: 1.5 }}
                  style={{ border: '1px solid #E63946' }} />
              </div>
              <p className="text-sm font-medium text-white mb-1">Scene Director analysing…</p>
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
                Reviewing {scenes.length} scenes
              </p>
            </div>
          )}

          {/* Evaluate view */}
          {!loading && view === 'prompt' && (
            <div className="p-5 space-y-4">
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.4)' }}>
                Pick a focus area or describe what you want the Scene Director to check.
              </p>

              <div className="space-y-2">
                {EVALUATIONS.map(ev => (
                  <button key={ev.id} onClick={() => handleRunPreset(ev)} disabled={!!runningId}
                    className="w-full rounded-xl p-3.5 text-left transition-all group disabled:opacity-60"
                    style={{ background: ev.bg, border: `1px solid ${ev.border}` }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.opacity = '0.85'}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.opacity = '1'}>
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: `${ev.color}20`, color: ev.color }}>
                        {ev.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white">{ev.label}</p>
                        <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.4)' }}>{ev.desc}</p>
                      </div>
                      {runningId === ev.id
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" style={{ color: ev.color }} />
                        : <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 opacity-0 group-hover:opacity-60 transition-opacity" style={{ color: ev.color }} />}
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
                <span className="text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.25)' }}>OR CUSTOM</span>
                <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
              </div>

              <div className="rounded-xl overflow-hidden"
                style={{ border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.02)' }}>
                <textarea
                  value={customInput}
                  onChange={e => setCustomInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleCustom() } }}
                  placeholder="e.g. Is scene 1 engaging enough? Does the conclusion feel strong for a technical audience?"
                  rows={3}
                  className="w-full text-xs bg-transparent px-4 pt-3 pb-2 resize-none focus:outline-none leading-relaxed"
                  style={{ color: 'rgba(255,255,255,0.75)' }}
                />
                <div className="flex justify-end px-3 pb-3">
                  <button onClick={handleCustom} disabled={!customInput.trim() || !!runningId}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-40"
                    style={{ background: '#E63946', color: 'white' }}>
                    <Send className="w-3 h-3" /> Evaluate
                  </button>
                </div>
              </div>

              {report && (
                <button onClick={() => setView('report')}
                  className="w-full rounded-xl p-3 flex items-center gap-3 transition-all"
                  style={{ background: 'rgba(74,222,128,0.05)', border: '1px solid rgba(74,222,128,0.15)' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(74,222,128,0.08)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'rgba(74,222,128,0.05)'}>
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" style={{ color: '#4ade80' }} />
                  <p className="text-xs text-left" style={{ color: 'rgba(255,255,255,0.6)' }}>
                    Last report: {issues.length} issue{issues.length !== 1 ? 's' : ''} found · Click to view
                  </p>
                  <ArrowRight className="w-3.5 h-3.5 ml-auto flex-shrink-0" style={{ color: 'rgba(255,255,255,0.3)' }} />
                </button>
              )}
            </div>
          )}

          {/* Report view */}
          {!loading && view === 'report' && report && (
            <div className="p-5 space-y-4">
              {/* Assessment */}
              <div className="rounded-xl p-4 space-y-3"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {issues.length === 0
                      ? <CheckCircle2 className="w-4 h-4" style={{ color: '#4ade80' }} />
                      : <AlertTriangle className="w-4 h-4" style={{ color: '#facc15' }} />}
                    <span className="text-[10px] font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.35)' }}>
                      OVERALL ASSESSMENT
                    </span>
                  </div>
                  <span className="text-xs font-mono" style={{ color: confidence >= 0.7 ? '#4ade80' : '#facc15' }}>
                    {Math.round(confidence * 100)}% confidence
                  </span>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.75)' }}>
                  {report.overall_assessment}
                </p>
                <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
                  <motion.div className="h-full rounded-full"
                    initial={{ width: 0 }} animate={{ width: `${confidence * 100}%` }}
                    transition={{ duration: 0.8, delay: 0.1 }}
                    style={{ background: confidence >= 0.7 ? '#4ade80' : '#facc15' }} />
                </div>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Scenes',   value: scenes.length,     color: '#38bdf8' },
                  { label: 'Issues',   value: issues.length,     color: issues.length > 0 ? '#facc15' : '#4ade80' },
                  { label: 'Critical', value: highPriority.length, color: highPriority.length > 0 ? '#E63946' : '#4ade80' },
                ].map(s => (
                  <div key={s.label} className="rounded-xl p-3 text-center"
                    style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
                    <p className="text-[9px] font-mono mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>{s.label.toUpperCase()}</p>
                  </div>
                ))}
              </div>

              {/* Issues */}
              {issues.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.25)' }}>
                    ISSUES FOUND
                  </p>
                  {issues.map((issue, i) => (
                    <IssueCard key={i} issue={issue} scenes={scenes}
                      onApply={() => onApplyAction(issue.action, issue.scenes_affected, issue.suggestion)} />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl p-5 text-center"
                  style={{ background: 'rgba(74,222,128,0.05)', border: '1px solid rgba(74,222,128,0.15)' }}>
                  <CheckCircle2 className="w-7 h-7 mx-auto mb-2" style={{ color: '#4ade80' }} />
                  <p className="text-sm font-semibold text-white mb-1">Looking good!</p>
                  <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    No issues found across {scenes.length} scenes.
                  </p>
                </div>
              )}

              <button onClick={() => setView('prompt')}
                className="w-full py-2 rounded-xl text-xs transition-all"
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.3)' }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.6)'}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.3)'}>
                ← Run another evaluation
              </button>
            </div>
          )}

          {/* No report yet */}
          {!loading && view === 'report' && !report && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.3)' }}>No report yet</p>
              <button onClick={() => setView('prompt')}
                className="text-xs px-4 py-2 rounded-lg"
                style={{ background: 'rgba(230,57,70,0.1)', color: '#E63946', border: '1px solid rgba(230,57,70,0.2)' }}>
                ← Choose an evaluation
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
