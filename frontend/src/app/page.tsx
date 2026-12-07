"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  FileText,
  Layers,
  Loader2,
  Play,
  ScanText,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  analyzeDocument,
  deleteDocument,
  getDocument,
  getHealth,
  listDocuments,
  uploadDocument,
} from "@/lib/api";
import { DocumentMetadata, HealthStatus } from "@/lib/types";
import { UploadZone } from "@/components/UploadZone";
import { AgentProgress } from "@/components/AgentProgress";
import { ReportView } from "@/components/ReportView";
import { ChatPanel } from "@/components/ChatPanel";

export default function DashboardPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"report" | "chat">("report");

  const selectedDoc = documents.find((d) => d.id === selectedId) || null;

  useEffect(() => {
    let active = true;
    void getHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    void listDocuments()
      .then((docs) => {
        if (!active) return;
        setDocuments(docs);
        setSelectedId((prev) => {
          if (prev && docs.some((d) => d.id === prev)) return prev;
          return docs[0]?.id ?? null;
        });
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to connect to backend.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll active processing document
  useEffect(() => {
    if (!selectedDoc || selectedDoc.status !== "processing") return;

    const timer = setInterval(() => {
      void getDocument(selectedDoc.id)
        .then((updated) => {
          setDocuments((prev) =>
            prev.map((d) => (d.id === updated.id ? updated : d))
          );
        })
        .catch(() => {
          // ignore transient poll error
        });
    }, 900);

    return () => clearInterval(timer);
  }, [selectedDoc]);

  const handleUpload = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const doc = await uploadDocument(file);
      setDocuments((prev) => [doc, ...prev]);
      setSelectedId(doc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyze = async (docId: string) => {
    setError(null);
    try {
      const updated = await analyzeDocument(docId);
      setDocuments((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start analysis.");
    }
  };

  const handleDelete = async (e: React.MouseEvent, docId: string) => {
    e.stopPropagation();
    setError(null);
    try {
      await deleteDocument(docId);
      setDocuments((prev) => {
        const next = prev.filter((d) => d.id !== docId);
        if (selectedId === docId) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                DocuPilot AI
              </h1>
              <p className="text-[11px] text-slate-500">
                LangGraph + FAISS Document Intelligence
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {health ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                    health.groq_configured
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      health.groq_configured ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {health.groq_configured ? `Groq: ${health.groq_model}` : "Groq Key Missing"}
                </span>
                <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 sm:inline-flex items-center gap-1">
                  <ScanText className="h-3.5 w-3.5" />
                  OCR: {health.ocr_available ? "Active" : "Text PDFs"}
                </span>
              </>
            ) : (
              <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-700">
                Backend Offline
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Sidebar: Upload + Library */}
        <aside className="space-y-4 lg:col-span-3">
          <UploadZone onUpload={handleUpload} uploading={uploading} />

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Document Library
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {documents.length}
              </span>
            </div>

            {documents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No documents uploaded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => {
                  const isSelected = doc.id === selectedId;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedId(doc.id)}
                      className={`group cursor-pointer rounded-lg border p-3 transition-all ${
                        isSelected
                          ? "border-blue-500 bg-blue-50/60"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2">
                          <FileText
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isSelected ? "text-blue-600" : "text-slate-400"
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-800">
                              {doc.filename}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {doc.page_count}p · {doc.chunk_count} chunks
                              {doc.ocr_pages > 0 ? ` · ${doc.ocr_pages} OCR` : ""}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={(e) => void handleDelete(e, doc.id)}
                          title="Delete document"
                          className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            doc.status === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : doc.status === "processing"
                              ? "bg-blue-50 text-blue-700"
                              : doc.status === "failed"
                              ? "bg-red-50 text-red-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {doc.status}
                        </span>
                        {doc.report && (
                          <span className="text-[11px] font-bold text-slate-700">
                            Risk {doc.report.overall_risk_score}/100
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Workspace */}
        <main className="space-y-5 lg:col-span-9">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!selectedDoc ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Layers className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Upload a PDF to start intelligence analysis
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                DocuPilot AI extracts text, builds a FAISS vector index with FastEmbed, runs a 4-stage LangGraph compliance &amp; risk workflow, and enables cited RAG Q&amp;A.
              </p>
            </div>
          ) : (
            <>
              {/* Document Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-slate-900">
                    {selectedDoc.filename}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedDoc.page_count} pages · {selectedDoc.chunk_count} FAISS chunks ·{" "}
                    {(selectedDoc.file_size_bytes / 1024).toFixed(1)} KB
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {/* Mobile Tab Switcher */}
                  <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 xl:hidden">
                    <button
                      onClick={() => setActiveTab("report")}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        activeTab === "report"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-500"
                      }`}
                    >
                      Report
                    </button>
                    <button
                      onClick={() => setActiveTab("chat")}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        activeTab === "chat"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-500"
                      }`}
                    >
                      AI Chat
                    </button>
                  </div>

                  <button
                    onClick={() => void handleAnalyze(selectedDoc.id)}
                    disabled={selectedDoc.status === "processing" || selectedDoc.chunk_count === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {selectedDoc.status === "processing" ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        {selectedDoc.report ? "Re-run Analysis" : "Run AI Analysis"}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {selectedDoc.error_message && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                  <strong>Analysis Error:</strong> {selectedDoc.error_message}
                </div>
              )}

              {/* Agent Progress */}
              <AgentProgress
                status={selectedDoc.status}
                currentNode={selectedDoc.current_node}
              />

              {/* Report + Chat Split Grid */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div
                  className={`xl:col-span-8 ${
                    activeTab === "report" ? "block" : "hidden xl:block"
                  }`}
                >
                  {selectedDoc.report ? (
                    <ReportView
                      docId={selectedDoc.id}
                      filename={selectedDoc.filename}
                      report={selectedDoc.report}
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
                      <Sparkles className="mx-auto mb-2 h-6 w-6 text-blue-500" />
                      <p className="text-sm font-semibold text-slate-800">
                        {selectedDoc.status === "processing"
                          ? "LangGraph agents are analyzing your document..."
                          : "Ready for AI Analysis"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedDoc.status === "processing"
                          ? "Extraction, compliance, risk scoring, and report generation are running on Groq."
                          : "Click 'Run AI Analysis' above to generate a structured risk & compliance report."}
                      </p>
                    </div>
                  )}
                </div>

                <div
                  className={`xl:col-span-4 ${
                    activeTab === "chat" ? "block" : "hidden xl:block"
                  }`}
                >
                  <ChatPanel docId={selectedDoc.id} filename={selectedDoc.filename} />
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
