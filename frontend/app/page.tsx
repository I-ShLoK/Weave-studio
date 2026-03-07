'use client'
import Link from 'next/link'
import { Film, ArrowRight, Zap, Shield, Layers, Clock, CheckCircle, ChevronRight, Sparkles, FileText, Video, Mic } from 'lucide-react'

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#080808] text-white overflow-x-hidden">

      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4"
        style={{ background: 'rgba(8,8,8,0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded flex items-center justify-center" style={{ background: '#E63946' }}>
            <Film className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight">StoryWeaver<span style={{ color: '#E63946' }}>.</span></span>
        </div>
        <div className="flex items-center gap-6">
          <a href="#how-it-works" className="text-sm transition-colors" style={{ color: 'rgba(255,255,255,0.5)' }}
            onMouseEnter={e => e.currentTarget.style.color = 'white'}
            onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.5)'}>How it works</a>
          <a href="#features" className="text-sm transition-colors" style={{ color: 'rgba(255,255,255,0.5)' }}
            onMouseEnter={e => e.currentTarget.style.color = 'white'}
            onMouseLeave={e => e.currentTarget.style.color = 'rgba(255,255,255,0.5)'}>Features</a>
          <Link href="/login" className="text-sm px-4 py-2 rounded transition-all"
            style={{ background: '#E63946', color: 'white' }}>
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-40 pb-24 px-8 text-center relative">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(230,57,70,0.12), transparent)' }} />
        <div className="max-w-4xl mx-auto relative">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium mb-6"
            style={{ background: 'rgba(230,57,70,0.1)', border: '1px solid rgba(230,57,70,0.2)', color: '#E63946' }}>
            <Sparkles className="w-3 h-3" /> HackaMined 2026 · StoryHack Track
          </div>
          <h1 className="text-6xl font-bold tracking-tight mb-6 leading-tight">
            Turn any document into<br />
            <span style={{ color: '#E63946' }}>a professional video</span>
          </h1>
          <p className="text-xl mb-10 max-w-2xl mx-auto leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
            StoryWeaver uses a multi-agent AI pipeline to transform research papers, reports, 
            and articles into narrated, fact-checked videos — in minutes, not days.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link href="/login"
              className="flex items-center gap-2 px-6 py-3 rounded text-white font-medium transition-all"
              style={{ background: '#E63946' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.opacity = '0.88'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.opacity = '1'}>
              Start for free <ArrowRight className="w-4 h-4" />
            </Link>
            <a href="#how-it-works"
              className="flex items-center gap-2 px-6 py-3 rounded font-medium transition-all"
              style={{ border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.7)' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.3)'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.12)'}>
              See how it works
            </a>
          </div>
        </div>
      </section>

      {/* Problem → Solution */}
      <section className="py-20 px-8 max-w-5xl mx-auto">
        <div className="grid md:grid-cols-2 gap-8">
          <div className="p-8 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <p className="text-xs font-mono tracking-widest mb-4" style={{ color: 'rgba(255,100,100,0.7)' }}>THE PROBLEM</p>
            <h3 className="text-xl font-semibold mb-4">Knowledge gets locked in documents</h3>
            <ul className="space-y-3 text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {['Research papers read by &lt;1% of their target audience','Video production costs $500–$5,000 per minute','Manual video creation takes days or weeks','No way to ensure factual accuracy at scale'].map(item => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-0.5 flex-shrink-0" style={{ color: '#E63946' }}>✕</span>
                  <span dangerouslySetInnerHTML={{ __html: item }} />
                </li>
              ))}
            </ul>
          </div>
          <div className="p-8 rounded-xl" style={{ background: 'rgba(230,57,70,0.04)', border: '1px solid rgba(230,57,70,0.15)' }}>
            <p className="text-xs font-mono tracking-widest mb-4" style={{ color: 'rgba(74,222,128,0.7)' }}>THE SOLUTION</p>
            <h3 className="text-xl font-semibold mb-4">An agentic pipeline that does it all</h3>
            <ul className="space-y-3 text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>
              {['Upload any document — PDF, DOCX, or plain text','AI agents parse, script, illustrate, and narrate each section','Built-in fact-checking validates every claim against the source','Export a polished, captioned video in under 5 minutes'].map(item => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: '#4ade80' }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-20 px-8">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <p className="text-xs font-mono tracking-widest mb-3" style={{ color: 'rgba(230,57,70,0.7)' }}>THE PIPELINE</p>
            <h2 className="text-4xl font-bold">7 AI agents, one seamless workflow</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { icon: FileText, label: 'Parse', desc: 'Splits document into scenes' },
              { icon: Layers, label: 'Plan', desc: 'Titles & summaries' },
              { icon: FileText, label: 'Script', desc: 'Narration with tone control' },
              { icon: Sparkles, label: 'Visual', desc: 'AI image prompts' },
              { icon: Film, label: 'Image', desc: 'FLUX generation' },
              { icon: Mic, label: 'Voice', desc: '6 premium voices' },
              { icon: Video, label: 'Video', desc: 'Captioned output' },
            ].map((step, i) => (
              <div key={step.label} className="flex flex-col items-center text-center p-4 rounded-lg relative"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <div className="w-8 h-8 rounded-full flex items-center justify-center mb-3 text-xs font-bold"
                  style={{ background: i === 6 ? '#E63946' : 'rgba(230,57,70,0.15)', color: i === 6 ? 'white' : '#E63946' }}>
                  {i + 1}
                </div>
                <p className="font-semibold text-sm mb-1">{step.label}</p>
                <p className="text-xs leading-snug" style={{ color: 'rgba(255,255,255,0.4)' }}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-8 max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <p className="text-xs font-mono tracking-widest mb-3" style={{ color: 'rgba(230,57,70,0.7)' }}>CAPABILITIES</p>
          <h2 className="text-4xl font-bold">Everything a content team needs</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {[
            { icon: Shield, title: 'Fact-Check Agent', desc: 'Every claim in the narration is verified against the source document. Green = supported, yellow = inferred, red = unsupported.' },
            { icon: Zap, title: 'Selective Regeneration', desc: 'Dislike one scene\'s image? Regenerate just that. Changed the tone? Re-run only the script. Full control, zero wasted compute.' },
            { icon: Clock, title: 'Version History', desc: 'Every regeneration is saved. Roll back any scene to any previous version of its script, image, or audio in one click.' },
            { icon: Layers, title: 'Tone & Depth Control', desc: 'Technical, conversational, formal, or simplified. Expert or beginner depth. Per-scene overrides for fine-grained control.' },
            { icon: Mic, title: 'Premium AI Voices', desc: '6 OpenAI-quality voices (Nova, Alloy, Echo, Fable, Onyx, Shimmer) via Pollinations.ai — no API key required.' },
            { icon: Film, title: 'Captioned Videos', desc: 'Every video is rendered with burnt-in captions synced to the narration, ready to share on any platform.' },
          ].map(f => (
            <div key={f.title} className="p-6 rounded-xl transition-all"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(230,57,70,0.25)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'}>
              <f.icon className="w-5 h-5 mb-4" style={{ color: '#E63946' }} />
              <h3 className="font-semibold mb-2">{f.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-8 text-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 60% 60% at 50% 50%, rgba(230,57,70,0.08), transparent)' }} />
        <div className="relative max-w-2xl mx-auto">
          <h2 className="text-4xl font-bold mb-4">Ready to transform your documents?</h2>
          <p className="text-lg mb-8" style={{ color: 'rgba(255,255,255,0.45)' }}>
            Free to use. No credit card. Your first video in under 5 minutes.
          </p>
          <Link href="/login"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded text-white font-medium text-lg"
            style={{ background: '#E63946' }}>
            Start creating <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-8 text-center text-sm border-t" style={{ borderColor: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.25)' }}>
        StoryWeaver Studio · Built for HackaMined 2026 StoryHack · Powered by Groq, Pollinations.ai &amp; Shotstack
      </footer>
    </div>
  )
}
