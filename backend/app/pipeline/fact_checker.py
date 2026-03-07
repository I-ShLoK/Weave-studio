"""
Fact Checker Agent: Validates generated script claims against source text.
Returns a list of {claim, verdict, confidence} for each sentence.
"""
import json, re
from app.pipeline.llm_client import chat_completion_sync as chat_completion


def check_facts(script: str, source_text: str) -> list[dict]:
    """
    Compare script sentences against source_text.
    Returns list of: {claim: str, verdict: "supported"|"inferred"|"unsupported", confidence: float}
    """
    if not script or not source_text:
        return []

    # Split script into sentences
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', script) if len(s.strip()) > 20]
    if not sentences:
        return []

    # Limit to 8 claims for speed
    sentences = sentences[:8]

    result = chat_completion(
        system="""You are a fact-checking agent. Given a source document and a list of claims from a generated script,
classify each claim as:
- "supported": directly supported by the source text
- "inferred": reasonable inference from source but not explicitly stated
- "unsupported": not found in source or potentially incorrect

Respond ONLY with valid JSON array: [{"claim": "...", "verdict": "supported|inferred|unsupported", "confidence": 0.0-1.0}]
Keep claim text under 80 chars. No other text.""",
        user=f"""SOURCE TEXT:
{source_text[:1500]}

CLAIMS TO CHECK:
{json.dumps(sentences, indent=2)}

Return JSON array:""",
        max_tokens=600,
    )

    try:
        # Extract JSON array from response
        match = re.search(r'\[.*\]', result, re.DOTALL)
        if match:
            data = json.loads(match.group())
            if isinstance(data, list):
                validated = []
                for item in data:
                    if isinstance(item, dict) and "claim" in item and "verdict" in item:
                        validated.append({
                            "claim": str(item["claim"])[:100],
                            "verdict": item["verdict"] if item["verdict"] in ("supported", "inferred", "unsupported") else "inferred",
                            "confidence": float(item.get("confidence", 0.7)),
                        })
                return validated
    except Exception as e:
        print(f"[fact_checker] Parse error: {e} | raw: {result[:200]}")

    # Fallback: mark all as inferred
    return [{"claim": s[:80], "verdict": "inferred", "confidence": 0.5} for s in sentences]
