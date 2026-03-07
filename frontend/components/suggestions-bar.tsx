'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Zap, ChevronDown, ChevronUp } from 'lucide-react'
import type { Suggestion } from '@/lib/api'

interface SuggestionsBarProps {
  suggestions: Suggestion[]
  onDismiss: (idx: number) => void
  onAction: (suggestion: Suggestion) => void
}

const typeConfig: Record<string, { icon: string; color: string; bg: string }> = {
  pacing:             { icon: '⏱', color: '#facc15', bg: 'rgba(250,204,21,0.08)' },
  unsupported_claims: { icon: '⚠️', color: '#E63946', bg: 'rgba(230,57,70,0.08)' },
  content_mismatch:   { icon: '📊', color: '#fb923c', bg: 'rgba(251,146,60,0.08)' },
  tone_shift:         { icon: '🎭', color: '#a78bfa', bg: 'rgba(167,139,250,0.08)' },
  redundancy:         { icon: '🔁', color: '#38bdf8', bg: 'rgba(56,189,248,0.08)' },
  missing_transition: { icon: '🔗', color: '#4ade80', bg: 'rgba(74,222,128,0.08)' },
}

const actionLabels: Record<string, string> = {
  split:         'Split scene',
  review_facts:  'Review facts',
  regen_script:  'Fix script',
  adjust_tone:   'Adjust tone',
  merge:         'Merge scenes',
}

export function SuggestionsBar({ suggestions, onDismiss, onAction }: SuggestionsBarProps) {
  const [expanded, setExpanded] = useState(true)

  if (suggestions.length === 0) return null

  const high = suggestions.filter(s => s.priority === 'high')
  const others = suggestions.filter(s => s.priority !== 'high')

  return (
    <div className="rounded-2xl overflow-hidden"
      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)' }}>

      {/* Header */}
      <button className="w-full flex items-center gap-3 px-4 py-3" onClick={() => setExpanded(e => !e)}>
        <div className="flex items-center gap-2 flex-1">
          <Zap className="w-3.5 h-3.5" style={{ color: '#facc15' }} />
          <span className="text-xs font-mono tracking-widest" style={{ color: 'rgba(255,255,255,0.5)' }}>
            AI SUGGESTIONS
          </span>
          <div className="flex gap-1">
            {high.length > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                style={{ background: 'rgba(230,57,70,0.12)', color: '#E63946' }}>
                {high.length} high
              </span>
            )}
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)' }}>
              {suggestions.length} total
            </span>
          </div>
        </div>
        {expanded
          ? <ChevronUp className="w-3.5 h-3.5" style={{ color: 'rgba(255,255,255,0.3)' }} />
          : <ChevronDown className="w-3.5 h-3.5" style={{ color: 'rgba(255,255,255,0.3)' }} />}
      </button>

      {/* Items */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="p-3 space-y-2">
              {suggestions.map((s, i) => {
                const cfg = typeConfig[s.type] || typeConfig.pacing
                return (
                  <motion.div key={i} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    className="flex items-start gap-3 px-3 py-2.5 rounded-xl"
                    style={{ background: cfg.bg, border: `1px solid ${cfg.color}20` }}>
                    <span className="text-base flex-shrink-0 mt-0.5">{cfg.icon}</span>
                    <p className="flex-1 text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.65)' }}>
                      {s.message}
                    </p>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {s.action && (
                        <button onClick={() => onAction(s)}
                          className="text-[10px] font-mono px-2 py-1 rounded-lg transition-all"
                          style={{ background: `${cfg.color}18`, color: cfg.color, border: `1px solid ${cfg.color}30` }}>
                          {actionLabels[s.action] || s.action}
                        </button>
                      )}
                      <button onClick={() => onDismiss(i)}
                        className="p-1 rounded transition-all" style={{ color: 'rgba(255,255,255,0.2)' }}>
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
