"""
Infographic Generator: Creates structured infographic images from scene data.
Uses Pollinations.ai with carefully crafted prompts for infographic-style visuals.
"""
import os, uuid, httpx
from pathlib import Path
from urllib.parse import quote
from app.pipeline.llm_client import chat_completion

IMAGE_OUTPUT_DIR = os.getenv("IMAGE_OUTPUT_DIR", "./generated/images")


async def _upload_to_supabase(data: bytes, filename: str) -> str | None:
    url = os.getenv("SUPABASE_URL", "")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")
    if not url or not key:
        return None
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{url}/storage/v1/object/scene-images/{filename}",
                headers={"Authorization": f"Bearer {key}", "apikey": key,
                         "Content-Type": "image/png", "x-upsert": "true"},
                content=data,
            )
        if resp.status_code in (200, 201):
            return f"{url}/storage/v1/object/public/scene-images/{filename}"
    except Exception as e:
        print(f"[infographic] Supabase upload error: {e}")
    return None


def _build_infographic_prompt(scene_data: dict) -> str:
    title = scene_data.get("title", "")
    summary = scene_data.get("summary", "")
    script = scene_data.get("script", "")

    # Ask LLM to extract 3-4 key stats or bullet points
    key_points = chat_completion(
        system="Extract 3-4 key facts or statistics from this text as a JSON array of short strings (max 12 words each). Respond ONLY with JSON array.",
        user=f"{title}\n{summary}\n{script[:500]}",
        max_tokens=150,
    )

    import re, json
    points = []
    try:
        match = re.search(r'\[.*\]', key_points, re.DOTALL)
        if match:
            points = json.loads(match.group())[:4]
    except Exception:
        pass

    points_str = " | ".join(points) if points else summary[:100]

    prompt = (
        f"professional infographic design, data visualization poster, "
        f"title: '{title}', "
        f"key facts: {points_str}, "
        f"clean modern layout, bold typography, icons, charts, "
        f"white background, blue and orange color scheme, "
        f"corporate presentation style, high detail, 4k"
    )
    return prompt


async def generate_infographic(scene_data: dict, scene_id: str) -> str:
    prompt = _build_infographic_prompt(scene_data)

    try:
        encoded = quote(prompt[:500])
        url = f"https://image.pollinations.ai/prompt/{encoded}?width=1280&height=720&nologo=true&model=flux"
        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.get(url, follow_redirects=True)
        if resp.status_code == 200 and "image" in resp.headers.get("content-type", ""):
            print(f"[infographic] ✓ Generated for scene {scene_id}")
            image_bytes = resp.content
            filename = f"infographic_{scene_id}_{uuid.uuid4().hex[:8]}.png"

            supabase_url = await _upload_to_supabase(image_bytes, filename)
            if supabase_url:
                return supabase_url

            local_path = os.path.join(IMAGE_OUTPUT_DIR, filename)
            with open(local_path, "wb") as f:
                f.write(image_bytes)
            return f"/generated/images/{filename}"
    except Exception as e:
        print(f"[infographic] Error: {e}")
    return ""
