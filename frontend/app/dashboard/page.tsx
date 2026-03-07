'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Film, Plus, Clock, Trash2, X, Loader2, LogOut, Layers, CheckCircle2, AlertCircle, Zap, Pencil, Check } from 'lucide-react'
import { projectsApi, type Project, TONE_OPTIONS, DEPTH_OPTIONS } from '@/lib/api'
import { supabase, signOut } from '@/lib/supabase'
import { ConfirmDialog } from '@/components/confirm-dialog'

interface UserInfo { name: string; email: string; avatar_url: string | null }

function Avatar({ user }: { user: UserInfo }) {
  const initials = user.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : user.email[0].toUpperCase()
  return user.avatar_url ? (
    <img src={user.avatar_url} alt={user.name} className="w-8 h-8 rounded-full object-cover" style={{ border: '1px solid rgba(255,255,255,0.1)' }} />
  ) : (
    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ background: '#E63946' }}>
      {initials}
    </div>
  )
}

function StatusDot({ status }: { status: string }) {
  const color = { ready: '#4ade80', processing: '#facc15', error: '#E63946', draft: 'rgba(255,255,255,0.2)' }[status] || 'rgba(255,255,255,0.2)'
  return <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
}

export default function DashboardPage() {
  const router = useRouter()
  const [projects, setProjects]     = useState<Project[]>([])
  const [loading, setLoading]       = useState(true)
  const [user, setUser]             = useState<UserInfo | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating]     = useState(false)
  const [newTitle, setNewTitle]     = useState('')
  const [newGoal, setNewGoal]       = useState('')
  const [newTone, setNewTone]       = useState('conversational')
  const [newDepth, setNewDepth]     = useState('intermediate')
  const [signingOut, setSigningOut] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const renameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setUser({ name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User', email: user.email || '', avatar_url: user.user_metadata?.avatar_url || null })
    })
    loadProjects()
  }, [])

  useEffect(() => {
    if (renamingId) setTimeout(() => renameRef.current?.focus(), 50)
  }, [renamingId])

  const loadProjects = async () => {
    try { setProjects(await projectsApi.list()) }
    catch (err) { console.error(err) }
    finally { setLoading(false) }
  }

  const createProject = async () => {
    if (!newTitle.trim()) return
    setCreating(true)
    try {
      const project = await projectsApi.create({ title: newTitle, goal: newGoal || undefined, tone: newTone, depth: newDepth })
      setShowCreate(false); setNewTitle(''); setNewGoal('')
      router.push(`/project/${project.id}`)
    } catch (err) { console.error(err); setCreating(false) }
  }

  const handleRename = async (project: Project) => {
    if (!renameValue.trim()) { setRenamingId(null); return }
    try {
      const updated = await projectsApi.update(project.id, { title: renameValue })
      setProjects(prev => prev.map(p => p.id === project.id ? { ...p, title: updated.title } : p))
    } catch (err) { console.error(err) }
    finally { setRenamingId(null) }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try { await projectsApi.delete(deleteTarget.id); setProjects(prev => prev.filter(p => p.id !== deleteTarget.id)) }
    catch (err) { console.error(err) }
    finally { setDeleteTarget(null) }
  }

  const handleSignOut = async () => { setSigningOut(true); await signOut(); router.push('/login') }

  return (
    <div className="min-h-screen bg-[#080808]">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-4 sticky top-0 z-10"
        style={{ background: 'rgba(8,8,8,0.9)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <Link href="/" className="flex items-center gap-2">
          <div className="w-6 h-6 rounded flex items-center justify-center" style={{ background: '#E63946' }}>
            <Film className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="font-bold text-white">StoryWeaver<span style={{ color: '#E63946' }}>.</span></span>
        </Link>
        <div className="flex items-center gap-4">
          {user && (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-white leading-tight">{user.name}</p>
                <p className="text-xs leading-tight" style={{ color: 'rgba(255,255,255,0.3)' }}>{user.email}</p>
              </div>
              <Avatar user={user} />
            </div>
          )}
          <div className="w-px h-5" style={{ background: 'rgba(255,255,255,0.1)' }} />
          <button onClick={handleSignOut} disabled={signingOut}
            className="flex items-center gap-1.5 text-sm disabled:opacity-40"
            style={{ color: 'rgba(255,255,255,0.4)' }}
            onMouseEnter={e => e.currentTarget.style.color = 'white'}
            onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}>
            <LogOut className="w-3.5 h-3.5" /><span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-8 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">{user ? `${user.name.split(' ')[0]}'s Studio` : 'My Studio'}</h1>
            <p className="text-sm mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
              {projects.length === 0 ? 'No projects yet — create one to get started'
                : `${projects.length} project${projects.length !== 1 ? 's' : ''} · ${projects.filter(p => p.status === 'ready').length} ready`}
            </p>
          </div>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium"
            style={{ background: '#E63946' }}>
            <Plus className="w-4 h-4" /> New Project
          </button>
        </div>

        {/* Create modal */}
        <AnimatePresence>
          {showCreate && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
              onClick={() => { if (!creating) setShowCreate(false) }}>
              <motion.div initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
                className="w-full max-w-md rounded-2xl p-6" style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)' }}
                onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-lg font-bold text-white">New Project</h2>
                  <button onClick={() => setShowCreate(false)} disabled={creating} style={{ color: 'rgba(255,255,255,0.3)' }}><X className="w-4 h-4" /></button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>PROJECT TITLE</label>
                    <input type="text" value={newTitle} onChange={e => setNewTitle(e.target.value)}
                      placeholder="e.g. AI Explainer Series"
                      className="w-full rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none"
                      style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)' }}
                      onFocus={e => e.currentTarget.style.border = '1px solid rgba(230,57,70,0.4)'}
                      onBlur={e => e.currentTarget.style.border = '1px solid rgba(255,255,255,0.1)'}
                      onKeyDown={e => e.key === 'Enter' && createProject()} autoFocus />
                  </div>
                  <div>
                    <label className="text-xs font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>GOAL <span style={{ color: 'rgba(255,255,255,0.2)' }}>(optional)</span></label>
                    <input type="text" value={newGoal} onChange={e => setNewGoal(e.target.value)}
                      placeholder="e.g. 3-min explainer for non-technical audience"
                      className="w-full rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none"
                      style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)' }}
                      onFocus={e => e.currentTarget.style.border = '1px solid rgba(230,57,70,0.4)'}
                      onBlur={e => e.currentTarget.style.border = '1px solid rgba(255,255,255,0.1)'} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>TONE</label>
                      <select value={newTone} onChange={e => setNewTone(e.target.value)} className="w-full text-sm rounded-lg px-3 py-2.5 focus:outline-none"
                        style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}>
                        {TONE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-mono tracking-widest block mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>DEPTH</label>
                      <select value={newDepth} onChange={e => setNewDepth(e.target.value)} className="w-full text-sm rounded-lg px-3 py-2.5 focus:outline-none"
                        style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)' }}>
                        {DEPTH_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                  </div>
                  <button onClick={createProject} disabled={creating || !newTitle.trim()}
                    className="w-full py-2.5 rounded-lg text-white font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-30"
                    style={{ background: '#E63946' }}>
                    {creating ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating…</> : <><Plus className="w-4 h-4" /> Create Project</>}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Project grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3].map(i => <div key={i} className="rounded-xl h-36 animate-pulse" style={{ background: 'rgba(255,255,255,0.04)' }} />)}
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center rounded-2xl"
            style={{ border: '1px dashed rgba(255,255,255,0.08)' }}>
            <div className="w-14 h-14 rounded-xl mb-4 flex items-center justify-center" style={{ background: 'rgba(230,57,70,0.08)', border: '1px solid rgba(230,57,70,0.15)' }}>
              <Film className="w-6 h-6" style={{ color: '#E63946' }} />
            </div>
            <h3 className="font-semibold text-white mb-2">No projects yet</h3>
            <p className="text-sm mb-6" style={{ color: 'rgba(255,255,255,0.3)' }}>Upload a document and let AI create your first video</p>
            <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-medium" style={{ background: '#E63946' }}>
              <Plus className="w-4 h-4" /> Create First Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project, i) => (
              <motion.div key={project.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                className="group relative rounded-xl p-5 transition-all"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.13)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'}>

                {/* Action buttons */}
                <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => { setRenamingId(project.id); setRenameValue(project.title) }}
                    className="p-1.5 rounded-lg transition-colors"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)' }}
                    onMouseEnter={e => e.currentTarget.style.color = 'white'}
                    onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}>
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button onClick={() => setDeleteTarget(project)}
                    className="p-1.5 rounded-lg transition-colors"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)' }}
                    onMouseEnter={e => e.currentTarget.style.color = '#E63946'}
                    onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}>
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {/* Inline rename */}
                {renamingId === project.id ? (
                  <div className="flex items-center gap-2 mb-2">
                    <input ref={renameRef} value={renameValue} onChange={e => setRenameValue(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleRename(project); if (e.key === 'Escape') setRenamingId(null) }}
                      className="flex-1 rounded-lg px-2 py-1 text-sm font-semibold text-white focus:outline-none min-w-0"
                      style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(230,57,70,0.4)' }} />
                    <button onClick={() => handleRename(project)} style={{ color: '#4ade80' }}><Check className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setRenamingId(null)} style={{ color: 'rgba(255,255,255,0.3)' }}><X className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <Link href={`/project/${project.id}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <StatusDot status={project.status} />
                      <h3 className="font-semibold text-white text-sm leading-tight truncate pr-14 group-hover:text-[#E63946] transition-colors">
                        {project.title}
                      </h3>
                    </div>
                    {project.goal && (
                      <p className="text-xs mb-3 line-clamp-2 leading-snug" style={{ color: 'rgba(255,255,255,0.35)' }}>{project.goal}</p>
                    )}
                    <div className="flex items-center justify-between text-xs mt-4 pt-3"
                      style={{ borderTop: '1px solid rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.25)' }}>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      <span className="flex items-center gap-1"><Layers className="w-3 h-3" />{project.scene_count} scene{project.scene_count !== 1 ? 's' : ''}</span>
                    </div>
                  </Link>
                )}
              </motion.div>
            ))}
            {/* New project card */}
            <button onClick={() => setShowCreate(true)}
              className="rounded-xl min-h-[120px] flex flex-col items-center justify-center gap-2 transition-all"
              style={{ border: '1px dashed rgba(255,255,255,0.08)', background: 'transparent' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(230,57,70,0.3)'; e.currentTarget.style.background = 'rgba(230,57,70,0.03)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.background = 'transparent' }}>
              <Plus className="w-5 h-5" style={{ color: 'rgba(255,255,255,0.2)' }} />
              <span className="text-sm" style={{ color: 'rgba(255,255,255,0.2)' }}>New Project</span>
            </button>
          </div>
        )}
      </main>

      <ConfirmDialog open={!!deleteTarget} title="Delete Project"
        message={`"${deleteTarget?.title}" and all its scenes will be permanently deleted.`}
        confirmLabel="Delete" cancelLabel="Cancel" danger onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  )
}
