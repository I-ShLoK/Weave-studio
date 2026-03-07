# StoryWeaver

StoryWeaver converts research papers and documents into narrated videos through a multi-agent AI pipeline. Upload a PDF or paste text, and the system automatically generates scenes with scripts, voice narration, AI images, and rendered video clips.

## Features

- **Document-to-video pipeline** — Upload a PDF or paste text to kick off the full pipeline automatically
- **Multi-agent architecture** — Dedicated agents for parsing, planning, scripting, visuals, image generation, voice synthesis, and video rendering
- **Agentic editing** — Natural language editing for any scene directly from the right panel
- **Scene Director** — AI evaluation of the full video sequence with actionable suggestions on pacing, tone, accuracy, and engagement
- **Fact checking** — Per-scene fact verification against the source document
- **Scene management** — Split, merge, delete, and reorder scenes from the sidebar
- **Version history** — Full rollback for any scene stage
- **Batch operations** — Regenerate scripts, images, or voices across all scenes at once
- **Export** — Download individual scene videos or the full stitched video

## Tech Stack

**Frontend** — Next.js 14, TypeScript, Tailwind CSS, Framer Motion  
**Backend** — Python, FastAPI, SQLAlchemy, SQLite  
**AI/ML** — OpenAI GPT-4o (scripts, planning, fact-checking), OpenAI TTS (voice), Fal.ai / Pollinations (image generation)  
**Video** — Shotstack API  
**Auth & Storage** — Supabase (auth + file storage)  
**Deployment** — Frontend on Vercel, backend on Fly.io

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.11+
- API keys: OpenAI, Shotstack, Supabase, Fal.ai (optional)

### Backend

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env   # fill in your keys
uvicorn app.main:app --reload
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL and Supabase keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

### Backend `.env`

```
OPENAI_API_KEY=
SHOTSTACK_API_KEY=
SHOTSTACK_ENV=stage
SUPABASE_URL=
SUPABASE_SERVICE_KEY=
FAL_KEY=
```

### Frontend `.env.local`

```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

## Project Structure

```
storyweaver/
├── backend/
│   ├── app/
│   │   ├── pipeline/        # AI agents (parser, planner, script, visual, image, voice, video)
│   │   ├── routers/         # FastAPI route handlers
│   │   ├── models.py        # SQLAlchemy models
│   │   └── main.py
│   └── requirements.txt
└── frontend/
    ├── app/                 # Next.js app router pages
    ├── components/          # UI components
    └── lib/                 # API client and types
```

## How It Works

1. User uploads a document or pastes text
2. **Parser Agent** extracts and chunks the content into logical sections
3. **Planner Agent** decides how many scenes to create and assigns types (narrative, conceptual, data, methodological)
4. For each scene in parallel:
   - **Script Agent** writes a narration script
   - **Visual Agent** generates an image prompt
   - **Image Agent** generates the scene image
   - **Voice Agent** synthesises audio via OpenAI TTS
   - **Video Agent** renders the final clip via Shotstack
5. **Fact Checker Agent** verifies script claims against the source
6. **Suggestions Agent** generates improvement recommendations
7. **Director Agent** evaluates the full sequence for coherence and quality

## Deployment

The backend is containerised with Docker and deployed to Fly.io. The frontend deploys to Vercel with zero config.

```bash
# Backend
fly deploy

# Frontend — push to GitHub and connect to Vercel
```
