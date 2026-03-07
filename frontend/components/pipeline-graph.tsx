'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle2, Circle, Loader2, AlertCircle, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { Scene, PipelineLogEntry } from '@/lib/api'

const AGENTS = [
  { key: 'parser_done',  label: 'Parser Agent',  short: 'Parse',  color: '#38bdf8' },
  { key: 'planner_done', label: 'Planner Agent', short: 'Plan',   color: '#a78bfa' },
  { key: 'script_done',  label: 'Script Agent',  short: 'Script', color: '#E63946' },
  { key: 'visual_done',  label: 'Visual Agent',  short: 'Visual', color: '#fb923c' },
  { key: 'image_done',   label: 'Image Agent',   short: 'Image',  color: '#facc15' },
  { key: 'voice_done',   label: 'Voice Agent',   short: 'Voice',  color: '#4ade80' },
  { key: 'video_done',   label: 'Video Agent',   short: 'Video',  color: '#f472b6' },
] as const

interface PipelineGraphProps {
  scene?: Scene | null
  activeStages?: string[]
}

export function PipelineGraph({ scene, activeStages = [] }: PipelineGraphProps) {
  const [hoveredAgent, setHoveredAgent] = useState<string | null>(null)

  const getStatus = (key: string) => {
    if (!scene) return 'idle'
    if (activeStages.includes(key)) return 'active'
    if (scene[key as keyof Scene]) return 'done'
    if (scene.status === 'error') return 'error'
    return 'idle'
  }

  // Parse pipeline logs for tooltip
  const logs: PipelineLogEntry[] = (() => {
    try { return scene?.pipeline_log ? JSON.parse(scene.pipeline_log) : [] }
    catch { return [] }
  })()

  const getLogForAgent = (label: string) =>
    logs.find(l => l.stage.toLowerCase().includes(label.toLowerCase().split(' ')[0]))

  return (
    <div className="rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {/* DOC node */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)' }}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="rgba(255,255,255,0.4)" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <span className="text-[9px] font-mono" style={{ color: 'rgba(255,255,255,0.25)' }}>SOURCE</span>
        </div>

        {AGENTS.map((agent, i) => {
          const status = getStatus(agent.key)
          const log = getLogForAgent(agent.label)
          const isHovered = hoveredAgent === agent.key

          return (
            <div key={agent.key} className="flex items-center gap-1 flex-shrink-0">
              <ChevronRight className="w-3 h-3 flex-shrink-0" style={{
                color: status === 'done' ? `${agent.color}50` : 'rgba(255,255,255,0.1)'
              }} />

              <div className="relative flex flex-col items-center gap-1"
                onMouseEnter={() => setHoveredAgent(agent.key)}
                onMouseLeave={() => setHoveredAgent(null)}>

                <motion.div
                  animate={status === 'active' ? { scale: [1, 1.12, 1], opacity: [1, 0.8, 1] } : {}}
                  transition={{ repeat: Infinity, duration: 1.2 }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center cursor-default relative"
                  style={{
                    background: status === 'done' ? `${agent.color}18`
                              : status === 'active' ? `${agent.color}25`
                              : status === 'error' ? 'rgba(230,57,70,0.12)'
                              : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${
                      status === 'done' ? `${agent.color}40`
                      : status === 'active' ? `${agent.color}70`
                      : status === 'error' ? 'rgba(230,57,70,0.3)'
                      : 'rgba(255,255,255,0.08)'
                    }`,
                  }}>
                  {status === 'done' && <CheckCircle2 className="w-4 h-4" style={{ color: agent.color }} />}
                  {status === 'active' && <Loader2 className="w-4 h-4 animate-spin" style={{ color: agent.color }} />}
                  {status === 'error' && <AlertCircle className="w-4 h-4" style={{ color: '#E63946' }} />}
                  {status === 'idle' && <Circle className="w-4 h-4" style={{ color: 'rgba(255,255,255,0.15)' }} />}

                  {/* Pulse ring for active */}
                  {status === 'active' && (
                    <motion.div className="absolute inset-0 rounded-lg"
                      animate={{ scale: [1, 1.4], opacity: [0.4, 0] }}
                      transition={{ repeat: Infinity, duration: 1.2 }}
                      style={{ border: `1px solid ${agent.color}` }} />
                  )}
                </motion.div>

                <span className="text-[9px] font-mono" style={{
                  color: status === 'done' ? `${agent.color}` : status === 'active' ? agent.color : 'rgba(255,255,255,0.2)'
                }}>{agent.short.toUpperCase()}</span>

                {/* Reasoning tooltip */}
                <AnimatePresence>
                  {isHovered && log && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.95 }}
                      className="absolute bottom-full mb-2 z-50 w-56 rounded-xl p-3 text-left pointer-events-none"
                      style={{ background: '#1a1a1a', border: `1px solid ${agent.color}30`, left: '50%', transform: 'translateX(-50%)' }}>
                      <p className="text-[10px] font-mono mb-1" style={{ color: agent.color }}>{agent.label}</p>
                      <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>{log.reasoning}</p>
                      <p className="text-[9px] mt-1.5" style={{ color: 'rgba(255,255,255,0.2)' }}>
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
