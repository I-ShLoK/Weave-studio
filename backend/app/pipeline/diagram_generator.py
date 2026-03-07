"""
Diagram Generator: produces clean SVG diagrams for conceptual and methodological scenes.
LLM outputs structured JSON spec → deterministic Python SVG renderer.
No raw SVG from LLM (unreliable) — only structured JSON → clean output.
"""
import json, re, uuid, math, os
from app.pipeline.llm_client import chat_completion_sync as chat_completion

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")


def _get_diagram_spec(scene_data: dict, diagram_type: str) -> dict:
    """Ask LLM for a structured JSON diagram specification."""
    title = scene_data.get("title", "")
    summary = scene_data.get("summary", "")
    script = scene_data.get("script", "")

    if diagram_type == "flowchart":
        example = '{"type":"flowchart","title":"Process Title","nodes":[{"id":"1","label":"Step One"},{"id":"2","label":"Step Two"},{"id":"3","label":"Step Three"}],"edges":[{"from":"1","to":"2"},{"from":"2","to":"3"}]}'
        instruction = "Create a flowchart showing the process/methodology described."
    else:
        example = '{"type":"concept","title":"Main Concept","nodes":[{"id":"center","label":"Core Idea","role":"center"},{"id":"a","label":"Aspect A","role":"branch"},{"id":"b","label":"Aspect B","role":"branch"},{"id":"c","label":"Aspect C","role":"branch"}],"edges":[{"from":"center","to":"a"},{"from":"center","to":"b"},{"from":"center","to":"c"}]}'
        instruction = "Create a concept diagram showing the key idea and its components."

    result = chat_completion(
        system=f"""You are a diagram architect. Given scene content, output a JSON diagram spec.
{instruction}
Rules:
- Max 6 nodes
- Labels max 4 words each
- Respond ONLY with valid JSON matching this format: {example}
- No markdown, no explanation""",
        user=f"Title: {title}\nSummary: {summary}\nScript: {script[:400]}",
        max_tokens=400,
    )

    try:
        match = re.search(r'\{.*\}', result, re.DOTALL)
        if match:
            spec = json.loads(match.group())
            if "nodes" in spec and "edges" in spec:
                return spec
    except Exception as e:
        print(f"[diagram] Spec parse error: {e}")

    # Fallback spec
    return {
        "type": diagram_type,
        "title": title[:40],
        "nodes": [
            {"id": "1", "label": title[:20], "role": "center"},
            {"id": "2", "label": "Key Point 1", "role": "branch"},
            {"id": "3", "label": "Key Point 2", "role": "branch"},
        ],
        "edges": [{"from": "1", "to": "2"}, {"from": "1", "to": "3"}],
    }


def _render_svg(spec: dict) -> str:
    """Deterministically render a JSON spec to clean SVG."""
    W, H = 1280, 720
    BG = "#0f0f13"
    ACCENT = "#E63946"
    NODE_FILL = "#1a1a2e"
    NODE_BORDER = "#2d2d4e"
    TEXT_PRIMARY = "#ffffff"
    TEXT_SECONDARY = "rgba(255,255,255,0.5)"
    EDGE_COLOR = "rgba(230,57,70,0.4)"

    nodes = spec.get("nodes", [])
    edges = spec.get("edges", [])
    title = spec.get("title", "")
    diagram_type = spec.get("type", "concept")

    # Layout positions
    positions = {}
    n = len(nodes)

    if diagram_type == "flowchart":
        # Horizontal flow layout
        cols = min(n, 5)
        rows = math.ceil(n / cols)
        for i, node in enumerate(nodes):
            col = i % cols
            row = i // cols
            x = (W / (cols + 1)) * (col + 1)
            y = 180 + row * 180
            positions[node["id"]] = (x, y)
    else:
        # Radial/spoke layout — center node + branches
        center_nodes = [nd for nd in nodes if nd.get("role") == "center"]
        branch_nodes = [nd for nd in nodes if nd.get("role") != "center"]

        if center_nodes:
            positions[center_nodes[0]["id"]] = (W / 2, H / 2)
            b = len(branch_nodes)
            for i, nd in enumerate(branch_nodes):
                angle = (2 * math.pi * i / b) - math.pi / 2
                r = 210
                x = W / 2 + r * math.cos(angle)
                y = H / 2 + r * math.sin(angle)
                positions[nd["id"]] = (x, y)
        else:
            # No explicit center — spread evenly
            for i, node in enumerate(nodes):
                angle = (2 * math.pi * i / n) - math.pi / 2
                r = 200
                x = W / 2 + r * math.cos(angle)
                y = H / 2 + r * math.sin(angle)
                positions[node["id"]] = (x, y)

    svg_parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        f'<rect width="{W}" height="{H}" fill="{BG}"/>',
        # Subtle grid
        f'<defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">',
        f'<path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="1"/></pattern></defs>',
        f'<rect width="{W}" height="{H}" fill="url(#grid)"/>',
        # Title
        f'<text x="{W//2}" y="52" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="700" fill="{TEXT_PRIMARY}">{_esc(title)}</text>',
        f'<line x1="{W//2 - 40}" y1="66" x2="{W//2 + 40}" y2="66" stroke="{ACCENT}" stroke-width="2" opacity="0.6"/>',
    ]

    # Draw edges first (behind nodes)
    for edge in edges:
        p1 = positions.get(edge.get("from", ""))
        p2 = positions.get(edge.get("to", ""))
        if not p1 or not p2:
            continue
        # Arrow with slight curve
        mx = (p1[0] + p2[0]) / 2
        my = (p1[1] + p2[1]) / 2
        label = edge.get("label", "")
        svg_parts.append(
            f'<line x1="{p1[0]:.0f}" y1="{p1[1]:.0f}" x2="{p2[0]:.0f}" y2="{p2[1]:.0f}" '
            f'stroke="{EDGE_COLOR}" stroke-width="2" marker-end="url(#arrow)"/>'
        )
        if label:
            svg_parts.append(
                f'<text x="{mx:.0f}" y="{my - 8:.0f}" text-anchor="middle" '
                f'font-family="system-ui,sans-serif" font-size="11" fill="{TEXT_SECONDARY}">{_esc(label)}</text>'
            )

    # Arrow marker
    svg_parts.insert(3,
        f'<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">'
        f'<path d="M0,0 L0,6 L8,3 z" fill="{EDGE_COLOR}"/></marker></defs>'
    )

    # Draw nodes
    for node in nodes:
        pos = positions.get(node["id"])
        if not pos:
            continue
        x, y = pos
        role = node.get("role", "branch")
        is_center = role == "center"
        nw = 160 if is_center else 130
        nh = 52 if is_center else 44
        rx = nw // 2
        ry = nh // 2
        border = ACCENT if is_center else NODE_BORDER
        fill = "#16213e" if is_center else NODE_FILL
        font_size = 14 if is_center else 12
        fw = "700" if is_center else "500"

        # Node box
        svg_parts.append(
            f'<rect x="{x - rx:.0f}" y="{y - ry:.0f}" width="{nw}" height="{nh}" rx="10" '
            f'fill="{fill}" stroke="{border}" stroke-width="{2 if is_center else 1}"/>'
        )
        # Wrap label
        label = node.get("label", "")
        words = label.split()
        if len(words) > 2:
            line1 = " ".join(words[:2])
            line2 = " ".join(words[2:])
            svg_parts.append(
                f'<text x="{x:.0f}" y="{y - 5:.0f}" text-anchor="middle" '
                f'font-family="system-ui,sans-serif" font-size="{font_size}" font-weight="{fw}" fill="{TEXT_PRIMARY}">{_esc(line1)}</text>'
            )
            svg_parts.append(
                f'<text x="{x:.0f}" y="{y + 11:.0f}" text-anchor="middle" '
                f'font-family="system-ui,sans-serif" font-size="{font_size}" font-weight="{fw}" fill="{TEXT_PRIMARY}">{_esc(line2)}</text>'
            )
        else:
            svg_parts.append(
                f'<text x="{x:.0f}" y="{y + 5:.0f}" text-anchor="middle" '
                f'font-family="system-ui,sans-serif" font-size="{font_size}" font-weight="{fw}" fill="{TEXT_PRIMARY}">{_esc(label)}</text>'
            )

    # Footer
    svg_parts.append(
        f'<text x="{W - 20}" y="{H - 16}" text-anchor="end" '
        f'font-family="system-ui,sans-serif" font-size="10" fill="rgba(255,255,255,0.15)">StoryWeaver</text>'
    )
    svg_parts.append('</svg>')
    return "\n".join(svg_parts)


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


async def generate_diagram(scene_data: dict, scene_id: str) -> str:
    """Generate diagram SVG, upload to Supabase, return URL."""
    scene_type = scene_data.get("scene_type", "conceptual")
    diagram_type = "flowchart" if scene_type == "methodological" else "concept"

    spec = _get_diagram_spec(scene_data, diagram_type)
    svg_content = _render_svg(spec)
    svg_bytes = svg_content.encode("utf-8")

    filename = f"diagram_{scene_id}_{uuid.uuid4().hex[:8]}.svg"

    # Upload to Supabase
    if SUPABASE_URL and SUPABASE_KEY:
        try:
            import httpx
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{SUPABASE_URL}/storage/v1/object/scene-images/{filename}",
                    headers={
                        "Authorization": f"Bearer {SUPABASE_KEY}",
                        "apikey": SUPABASE_KEY,
                        "Content-Type": "image/svg+xml",
                        "x-upsert": "true",
                    },
                    content=svg_bytes,
                )
            if resp.status_code in (200, 201):
                url = f"{SUPABASE_URL}/storage/v1/object/public/scene-images/{filename}"
                print(f"[diagram] ✓ {diagram_type} diagram for scene {scene_id}")
                return url
        except Exception as e:
            print(f"[diagram] Supabase upload error: {e}")

    # Local fallback
    out_dir = os.getenv("IMAGE_OUTPUT_DIR", "./generated/images")
    os.makedirs(out_dir, exist_ok=True)
    local_path = os.path.join(out_dir, filename)
    with open(local_path, "wb") as f:
        f.write(svg_bytes)
    return f"/generated/images/{filename}"
