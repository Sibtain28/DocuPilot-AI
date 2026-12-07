import json
import shutil
import uuid
from pathlib import Path
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from app.config import settings
from app.models import ChatRequest, ChatResponse, DocumentMetadata, PageText
from app.pdf_export import generate_report_pdf
from app.pdf_processor import extract_pdf_pages, is_tesseract_available
from app.rag import answer_question
from app.vector_store import index_document
from app.workflow import run_document_analysis

app = FastAPI(title="DocuPilot AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=("*" not in settings.cors_origin_list),
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


def _meta_path(doc_id: str) -> Path:
    return settings.data_dir / doc_id / "meta.json"


def _pages_path(doc_id: str) -> Path:
    return settings.data_dir / doc_id / "pages.json"


def _save_meta(doc: DocumentMetadata) -> None:
    doc_dir = settings.data_dir / doc.id
    doc_dir.mkdir(parents=True, exist_ok=True)
    _meta_path(doc.id).write_text(doc.model_dump_json(indent=2), encoding="utf-8")


def _load_meta(doc_id: str) -> DocumentMetadata:
    path = _meta_path(doc_id)
    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail="Document not found. Note: On free-tier ephemeral storage, documents reset after server spin-down.",
        )
    return DocumentMetadata.model_validate_json(path.read_text(encoding="utf-8"))


def _load_pages(doc_id: str) -> list[PageText]:
    path = _pages_path(doc_id)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document pages not found.")
    raw = json.loads(path.read_text(encoding="utf-8"))
    return [PageText.model_validate(p) for p in raw]


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "groq_configured": bool(settings.groq_api_key),
        "groq_model": settings.groq_model,
        "ocr_available": is_tesseract_available(),
    }


@app.get("/documents", response_model=list[DocumentMetadata])
def list_documents() -> list[DocumentMetadata]:
    docs: list[DocumentMetadata] = []
    if settings.data_dir.exists():
        for entry in settings.data_dir.iterdir():
            meta_file = entry / "meta.json"
            if entry.is_dir() and meta_file.exists():
                try:
                    docs.append(DocumentMetadata.model_validate_json(meta_file.read_text(encoding="utf-8")))
                except Exception:
                    continue
    docs.sort(key=lambda d: d.created_at, reverse=True)
    return docs


@app.get("/documents/{doc_id}", response_model=DocumentMetadata)
def get_document(doc_id: str) -> DocumentMetadata:
    return _load_meta(doc_id)


@app.post("/documents/upload", response_model=DocumentMetadata)
async def upload_document(file: UploadFile = File(...)) -> DocumentMetadata:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    pdf_bytes = await file.read()
    max_bytes = settings.max_file_size_mb * 1024 * 1024
    if len(pdf_bytes) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_file_size_mb}MB limit.")
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF is empty.")

    try:
        pages, ocr_available = extract_pdf_pages(pdf_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse PDF: {exc}") from exc

    doc_id = uuid.uuid4().hex[:12]
    chunk_count = index_document(doc_id, pages)

    doc_dir = settings.data_dir / doc_id
    doc_dir.mkdir(parents=True, exist_ok=True)
    _pages_path(doc_id).write_text(
        json.dumps([p.model_dump() for p in pages]),
        encoding="utf-8",
    )

    doc = DocumentMetadata(
        id=doc_id,
        filename=file.filename,
        file_size_bytes=len(pdf_bytes),
        page_count=len(pages),
        chunk_count=chunk_count,
        ocr_pages=sum(1 for p in pages if p.used_ocr),
        ocr_available=ocr_available,
        status="uploaded",
    )
    _save_meta(doc)
    return doc


def _run_analysis_task(doc_id: str) -> None:
    doc = _load_meta(doc_id)
    pages = _load_pages(doc_id)

    def on_progress(node_name: str) -> None:
        current = _load_meta(doc_id)
        current.current_node = node_name
        _save_meta(current)

    try:
        report = run_document_analysis(
            doc_id=doc.id,
            filename=doc.filename,
            pages=pages,
            progress_cb=on_progress,
        )
        updated = _load_meta(doc_id)
        updated.status = "completed"
        updated.current_node = "completed"
        updated.error_message = None
        updated.report = report
        _save_meta(updated)
    except Exception as exc:
        updated = _load_meta(doc_id)
        updated.status = "failed"
        updated.error_message = str(exc)
        _save_meta(updated)


@app.post("/documents/{doc_id}/analyze", response_model=DocumentMetadata)
def analyze_document(doc_id: str, background_tasks: BackgroundTasks) -> DocumentMetadata:
    doc = _load_meta(doc_id)
    if not settings.groq_api_key:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured on the backend.")
    if doc.chunk_count == 0:
        raise HTTPException(status_code=400, detail="Document has no extractable text to analyze.")
    if doc.status == "processing":
        return doc

    doc.status = "processing"
    doc.current_node = "extraction"
    doc.error_message = None
    _save_meta(doc)

    background_tasks.add_task(_run_analysis_task, doc_id)
    return doc


@app.post("/documents/{doc_id}/chat", response_model=ChatResponse)
def chat_with_document(doc_id: str, req: ChatRequest) -> ChatResponse:
    doc = _load_meta(doc_id)
    if not settings.groq_api_key:
        raise HTTPException(status_code=503, detail="GROQ_API_KEY is not configured on the backend.")
    return answer_question(
        doc_id=doc.id,
        filename=doc.filename,
        page_count=doc.page_count,
        question=req.question,
        top_k=req.top_k,
    )


@app.get("/documents/{doc_id}/export")
def export_report_pdf(doc_id: str) -> Response:
    doc = _load_meta(doc_id)
    if not doc.report:
        raise HTTPException(status_code=400, detail="Analysis report not available yet.")

    pdf_bytes = generate_report_pdf(doc)
    safe_name = Path(doc.filename).stem.replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_report.pdf"'},
    )


@app.delete("/documents/{doc_id}")
def delete_document(doc_id: str) -> dict:
    doc_dir = settings.data_dir / doc_id
    if not doc_dir.exists():
        raise HTTPException(status_code=404, detail="Document not found.")
    shutil.rmtree(doc_dir, ignore_errors=True)
    return {"deleted": doc_id}
