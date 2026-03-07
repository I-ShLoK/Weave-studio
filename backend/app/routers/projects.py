from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from app.database import get_db
from app.models import Project, Scene, Document, SceneVersion
from app.auth import get_current_user_dev as get_current_user
from datetime import datetime
import json

router = APIRouter()


class ProjectCreate(BaseModel):
    title: str
    description: Optional[str] = None
    goal: Optional[str] = None
    tone: Optional[str] = "conversational"
    depth: Optional[str] = "intermediate"


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    goal: Optional[str] = None
    tone: Optional[str] = None
    depth: Optional[str] = None


class ProjectResponse(BaseModel):
    id: str
    title: str
    description: Optional[str]
    status: str
    goal: Optional[str]
    tone: Optional[str]
    depth: Optional[str]
    export_url: Optional[str]
    export_status: Optional[str]
    suggestions: Optional[str]
    director_report: Optional[str]
    created_at: datetime
    updated_at: datetime
    scene_count: int = 0

    class Config:
        from_attributes = True


def project_to_response(p: Project, scene_count: int = 0) -> ProjectResponse:
    return ProjectResponse(
        id=str(p.id), title=p.title, description=p.description,
        status=p.status, goal=p.goal, tone=p.tone, depth=p.depth,
        export_url=p.export_url, export_status=p.export_status,
        suggestions=p.suggestions, director_report=p.director_report,
        created_at=p.created_at, updated_at=p.updated_at, scene_count=scene_count,
    )


@router.post("", response_model=ProjectResponse)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = Project(
        user_id=str(current_user.id), title=data.title, description=data.description,
        goal=data.goal, tone=data.tone or "conversational", depth=data.depth or "intermediate",
    )
    db.add(project); db.commit(); db.refresh(project)
    return project_to_response(project, 0)


@router.get("", response_model=List[ProjectResponse])
def list_projects(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    projects = db.query(Project).filter(Project.user_id == str(current_user.id)).order_by(Project.created_at.desc()).all()
    result = []
    for p in projects:
        sc = db.query(Scene).filter(Scene.project_id == str(p.id)).count()
        result.append(project_to_response(p, sc))
    return result


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(project_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == str(current_user.id)).first()
    if not project: raise HTTPException(status_code=404, detail="Project not found")
    sc = db.query(Scene).filter(Scene.project_id == str(project.id)).count()
    return project_to_response(project, sc)


@router.put("/{project_id}", response_model=ProjectResponse)
def update_project(project_id: str, data: ProjectUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == str(current_user.id)).first()
    if not project: raise HTTPException(status_code=404, detail="Project not found")
    if data.title is not None: project.title = data.title
    if data.description is not None: project.description = data.description
    if data.goal is not None: project.goal = data.goal
    if data.tone is not None: project.tone = data.tone
    if data.depth is not None: project.depth = data.depth
    db.commit(); db.refresh(project)
    sc = db.query(Scene).filter(Scene.project_id == str(project.id)).count()
    return project_to_response(project, sc)


@router.delete("/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == str(current_user.id)).first()
    if not project: raise HTTPException(status_code=404, detail="Project not found")
    scenes = db.query(Scene).filter(Scene.project_id == project_id).all()
    for s in scenes:
        db.query(SceneVersion).filter(SceneVersion.scene_id == s.id).delete()
    db.query(Scene).filter(Scene.project_id == project_id).delete()
    db.query(Document).filter(Document.project_id == project_id).delete()
    db.delete(project); db.commit()
    return {"message": "Project deleted"}


@router.post("/{project_id}/export/video")
async def export_full_video(project_id: str, background_tasks: BackgroundTasks,
                             db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == str(current_user.id)).first()
    if not project: raise HTTPException(status_code=404, detail="Project not found")
    project.export_status = "processing"; db.commit()
    from app.pipeline.orchestrator import export_full_video_pipeline
    background_tasks.add_task(export_full_video_pipeline, project_id)
    return {"message": "Export started", "project_id": project_id}


class DirectorReviewRequest(BaseModel):
    evaluation_prompt: Optional[str] = None


@router.post("/{project_id}/director-review")
async def run_director_review(project_id: str, background_tasks: BackgroundTasks,
                               request: DirectorReviewRequest = DirectorReviewRequest(),
                               db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Manually trigger the Director Agent with an optional evaluation focus."""
    project = db.query(Project).filter(Project.id == project_id, Project.user_id == str(current_user.id)).first()
    if not project: raise HTTPException(status_code=404, detail="Project not found")

    evaluation_prompt = request.evaluation_prompt if request else None

    async def run_with_prompt():
        from app.pipeline.director_agent import run_director_async
        from app.database import SessionLocal
        db2 = SessionLocal()
        try:
            proj = db2.query(Project).filter(Project.id == project_id).first()
            if not proj: return
            scenes_list = db2.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
            scene_data = [{
                "title": s.title or f"Scene {s.order_index + 1}",
                "summary": s.summary or "",
                "script": s.script or "",
                "script_length": len(s.script or ""),
                "scene_type": s.scene_type or "narrative",
                "fact_check_summary": "",
                "order_index": s.order_index,
            } for s in scenes_list]
            project_data = {"goal": proj.goal or "", "tone": proj.tone or "conversational", "depth": proj.depth or "intermediate"}
            report = await run_director_async(project_data, scene_data, evaluation_prompt=evaluation_prompt)
            proj.director_report = json.dumps(report)
            db2.commit()
        except Exception as e:
            print(f"[director-review] Error: {e}")
        finally:
            db2.close()

    background_tasks.add_task(run_with_prompt)
    return {"message": "Director review started"}


# ── Agentic Command Endpoint ──────────────────────────────────────────────────
class AgentCommandRequest(BaseModel):
    command: str
    project_id: str
    scene_id: Optional[str] = None
    context: Optional[dict] = None  # {scenes: [...], project: {...}}


@router.post("/{project_id}/agent-command")
async def agent_command(
    project_id: str,
    request: AgentCommandRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    NL command endpoint. Returns a structured action plan that the frontend executes.
    The LLM decides which actions to take based on the command + context.
    """
    from app.pipeline.llm_client import chat_completion

    project = db.query(Project).filter(
        Project.id == project_id, Project.user_id == str(current_user.id)
    ).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()

    scene_list_str = "\n".join([
        f"  Scene {s.order_index + 1} (id:{s.id}): \"{s.title or 'Untitled'}\" [{s.scene_type or 'narrative'}] status:{s.status}"
        for s in scenes
    ])

    context_scene = None
    if request.scene_id:
        context_scene = next((s for s in scenes if s.id == request.scene_id), None)

    current_scene_str = ""
    if context_scene:
        current_scene_str = f"""
CURRENTLY SELECTED SCENE:
  id: {context_scene.id}
  title: {context_scene.title or 'Untitled'}
  order: Scene {context_scene.order_index + 1}
  type: {context_scene.scene_type or 'narrative'}
  status: {context_scene.status}
  tone: {context_scene.tone or project.tone or 'conversational'}
  depth: {context_scene.depth or project.depth or 'intermediate'}
  voice: {context_scene.voice or 'nova'}
  script_excerpt: {(context_scene.script or '')[:200]}
"""

    result = await chat_completion(
        system="""You are the AI agent for StoryWeaver Studio, a research-paper-to-video app.
You interpret natural language commands and return a JSON action plan.

AVAILABLE ACTIONS:
- regenerate_scene: regen stages of current scene. stages: array of "script"|"visual"|"image"|"voice"|"video"
- regenerate_all: regen all scenes. stages: array
- update_scene: update scene fields. fields: {title?, summary?, script?, visual_prompt?, tone?, depth?, voice?}
- update_project: update project. fields: {title?, goal?, tone?, depth?}
- split_scene: split current scene in half
- merge_scene: merge current scene with next
- delete_scene: delete current scene
- director_review: run Scene Director with an evaluation_prompt
- export_video: export full video
- upload_document: tell user to use Upload button (cannot be done programmatically)
- batch_regen: regen all scenes with instruction
- reorder_scenes: not yet supported, tell user to drag in sidebar
- none: just explain something, no action needed

Respond ONLY with valid JSON:
{
  "interpretation": "1 sentence: what you understood the user wants",
  "steps": [
    {
      "action": "action_name",
      "description": "what this step does, shown to user",
      "params": {}
    }
  ],
  "message": "Friendly confirmation message to show after executing"
}

Rules:
- "this scene" / "current scene" = the currently selected scene
- If ambiguous between script/image/voice, default to script+voice+video
- For tone/style changes, always regen script+voice+video
- For visual changes, regen image+video
- Keep steps minimal — don't add unnecessary steps
- If command is a question or not actionable, use action "none"
""",
        user=f"""PROJECT: "{project.title}" | tone:{project.tone} | depth:{project.depth}
TOTAL SCENES: {len(scenes)}

ALL SCENES:
{scene_list_str}
{current_scene_str}
USER COMMAND: {request.command}

Return JSON action plan:""",
        max_tokens=600,
    )

    try:
        import re
        match = re.search(r'\{.*\}', result, re.DOTALL)
        if match:
            plan = json.loads(match.group())
            # Inject full scene_id into steps that reference current scene
            for step in plan.get("steps", []):
                if step["action"] in ("regenerate_scene", "update_scene", "split_scene", "merge_scene", "delete_scene"):
                    if not step["params"].get("scene_id") and request.scene_id:
                        step["params"]["scene_id"] = request.scene_id
                    if not step["params"].get("project_id"):
                        step["params"]["project_id"] = project_id
                if step["action"] in ("regenerate_all", "batch_regen", "export_video", "director_review"):
                    step["params"]["project_id"] = project_id
            return plan
    except Exception as e:
        print(f"[agent] Parse error: {e} | raw: {result[:300]}")

    return {
        "interpretation": request.command,
        "steps": [{"action": "none", "description": "Could not parse command", "params": {}}],
        "message": "I couldn't understand that command. Try being more specific, like 'make scene 2 more formal' or 'regenerate all images'.",
    }
