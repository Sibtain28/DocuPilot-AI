import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocuPilot AI — Document Intelligence Platform",
  description: "AI-powered PDF extraction, LangGraph compliance & risk analysis, and document-grounded RAG Q&A.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
