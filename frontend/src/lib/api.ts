import { ChatResponse, DocumentMetadata, HealthStatus } from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function getHealth(): Promise<HealthStatus> {
  return request<HealthStatus>("/health");
}

export async function listDocuments(): Promise<DocumentMetadata[]> {
  return request<DocumentMetadata[]>("/documents");
}

export async function getDocument(docId: string): Promise<DocumentMetadata> {
  return request<DocumentMetadata>(`/documents/${docId}`);
}

export async function uploadDocument(file: File): Promise<DocumentMetadata> {
  const formData = new FormData();
  formData.append("file", file);
  return request<DocumentMetadata>("/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export async function analyzeDocument(docId: string): Promise<DocumentMetadata> {
  return request<DocumentMetadata>(`/documents/${docId}/analyze`, {
    method: "POST",
  });
}

export async function chatWithDocument(docId: string, question: string): Promise<ChatResponse> {
  return request<ChatResponse>(`/documents/${docId}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, top_k: 5 }),
  });
}

export async function deleteDocument(docId: string): Promise<void> {
  await request<{ deleted: string }>(`/documents/${docId}`, {
    method: "DELETE",
  });
}

export function getExportUrl(docId: string): string {
  return `${API_BASE}/documents/${docId}/export`;
}
