"""
Director Agent: evaluates scenes for quality, coherence, and issues.
Can be scoped to specific scenes or a custom evaluation focus.
"""
import json, re
from app.pipeline.llm_client import chat_completion


def _build_prompt(project_data: dict, scenes: list[dict], evaluation_prompt: str = None) -> tuple[str, str]:
    avg_len = sum(s.get("script_length", 0) for s in scenes) / len(scenes) if scenes else 100

    scene_summaries = []
    for s in scenes:
        script_excerpt = s.get("script", "")[:300]
        scene_summaries.append(
            f"Scene {s['order_index'] + 1} [{s.get('scene_type', 'narrative')}]: "
            f'"{s["title"]}" — {s.get("script_length", 0)} chars\n'
            f"Script excerpt: {script_excerpt}"
        )

    focus = (
        f'The user specifically asked: "{evaluation_prompt}"\n'
        f"Focus ONLY on this. Answer the specific question. Do not give generic feedback."
        if evaluation_prompt
        else "Evaluate the complete scene sequence for overall quality, pacing, coherence, and accuracy."
    )

    system = f"""You are a video director reviewing a multi-scene video.
{focus}

Respond ONLY with valid JSON:
{{
  "overall_assessment": "Direct answer in 2-3 sentences",
  "confidence": 0.0-1.0,
  "issues": [
    {{
      "type": "pacing|tone_shift|missing_visual|long_scene|unsupported_claims|redundancy|engagement|clarity",
      "scenes_affected": [1],
      "description": "Specific finding",
      "suggestion": "Concrete fix",
      "action": "split|merge|regen_script|regen_visual|review_facts|adjust_tone"
    }}
  ]
}}
Max 5 issues. Only raise real problems related to what was asked. No text outside JSON."""

    user = f"""PROJECT GOAL: {project_data.get('goal', 'Not specified')}
TONE: {project_data.get('tone', 'conversational')}
DEPTH: {project_data.get('depth', 'intermediate')}
AVERAGE SCRIPT LENGTH: {avg_len:.0f} chars

SCENES:
{chr(10).join(scene_summaries)}

Evaluation: {evaluation_prompt or 'Full quality review'}

Return JSON:"""

    return system, user


def _parse_result(result: str) -> dict:
    try:
        match = re.search(r'\{.*\}', result, re.DOTALL)
        if match:
            data = json.loads(match.group())
            if "overall_assessment" in data and "issues" in data:
                return data
    except Exception as e:
        print(f"[director] Parse error: {e} | raw: {result[:200]}")
    return {
        "overall_assessment": "Director analysis completed.",
        "confidence": 0.5,
        "issues": [],
    }


async def run_director_async(project_data: dict, scenes: list[dict], evaluation_prompt: str = None) -> dict:
    """Async version — use this from async contexts (FastAPI routes, background tasks)."""
    if not scenes:
        return {"overall_assessment": "No scenes to evaluate.", "confidence": 0.0, "issues": []}
    system, user = _build_prompt(project_data, scenes, evaluation_prompt)
    result = await chat_completion(system, user, max_tokens=700)
    return _parse_result(result)


def run_director(project_data: dict, scenes: list, evaluation_prompt: str = None) -> dict:
    """Sync version — only call from sync pipeline workers (orchestrator threads)."""
    if not scenes:
        return {"overall_assessment": "No scenes to evaluate.", "confidence": 0.0, "issues": []}
    from app.pipeline.llm_client import chat_completion_sync
    system, user = _build_prompt(project_data, scenes, evaluation_prompt)
    result = chat_completion_sync(system, user, max_tokens=700)
    return _parse_result(result)
