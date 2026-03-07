"""
Suggestions Agent: scans all scenes and generates per-scene actionable suggestions.
Runs in background after full pipeline completes.
"""
import json, re
from app.pipeline.llm_client import chat_completion_sync as chat_completion


def generate_suggestions(scenes: list[dict]) -> list[dict]:
    """
    scenes: list of Scene dicts with id, title, script, fact_check_result, scene_type, script_length
    Returns: list of {scene_id, type, message, action, priority}
    """
    suggestions = []

    avg_len = sum(s.get("script_length", 0) for s in scenes) / max(len(scenes), 1)

    for scene in scenes:
        scene_id = scene.get("id", "")
        script_len = scene.get("script_length", 0)
        fact_result = scene.get("fact_check_result", "[]")
        scene_type = scene.get("scene_type", "narrative")
        title = scene.get("title", "")

        # Pacing check — scene too long
        if script_len > avg_len * 2.5 and script_len > 600:
            suggestions.append({
                "scene_id": scene_id,
                "type": "pacing",
                "message": f'"{title}" is significantly longer than other scenes and may feel slow.',
                "action": "split",
                "priority": "high",
            })

        # Fact check — unsupported claims
        try:
            facts = json.loads(fact_result) if fact_result else []
            unsupported = [f for f in facts if f.get("verdict") == "unsupported"]
            if len(unsupported) >= 2:
                suggestions.append({
                    "scene_id": scene_id,
                    "type": "unsupported_claims",
                    "message": f'{len(unsupported)} claims in "{title}" are not found in your source document.',
                    "action": "review_facts",
                    "priority": "high",
                })
            elif len(unsupported) == 1:
                suggestions.append({
                    "scene_id": scene_id,
                    "type": "unsupported_claims",
                    "message": f'1 claim in "{title}" could not be verified against the source.',
                    "action": "review_facts",
                    "priority": "medium",
                })
        except Exception:
            pass

        # Scene type vs script mismatch check
        script_text = scene.get("script", "")
        if scene_type == "data" and script_text:
            has_numbers = bool(re.search(r'\d+[%.]?\d*', script_text))
            if not has_numbers:
                suggestions.append({
                    "scene_id": scene_id,
                    "type": "content_mismatch",
                    "message": f'"{title}" is classified as a data scene but the script has no numbers or statistics.',
                    "action": "regen_script",
                    "priority": "medium",
                })

    return suggestions


def run_suggestions_agent(scenes: list[dict]) -> list[dict]:
    """Public entry point — also calls LLM for deeper cross-scene analysis."""
    # Rule-based suggestions first (fast)
    rule_suggestions = generate_suggestions(scenes)

    # LLM cross-scene suggestions
    if len(scenes) >= 2:
        scene_list = "\n".join(
            f"Scene {s['order_index']+1} [{s.get('scene_type','?')}]: {s.get('title','')} — tone hint: {s.get('tone','default')}"
            for s in scenes
        )
        result = chat_completion(
            system="""You are a video quality reviewer. Look at this scene list and identify cross-scene issues only.
Return JSON array of suggestions (max 3):
[{"scene_id": "SCENE_ID_HERE", "type": "tone_shift|redundancy|missing_transition", "message": "issue description", "action": "adjust_tone|merge|regen_script", "priority": "high|medium|low"}]
Use the actual scene IDs provided. Only return JSON array, no other text.""",
            user=f"Scene IDs and details:\n" + "\n".join(
                f"ID:{s.get('id','')} Scene {s['order_index']+1} [{s.get('scene_type','?')}]: {s.get('title','')}"
                for s in scenes
            ) + f"\n\nScene sequence:\n{scene_list}",
            max_tokens=400,
        )
        try:
            match = re.search(r'\[.*\]', result, re.DOTALL)
            if match:
                llm_suggestions = json.loads(match.group())
                if isinstance(llm_suggestions, list):
                    # Only keep if scene_id matches actual scene
                    valid_ids = {s.get("id") for s in scenes}
                    for s in llm_suggestions:
                        if s.get("scene_id") in valid_ids:
                            rule_suggestions.append(s)
        except Exception as e:
            print(f"[suggestions] LLM parse error: {e}")

    return rule_suggestions
