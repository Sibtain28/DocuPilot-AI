# DocuPilot AI

**DocuPilot AI** is a full-stack AI document intelligence SaaS that transforms raw PDFs into structured compliance, risk, and executive intelligence reports—paired with cited, document-grounded RAG Q&A.

- **Frontend (Vercel):** https://docu-pilot-ai-tan.vercel.app
- **Backend API (Render):** https://docu-pilot-ai-1kft.onrender.com

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, Lucide Icons |
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic v2 |
| **AI Orchestration** | Groq API (`openai/gpt-oss-120b`), LangChain, LangGraph |
| **Vector Search** | FAISS (`IndexFlatIP`), FastEmbed (`BAAI/bge-small-en-v1.5`) |
| **PDF & OCR** | PyMuPDF (`fitz`), optional Tesseract OCR (`pytesseract`) |
| **Deployment** | Vercel (Frontend) + Render Free Tier (Backend) |

## Architecture Overview

```text
Next.js Dashboard (Vercel)
   ├── Upload PDF / Library / Live Polling / Risk Charts / RAG Chat
   │
   ▼  HTTPS + CORS
FastAPI Backend (Render)
   ├── PyMuPDF + Optional Tesseract OCR ──▶ Per-Page Text
   ├── RecursiveCharacterTextSplitter + FastEmbed ──▶ FAISS Index
   ├── LangGraph StateGraph (Extraction → Compliance → Risk → Report)
   ├── Document RAG QA + LLM Evaluation Metrics
   └── PyMuPDF Story ──▶ Exportable PDF Intelligence Report
```

## Backend Structure & Configuration

The FastAPI service lives in `backend/app/` and is configured via `pydantic-settings` (`backend/app/config.py`):

- `GROQ_API_KEY`: Groq API key for LLM inference (read from `.env` locally or Render environment variables in production).
- `GROQ_MODEL`: Default `openai/gpt-oss-120b`.
- `FASTEMBED_MODEL`: Default `BAAI/bge-small-en-v1.5` (lightweight ONNX embeddings suited for 512 MB free-tier instances).
- `DATA_DIR`: Default `/tmp/docupilot_data` to align with Render's ephemeral filesystem.
- `CORS_ORIGINS`: Comma-separated allowed origins (includes `https://docu-pilot-ai-tan.vercel.app` and `http://localhost:3000`).

## Core Pipeline

### 1. PDF Extraction & Optional OCR (`backend/app/pdf_processor.py`)
- Opens uploaded PDFs in-memory using **PyMuPDF (`fitz`)** and extracts text per page (`PageText`).
- Detects sparse/scanned pages (`< 30` characters) and automatically falls back to **Tesseract OCR** (`pytesseract`) at 200 DPI when `tesseract` is available on the host (e.g., via `backend/Dockerfile`).

### 2. Chunking & FAISS Vector Indexing (`backend/app/vector_store.py`)
- Splits extracted page text into 1,000-character chunks with 150-character overlap via `RecursiveCharacterTextSplitter`, preserving `page` metadata.
- Embeds chunks using **FastEmbed** (`BAAI/bge-small-en-v1.5`), L2-normalizes vectors, and stores them in a per-document **FAISS `IndexFlatIP`** index (`index.faiss` + `chunks.json`) for cosine-similarity retrieval.
