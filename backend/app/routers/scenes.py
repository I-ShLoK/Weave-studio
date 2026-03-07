from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
import uuid, json

from app.database import get_db
from app.models import Scene, Project, SceneVersion
from app.auth import get_current_user_dev as get_current_user
from app.pipeline.orchestrator import regenerate_scene_pipeline, regenerate_all_pipeline

router = APIRouter()

# ── Pydantic models ────────────────────────────────────────────────────────────

class SceneResponse(BaseModel):
    id: str
    project_id: str
    order_index: int
    title: Optional[str] = None
    summary: Optional[str] = None
    script: Optional[str] = None
    visual_prompt: Optional[str] = None
    image_url: Optional[str] = None
    audio_url: Optional[str] = None
    video_url: Optional[str] = None
    infographic_url: Optional[str] = None
    status: str
    source_text: Optional[str] = None
    source_index: Optional[int] = None
    source_total: Optional[int] = None
    tone: Optional[str] = None
    depth: Optional[str] = None
    voice: Optional[str] = None
    scene_type: Optional[str] = None
    image_source: Optional[str] = None
    pipeline_log: Optional[str] = None
    fact_check_result: Optional[str] = None
    fact_check_done: bool = False
    script_confidence: Optional[float] = None
    visual_confidence: Optional[float] = None
    parser_done: bool = False
    planner_done: bool = False
    script_done: bool = False
    visual_done: bool = False
    image_done: bool = False
    voice_done: bool = False
    video_done: bool = False
    created_at: datetime
    updated_at: datetime
    class Config:
        from_attributes = True

class SceneUpdate(BaseModel):
    title: Optional[str] = None
    summary: Optional[str] = None
    script: Optional[str] = None
    visual_prompt: Optional[str] = None
    tone: Optional[str] = None
    depth: Optional[str] = None
    voice: Optional[str] = None

class RegenerateRequest(BaseModel):
    project_id: str
    scene_id: str
    regenerate_script: bool = False
    regenerate_visual: bool = False
    regenerate_image: bool = False
    regenerate_voice: bool = False
    regenerate_video: bool = False
    regenerate_infographic: bool = False
    edit_instruction: Optional[str] = None   # ← agentic edit

class BatchRegenerateRequest(BaseModel):
    project_id: str
    regenerate_script: bool = False
    regenerate_visual: bool = False
    regenerate_image: bool = False
    regenerate_voice: bool = False
    regenerate_video: bool = False

class ReorderRequest(BaseModel):
    scenes: List[dict]

class VersionResponse(BaseModel):
    id: str
    scene_id: str
    stage: str
    content: Optional[str] = None
    instruction: Optional[str] = None
    created_at: datetime
    class Config:
        from_attributes = True


# ── Helpers ────────────────────────────────────────────────────────────────────

def scene_to_response(s: Scene) -> SceneResponse:
    return SceneResponse(
        id=str(s.id), project_id=str(s.project_id), order_index=s.order_index,
        title=s.title, summary=s.summary, script=s.script, visual_prompt=s.visual_prompt,
        image_url=s.image_url, audio_url=s.audio_url, video_url=s.video_url,
        infographic_url=s.infographic_url, status=s.status,
        source_text=s.source_text, source_index=s.source_index, source_total=s.source_total,
        tone=s.tone, depth=s.depth, voice=s.voice or "nova",
        scene_type=getattr(s, 'scene_type', None),
        image_source=getattr(s, 'image_source', None),
        pipeline_log=getattr(s, 'pipeline_log', None),
        fact_check_result=s.fact_check_result, fact_check_done=s.fact_check_done or False,
        script_confidence=s.script_confidence, visual_confidence=s.visual_confidence,
        parser_done=s.parser_done or False, planner_done=s.planner_done or False,
        script_done=s.script_done or False, visual_done=s.visual_done or False,
        image_done=s.image_done or False, voice_done=s.voice_done or False,
        video_done=s.video_done or False,
        created_at=s.created_at, updated_at=s.updated_at,
    )


# ── CRUD endpoints ─────────────────────────────────────────────────────────────

@router.get("/{project_id}", response_model=List[SceneResponse])
def get_scenes(project_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
    return [scene_to_response(s) for s in scenes]

@router.get("/scene/{scene_id}", response_model=SceneResponse)
def get_scene(scene_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == scene_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    return scene_to_response(scene)

@router.put("/{project_id}/{scene_id}", response_model=SceneResponse)
def update_scene(project_id: str, scene_id: str, data: SceneUpdate,
                 db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == scene_id, Scene.project_id == project_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    if data.title is not None:   scene.title = data.title
    if data.summary is not None: scene.summary = data.summary
    if data.tone is not None:    scene.tone = data.tone
    if data.depth is not None:   scene.depth = data.depth
    if data.voice is not None:   scene.voice = data.voice
    if data.script is not None:
        if scene.script:
            db.add(SceneVersion(id=str(uuid.uuid4()), scene_id=scene.id, stage="script", content=scene.script))
        scene.script = data.script
        scene.script_done = True
        # Invalidate downstream
        scene.voice_done = False; scene.video_done = False
        scene.audio_url = None; scene.video_url = None
    if data.visual_prompt is not None:
        if scene.visual_prompt:
            db.add(SceneVersion(id=str(uuid.uuid4()), scene_id=scene.id, stage="visual_prompt", content=scene.visual_prompt))
        scene.visual_prompt = data.visual_prompt
        scene.visual_done = True
        scene.image_done = False; scene.video_done = False
        scene.image_url = None; scene.video_url = None
    db.commit(); db.refresh(scene)
    return scene_to_response(scene)

@router.delete("/scene/{scene_id}")
def delete_scene(scene_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == scene_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    project_id = scene.project_id
    order_index = scene.order_index
    # Delete versions first
    db.query(SceneVersion).filter(SceneVersion.scene_id == scene_id).delete()
    db.delete(scene)
    # Re-index remaining scenes
    remaining = db.query(Scene).filter(
        Scene.project_id == project_id, Scene.order_index > order_index
    ).all()
    for s in remaining:
        s.order_index -= 1
    db.commit()
    return {"deleted": scene_id}


# ── Pipeline endpoints ─────────────────────────────────────────────────────────

@router.post("/regenerate")
async def regenerate_scene(request: RegenerateRequest, background_tasks: BackgroundTasks,
                           db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == request.scene_id, Scene.project_id == request.project_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    scene.status = "processing"
    db.commit()
    flags = {
        "script":       request.regenerate_script,
        "visual":       request.regenerate_visual,
        "image":        request.regenerate_image,
        "voice":        request.regenerate_voice,
        "video":        request.regenerate_video,
        "infographic":  request.regenerate_infographic,
        "edit_instruction": request.edit_instruction or "",
    }
    background_tasks.add_task(regenerate_scene_pipeline, request.scene_id, request.project_id, flags)
    return {"message": "Regeneration started", "scene_id": request.scene_id}

@router.post("/batch-regenerate")
async def batch_regenerate(request: BatchRegenerateRequest, background_tasks: BackgroundTasks,
                           db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scenes = db.query(Scene).filter(Scene.project_id == request.project_id).all()
    for s in scenes:
        s.status = "processing"
    db.commit()
    background_tasks.add_task(
        regenerate_all_pipeline, request.project_id,
        {"script": request.regenerate_script, "visual": request.regenerate_visual,
         "image": request.regenerate_image, "voice": request.regenerate_voice, "video": request.regenerate_video},
    )
    return {"message": f"Batch regeneration started for {len(scenes)} scenes"}

@router.post("/{scene_id}/split")
def split_scene(scene_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == scene_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    script = scene.script or ""
    sentences = [s.strip() for s in script.replace("?", ".").replace("!", ".").split(".") if s.strip()]
    if len(sentences) < 2:
        raise HTTPException(status_code=400, detail="Scene too short to split")
    mid = len(sentences) // 2
    script_a = ". ".join(sentences[:mid]) + "."
    script_b = ". ".join(sentences[mid:]) + "."
    # Push later scenes up
    later = db.query(Scene).filter(
        Scene.project_id == scene.project_id, Scene.order_index > scene.order_index
    ).all()
    for s in later:
        s.order_index += 1
    # Update original
    scene.script = script_a
    scene.voice_done = False; scene.video_done = False
    scene.audio_url = None; scene.video_url = None
    # New scene
    new_scene = Scene(
        id=str(uuid.uuid4()), project_id=scene.project_id,
        order_index=scene.order_index + 1,
        title=f"{scene.title or 'Scene'} (cont.)",
        summary=scene.summary, script=script_b,
        visual_prompt=scene.visual_prompt,
        source_text=scene.source_text,
        source_index=scene.source_index, source_total=scene.source_total,
        tone=scene.tone, depth=scene.depth, voice=scene.voice,
        status="processing",
        parser_done=True, planner_done=True, script_done=True,
    )
    db.add(new_scene)
    db.commit()
    return {"split": True, "scene_a": str(scene.id), "scene_b": str(new_scene.id)}

@router.post("/{scene_id}/merge")
def merge_scene(scene_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    scene = db.query(Scene).filter(Scene.id == scene_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    next_scene = db.query(Scene).filter(
        Scene.project_id == scene.project_id,
        Scene.order_index == scene.order_index + 1
    ).first()
    if not next_scene:
        raise HTTPException(status_code=400, detail="No next scene to merge with")
    merged_script = f"{scene.script or ''} {next_scene.script or ''}".strip()
    scene.script = merged_script
    scene.voice_done = False; scene.video_done = False
    scene.audio_url = None; scene.video_url = None
    # Delete next scene and re-index
    db.query(SceneVersion).filter(SceneVersion.scene_id == next_scene.id).delete()
    db.delete(next_scene)
    later = db.query(Scene).filter(
        Scene.project_id == scene.project_id,
        Scene.order_index > next_scene.order_index
    ).all()
    for s in later:
        s.order_index -= 1
    db.commit()
    return {"merged": True, "scene_id": str(scene.id)}


# ── History endpoints ──────────────────────────────────────────────────────────

@router.put("/{project_id}/reorder/all")
def reorder_scenes(project_id: str, request: ReorderRequest,
                   db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    for item in request.scenes:
        scene = db.query(Scene).filter(Scene.id == item["scene_id"], Scene.project_id == project_id).first()
        if scene:
            scene.order_index = item["order_index"]
    db.commit()
    scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
    return [scene_to_response(s) for s in scenes]

@router.get("/{scene_id}/history", response_model=List[VersionResponse])
def get_scene_history(scene_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    versions = db.query(SceneVersion).filter(SceneVersion.scene_id == scene_id).order_by(SceneVersion.created_at.desc()).all()
    return [VersionResponse(
        id=str(v.id), scene_id=str(v.scene_id), stage=v.stage,
        content=v.content,
        instruction=getattr(v, 'instruction', None),
        created_at=v.created_at
    ) for v in versions]

@router.post("/{scene_id}/restore/{version_id}", response_model=SceneResponse)
def restore_version(scene_id: str, version_id: str,
                    db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    version = db.query(SceneVersion).filter(SceneVersion.id == version_id, SceneVersion.scene_id == scene_id).first()
    if not version:
        raise HTTPException(status_code=404, detail="Version not found")
    scene = db.query(Scene).filter(Scene.id == scene_id).first()
    if not scene:
        raise HTTPException(status_code=404, detail="Scene not found")
    field_map = {"script": scene.script, "visual_prompt": scene.visual_prompt,
                 "image": scene.image_url, "audio": scene.audio_url, "video": scene.video_url}
    current_content = field_map.get(version.stage)
    if current_content:
        db.add(SceneVersion(id=str(uuid.uuid4()), scene_id=scene.id, stage=version.stage, content=current_content))
    if version.stage == "script":        scene.script = version.content
    elif version.stage == "visual_prompt": scene.visual_prompt = version.content
    elif version.stage == "image":       scene.image_url = version.content
    elif version.stage == "audio":       scene.audio_url = version.content
    elif version.stage == "video":       scene.video_url = version.content
    db.commit(); db.refresh(scene)
    return scene_to_response(scene)
