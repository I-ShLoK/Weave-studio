"""
Pipeline Orchestrator — full agentic pipeline with:
- Scene type classification and visual routing
- Pipeline logs (agent reasoning)
- Edit instructions threading
- Director agent + suggestions agent (post-pipeline)
- DOCX figure injection
- Modular per-scene regeneration
"""
import uuid, asyncio, traceback, json
from datetime import datetime
from app.models import Scene, Project, SceneVersion, Document
from app.pipeline.content_parser   import parse_content, has_figure_reference
from app.pipeline.scene_planner    import plan_scene
from app.pipeline.script_generator import generate_script
from app.pipeline.visual_generator import generate_visual_prompt
from app.pipeline.image_generator  import generate_image
from app.pipeline.voice_generator  import generate_voice
from app.pipeline.video_composer   import compose_video
from app.pipeline.fact_checker     import check_facts
from app.pipeline.diagram_generator import generate_diagram
from app.pipeline.director_agent   import run_director
from app.pipeline.suggestions_agent import run_suggestions_agent

MAX_PARALLEL = 6


def _db():
    from app.database import SessionLocal
    return SessionLocal()


def _now_iso():
    return datetime.utcnow().isoformat()


async def _run_sync(fn, *args):
    """Run a blocking sync function in a thread pool so it doesn't block the event loop."""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, fn, *args)


def _append_log(db, scene, stage: str, reasoning: str, model: str = ""):
    """Append an entry to the scene's pipeline_log JSON."""
    try:
        existing = json.loads(scene.pipeline_log or "[]")
    except Exception:
        existing = []
    existing.append({
        "stage": stage,
        "reasoning": reasoning,
        "model": model,
        "timestamp": _now_iso(),
    })
    scene.pipeline_log = json.dumps(existing)


def _save_version(db, scene, stage: str, content: str, instruction: str = ""):
    if content:
        db.add(SceneVersion(
            id=str(uuid.uuid4()),
            scene_id=scene.id,
            stage=stage,
            content=content,
            instruction=instruction,
        ))


# ── Public sync entry points ──────────────────────────────────────────────────

def run_full_pipeline(project_id: str, document_text: str, extracted_figures: dict = None):
    _run(lambda: _full_pipeline(project_id, document_text, extracted_figures or {}))

def regenerate_scene_pipeline(scene_id: str, project_id: str, flags: dict, edit_instruction: str = ""):
    _run(lambda: _regen_scene(scene_id, project_id, flags, edit_instruction))

def regenerate_all_pipeline(project_id: str, flags: dict, edit_instruction: str = ""):
    _run(lambda: _regen_all(project_id, flags, edit_instruction))

def export_full_video_pipeline(project_id: str, callback_url: str = ""):
    _run(lambda: _export_video(project_id))

def _run(coro_factory):
    try:
        asyncio.run(coro_factory())
    except Exception as e:
        print(f"[orchestrator] ERROR: {e}"); traceback.print_exc()


# ── Full pipeline ─────────────────────────────────────────────────────────────

async def _full_pipeline(project_id: str, document_text: str, extracted_figures: dict):
    db = _db()
    try:
        project  = db.query(Project).filter(Project.id == project_id).first()
        tone     = project.tone  if project else "conversational"
        depth    = project.depth if project else "intermediate"
        goal     = project.goal  if project else ""
        sections = parse_content(document_text)
        total    = len(sections)

        # Clear existing scenes
        existing = db.query(Scene).filter(Scene.project_id == project_id).all()
        for s in existing:
            db.query(SceneVersion).filter(SceneVersion.scene_id == s.id).delete()
            db.delete(s)
        db.commit()

        # Create placeholder rows immediately
        for sec in sections:
            db.add(Scene(
                id=str(uuid.uuid4()), project_id=project_id,
                order_index=sec["index"], title=f"Scene {sec['index']+1}",
                status="processing", parser_done=True,
                source_text=sec["raw_text"],
                source_index=sec["index"], source_total=total,
                pipeline_log="[]",
            ))
        db.commit()

        rows    = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
        records = [(r.id, sec) for r, sec in zip(rows, sections)]
        db.close()

        sem = asyncio.Semaphore(MAX_PARALLEL)
        async def bounded(sid, sec):
            async with sem:
                await _process_scene(sid, sec, tone=tone, depth=depth, goal=goal,
                                     extracted_figures=extracted_figures)

        await asyncio.gather(*[bounded(sid, sec) for sid, sec in records])

        # Post-pipeline: Director Agent + Suggestions Agent
        await _run_post_pipeline_agents(project_id)

        db2 = _db()
        try:
            proj = db2.query(Project).filter(Project.id == project_id).first()
            if proj: proj.status = "ready"; db2.commit()
            print(f"[pipeline] ✓ Project {project_id} complete ({total} scenes)")
        finally:
            db2.close()

    except Exception as e:
        print(f"[pipeline] ERROR: {e}"); traceback.print_exc()
        _set_project_status(project_id, "error")
    finally:
        try: db.close()
        except: pass


async def _process_scene(scene_id: str, section: dict, tone="", depth="", goal="", extracted_figures=None):
    db = _db()
    extracted_figures = extracted_figures or {}
    try:
        scene = db.query(Scene).filter(Scene.id == scene_id).first()
        if not scene: return

        # ── Planner Agent ─────────────────────────────────────────────────────
        plan = await _run_sync(plan_scene, section)
        scene.title = plan["title"]
        scene.summary = plan["summary"]
        scene.scene_type = plan.get("scene_type", "narrative")
        scene.planner_done = True
        _append_log(db, scene, "Planner Agent",
            f"Scene classified as '{scene.scene_type}'. {plan.get('type_reasoning', '')} "
            f"Title: \"{scene.title}\"")
        db.commit()

        # ── Script Agent ──────────────────────────────────────────────────────
        script, conf = await _run_sync(generate_script, plan, tone, depth, goal, "")
        scene.script = script
        scene.script_confidence = conf
        scene.script_done = True
        _append_log(db, scene, "Script Agent",
            f"Generated {len(script.split())} word script with {conf*100:.0f}% confidence. "
            f"Tone: {tone or 'default'}, Depth: {depth or 'default'}.")
        db.commit()

        # ── Visual Agent ──────────────────────────────────────────────────────
        vp, vc = await _run_sync(generate_visual_prompt,
            {"title": scene.title, "summary": scene.summary, "script": script, "scene_type": scene.scene_type},
            tone, depth, ""
        )
        scene.visual_prompt = vp
        scene.visual_confidence = vc
        scene.visual_done = True

        visual_mode = "diagram" if scene.scene_type in ("conceptual", "methodological") else "ai_image"
        # Check for extracted figure
        if extracted_figures and has_figure_reference(section.get("raw_text", "")):
            # Find closest extracted figure by paragraph proximity
            source_idx = section.get("index", 0)
            for para_idx, fig_url in sorted(extracted_figures.items()):
                if abs(para_idx - source_idx * 10) < 20:  # rough proximity
                    visual_mode = "extracted"
                    scene.image_url = fig_url
                    scene.image_source = "extracted"
                    scene.image_done = True
                    break

        _append_log(db, scene, "Visual Agent",
            f"Visual mode selected: {visual_mode}. "
            f"Scene type '{scene.scene_type}' → "
            f"{'diagram generation' if visual_mode == 'diagram' else 'extracted from document' if visual_mode == 'extracted' else 'AI image generation'}.")
        db.commit()

        # ── Fact Checker Agent (background, non-blocking) ─────────────────────
        asyncio.create_task(_fact_check_bg(scene_id, script, section.get("raw_text", "")))

        # ── Image Agent + Voice Agent (parallel) ─────────────────────────────
        if visual_mode == "diagram":
            image_task = generate_diagram(
                {"title": scene.title, "summary": scene.summary, "script": script, "scene_type": scene.scene_type},
                scene_id
            )
        elif visual_mode == "extracted":
            image_task = asyncio.sleep(0)  # already set
        else:
            image_task = generate_image(vp, scene_id)

        voice_task = generate_voice(script, scene_id, voice=scene.voice or "nova")

        if visual_mode == "extracted":
            audio_url = await voice_task
            image_url = scene.image_url
        else:
            image_url, audio_url = await asyncio.gather(image_task, voice_task)

        if image_url and visual_mode != "extracted":
            scene.image_url = image_url
            scene.image_source = "diagram" if visual_mode == "diagram" else "ai"
        scene.image_done = True
        scene.audio_url = audio_url
        scene.voice_done = True

        _append_log(db, scene, "Image Agent",
            f"{'Diagram' if visual_mode == 'diagram' else 'Extracted' if visual_mode == 'extracted' else 'AI-generated'} "
            f"image {'generated' if visual_mode != 'extracted' else 'injected from source document'}.")
        _append_log(db, scene, "Voice Agent",
            f"Voice synthesized using '{scene.voice or 'nova'}' voice profile.")
        db.commit()

        # ── Video Agent ───────────────────────────────────────────────────────
        scene.video_url = await compose_video(image_url or "", audio_url, scene_id, caption_text=script)
        scene.video_done = True
        scene.status = "ready"
        _append_log(db, scene, "Video Agent", "Scene video composed with captions synced to audio.")
        db.commit()
        print(f"[pipeline] ✓ '{scene.title}' [{scene.scene_type}]")

    except Exception as e:
        print(f"[pipeline] Scene {scene_id} error: {e}"); traceback.print_exc()
        _set_scene_status(db, scene_id, "error")
    finally:
        db.close()


async def _fact_check_bg(scene_id: str, script: str, source: str):
    try:
        facts = check_facts(script, source)
        db = _db()
        sc = db.query(Scene).filter(Scene.id == scene_id).first()
        if sc:
            sc.fact_check_result = json.dumps(facts)
            sc.fact_check_done = True
            supported = sum(1 for f in facts if f.get("verdict") == "supported")
            _append_log(db, sc, "Fact Checker Agent",
                f"Verified {len(facts)} claims: {supported} supported, "
                f"{len(facts) - supported} need review.")
            db.commit()
        db.close()
    except Exception as e:
        print(f"[pipeline] Fact-check error: {e}")


async def _run_post_pipeline_agents(project_id: str):
    """Run Director + Suggestions agents after all scenes complete."""
    db = _db()
    try:
        project = db.query(Project).filter(Project.id == project_id).first()
        if not project: return
        scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()

        scene_dicts = [{
            "id": s.id, "order_index": s.order_index, "title": s.title or "",
            "summary": s.summary or "", "script": s.script or "",
            "script_length": len(s.script or ""), "scene_type": s.scene_type or "narrative",
            "tone": s.tone or "", "fact_check_result": s.fact_check_result or "[]",
            "fact_check_summary": _fact_summary(s.fact_check_result),
        } for s in scenes]

        # Director Agent
        project_data = {"goal": project.goal or "", "tone": project.tone or "", "depth": project.depth or ""}
        director_report = await _run_sync(run_director, project_data, scene_dicts)
        project.director_report = json.dumps(director_report)
        print(f"[director] ✓ Report generated for project {project_id}")

        # Suggestions Agent
        suggestions = await _run_sync(run_suggestions_agent, scene_dicts)
        project.suggestions = json.dumps(suggestions)
        print(f"[suggestions] ✓ {len(suggestions)} suggestions for project {project_id}")

        db.commit()
    except Exception as e:
        print(f"[post-pipeline] Error: {e}"); traceback.print_exc()
    finally:
        db.close()


def _fact_summary(fact_json: str) -> str:
    try:
        facts = json.loads(fact_json or "[]")
        if not facts: return ""
        supported = sum(1 for f in facts if f.get("verdict") == "supported")
        unsupported = sum(1 for f in facts if f.get("verdict") == "unsupported")
        return f"Fact check: {supported}/{len(facts)} supported, {unsupported} unsupported."
    except Exception:
        return ""


# ── Single scene regen ────────────────────────────────────────────────────────

async def _regen_scene(scene_id: str, project_id: str, flags: dict, edit_instruction: str = ""):
    db = _db()
    try:
        scene   = db.query(Scene).filter(Scene.id == scene_id).first()
        if not scene: return
        project = db.query(Project).filter(Project.id == project_id).first()
        tone    = scene.tone  or (project.tone  if project else "conversational")
        depth   = scene.depth or (project.depth if project else "intermediate")
        goal    = project.goal if project else ""
        scene.status = "processing"
        db.commit()

        do_script = flags.get("script", False)
        do_visual = flags.get("visual", False) or do_script
        do_image  = flags.get("image",  False) or do_visual
        do_voice  = flags.get("voice",  False) or do_script
        do_video  = flags.get("video",  False) or do_image or do_voice

        if do_script:
            _save_version(db, scene, "script", scene.script, edit_instruction); db.commit()

            def _regen_script():
                return generate_script(
                    {
                        "title": scene.title, "summary": scene.summary,
                        "raw_text": scene.source_text or "",
                        "existing_script": scene.script or "",
                        "scene_type": scene.scene_type or "narrative",
                    },
                    tone=tone, depth=depth, goal=goal,
                    edit_instruction=edit_instruction,
                )
            script, conf = await _run_sync(_regen_script)
            scene.script = script
            scene.script_confidence = conf
            scene.script_done = True
            mode = "edit-instruction rewrite" if edit_instruction else "fresh generation"
            _append_log(db, scene, "Script Agent",
                f"Script regenerated via {mode}. "
                + (f'Instruction: "{edit_instruction[:80]}"' if edit_instruction else ""))
            db.commit()
            asyncio.create_task(_fact_check_bg(scene_id, script, scene.source_text or ""))

        if do_visual:
            _save_version(db, scene, "visual_prompt", scene.visual_prompt, edit_instruction); db.commit()

            def _regen_visual():
                return generate_visual_prompt(
                    {
                        "title": scene.title, "summary": scene.summary,
                        "script": scene.script or "",
                        "scene_type": scene.scene_type or "narrative",
                        "existing_prompt": scene.visual_prompt or "",
                    },
                    tone=tone, depth=depth,
                    edit_instruction=edit_instruction,
                )
            vp, vc = await _run_sync(_regen_visual)
            scene.visual_prompt = vp
            scene.visual_confidence = vc
            scene.visual_done = True
            _append_log(db, scene, "Visual Agent",
                f"Visual prompt regenerated. "
                + (f'Instruction applied: "{edit_instruction[:60]}"' if edit_instruction else ""))
            db.commit()

        if do_image and do_voice and scene.visual_prompt and scene.script:
            _save_version(db, scene, "image", scene.image_url)
            _save_version(db, scene, "audio", scene.audio_url); db.commit()

            scene_type = scene.scene_type or "narrative"
            if scene_type in ("conceptual", "methodological"):
                image_task = generate_diagram(
                    {"title": scene.title, "summary": scene.summary,
                     "script": scene.script, "scene_type": scene_type},
                    scene_id
                )
            else:
                image_task = generate_image(scene.visual_prompt, scene_id)

            image_url, audio_url = await asyncio.gather(
                image_task,
                generate_voice(scene.script, scene_id, voice=scene.voice or "nova"),
            )
            scene.image_url = image_url; scene.image_done = True
            scene.audio_url = audio_url; scene.voice_done = True
            _append_log(db, scene, "Image Agent", f"Image regenerated ({scene_type} → {'diagram' if scene_type in ('conceptual','methodological') else 'ai'}).")
            _append_log(db, scene, "Voice Agent", "Voice re-synthesized.")
            db.commit()
        else:
            if do_image and scene.visual_prompt:
                _save_version(db, scene, "image", scene.image_url); db.commit()
                scene_type = scene.scene_type or "narrative"
                if scene_type in ("conceptual", "methodological"):
                    img = await generate_diagram(
                        {"title": scene.title, "summary": scene.summary,
                         "script": scene.script or "", "scene_type": scene_type},
                        scene_id
                    )
                else:
                    img = await generate_image(scene.visual_prompt, scene_id)
                scene.image_url = img; scene.image_done = True
                db.commit()
            if do_voice and scene.script:
                _save_version(db, scene, "audio", scene.audio_url); db.commit()
                scene.audio_url = await generate_voice(scene.script, scene_id, voice=scene.voice or "nova")
                scene.voice_done = True; db.commit()

        if do_video:
            _save_version(db, scene, "video", scene.video_url); db.commit()
            scene.video_url = await compose_video(
                scene.image_url or "", scene.audio_url or "", scene_id, caption_text=scene.script or "")
            scene.video_done = True
            _append_log(db, scene, "Video Agent", "Scene video recomposed.")
            db.commit()

        scene.status = "ready"; db.commit()
        print(f"[regen] ✓ Scene {scene_id}")

    except Exception as e:
        print(f"[regen] ERROR {scene_id}: {e}"); traceback.print_exc()
        _set_scene_status(db, scene_id, "error")
    finally:
        db.close()


# ── Batch regen ───────────────────────────────────────────────────────────────

async def _regen_all(project_id: str, flags: dict, edit_instruction: str = ""):
    db = _db()
    try:
        scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
        ids = [s.id for s in scenes]
        for s in scenes: s.status = "processing"
        db.commit()
        print(f"[batch] {len(ids)} scenes, flags={flags}")
    finally:
        db.close()

    sem = asyncio.Semaphore(MAX_PARALLEL)
    async def bounded(sid):
        async with sem:
            await _regen_scene(sid, project_id, flags, edit_instruction)
    await asyncio.gather(*[bounded(sid) for sid in ids])
    print("[batch] ✓ done")


# ── Full export ───────────────────────────────────────────────────────────────

async def _export_video(project_id: str):
    from app.pipeline.video_composer import compose_full_video
    db = _db()
    try:
        scenes = db.query(Scene).filter(
            Scene.project_id == project_id, Scene.video_url != None
        ).order_by(Scene.order_index).all()
        urls = [s.video_url for s in scenes if s.video_url]
        db.close()
        if not urls:
            _set_project_export_status(project_id, "error"); return
        full_url = await compose_full_video(urls, project_id)
        db2 = _db()
        proj = db2.query(Project).filter(Project.id == project_id).first()
        if proj:
            proj.export_url = full_url
            proj.export_status = "ready" if full_url else "error"
            db2.commit()
        db2.close()
    except Exception as e:
        print(f"[export] ERROR: {e}"); traceback.print_exc()
        _set_project_export_status(project_id, "error")
    finally:
        try: db.close()
        except: pass


# ── Scene split / merge ───────────────────────────────────────────────────────

async def _split_scene(scene_id: str, split_at: int):
    """Split scene at character offset split_at, create two new scenes."""
    db = _db()
    try:
        scene = db.query(Scene).filter(Scene.id == scene_id).first()
        if not scene: return None, None
        script = scene.script or ""
        if split_at <= 0 or split_at >= len(script):
            # Split at midpoint
            split_at = len(script) // 2

        # Find sentence boundary near split_at
        region = script[max(0, split_at-50):min(len(script), split_at+50)]
        boundary = region.find('. ')
        if boundary >= 0:
            split_at = max(0, split_at-50) + boundary + 1

        part1 = script[:split_at].strip()
        part2 = script[split_at:].strip()

        project_id = scene.project_id

        # Update original scene
        scene.script = part1
        scene.script_done = True
        scene.visual_done = False; scene.image_done = False
        scene.voice_done = False; scene.video_done = False
        scene.image_url = None; scene.audio_url = None; scene.video_url = None

        # Create new scene after original
        new_scene = Scene(
            id=str(uuid.uuid4()), project_id=project_id,
            order_index=scene.order_index + 0.5,
            title=f"{scene.title} (cont.)",
            summary=scene.summary, script=part2,
            source_text=scene.source_text,
            source_index=scene.source_index, source_total=scene.source_total,
            scene_type=scene.scene_type, tone=scene.tone, depth=scene.depth,
            voice=scene.voice, status="processing", pipeline_log="[]",
            script_done=True, parser_done=True, planner_done=True,
        )
        db.add(new_scene)
        db.commit()

        # Reindex all scenes
        all_scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
        for i, s in enumerate(all_scenes):
            s.order_index = i
        db.commit()

        s1_id = scene.id
        s2_id = new_scene.id
        db.close()

        # Regenerate media for both halves
        await _regen_scene(s1_id, project_id, {"image": True, "voice": True, "video": True})
        await _regen_scene(s2_id, project_id, {"visual": True, "image": True, "voice": True, "video": True})
        return s1_id, s2_id
    except Exception as e:
        print(f"[split] Error: {e}"); traceback.print_exc()
        return None, None
    finally:
        try: db.close()
        except: pass


def split_scene_pipeline(scene_id: str, split_at: int = -1):
    _run(lambda: _split_scene(scene_id, split_at))


async def _merge_scenes(scene_id_1: str, scene_id_2: str):
    """Merge two adjacent scenes into one."""
    db = _db()
    try:
        s1 = db.query(Scene).filter(Scene.id == scene_id_1).first()
        s2 = db.query(Scene).filter(Scene.id == scene_id_2).first()
        if not s1 or not s2: return None

        # Combine scripts
        combined_script = (s1.script or "") + " " + (s2.script or "")
        combined_source = (s1.source_text or "") + "\n\n" + (s2.source_text or "")
        project_id = s1.project_id

        s1.script = combined_script
        s1.source_text = combined_source
        s1.script_done = True
        s1.visual_done = False; s1.image_done = False
        s1.voice_done = False; s1.video_done = False
        s1.image_url = None; s1.audio_url = None; s1.video_url = None
        s1.status = "processing"

        # Delete s2 versions and scene
        db.query(SceneVersion).filter(SceneVersion.scene_id == scene_id_2).delete()
        db.delete(s2)
        db.commit()

        # Reindex
        all_scenes = db.query(Scene).filter(Scene.project_id == project_id).order_by(Scene.order_index).all()
        for i, sc in enumerate(all_scenes):
            sc.order_index = i
        db.commit()
        db.close()

        # Regenerate merged scene
        await _regen_scene(scene_id_1, project_id,
                           {"visual": True, "image": True, "voice": True, "video": True})
        return scene_id_1
    except Exception as e:
        print(f"[merge] Error: {e}"); traceback.print_exc()
        return None
    finally:
        try: db.close()
        except: pass


def merge_scenes_pipeline(scene_id_1: str, scene_id_2: str):
    _run(lambda: _merge_scenes(scene_id_1, scene_id_2))


# ── Helpers ───────────────────────────────────────────────────────────────────

def _set_scene_status(db, scene_id, status):
    try:
        sc = db.query(Scene).filter(Scene.id == scene_id).first()
        if sc: sc.status = status; db.commit()
    except: pass

def _set_project_status(project_id, status):
    db = _db()
    try:
        p = db.query(Project).filter(Project.id == project_id).first()
        if p: p.status = status; db.commit()
    finally: db.close()

def _set_project_export_status(project_id, status):
    db = _db()
    try:
        p = db.query(Project).filter(Project.id == project_id).first()
        if p: p.export_status = status; db.commit()
    finally: db.close()
