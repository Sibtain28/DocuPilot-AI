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

### 3. LangGraph 4-Node Analysis Workflow (`backend/app/workflow.py`)
Executes a real `langgraph.graph.StateGraph` powered by `ChatGroq` in background tasks with live node progress tracking:
1. **`extraction`**: Retrieves key opening & obligation chunks and extracts document type, key entities, and core obligations.
2. **`compliance`**: Audits regulatory, privacy, and policy clauses (GDPR, SOC 2, governing law) with page citations and quotes.
3. **`risk_analysis`**: Scores four risk categories (`0–100`) — *Legal & Liability*, *Compliance & Privacy*, *Financial & Commercial*, and *Operational & Security* — and flags findings with severity levels (`critical`, `high`, `medium`, `low`).
4. **`report_generation`**: Synthesizes the executive summary, merges findings, computes overall risk score/severity, and runs quality evaluation.

### 4. Document-Specific RAG Q&A & Evaluation (`backend/app/rag.py`, `backend/app/evaluation.py`)
- Retrieves top-`k` FAISS chunks for the selected document and prompts `ChatGroq` to answer strictly from excerpts with inline `[Page N]` citations.
- Computes three automated **LLM Evaluation Metrics** (`0.0–1.0`) for both reports and chat answers:
  - **Retrieval Relevance**: Mean cosine similarity of retrieved FAISS chunks.
  - **Citation Coverage**: Share of findings/answers backed by valid page citations and evidence.
  - **Structured Output Validity**: Schema compliance of parsed LLM JSON responses.

### 5. PDF Report Export (`backend/app/pdf_export.py`)
- Renders the structured `AnalysisReport` (executive summary, overall risk score, compliance status, evaluation metrics, risk breakdown table, and severity-coded findings with evidence quotes) into a multi-page A4 PDF using **PyMuPDF `Story`** without extra heavy PDF dependencies.

## Frontend Dashboard (`frontend/src/`)

Built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, and **Lucide Icons** in a responsive light theme:
- `UploadZone.tsx`: Drag-and-drop PDF upload with size validation and indexing feedback.
- `AgentProgress.tsx`: Live 4-step LangGraph pipeline tracker polled while analysis runs.
- `RiskCharts.tsx`: SVG radial risk gauge, category risk bars, and severity counts.
- `ReportView.tsx`: Executive summary, compliance badge, entity tags, evaluation metrics, severity-filterable findings, and one-click PDF download.
- `ChatPanel.tsx`: Document-specific RAG chat with starter prompts, retrieved source snippets, similarity scores, and per-answer evaluation badges.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service status, Groq configuration, model, and OCR availability |
| `POST` | `/documents/upload` | Upload PDF, extract pages (with OCR fallback), and build FAISS index |
| `GET` | `/documents` | List uploaded documents sorted by creation time |
| `GET` | `/documents/{doc_id}` | Fetch document metadata, active LangGraph node, and report |
| `POST` | `/documents/{doc_id}/analyze` | Trigger background 4-node LangGraph analysis workflow |
| `POST` | `/documents/{doc_id}/chat` | Ask document-grounded RAG questions with page citations |
| `GET` | `/documents/{doc_id}/export` | Download formatted multi-page PDF intelligence report |
| `DELETE` | `/documents/{doc_id}` | Remove document metadata and FAISS index from storage |

## Local Development

### 1. Backend (FastAPI + Python 3.12)
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Set GROQ_API_KEY
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Open `http://localhost:3000` to upload a PDF, run the LangGraph workflow, export the PDF report, and chat with the document.

## Production Deployment (Render + Vercel Free Tier)

### Backend on Render
- Uses `render.yaml` (`rootDir: backend`, `PYTHON_VERSION: 3.12.6`, `backend/.python-version`, `faiss-cpu==1.12.0`, `healthCheckPath: /health`) or `backend/Dockerfile` (`python:3.12-slim` + `tesseract-ocr`).
- Set environment variables in Render:
  - `GROQ_API_KEY`: Your Groq API key
  - `GROQ_MODEL`: `openai/gpt-oss-120b`
  - `FASTEMBED_MODEL`: `BAAI/bge-small-en-v1.5`
  - `DATA_DIR`: `/tmp/docupilot_data`
  - `CORS_ORIGINS`: `https://docu-pilot-ai-tan.vercel.app`
- *Note:* Render's free-tier filesystem is ephemeral; uploaded documents reset when the instance spins down.

### Frontend on Vercel
- Import the repository with **Root Directory** set to `frontend`.
- Set `NEXT_PUBLIC_API_URL=https://docu-pilot-ai-1kft.onrender.com` and deploy.
