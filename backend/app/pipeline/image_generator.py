"""
Image Generator — Pollinations.ai FLUX (primary) → HuggingFace (fallback) → SVG title card (guaranteed).

Fixes vs original v3:
  - Lazy semaphore: created per event-loop to avoid crash when called from background thread
  - Short prompt only (≤80 chars in URL path) — longer prompts hit Cloudflare 500 / timeout
  - nofeed=true param — skips Pollinations public feed queue, faster response
  - model=flux removed from query string — causes hangs on their current infra
  - SVG title card fallback — always works, no network, renders scene title on dark bg
  - HF uses router.huggingface.co (api-inference.huggingface.co is 410 gone)
"""
import os, uuid, httpx, asyncio
from pathlib import Path
from urllib.parse import quote

IMAGE_OUTPUT_DIR = os.getenv("IMAGE_OUTPUT_DIR", "./generated/images")
Path(IMAGE_OUTPUT_DIR).mkdir(parents=True, exist_ok=True)

# Lazy per-loop semaphore — module-level asyncio.Semaphore crashes when the
# orchestrator calls asyncio.run() from a background thread (new event loop).
_image_semaphore: asyncio.Semaphore | None = None
_image_semaphore_loop = None

def _get_semaphore() -> asyncio.Semaphore:
    global _image_semaphore, _image_semaphore_loop
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    if _image_semaphore is None or _image_semaphore_loop is not loop:
        _image_semaphore = asyncio.Semaphore(2)
        _image_semaphore_loop = loop
    return _image_semaphore


def _is_real_image(data: bytes) -> bool:
    """Magic-bytes check — rejects HTML error pages served as 200."""
    if len(data) < 100:
        return False
    return (
        data[:4] == b'\x89PNG' or
        data[:3] == b'\xff\xd8\xff' or
        data[:4] == b'GIF8' or
        (data[:4] == b'RIFF' and data[8:12] == b'WEBP')
    )


def _xml_esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def _make_title_card(title: str = "", summary: str = "", scene_type: str = "narrative") -> bytes:
    """Generate a 1280×720 SVG scene card. Zero network calls — always succeeds."""
    accent = {
        "narrative": "#38bdf8", "conceptual": "#a78bfa",
        "data": "#4ade80", "methodological": "#fb923c",
    }.get(scene_type, "#E63946")

    # Word-wrap title into ≤38-char lines
    words = (title or "Scene")[:80].split()
    lines: list[str] = []
    cur = ""
    for w in words:
        if len(cur) + len(w) + 1 > 38:
            if cur:
                lines.append(cur)
            cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur:
        lines.append(cur)
    lines = lines[:3]

    y0 = 320 - len(lines) * 22
    title_els = "".join(
        f'<text x="640" y="{y0 + i * 46}" text-anchor="middle" '
        f'font-family="system-ui,sans-serif" font-size="38" font-weight="700" fill="#fff">'
        f'{_xml_esc(ln)}</text>\n'
        for i, ln in enumerate(lines)
    )
    summ_y = y0 + len(lines) * 46 + 18
    summ = _xml_esc((summary or "")[:100])

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#0f0f1a"/>
    <stop offset="100%" stop-color="#1a0f0f"/>
  </linearGradient>
  <pattern id="gr" width="40" height="40" patternUnits="userSpaceOnUse">
    <path d="M40 0L0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="1"/>
  </pattern>
</defs>
<rect width="1280" height="720" fill="url(#bg)"/>
<rect width="1280" height="720" fill="url(#gr)"/>
<rect x="0" y="0" width="1280" height="4" fill="{accent}" opacity="0.9"/>
<circle cx="640" cy="360" r="280" fill="none" stroke="{accent}" stroke-width="1" opacity="0.07"/>
<rect x="555" y="198" width="170" height="28" rx="14" fill="{accent}" opacity="0.15"/>
<text x="640" y="217" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11"
  font-weight="600" fill="{accent}" letter-spacing="2">{_xml_esc(scene_type.upper())}</text>
{title_els}<text x="640" y="{summ_y}" text-anchor="middle" font-family="system-ui,sans-serif"
  font-size="16" fill="rgba(255,255,255,0.4)" font-style="italic">{summ}</text>
<rect x="0" y="716" width="1280" height="4" fill="{accent}" opacity="0.35"/>
<text x="1260" y="708" text-anchor="end" font-family="system-ui,sans-serif"
  font-size="10" fill="rgba(255,255,255,0.15)">StoryWeaver</text>
</svg>"""
    return svg.encode("utf-8")


async def _upload_to_supabase(data: bytes, filename: str, content_type: str = "image/png") -> str | None:
    url = os.getenv("SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")
    if not url or not key:
        return None
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{url}/storage/v1/object/scene-images/{filename}",
                headers={"Authorization": f"Bearer {key}", "apikey": key,
                         "Content-Type": content_type, "x-upsert": "true"},
                content=data,
            )
        if resp.status_code in (200, 201):
            return f"{url}/storage/v1/object/public/scene-images/{filename}"
        print(f"[image] Supabase upload {resp.status_code}: {resp.text[:80]}")
    except Exception as e:
        print(f"[image] Supabase upload error: {e}")
    return None


async def _try_pollinations(prompt: str, scene_id: str) -> bytes | None:
    """
    Pollinations GET — single attempt, 15s timeout, bail immediately on 5xx.
    503/502 = service down, no point retrying.
    """
    seed = abs(hash(scene_id)) % 99999
    short = prompt[:80].replace("\n", " ").strip()
    enc = quote(short)
    url = f"https://image.pollinations.ai/prompt/{enc}?width=1280&height=720&nologo=true&nofeed=true&seed={seed}"
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url)
        ct = resp.headers.get("content-type", "")
        data = resp.content
        if resp.status_code == 200 and ("image" in ct or _is_real_image(data)):
            print(f"[image] ✓ Pollinations ({len(data)//1024}KB)")
            return data
        print(f"[image] Pollinations {resp.status_code}: skipping")
        return None  # Don't retry on 4xx/5xx
    except (asyncio.TimeoutError, Exception) as e:
        print(f"[image] Pollinations failed: {type(e).__name__} — skipping")
        return None


async def _try_hf(prompt: str) -> bytes | None:
    """HuggingFace FLUX via router.huggingface.co. Bail fast on quota/auth errors."""
    token = os.getenv("HF_API_TOKEN", "")
    if not token:
        return None
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                json={"inputs": prompt[:200]},
            )
        ct = resp.headers.get("content-type", "")
        data = resp.content
        if resp.status_code == 200 and ("image" in ct or _is_real_image(data)):
            print(f"[image] ✓ HuggingFace ({len(data)//1024}KB)")
            return data
        # 402 = quota exceeded, 401 = bad token — don't wait, just bail
        print(f"[image] HF {resp.status_code}: skipping")
    except Exception as e:
        print(f"[image] HF error: {type(e).__name__} — skipping")
    return None


async def generate_image(visual_prompt: str, scene_id: str,
                         title: str = "", summary: str = "",
                         scene_type: str = "narrative") -> str:
    """
    Generate image. Guaranteed to return a valid URL — worst case is SVG title card.
    """
    async with _get_semaphore():
        image_bytes: bytes | None = None
        content_type = "image/png"

        if visual_prompt:
            image_bytes = await _try_pollinations(visual_prompt, scene_id)

        if not image_bytes and visual_prompt:
            image_bytes = await _try_hf(visual_prompt)

        if not image_bytes:
            print(f"[image] Using SVG title card for scene {scene_id}")
            image_bytes = _make_title_card(title, summary, scene_type)
            content_type = "image/svg+xml"

    ext = "svg" if content_type == "image/svg+xml" else "png"
    filename = f"{scene_id}_{uuid.uuid4().hex[:6]}.{ext}"

    sup_url = await _upload_to_supabase(image_bytes, filename, content_type)
    if sup_url:
        return sup_url

    local_path = os.path.join(IMAGE_OUTPUT_DIR, filename)
    with open(local_path, "wb") as f:
        f.write(image_bytes)
    return f"/generated/images/{filename}"
