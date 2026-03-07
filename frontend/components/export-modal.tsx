'use client'

import { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Play, Pause, ChevronLeft, ChevronRight, Download, Film, ExternalLink, Loader2, Layers } from 'lucide-react'
import { projectsApi, type Scene, type Project } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

function resolveUrl(url?: string | null): string | undefined {
  if (!url) return undefined
  return url.startsWith('http') ? url : `${API_URL}${url}`
}

interface ExportModalProps {
  scenes: Scene[]
  project: Project
  onClose: () => void
}

export function ExportModal({ scenes, project, onClose }: ExportModalProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [playing, setPlaying]         = useState(false)
  const [stitching, setStitching]     = useState(false)
  const [stitchUrl, setStitchUrl]     = useState(project.export_url || '')
  const [stitchStatus, setStitchStatus] = useState(project.export_status || '')
  const videoRef = useRef<HTMLVideoElement>(null)

  const readyScenes = scenes.filter(s => s.image_url || s.video_url)
  const current = readyScenes[activeIndex]
  const videoUrl = current ? resolveUrl(current.video_url) : undefined
  const imageUrl = current ? resolveUrl(current.image_url) : undefined

  const prev = () => setActiveIndex(i => Math.max(0, i - 1))
  const next = () => setActiveIndex(i => Math.min(readyScenes.length - 1, i + 1))

  const togglePlay = () => {
    if (!videoRef.current) return
    if (playing) { videoRef.current.pause(); setPlaying(false) }
    else { videoRef.current.play(); setPlaying(true) }
  }

  const downloadScene = (scene: Scene) => {
    const url = resolveUrl(scene.video_url) || resolveUrl(scene.image_url)
    if (!url) return
    const a = document.createElement('a')
    a.href = url; a.download = `${scene.title || 'scene'}-${scene.order_index + 1}`
    a.target = '_blank'; a.click()
  }

  const downloadAll = () => {
    readyScenes.forEach((scene, i) => setTimeout(() => downloadScene(scene), i * 300))
  }

  const handleExportFull = async () => {
    setStitching(true)
    setStitchStatus('processing')
    try {
      await projectsApi.exportVideo(project.id)
      // Poll for completion
      const poll = async (attempts = 0) => {
        if (attempts > 60) { setStitching(false); return }
        await new Promise(r => setTimeout(r, 4000))
        const updated = await projectsApi.get(project.id)
        if (updated.export_status === 'ready' && updated.export_url) {
          setStitchUrl(updated.export_url)
          setStitchStatus('ready')
          setStitching(false)
        } else if (updated.export_status === 'error') {
          setStitchStatus('error')
          setStitching(false)
        } else {
          poll(attempts + 1)
        }
      }
      poll()
    } catch {
      setStitching(false)
      setStitchStatus('error')
    }
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-4xl rounded-xl overflow-hidden"
        style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)' }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <div>
            <h2 className="font-display font-semibold text-white">{project.title}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
              {readyScenes.length} scene{readyScenes.length !== 1 ? 's' : ''} ready · Preview &amp; Export
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Stitch full video button */}
            {stitchUrl && stitchStatus === 'ready' ? (
              <a href={stitchUrl} target="_blank" rel="noopener noreferrer" download
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-white"
                style={{ background: '#4ade80', color: '#000' }}>
                <Download className="w-3.5 h-3.5" /> Full Video Ready
              </a>
            ) : (
              <button onClick={handleExportFull} disabled={stitching || readyScenes.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all disabled:opacity-40"
                style={{ background: 'rgba(230,57,70,0.15)', border: '1px solid rgba(230,57,70,0.3)', color: '#E63946' }}>
                {stitching
                  ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Stitching…</>
                  : <><Layers className="w-3.5 h-3.5" /> Export Full Video</>}
              </button>
            )}
            <button onClick={downloadAll}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all"
              style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}>
              <Download className="w-3.5 h-3.5" /> Download All
            </button>
            <button onClick={onClose} className="p-1.5 rounded" style={{ color: 'rgba(255,255,255,0.3)' }}>
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {readyScenes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24">
            <Film className="w-12 h-12 mb-4" style={{ color: 'rgba(255,255,255,0.08)' }} />
            <p className="text-white/40">No scenes ready yet — run the pipeline first</p>
          </div>
        ) : (
          <div className="flex" style={{ height: '520px' }}>
            {/* Scene list sidebar */}
            <div className="w-56 flex-shrink-0 border-r overflow-y-auto" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
              {readyScenes.map((scene, i) => {
                const thumb = resolveUrl(scene.image_url)
                const active = i === activeIndex
                return (
                  <button key={scene.id} onClick={() => setActiveIndex(i)}
                    className="w-full text-left p-3 transition-all flex gap-3 items-start"
                    style={{ background: active ? 'rgba(230,57,70,0.1)' : 'transparent', borderLeft: active ? '2px solid #E63946' : '2px solid transparent' }}>
                    {thumb
                      ? <img src={thumb} alt="" className="w-12 h-8 object-cover rounded flex-shrink-0" />
                      : <div className="w-12 h-8 rounded flex-shrink-0" style={{ background: 'rgba(255,255,255,0.05)' }} />}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{scene.title || `Scene ${scene.order_index + 1}`}</p>
                      <p className="text-[10px] mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
                        {scene.video_url ? '● Video' : scene.image_url ? '● Image' : '○ Processing'}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Main preview */}
            <div className="flex-1 flex flex-col">
              <div className="flex-1 relative flex items-center justify-center" style={{ background: '#000' }}>
                {videoUrl ? (
                  <video ref={videoRef} src={videoUrl} className="max-w-full max-h-full"
                    onEnded={() => setPlaying(false)} onClick={togglePlay} style={{ cursor: 'pointer' }} />
                ) : imageUrl ? (
                  <img src={imageUrl} alt={current?.title || ''} className="max-w-full max-h-full object-contain" />
                ) : (
                  <p className="text-white/20 text-sm">No media available</p>
                )}
                {videoUrl && !playing && (
                  <button onClick={togglePlay}
                    className="absolute inset-0 flex items-center justify-center"
                    style={{ background: 'rgba(0,0,0,0.4)' }}>
                    <div className="w-16 h-16 rounded-full flex items-center justify-center"
                      style={{ background: 'rgba(230,57,70,0.9)', backdropFilter: 'blur(4px)' }}>
                      <Play className="w-7 h-7 text-white ml-1" />
                    </div>
                  </button>
                )}
              </div>

              {/* Controls */}
              <div className="flex items-center justify-between px-4 py-3"
                style={{ background: '#0D0D0D', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="flex items-center gap-3">
                  <button onClick={prev} disabled={activeIndex === 0} className="p-1.5 rounded disabled:opacity-30" style={{ color: 'rgba(255,255,255,0.5)' }}>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-mono" style={{ color: 'rgba(255,255,255,0.4)' }}>
                    {activeIndex + 1} / {readyScenes.length}
                  </span>
                  <button onClick={next} disabled={activeIndex === readyScenes.length - 1} className="p-1.5 rounded disabled:opacity-30" style={{ color: 'rgba(255,255,255,0.5)' }}>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 px-4 min-w-0">
                  <p className="text-sm text-white font-medium truncate">{current?.title}</p>
                </div>
                {current && (
                  <button onClick={() => downloadScene(current)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-white"
                    style={{ background: '#E63946' }}>
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
