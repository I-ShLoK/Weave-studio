'use client'

import { useState } from 'react'
import { ExternalLink, ImageIcon, Mic, Video, Loader2, Download } from 'lucide-react'
import type { Scene } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const resolveUrl = (url?: string | null) =>
  !url ? undefined : url.startsWith('http') ? url : `${API_URL}${url}`

interface MediaPreviewProps {
  scene: Scene
}

type MediaTab = 'video' | 'image' | 'audio'

export function MediaPreview({ scene }: { scene: Scene }) {
  const [tab, setTab] = useState<MediaTab>('video')
  const videoUrl = resolveUrl(scene.video_url)
  const imageUrl = resolveUrl(scene.image_url)
  const audioUrl = resolveUrl(scene.audio_url)
  const busy = scene.status === 'processing' || scene.status === 'pending'

  const tabs = [
    { key: 'video' as MediaTab, label: 'Video', has: !!videoUrl },
    { key: 'image' as MediaTab, label: 'Image', has: !!imageUrl },
    { key: 'audio' as MediaTab, label: 'Voice', has: !!audioUrl },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto px-3 pt-3 pb-2 space-y-3" style={{ minHeight: 0 }}>
        <p className="text-[10px] font-mono" style={{ color: 'rgba(255,255,255,0.25)' }}>MEDIA OUTPUT</p>
        <div className="flex gap-0.5 p-0.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.04)' }}>
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-all"
              style={{
                background: tab === t.key ? '#E63946' : 'transparent',
                color: tab === t.key ? 'white' : t.has ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.2)',
              }}>
              {t.label}
              {t.has && tab !== t.key && <span className="w-1 h-1 rounded-full bg-green-400 flex-shrink-0" />}
            </button>
          ))}
        </div>

        {tab === 'video' && (videoUrl
          ? <div className="relative group rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
              <video controls src={videoUrl} className="w-full block" style={{ aspectRatio:'16/9', background:'#000' }} />
              <div className="absolute top-1.5 right-1.5 gap-1 hidden group-hover:flex">
                <a href={videoUrl} download className="p-1.5 rounded" style={{ background:'rgba(0,0,0,0.75)' }}><Download className="w-3 h-3 text-white"/></a>
                <a href={videoUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded" style={{ background:'rgba(0,0,0,0.75)' }}><ExternalLink className="w-3 h-3 text-white"/></a>
              </div>
            </div>
          : <Placeholder icon={<Video className="w-4 h-4"/>} busy={busy} label={busy ? 'Rendering…' : 'Not yet rendered'} />
        )}
        {tab === 'image' && (imageUrl
          ? <div className="relative group rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
              <img src={imageUrl} alt={scene.title||''} className="w-full block object-cover" style={{ aspectRatio:'16/9' }} />
              {scene.image_source && scene.image_source !== 'ai' && (
                <span className="absolute bottom-1.5 left-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded"
                  style={{ background:'rgba(0,0,0,0.8)', color: scene.image_source==='extracted'?'#4ade80':'#a78bfa' }}>
                  {scene.image_source==='extracted'?'📄 doc':'🔷 diagram'}
                </span>
              )}
              <a href={imageUrl} target="_blank" rel="noopener noreferrer"
                className="absolute top-1.5 right-1.5 p-1.5 rounded hidden group-hover:block" style={{ background:'rgba(0,0,0,0.75)' }}>
                <ExternalLink className="w-3 h-3 text-white"/>
              </a>
            </div>
          : <Placeholder icon={<ImageIcon className="w-4 h-4"/>} busy={busy} label={busy ? 'Generating…' : 'Not yet generated'} />
        )}
        {tab === 'audio' && (audioUrl
          ? <div className="p-3 rounded-xl" style={{ background:'#111', border:'1px solid rgba(255,255,255,0.08)' }}>
              <p className="text-[9px] font-mono mb-2" style={{ color:'rgba(255,255,255,0.3)' }}>
                VOICE: {(scene.voice||'nova').toUpperCase()}
              </p>
              <audio controls src={audioUrl} className="w-full" style={{ accentColor:'#E63946' }} />
            </div>
          : <Placeholder icon={<Mic className="w-4 h-4"/>} busy={busy} label={busy ? 'Generating…' : 'No audio yet'} />
        )}

        <div className="rounded-xl p-2.5 space-y-1.5" style={{ background:'rgba(255,255,255,0.02)', border:'1px solid rgba(255,255,255,0.05)' }}>
          <MetaRow label="Status" value={scene.status}
            valueColor={scene.status==='ready'?'#4ade80':scene.status==='error'?'#E63946':'#facc15'} />
          {scene.script_confidence && (
            <MetaRow label="Confidence" value={`${Math.round(scene.script_confidence*100)}%`}
              valueColor={scene.script_confidence>=0.8?'#4ade80':'#facc15'} />
          )}
          {scene.scene_type && <MetaRow label="Type" value={scene.scene_type} />}
          {scene.source_index !== undefined && scene.source_total && (
            <MetaRow label="Source" value={`§${scene.source_index+1} of ${scene.source_total}`} valueColor="rgba(139,92,246,0.8)" />
          )}
        </div>
      </div>
    </div>
  )
}

function Placeholder({ icon, busy, label }: { icon: React.ReactNode; busy: boolean; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl py-6"
      style={{ aspectRatio:'16/9', background: busy?'rgba(250,204,21,0.03)':'#0D0D0D', border:`1px dashed ${busy?'rgba(250,204,21,0.2)':'rgba(255,255,255,0.06)'}` }}>
      <div className="mb-1" style={{ color: busy?'#facc15':'rgba(255,255,255,0.08)' }}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin"/> : icon}
      </div>
      <p className="text-[10px]" style={{ color: busy?'rgba(250,204,21,0.7)':'rgba(255,255,255,0.15)' }}>{label}</p>
    </div>
  )
}

function MetaRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div className="flex justify-between text-xs">
      <span style={{ color:'rgba(255,255,255,0.3)' }}>{label}</span>
      <span style={{ color: valueColor||'rgba(255,255,255,0.6)' }}>{value}</span>
    </div>
  )
}
