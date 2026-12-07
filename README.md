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
