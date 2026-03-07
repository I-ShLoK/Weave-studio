"""
Script Generator: narration script from scene plan.
Supports tone/depth/goal AND natural language edit instructions.
"""
from app.pipeline.llm_client import chat_completion_with_tone_sync as chat_completion_with_tone
import re


def generate_script(
    scene_plan: dict,
    tone: str = "",
    depth: str = "",
    goal: str = "",
    edit_instruction: str = "",
) -> tuple[str, float]:
    """
    Returns (script_text, confidence_score).
    If edit_instruction is provided, rewrites the existing script per the instruction.
    """
    title = scene_plan.get("title", "")
    summary = scene_plan.get("summary", "")
    raw_text = scene_plan.get("raw_text", "")
    existing_script = scene_plan.get("existing_script", "")
    scene_type = scene_plan.get("scene_type", "narrative")

    type_hints = {
        "narrative":       "Tell this as an engaging story. Use vivid language.",
        "conceptual":      "Explain the concept clearly. Use one simple analogy.",
        "data":            "Present the findings precisely. Lead with the key number or result.",
        "methodological":  "Describe the process step by step. Be clear and sequential.",
    }
    type_hint = type_hints.get(scene_type, "")

    if edit_instruction and existing_script:
        # Targeted rewrite mode — AI edits existing script per instruction
        system = (
            "You are an expert video script editor. "
            "You will receive an existing script and an edit instruction from the user. "
            "Apply the instruction precisely — edit only what is asked. "
            "Preserve the overall structure unless told to change it. "
            "Return ONLY the revised script text. No labels, no explanation, no formatting."
        )
        user = (
            f"EXISTING SCRIPT:\n{existing_script}\n\n"
            f"EDIT INSTRUCTION: {edit_instruction}\n\n"
            f"Context — Scene: {title}\nSummary: {summary}\n\n"
            "Revised script:"
        )
    else:
        # Fresh generation mode
        system = (
            f"You are a professional video narrator. "
            f"Write a clear, engaging narration script (3-5 sentences) for a video scene. "
            f"{type_hint} "
            f"Return ONLY the narration text — no labels, no formatting, no preamble."
        )
        user = (
            f"Scene: {title}\n"
            f"Summary: {summary}\n"
            f"Source text: {raw_text[:800]}\n\n"
            "Write the narration script:"
        )

    result = chat_completion_with_tone(
        system=system, user=user,
        tone=tone, depth=depth, goal=goal,
        max_tokens=400,
    )

    if result and len(result) > 20:
        result = re.sub(r'\[/?INST\]', '', result).strip()
        sentences = len([s for s in result.split('.') if s.strip()])
        confidence = min(1.0, 0.5 + sentences * 0.1)
        return result, round(confidence, 2)

    fallback = existing_script or summary or raw_text[:300]
    return fallback, 0.3
