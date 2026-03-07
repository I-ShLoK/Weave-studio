'use client'

import { useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useDropzone } from 'react-dropzone'
import { Upload, X, Loader2, CheckCircle2, Sparkles, FileText } from 'lucide-react'
import { documentsApi, projectsApi, TONE_OPTIONS, DEPTH_OPTIONS } from '@/lib/api'

interface UploadPanelProps {
  projectId: string
  onUploadComplete: () => void
  onClose: () => void
}

type UploadMode = 'file' | 'paste'

function estimateScenes(text: string): number {
  const chars = text.length
  return Math.max(1, Math.min(10, Math.ceil(chars / 1500)))
}

export function UploadPanel({ projectId, onUploadComplete, onClose }: UploadPanelProps) {
  const [mode, setMode]               = useState<UploadMode>('file')
  const [pastedText, setPastedText]   = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading]     = useState(false)
  const [error, setError]             = useState('')
  const [tone, setTone]               = useState('conversational')
  const [depth, setDepth]             = useState('intermediate')
  const [goal, setGoal]               = useState('')

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) { setSelectedFile(acceptedFiles[0]); setError('') }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/plain': ['.txt'],
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/markdown': ['.md'],
    },
    multiple: false,
  })

  const handleUpload = async () => {
    if (mode === 'file' && !selectedFile) return
    if (mode === 'paste' && !pastedText.trim()) return
    setUploading(true); setError('')
    try {
      // Update project settings first
      await projectsApi.update(projectId, { tone, depth, goal: goal || undefined })
      await documentsApi.upload(projectId, mode === 'file' ? selectedFile! : undefined, mode === 'paste' ? pastedText : undefined)
      onClose(); onUploadComplete()
    } catch (err: any) {
      setError(err.message || 'Upload failed')
      setUploading(false)
    }
  }

  const estimatedScenes = mode === 'paste' ? estimateScenes(pastedText) : selectedFile ? Math.max(2, Math.ceil(selectedFile.size / 4000)) : 0
  const canUpload = (mode === 'file' && selectedFile) || (mode === 'paste' && pastedText.trim().length > 10)

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
      onClick={() => { if (!uploading) onClose() }}>
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="glass rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Upload Content</h2>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.3)' }}>
              Pipeline starts immediately after upload
            </p>
          </div>
          <button onClick={() => { if (!uploading) onClose() }} disabled={uploading}
            style={{ color: 'rgba(255,255,255,0.3)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Goal input */}
        <div className="mb-4">
          <label className="text-[10px] font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
            WHAT'S YOUR GOAL? <span style={{ color: 'rgba(255,255,255,0.2)' }}>(optional but improves output)</span>
          </label>
          <input type="text" value={goal} onChange={e => setGoal(e.target.value)}
            placeholder="e.g. 3-minute explainer for non-technical investors"
            disabled={uploading}
            className="w-full rounded px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
            style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}
            onFocus={e => e.currentTarget.style.border = '1px solid rgba(230,57,70,0.4)'}
            onBlur={e => e.currentTarget.style.border = '1px solid rgba(255,255,255,0.1)'} />
        </div>

        {/* Tone + Depth */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          {[
            { label: 'TONE', value: tone, setter: setTone, options: TONE_OPTIONS },
            { label: 'DEPTH', value: depth, setter: setDepth, options: DEPTH_OPTIONS },
          ].map(({ label, value, setter, options }) => (
            <div key={label}>
              <label className="text-[10px] font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.35)' }}>{label}</label>
              <select value={value} onChange={e => setter(e.target.value)} disabled={uploading}
                className="w-full text-sm rounded px-2 py-2 focus:outline-none disabled:opacity-50"
                style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.75)' }}>
                {options.map(o => (
                  <option key={o.value} value={o.value}>{o.label} — {o.desc}</option>
                ))}
              </select>
            </div>
          ))}
        </div>

        {/* Mode tabs */}
        <div className="flex gap-1 mb-5 p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)' }}>
          {(['file', 'paste'] as const).map(m => (
            <button key={m} onClick={() => { if (!uploading) setMode(m) }}
              className="flex-1 py-1.5 text-sm rounded transition-all"
              style={{ background: mode === m ? '#E63946' : 'transparent', color: mode === m ? 'white' : 'rgba(255,255,255,0.4)' }}>
              {m === 'file' ? 'Upload File' : 'Paste Text'}
            </button>
          ))}
        </div>

        {/* File upload */}
        {mode === 'file' && (
          selectedFile ? (
            <div className="flex items-center gap-3 p-4 rounded-lg mb-4"
              style={{ border: '1px solid rgba(74,222,128,0.2)', background: 'rgba(74,222,128,0.05)' }}>
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" style={{ color: '#4ade80' }} />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white truncate">{selectedFile.name}</p>
                <p className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
                  {(selectedFile.size / 1024).toFixed(1)} KB · ~{estimatedScenes} scenes estimated
                </p>
              </div>
              <button onClick={() => setSelectedFile(null)} disabled={uploading} style={{ color: 'rgba(255,255,255,0.3)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div {...getRootProps()} className="rounded-lg p-10 text-center cursor-pointer transition-all mb-4"
              style={{ border: `2px dashed ${isDragActive ? 'rgba(230,57,70,0.6)' : 'rgba(255,255,255,0.1)'}`, background: isDragActive ? 'rgba(230,57,70,0.05)' : 'transparent' }}>
              <input {...getInputProps()} />
              <Upload className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgba(255,255,255,0.2)' }} />
              <p className="text-sm mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>
                {isDragActive ? 'Drop it here' : 'Drag & drop or click to browse'}
              </p>
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.2)' }}>TXT · PDF · DOCX · MD</p>
            </div>
          )
        )}

        {/* Paste mode */}
        {mode === 'paste' && (
          <div className="mb-4">
            <textarea value={pastedText} onChange={e => setPastedText(e.target.value)}
              rows={8} placeholder="Paste your script or document text here…"
              disabled={uploading}
              className="w-full rounded px-3 py-2.5 text-sm font-mono leading-relaxed focus:outline-none transition-all resize-none disabled:opacity-50"
              style={{ background: '#111', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.8)' }}
              onFocus={e => e.currentTarget.style.border = '1px solid rgba(230,57,70,0.4)'}
              onBlur={e => e.currentTarget.style.border = '1px solid rgba(255,255,255,0.08)'}
              autoFocus />
            <div className="flex justify-between mt-1">
              <p className="text-xs" style={{ color: 'rgba(255,255,255,0.2)' }}>
                {pastedText.length} chars
              </p>
              {pastedText.length > 0 && (
                <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  ~{estimatedScenes} scene{estimatedScenes !== 1 ? 's' : ''} will be created · ~{estimatedScenes * 0.5} min to generate
                </p>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded text-sm"
            style={{ background: 'rgba(230,57,70,0.1)', border: '1px solid rgba(230,57,70,0.2)', color: '#E63946' }}>
            {error}
          </div>
        )}

        <button onClick={handleUpload} disabled={uploading || !canUpload}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-sm text-white font-medium transition-all disabled:opacity-30"
          style={{ background: canUpload && !uploading ? '#E63946' : 'rgba(230,57,70,0.4)' }}>
          {uploading
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading &amp; Starting Pipeline…</>
            : <><Sparkles className="w-4 h-4" /> Generate Video</>}
        </button>
      </motion.div>
    </motion.div>
  )
}
