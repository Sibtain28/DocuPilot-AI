"use client";

import React, { useState } from "react";
import { Bot, Loader2, Send, Sparkles, User } from "lucide-react";
import { chatWithDocument } from "@/lib/api";
import { Citation, EvaluationMetrics } from "@/lib/types";

interface Message {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  evaluation?: EvaluationMetrics;
}

interface ChatPanelProps {
  docId: string;
  filename: string;
}

const STARTER_QUESTIONS = [
  "What are the main obligations and deliverables?",
  "Are there any termination or penalty clauses?",
  "What compliance or data privacy requirements apply?",
];

export function ChatPanel({ docId, filename }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setLoading(true);

    try {
      const res = await chatWithDocument(docId, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          citations: res.citations,
          evaluation: res.evaluation,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get answer.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-[520px] flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Document AI Chat</h3>
            <p className="truncate text-xs text-slate-500">
              Grounded RAG Q&amp;A on {filename}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-blue-500" />
            <p className="text-sm font-medium text-slate-800">
              Ask anything about this document
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              Answers are retrieved from FAISS vector chunks and cited by page number.
            </p>
            <div className="mt-4 flex flex-col gap-2 w-full max-w-sm">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => void sendQuestion(q)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div key={idx} className="space-y-2">
              <div
                className={`flex items-start gap-2.5 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                </div>
                {m.role === "user" && (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>

              {m.role === "assistant" && m.evaluation && (
                <div className="ml-8 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5">
                    Relevance: {Math.round(m.evaluation.retrieval_relevance * 100)}%
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5">
                    Citations: {Math.round(m.evaluation.citation_coverage * 100)}%
                  </span>
                </div>
              )}

              {m.role === "assistant" && m.citations && m.citations.length > 0 && (
                <div className="ml-8 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase">
                    Retrieved Sources
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {m.citations.slice(0, 3).map((c, cIdx) => (
                      <div
                        key={cIdx}
                        title={c.snippet}
                        className="max-w-xs rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600"
                      >
                        <span className="font-semibold text-blue-700">Page {c.page}</span>{" "}
                        <span className="text-slate-400">({Math.round(c.score * 100)}%)</span>
                        <p className="mt-0.5 line-clamp-2 text-slate-500">{c.snippet}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Searching FAISS index &amp; generating answer...
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="border-t border-slate-200 p-3"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about this PDF..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white transition hover:bg-blue-700 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
