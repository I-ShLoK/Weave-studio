from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Project, Scene
import os, httpx, shutil
from pathlib import Path
from dotenv import load_dotenv

_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
load_dotenv(dotenv_path=_env_path, override=True)

router = APIRouter()

def _admin_headers():
    """Use service role key for admin ops; fall back to anon key."""
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")
    return {"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": "application/json"}

@router.get("/debug")
async def debug_check(db: Session = Depends(get_db)):
    results = {}

    results["env"] = {
        "OPENAI_API_KEY": "set" if os.getenv("OPENAI_API_KEY") else "MISSING",
        "HF_API_TOKEN": "set" if os.getenv("HF_API_TOKEN") else "MISSING",
        "SUPABASE_URL": os.getenv("SUPABASE_URL", "MISSING"),
        "SUPABASE_ANON_KEY": "set" if os.getenv("SUPABASE_ANON_KEY") else "MISSING",
        "SUPABASE_SERVICE_ROLE_KEY": "set" if os.getenv("SUPABASE_SERVICE_ROLE_KEY") else "MISSING",
        "DATABASE_URL": (os.getenv("DATABASE_URL", "not set"))[:50] + "...",
    }

    # DB
    try:
        results["database"] = {
            "status": "connected",
            "engine": "sqlite" if "sqlite" in str(os.getenv("DATABASE_URL", "")) else "postgres",
            "users": db.query(User).count(),
            "projects": db.query(Project).count(),
            "scenes": db.query(Scene).count(),
        }
    except Exception as e:
        results["database"] = {"status": "ERROR", "error": str(e)}

    supabase_url = os.getenv("SUPABASE_URL", "")
    anon_key = os.getenv("SUPABASE_ANON_KEY", "")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or anon_key

    # Supabase Auth
    if supabase_url:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{supabase_url}/auth/v1/settings", headers={"apikey": anon_key})
            results["supabase_auth"] = {"status": resp.status_code, "ok": resp.status_code == 200}
        except Exception as e:
            results["supabase_auth"] = {"error": str(e)}

    # Supabase Storage — use service role key
    if supabase_url and service_key:
        needed = ["scene-images", "scene-audio", "scene-videos"]
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                list_resp = await client.get(
                    f"{supabase_url}/storage/v1/bucket",
                    headers=_admin_headers()
                )
            if list_resp.status_code == 200:
                existing = [b["name"] for b in list_resp.json()]
                missing = [b for b in needed if b not in existing]
                results["supabase_storage"] = {
                    "existing_buckets": existing,
                    "missing_buckets": missing,
                    "all_ready": len(missing) == 0,
                    "using_service_role": bool(os.getenv("SUPABASE_SERVICE_ROLE_KEY")),
                }
            else:
                results["supabase_storage"] = {"error": f"{list_resp.status_code}: {list_resp.text[:200]}"}
        except Exception as e:
            results["supabase_storage"] = {"error": str(e)}

    # OpenAI
    openai_key = os.getenv("OPENAI_API_KEY", "")
    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get("https://api.openai.com/v1/models", headers={"Authorization": f"Bearer {openai_key}"})
            results["openai"] = {"status": resp.status_code, "ok": resp.status_code == 200}
        except Exception as e:
            results["openai"] = {"error": str(e)}

    # HuggingFace
    hf_token = os.getenv("HF_API_TOKEN", "")
    hf_model = os.getenv("HF_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell")
    if hf_token:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                whoami = await client.get("https://huggingface.co/api/whoami", headers={"Authorization": f"Bearer {hf_token}"})
            username = whoami.json().get("name") if whoami.status_code == 200 else None
            results["huggingface"] = {
                "token_valid": whoami.status_code == 200,
                "username": username,
                "model": hf_model,
                "fix": None if whoami.status_code == 200 else (
                    "1) Get new token at https://huggingface.co/settings/tokens\n"
                    "2) Accept model license at https://huggingface.co/black-forest-labs/FLUX.1-schnell"
                )
            }
        except Exception as e:
            results["huggingface"] = {"error": str(e)}

    # ffmpeg
    ffmpeg_path = shutil.which("ffmpeg")
    results["ffmpeg"] = {
        "available": bool(ffmpeg_path),
        "path": ffmpeg_path,
        "fix": None if ffmpeg_path else "Close this terminal, open a NEW terminal, restart uvicorn (ffmpeg was installed but PATH not updated)"
    }

    return results


@router.post("/debug/create-buckets-admin")
async def create_buckets_admin():
    supabase_url = os.getenv("SUPABASE_URL", "")
    if not supabase_url:
        return {"error": "SUPABASE_URL not set"}

    buckets = ["scene-images", "scene-audio", "scene-videos"]
    results = {}
    for bucket in buckets:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                r = await client.post(
                    f"{supabase_url}/storage/v1/bucket",
                    headers=_admin_headers(),
                    json={"id": bucket, "name": bucket, "public": True}
                )
            results[bucket] = {"status": r.status_code, "response": r.text[:200]}
        except Exception as e:
            results[bucket] = {"error": str(e)}
    return results


@router.get("/debug/env-path")
def debug_env_path():
    env_path = Path(__file__).resolve().parent.parent.parent / ".env"
    exists = env_path.exists()
    content_preview = {}
    if exists:
        for line in env_path.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, val = line.partition("=")
                content_preview[key] = f"set ({len(val)} chars)" if val else "EMPTY"
    return {
        "env_file_path": str(env_path),
        "exists": exists,
        "keys_found": content_preview,
    }
