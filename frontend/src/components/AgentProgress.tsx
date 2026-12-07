"use client";

import React from "react";
import { CheckCircle2, Circle, Loader2, ShieldAlert, FileSearch, Scale, FileText } from "lucide-react";

const NODES = [
  { key: "extraction", label: "Extraction", desc: "Entities & obligations", icon: FileSearch },
  { key: "compliance", label: "Compliance", desc: "Regulatory & policy checks", icon: Scale },
  { key: "risk_analysis", label: "Risk Analysis", desc: "Scoring & severity", icon: ShieldAlert },
  { key: "report_generation", label: "Report Gen", desc: "Summary & evaluation", icon: FileText },
];

interface AgentProgressProps {
  status: string;
  currentNode: string | null;
}

export function AgentProgress({ status, currentNode }: AgentProgressProps) {
  const activeIdx =
    status === "completed"
      ? NODES.length
      : NODES.findIndex((n) => n.key === currentNode);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
          LangGraph Agent Pipeline
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            status === "completed"
              ? "bg-emerald-50 text-emerald-700"
              : status === "processing"
              ? "bg-blue-50 text-blue-700"
              : status === "failed"
              ? "bg-red-50 text-red-700"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {status === "processing" ? "Running workflow..." : status}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {NODES.map((node, idx) => {
          const Icon = node.icon;
          const isDone = status === "completed" || (activeIdx > idx && status === "processing");
          const isActive = status === "processing" && activeIdx === idx;

          return (
            <div
              key={node.key}
              className={`flex items-start gap-2.5 rounded-lg border p-3 transition-all ${
                isActive
                  ? "border-blue-300 bg-blue-50/60"
                  : isDone
                  ? "border-emerald-200 bg-emerald-50/40"
                  : "border-slate-100 bg-slate-50/50"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : isActive ? (
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-slate-500" />
                  <span className="truncate text-xs font-semibold text-slate-800">
                    {node.label}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{node.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
