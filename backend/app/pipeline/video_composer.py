"""
Video Composer — Shotstack cloud rendering.
Measures actual audio duration so video always matches voiceover length.
"""
import os, asyncio, httpx

SHOTSTACK_URL  = "https://api.shotstack.io/stage"
POLL_INTERVAL  = 4      # seconds between status checks
POLL_MAX_SCENE = 45     # max attempts per scene  (~3 min)
POLL_MAX_FULL  = 90     # max attempts for full export (~6 min)

_HEADERS = lambda key: {"x-api-key": key, "Content-Type": "application/json"}


# ── Audio duration probe ──────────────────────────────────────────────────────

async def _get_audio_duration(audio_url: str, api_key: str) -> float:
    """
    Ask Shotstack to probe the audio file and return its duration in seconds.
    Falls back to estimating from script length if probe fails.
    """
    if not audio_url or not audio_url.startswith("http"):
        return 30.0
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{SHOTSTACK_URL}/probe",
                headers=_HEADERS(api_key),
                json={"url": audio_url},
            )
        if resp.status_code == 200:
            meta = resp.json().get("response", {}).get("metadata", {})
            duration = float(meta.get("duration", 0))
            if duration > 0:
                print(f"[video] Audio duration: {duration:.1f}s")
                return round(duration, 2)
        print(f"[video] Probe {resp.status_code} — using 30s fallback")
    except Exception as e:
        print(f"[video] Probe error: {e}")
    return 30.0


# ── Caption helpers ───────────────────────────────────────────────────────────

def _build_captions(text: str, total_duration: float) -> list[dict]:
    """Split script into evenly-timed subtitle clips."""
    if not text or not text.strip():
        return []

    words = text.split()
    # Aim for ~12 words per caption chunk
    chunk_size = 12
    raw_chunks = [" ".join(words[i:i+chunk_size]) for i in range(0, len(words), chunk_size)]
    # Cap at 20 chunks to avoid Shotstack payload bloat
    chunks = raw_chunks[:20]
    if not chunks:
        return []

    chunk_dur = round(total_duration / len(chunks), 3)
    clips = []
    for i, chunk in enumerate(chunks):
        clips.append({
            "asset": {
                "type": "title",
                "text": chunk,
                "style": "subtitle",
                "color": "#ffffff",
                "size": "small",
                "background": "rgba(0,0,0,0.6)",
                "position": "bottom",
            },
            "start": round(i * chunk_dur, 3),
            "length": chunk_dur,
            "transition": {"in": "fade", "out": "fade"},
        })
    return clips


# ── Shotstack poll helper ─────────────────────────────────────────────────────

async def _poll_render(render_id: str, api_key: str, max_attempts: int) -> str:
    """Poll until render is done/failed. Returns URL or empty string."""
    for attempt in range(max_attempts):
        await asyncio.sleep(POLL_INTERVAL)
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{SHOTSTACK_URL}/render/{render_id}",
                    headers={"x-api-key": api_key},
                )
            if resp.status_code != 200:
                continue
            data = resp.json().get("response", {})
            status = data.get("status", "")
            if status == "done":
                url = data.get("url", "")
                print(f"[video] ✓ Render done: {url[:60]}...")
                return url
            if status == "failed":
                print(f"[video] ✗ Render failed: {data.get('error', 'unknown')}")
                return ""
            if attempt % 5 == 0:
                print(f"[video] Render {status} ({attempt+1}/{max_attempts})")
        except Exception as e:
            print(f"[video] Poll error: {e}")
    print(f"[video] Render timeout after {max_attempts * POLL_INTERVAL}s")
    return ""


# ── Scene video ───────────────────────────────────────────────────────────────

async def compose_video(image_url: str, audio_url: str, scene_id: str, caption_text: str = "") -> str:
    api_key = os.getenv("SHOTSTACK_API_KEY", "")
    if not api_key:
        print("[video] No SHOTSTACK_API_KEY — skipping")
        return ""

    has_image = bool(image_url and image_url.startswith("http"))
    has_audio = bool(audio_url and audio_url.startswith("http"))

    if not has_image and not has_audio:
        print(f"[video] Scene {scene_id}: no image or audio — skipping")
        return ""

    # Get real audio duration first
    duration = await _get_audio_duration(audio_url, api_key) if has_audio else 30.0

    tracks = []

    # Track: image (covers full duration with slow zoom)
    if has_image:
        tracks.append({"clips": [{
            "asset": {"type": "image", "src": image_url},
            "start": 0,
            "length": duration,
            "effect": "zoomIn",
            "fit": "cover",
        }]})

    # Track: audio
    if has_audio:
        tracks.append({"clips": [{
            "asset": {"type": "audio", "src": audio_url, "volume": 1},
            "start": 0,
            "length": duration,
        }]})

    # Track: captions
    caption_clips = _build_captions(caption_text, duration)
    if caption_clips:
        tracks.append({"clips": caption_clips})

    payload = {
        "timeline": {"background": "#000000", "tracks": tracks},
        "output": {"format": "mp4", "resolution": "hd", "fps": 25},
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{SHOTSTACK_URL}/render",
                headers=_HEADERS(api_key),
                json=payload,
            )
        if resp.status_code not in (200, 201):
            print(f"[video] Submit failed {resp.status_code}: {resp.text[:200]}")
            return ""
        render_id = resp.json()["response"]["id"]
        print(f"[video] Scene queued: {render_id} ({duration:.1f}s)")
        return await _poll_render(render_id, api_key, POLL_MAX_SCENE)
    except Exception as e:
        print(f"[video] Compose error: {e}")
        return ""


# ── Full project video export ─────────────────────────────────────────────────

async def compose_full_video(scene_video_urls: list[str], project_id: str) -> str:
    api_key = os.getenv("SHOTSTACK_API_KEY", "")
    if not api_key:
        return ""

    valid = [u for u in scene_video_urls if u and u.startswith("http")]
    if not valid:
        return ""

    # Probe each scene video to get its real duration for correct sequencing
    durations = await asyncio.gather(*[_get_audio_duration(u, api_key) for u in valid])

    clips = []
    cursor = 0.0
    for url, dur in zip(valid, durations):
        clips.append({
            "asset": {"type": "video", "src": url, "volume": 1},
            "start": round(cursor, 3),
            "length": round(dur, 3),
            "fit": "cover",
        })
        cursor += dur

    payload = {
        "timeline": {"background": "#000000", "tracks": [{"clips": clips}]},
        "output": {"format": "mp4", "resolution": "hd", "fps": 25},
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{SHOTSTACK_URL}/render",
                headers=_HEADERS(api_key),
                json=payload,
            )
        if resp.status_code not in (200, 201):
            print(f"[video] Full export submit {resp.status_code}: {resp.text[:200]}")
            return ""
        render_id = resp.json()["response"]["id"]
        total = sum(durations)
        print(f"[video] Full export queued: {render_id} ({len(valid)} scenes, {total:.0f}s total)")
        return await _poll_render(render_id, api_key, POLL_MAX_FULL)
    except Exception as e:
        print(f"[video] Full export error: {e}")
        return ""
