"""
Content Parser: splits document text into logical sections.
Also extracts images/figures from DOCX files.
"""
import re, io, uuid, os
from typing import List, Dict


def parse_content(text: str) -> List[Dict]:
    text = text.strip()
    sections = []

    # Try explicit scene/act/chapter markers
    scene_pattern = re.compile(
        r'(?:^|\n)(?:SCENE\s+\d+|Scene\s+\d+|ACT\s+[IVX\d]+|Act\s+[IVX\d]+|CHAPTER\s+\d+|Chapter\s+\d+)',
        re.MULTILINE
    )
    matches = list(scene_pattern.finditer(text))
    if matches:
        for i, match in enumerate(matches):
            start = match.start()
            end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
            section_text = text[start:end].strip()
            if section_text:
                sections.append({"index": i, "raw_text": section_text})
        return sections[:10]

    # Try heading detection (ALL CAPS lines or lines ending with newline followed by body)
    heading_pattern = re.compile(r'^([A-Z][A-Z\s]{3,60})\s*$', re.MULTILINE)
    heading_matches = list(heading_pattern.finditer(text))
    if len(heading_matches) >= 2:
        for i, match in enumerate(heading_matches):
            start = match.start()
            end = heading_matches[i + 1].start() if i + 1 < len(heading_matches) else len(text)
            section_text = text[start:end].strip()
            if len(section_text) > 100:
                sections.append({"index": len(sections), "raw_text": section_text})
        if sections:
            return sections[:10]

    # Paragraph grouping (3 paragraphs per scene)
    paragraphs = [p.strip() for p in re.split(r'\n{2,}', text) if p.strip()]
    GROUP_SIZE = 3
    for i in range(0, len(paragraphs), GROUP_SIZE):
        group = paragraphs[i:i + GROUP_SIZE]
        sections.append({
            "index": i // GROUP_SIZE,
            "raw_text": "\n\n".join(group)
        })

    if not sections:
        sections = [{"index": 0, "raw_text": text}]

    return sections[:10]


async def extract_docx_figures(file_bytes: bytes, document_id: str) -> Dict[int, str]:
    """
    Extract embedded images from a DOCX file.
    Returns {paragraph_index: supabase_url_or_local_path}
    """
    supabase_url = os.getenv("SUPABASE_URL", "")
    supabase_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_ANON_KEY", "")
    figures = {}

    try:
        import docx
        doc = docx.Document(io.BytesIO(file_bytes))

        # Track paragraph index
        para_idx = 0
        fig_count = 0

        for para in doc.paragraphs:
            # Check if paragraph contains an inline image
            for run in para.runs:
                # Check run's XML for drawing/image elements
                run_xml = run._r.xml
                if 'drawing' in run_xml or 'pic:pic' in run_xml:
                    # Extract image from document relationships
                    try:
                        # Get all images in the document part
                        doc_part = doc.part
                        for rel in doc_part.rels.values():
                            if "image" in rel.reltype:
                                img_data = rel.target_part.blob
                                ct = rel.target_part.content_type
                                ext = "png" if "png" in ct else "jpg"
                                filename = f"doc_{document_id}_fig_{fig_count}.{ext}"

                                # Upload to Supabase
                                if supabase_url and supabase_key:
                                    import httpx
                                    async with httpx.AsyncClient(timeout=30.0) as client:
                                        resp = await client.post(
                                            f"{supabase_url}/storage/v1/object/scene-images/{filename}",
                                            headers={
                                                "Authorization": f"Bearer {supabase_key}",
                                                "apikey": supabase_key,
                                                "Content-Type": f"image/{ext}",
                                                "x-upsert": "true",
                                            },
                                            content=img_data,
                                        )
                                    if resp.status_code in (200, 201):
                                        img_url = f"{supabase_url}/storage/v1/object/public/scene-images/{filename}"
                                        figures[para_idx] = img_url
                                        fig_count += 1
                                        print(f"[parser] Extracted figure {fig_count} at para {para_idx}")
                                        break  # one image per paragraph
                    except Exception as e:
                        print(f"[parser] Figure extraction error: {e}")
                    break
            para_idx += 1

    except Exception as e:
        print(f"[parser] DOCX figure extraction failed: {e}")

    return figures


def has_figure_reference(text: str) -> bool:
    """Check if text references a figure/chart/table."""
    patterns = [r'fig(?:ure)?\.?\s*\d+', r'chart\s*\d*', r'graph\s*\d*',
                r'table\s*\d+', r'diagram\s*\d*', r'exhibit\s*\d+']
    combined = '|'.join(patterns)
    return bool(re.search(combined, text.lower()))
