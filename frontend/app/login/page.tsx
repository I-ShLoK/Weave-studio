'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Film, Chrome, Loader2 } from 'lucide-react'
import { signInWithGoogle, supabase } from '@/lib/supabase'

export default function LoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')

  // If already logged in, skip straight to dashboard
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) router.replace('/dashboard')
      else setChecking(false)
    })
  }, [router])

  const handleGoogleLogin = async () => {
    setLoading(true)
    setError('')
    try {
      const { error } = await signInWithGoogle()
      if (error) throw error
    } catch (err: any) {
      setError(err.message || 'Login failed')
      setLoading(false)
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#E63946' }} />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center px-6">
      <div className="fixed inset-0 bg-grid-pattern pointer-events-none" />
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full pointer-events-none"
        style={{ background: 'rgba(230,57,70,0.08)', filter: 'blur(100px)' }} />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 w-full max-w-sm"
      >
        <div className="flex items-center gap-3 mb-10 justify-center">
          <div className="w-10 h-10 bg-brand-red rounded-sm flex items-center justify-center">
            <Film className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-2xl font-bold text-white">
            StoryWeaver<span className="text-brand-red">.</span>
          </span>
        </div>

        <div className="glass rounded-xl p-8">
          <h1 className="font-display text-3xl font-bold text-white mb-2 text-center">Welcome</h1>
          <p className="text-sm text-center mb-8" style={{ color: 'rgba(255,255,255,0.35)' }}>
            Sign in to access your Studio
          </p>

          {error && (
            <div className="mb-5 p-3 rounded text-sm"
              style={{ background: 'rgba(230,57,70,0.1)', border: '1px solid rgba(230,57,70,0.2)', color: '#E63946' }}>
              {error}
            </div>
          )}

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 bg-white text-black py-3 px-4 rounded-sm font-medium hover:bg-white/90 transition-all disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Chrome className="w-5 h-5" />
            )}
            {loading ? 'Signing in…' : 'Continue with Google'}
          </button>

          <p className="text-center text-xs mt-5" style={{ color: 'rgba(255,255,255,0.2)' }}>
            By signing in you agree to our terms of service
          </p>
        </div>

        <p className="text-center text-xs mt-5">
          <Link href="/" className="transition-colors" style={{ color: 'rgba(255,255,255,0.2)' }}
            onMouseEnter={e => e.currentTarget.style.color = 'rgba(255,255,255,0.5)'}
            onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.2)'}>
            ← Back to home
          </Link>
        </p>
      </motion.div>
    </div>
  )
}
