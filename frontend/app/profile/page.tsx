'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { Film, ChevronLeft, User, Mail, Calendar, LogOut, Shield, Loader2 } from 'lucide-react'
import { supabase, signOut } from '@/lib/supabase'

export default function ProfilePage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [projectCount, setProjectCount] = useState<number | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace('/login'); return }
      setUser(user)
      setLoading(false)
    })
  }, [router])

  useEffect(() => {
    if (!user) return
    fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/projects`, {
      headers: { 'Content-Type': 'application/json' }
    })
      .then(r => r.json())
      .then(projects => setProjectCount(Array.isArray(projects) ? projects.length : 0))
      .catch(() => {})
  }, [user])

  const handleSignOut = async () => {
    setSigningOut(true)
    await signOut()
    router.push('/login')
  }

  if (loading) return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#E63946' }} />
    </div>
  )

  const name = user.user_metadata?.full_name || user.email?.split('@')[0] || 'User'
  const email = user.email || ''
  const avatar = user.user_metadata?.avatar_url
  const provider = user.app_metadata?.provider || 'email'
  const createdAt = new Date(user.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const initials = name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)

  return (
    <div className="min-h-screen bg-[#0A0A0A]">
      <div className="fixed inset-0 bg-grid-pattern pointer-events-none opacity-50" />

      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-white/5">
        <Link href="/dashboard" className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-sm flex items-center justify-center" style={{ background: '#E63946' }}>
            <Film className="w-4 h-4 text-white" />
          </div>
          <span className="font-display text-lg font-bold text-white">
            StoryWeaver<span style={{ color: '#E63946' }}>.</span>
          </span>
        </Link>
        <Link href="/dashboard" className="flex items-center gap-1.5 text-sm transition-colors"
          style={{ color: 'rgba(255,255,255,0.35)' }}
          onMouseEnter={e => e.currentTarget.style.color = 'white'}
          onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.35)'}>
          <ChevronLeft className="w-4 h-4" /> Dashboard
        </Link>
      </nav>

      <main className="relative z-10 max-w-2xl mx-auto px-8 py-12">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>

          {/* Profile card */}
          <div className="rounded-xl p-8 mb-6"
            style={{ background: '#111', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="flex items-start gap-6">
              {avatar ? (
                <img src={avatar} alt={name} className="w-20 h-20 rounded-full object-cover flex-shrink-0" />
              ) : (
                <div className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white flex-shrink-0"
                  style={{ background: '#E63946' }}>
                  {initials}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h1 className="font-display text-2xl font-bold text-white mb-1">{name}</h1>
                <p className="text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>{email}</p>
                <div className="flex items-center gap-2 mt-3">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    {provider.toUpperCase()}
                  </span>
                  {projectCount !== null && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded"
                      style={{ background: 'rgba(230,57,70,0.1)', color: '#E63946', border: '1px solid rgba(230,57,70,0.2)' }}>
                      {projectCount} PROJECT{projectCount !== 1 ? 'S' : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Info rows */}
          <div className="rounded-xl overflow-hidden mb-6"
            style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
            {[
              { icon: <User className="w-4 h-4" />, label: 'Display Name', value: name },
              { icon: <Mail className="w-4 h-4" />, label: 'Email Address', value: email },
              { icon: <Shield className="w-4 h-4" />, label: 'Sign-in Method', value: provider.charAt(0).toUpperCase() + provider.slice(1) },
              { icon: <Calendar className="w-4 h-4" />, label: 'Member Since', value: createdAt },
            ].map((row, i) => (
              <div key={row.label}
                className="flex items-center gap-4 px-6 py-4"
                style={{
                  background: i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'transparent',
                  borderBottom: i < 3 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                }}>
                <div className="w-8 h-8 rounded flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.4)' }}>
                  {row.icon}
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-mono tracking-wider mb-0.5"
                    style={{ color: 'rgba(255,255,255,0.3)' }}>{row.label.toUpperCase()}</p>
                  <p className="text-sm text-white">{row.value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Note about editing */}
          <div className="rounded-lg px-5 py-4 mb-6 flex items-start gap-3"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <Shield className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.3)' }} />
            <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.35)' }}>
              Profile details are managed by your Google account. To change your name or photo, update them in your Google account settings — they'll sync here on next sign-in.
            </p>
          </div>

          {/* Sign out */}
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-medium transition-all disabled:opacity-40"
            style={{ background: 'rgba(230,57,70,0.08)', border: '1px solid rgba(230,57,70,0.2)', color: '#E63946' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(230,57,70,0.14)'}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(230,57,70,0.08)'}
          >
            {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            {signingOut ? 'Signing out…' : 'Sign Out'}
          </button>
        </motion.div>
      </main>
    </div>
  )
}
