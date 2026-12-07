import io
import shutil
import fitz  # PyMuPDF
from PIL import Image
import pytesseract

from app.models import PageText


def is_tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def extract_pdf_pages(pdf_bytes: bytes) -> tuple[list[PageText], bool]:
    """Extract text per page using PyMuPDF, falling back to Tesseract OCR for scanned pages when available."""
    ocr_available = is_tesseract_available()
    pages: list[PageText] = []

    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            text = (page.get_text("text") or "").strip()
            used_ocr = False

            if len(text) < 30 and ocr_available:
                try:
                    pix = page.get_pixmap(dpi=200)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    ocr_text = (pytesseract.image_to_string(img) or "").strip()
                    if len(ocr_text) > len(text):
                        text = ocr_text
                        used_ocr = True
                except Exception:
                    # Keep whatever PyMuPDF extracted if OCR fails on a specific page
                    pass

            pages.append(PageText(page_number=idx, text=text, used_ocr=used_ocr))

    return pages, ocr_available
