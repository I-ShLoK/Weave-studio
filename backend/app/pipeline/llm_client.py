"""
LLM Client — Groq (primary) → Gemini (fallback) → HuggingFace (last resort).
Groq: LLaMA 3.3-70B, 300+ tok/sec, 14400 req/day free.
"""
import os, httpx, re, asyncio

_llm_semaphore = asyncio.Semaphore(3)

HF_TEXT_MODELS = [
    "mistralai/Mistral-7B-Instruct-v0.3",
    "Qwen/Qwen2.5-7B-Instruct",
]


async def _call_groq(system: str, user: str, max_tokens: int = 500) -> str | None:
    key = os.getenv("GROQ_API_KEY", "")
    if not key: return None
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={
                    "model": "llama-3.3-70b-versatile",
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                    "max_tokens": max_tokens, "temperature": 0.7,
                },
            )
        if resp.status_code == 200:
            text = resp.json()["choices"][0]["message"]["content"]
            print("[llm] ✓ Groq")
            return text.strip()
        print(f"[llm] Groq {resp.status_code}: {resp.text[:150]}")
    except Exception as e:
        print(f"[llm] Groq error: {e}")
    return None


async def _call_gemini(system: str, user: str, max_tokens: int = 500) -> str | None:
    key = os.getenv("GEMINI_API_KEY", "")
    if not key: return None
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": f"{system}\n\n{user}"}]}],
                    "generationConfig": {"maxOutputTokens": max_tokens, "temperature": 0.7},
                },
            )
        if resp.status_code == 200:
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            print("[llm] ✓ Gemini")
            return text.strip()
        print(f"[llm] Gemini {resp.status_code}: {resp.text[:150]}")
    except Exception as e:
        print(f"[llm] Gemini error: {e}")
    return None


async def _call_hf(model: str, prompt: str, max_tokens: int = 400) -> str | None:
    token = os.getenv("HF_API_TOKEN", "")
    if not token: return None
    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"https://router.huggingface.co/hf-inference/models/{model}",
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                json={"inputs": prompt, "parameters": {"max_new_tokens": max_tokens, "return_full_text": False}},
            )
        if resp.status_code == 200:
            data = resp.json()
            text = (data[0].get("generated_text", "") if isinstance(data, list) else data.get("generated_text", ""))
            return re.sub(r'\[/?INST\]|\[/?s\]|<\|.*?\|>', '', text).strip()
    except Exception as e:
        print(f"[llm] HF error: {e}")
    return None


async def chat_completion(system: str, user: str, max_tokens: int = 400) -> str:
    async with _llm_semaphore:
        result = await _call_groq(system, user, max_tokens)
        if result: return result
        result = await _call_gemini(system, user, max_tokens)
        if result: return result
        for model in HF_TEXT_MODELS:
            result = await _call_hf(model, f"<s>[INST] {system}\n\n{user} [/INST]", max_tokens)
            if result: return result
    print("[llm] All models failed")
    return ""


async def chat_completion_with_tone(system: str, user: str, tone: str = "", depth: str = "", goal: str = "", max_tokens: int = 400) -> str:
    tone_map = {
        "technical":      "Use precise technical language, domain-specific terms, assume expert knowledge.",
        "conversational": "Use friendly, approachable language as if explaining to a curious friend.",
        "formal":         "Use formal academic language suitable for professional audiences.",
        "simplified":     "Use very simple language, short sentences, everyday analogies.",
    }
    depth_map = {
        "expert":       "Assume deep domain expertise. Do not explain basic concepts.",
        "intermediate": "Assume university-level understanding.",
        "beginner":     "Assume the audience is completely new. Use analogies for every concept.",
    }
    extras = []
    if tone: extras.append(tone_map.get(tone.lower(), f"Use a {tone} tone."))
    if depth: extras.append(depth_map.get(depth.lower(), f"Target a {depth} level audience."))
    if goal: extras.append(f"Overall goal: {goal}")
    enhanced = system + ("\n\nSTYLE:\n" + "\n".join(f"- {e}" for e in extras) if extras else "")
    return await chat_completion(enhanced, user, max_tokens)


# ── Sync wrappers ─────────────────────────────────────────────────────────────
import asyncio as _asyncio

def _run_sync(coro):
    """Run async coroutine from sync context safely."""
    try:
        loop = _asyncio.get_event_loop()
        if loop.is_running():
            import concurrent.futures
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                future = pool.submit(_asyncio.run, coro)
                return future.result(timeout=60)
        return loop.run_until_complete(coro)
    except RuntimeError:
        return _asyncio.run(coro)

def chat_completion_sync(system: str, user: str, max_tokens: int = 400) -> str:
    return _run_sync(chat_completion(system, user, max_tokens))

def chat_completion_with_tone_sync(system: str, user: str, tone: str = "", depth: str = "", goal: str = "", max_tokens: int = 400) -> str:
    return _run_sync(chat_completion_with_tone(system, user, tone, depth, goal, max_tokens))
