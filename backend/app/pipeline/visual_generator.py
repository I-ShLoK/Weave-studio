"""
Visual Prompt Generator: image prompt from scene data.
Supports scene_type-aware routing and edit instructions.
"""
from app.pipeline.llm_client import chat_completion_with_tone_sync as chat_completion_with_tone
import re


def generate_visual_prompt(
    scene_data: dict,
    tone: str = "",
    depth: str = "",
    edit_instruction: str = "",
) -> tuple[str, float]:
    """Returns (visual_prompt, confidence_score)."""
    title = scene_data.get("title", "")
    summary = scene_data.get("summary", "")
    script = scene_data.get("script", "")
    scene_type = scene_data.get("scene_type", "narrative")
    existing_prompt = scene_data.get("existing_prompt", "")

    # Type-aware style hints
    type_style = {
        "narrative":      "cinematic photography, dramatic lighting, photorealistic, 8k",
        "conceptual":     "clean minimal diagram, dark background, geometric shapes, white text labels, 3Blue1Brown style",
        "data":           "professional data visualization, chart infographic, clean layout, bold typography",
        "methodological": "clean flowchart diagram, numbered steps, arrows, dark background, minimal color palette",
    }
    style = type_style.get(scene_type, type_style["narrative"])

    # Tone overlay
    if tone == "technical":
        style += ", scientific illustration, technical precision"
    elif tone == "simplified" or depth == "beginner":
        style += ", colorful educational illustration, friendly"
    elif tone == "formal":
        style += ", professional corporate setting, muted colors"

    if edit_instruction and existing_prompt:
        system = (
            "You are an expert at writing image generation prompts. "
            "Revise the existing prompt based on the user's instruction. "
            "Return ONLY the revised prompt as comma-separated descriptors. No other text."
        )
        user = (
            f"EXISTING PROMPT: {existing_prompt}\n\n"
            f"EDIT INSTRUCTION: {edit_instruction}\n\n"
            f"Style requirement: {style}\n\n"
            "Revised prompt:"
        )
    else:
        system = (
            "You are an expert at writing image generation prompts for FLUX and Stable Diffusion. "
            "Write a detailed visual prompt as comma-separated descriptors. "
            "Include: subject, setting, lighting, mood, style. "
            "Return ONLY the prompt, no other text."
        )
        user = (
            f"Scene: {title}\n{summary}\n{script[:300]}\n"
            f"Style: {style}\n\n"
            "Write image prompt:"
        )

    result = chat_completion_with_tone(
        system=system, user=user,
        tone=tone, depth=depth,
        max_tokens=150,
    )

    if result and len(result) > 10:
        result = re.sub(r'\[/?INST\]', '', result).strip()
        confidence = 0.8 if len(result) > 50 else 0.5
        return result, round(confidence, 2)

    fallback = f"{style}, {title}, {summary[:100]}"
    return fallback, 0.3
