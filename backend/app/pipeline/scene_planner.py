"""
Scene Planner: title + summary + scene_type classification from raw text.
Returns plan dict with pipeline_log entry.
"""
import json, re
from typing import Dict
from app.pipeline.llm_client import chat_completion_sync as chat_completion


def plan_scene(section: Dict) -> Dict:
    raw_text = section.get("raw_text", "")
    idx = section.get("index", 0)

    result = chat_completion(
        system='''You are a screenwriter and content analyst. Given a text section, respond ONLY with valid JSON:
{
  "title": "short scene title (max 8 words)",
  "summary": "2-3 sentence summary",
  "scene_type": "narrative|conceptual|data|methodological",
  "type_reasoning": "one sentence explaining why you chose this type"
}

Scene type guide:
- narrative: story, background, context, introduction, conclusion
- conceptual: definitions, theories, abstract ideas, explanations
- data: statistics, results, findings, numbers, charts, experiments
- methodological: process, steps, workflow, how-to, procedure

No other text.''',
        user=f"Analyze this section:\n\n{raw_text[:1500]}",
        max_tokens=250,
    )

    try:
        match = re.search(r'\{.*\}', result, re.DOTALL)
        if match:
            data = json.loads(match.group())
            scene_type = data.get("scene_type", "narrative")
            if scene_type not in ("narrative", "conceptual", "data", "methodological"):
                scene_type = "narrative"
            return {
                "index": idx,
                "raw_text": raw_text,
                "title": data.get("title", f"Scene {idx + 1}"),
                "summary": data.get("summary", raw_text[:200]),
                "scene_type": scene_type,
                "type_reasoning": data.get("type_reasoning", ""),
            }
    except Exception:
        pass

    # Fallback
    lines = [l.strip() for l in raw_text.splitlines() if l.strip()]
    title = lines[0][:80] if lines else f"Scene {idx + 1}"
    title = re.sub(r'^Scene\s+\d+:\s*', '', title).strip() or title
    return {
        "index": idx, "raw_text": raw_text,
        "title": title,
        "summary": " ".join(lines[1:3]) if len(lines) > 1 else raw_text[:200],
        "scene_type": "narrative",
        "type_reasoning": "Fallback classification",
    }
