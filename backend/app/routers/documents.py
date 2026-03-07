from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from sqlalchemy.orm import Session
from typing import Optional
from app.database import get_db
from app.models import Project, Document
from app.auth import get_current_user_dev as get_current_user
from app.pipeline.orchestrator import run_full_pipeline
import uuid, json

router = APIRouter()


async def extract_text_and_figures(file: UploadFile, document_id: str) -> tuple[str, dict]:
    """Extract text and (for DOCX) embedded figures. Returns (text, {para_idx: url})."""
    content_bytes = await file.read()
    filename = file.filename or ""
    figures = {}

    if filename.endswith(".pdf"):
        try:
            import pdfplumber, io
            with pdfplumber.open(io.BytesIO(content_bytes)) as pdf:
                text = "\n".join(page.extract_text() or "" for page in pdf.pages)
            return text, figures
        except Exception:
            return content_bytes.decode("utf-8", errors="ignore"), figures

    elif filename.endswith(".docx"):
        try:
            import docx, io
            doc = docx.Document(io.BytesIO(content_bytes))
            text = "\n".join(para.text for para in doc.paragraphs)

            # Extract embedded figures
            from app.pipeline.content_parser import extract_docx_figures
            figures = await extract_docx_figures(content_bytes, document_id)
            if figures:
                print(f"[upload] Extracted {len(figures)} figures from DOCX")
            return text, figures
        except Exception as e:
            print(f"[upload] DOCX parse error: {e}")
            return content_bytes.decode("utf-8", errors="ignore"), figures

    else:
        return content_bytes.decode("utf-8", errors="ignore"), figures


@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    project_id: str = Form(...),
    file: Optional[UploadFile] = File(None),
    script_text: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    project = db.query(Project).filter(
        Project.id == project_id, Project.user_id == str(current_user.id)
    ).first()
    if not project:
        project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found")

    doc_id = str(uuid.uuid4())
    figures = {}

    if file:
        content, figures = await extract_text_and_figures(file, doc_id)
        filename = file.filename or "upload.txt"
        file_type = filename.rsplit(".", 1)[-1] if "." in filename else "txt"
    elif script_text:
        content = script_text
        filename = "pasted_script.txt"
        file_type = "txt"
    else:
        raise HTTPException(status_code=400, detail="Provide a file or script text")

    doc = Document(
        id=doc_id, project_id=project_id, filename=filename,
        content=content, file_type=file_type,
        extracted_figures=json.dumps(figures) if figures else None,
    )
    db.add(doc)
    project.status = "processing"
    db.commit()

    background_tasks.add_task(run_full_pipeline, project_id, content, figures)

    return {
        "message": "Document uploaded. Pipeline started.",
        "document_id": doc_id,
        "project_id": project_id,
        "figures_extracted": len(figures),
    }
