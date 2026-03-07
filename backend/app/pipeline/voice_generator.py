"""
Voice Generator — Microsoft Edge TTS via edge-tts Python package.
Free, no API key, neural quality voices, fully async.
Maps OpenAI voice names → Edge TTS neural voices.

Install: pip install edge-tts
"""
import os, uuid, asyncio, io
from pathlib import Path

AUDIO_OUTPUT_DIR = os.getenv("AUDIO_OUTPUT_DIR", "./generated/audio")
Path(AUDIO_OUTPUT_DIR).mkdir(parents=True, exist_ok=True)

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")

# Map OpenAI voice names → Edge TTS neural voice names
# These are high-quality Microsoft neural voices, no key needed
VOICE_MAP = {
    "nova":    "en-US-JennyNeural",      # Warm, friendly female
    "alloy":   "en-US-AriaNeural",       # Clear, professional female
    "echo":    "en-US-GuyNeural",        # Natural male
    "fable":   "en-GB-SoniaNeural",      # British female, storytelling
    "onyx":    "en-US-ChristopherNeural",# Deep, authoritative male
    "shimmer": "en-US-AnaNeural",        # Bright, expressive female
}

# Serialise TTS — edge-tts uses WebSocket, avoid hammering it
_tts_semaphore = asyncio.Semaphore(2)


async def _edge_tts(text: str, voice: str = "nova") -> bytes | None:
    try:
        import edge_tts
    except ImportError:
        print("[voice] edge-tts not installed — run: pip install edge-tts")
        return None

    edge_voice = VOICE_MAP.get(voice, VOICE_MAP["nova"])
    trimmed = text[:4000].strip()

    try:
        communicate = edge_tts.Communicate(trimmed, edge_voice)
        buf = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                buf.write(chunk["data"])
        audio = buf.getvalue()
        if audio:
            print(f"[voice] ✓ edge-tts ({edge_voice}): {len(audio)//1024}KB")
            return audio
        print(f"[voice] edge-tts returned empty audio")
    except Exception as e:
        print(f"[voice] edge-tts error: {e}")
    return None


async def _upload_to_supabase(audio_bytes: bytes, filename: str) -> str | None:
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None
    try:
        import httpx
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.post(
                f"{SUPABASE_URL}/storage/v1/object/scene-audio/{filename}",
                headers={
                    "Authorization": f"Bearer {SUPABASE_KEY}",
                    "apikey": SUPABASE_KEY,
                    "Content-Type": "audio/mpeg",
                    "x-upsert": "true",
                },
                content=audio_bytes,
            )
        if r.status_code in (200, 201):
            return f"{SUPABASE_URL}/storage/v1/object/public/scene-audio/{filename}"
        print(f"[voice] Supabase upload {r.status_code}: {r.text[:100]}")
    except Exception as e:
        print(f"[voice] Supabase upload error: {e}")
    return None


async def generate_voice(script: str, scene_id: str, voice: str = "nova") -> str:
    if not script or not script.strip():
        return ""

    filename = f"{scene_id}_{uuid.uuid4().hex[:6]}.mp3"

    async with _tts_semaphore:
        audio_bytes = await _edge_tts(script, voice=voice)

    if not audio_bytes:
        print(f"[voice] TTS failed for scene {scene_id}")
        return ""

    # Try Supabase first (public URL works with Shotstack)
    sup_url = await _upload_to_supabase(audio_bytes, filename)
    if sup_url:
        return sup_url

    # Local fallback
    local_path = str(Path(AUDIO_OUTPUT_DIR) / filename)
    with open(local_path, "wb") as f:
        f.write(audio_bytes)
    return f"/generated/audio/{filename}"
