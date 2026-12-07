"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  Gauge,
  Quote,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AnalysisReport, SeverityLevel } from "@/lib/types";
import { getExportUrl } from "@/lib/api";
import { RiskCharts } from "./RiskCharts";

interface ReportViewProps {
  docId: string;
  filename: string;
  report: AnalysisReport;
}

const SEV_BADGE: Record<SeverityLevel, string> = {
  critical: "bg-red-50 text-red-700 border-red-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const COMPLIANCE_BADGE: Record<string, { label: string; cls: string }> = {
  compliant: { label: "Compliant", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  partial: { label: "Partially Compliant", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  non_compliant: { label: "Non-Compliant", cls: "bg-red-50 text-red-700 border-red-200" },
  needs_review: { label: "Needs Review", cls: "bg-blue-50 text-blue-700 border-blue-200" },
};

export function ReportView({ docId, filename, report }: ReportViewProps) {
  const [severityFilter, setSeverityFilter] = useState<string>("all");

  const comp = COMPLIANCE_BADGE[report.compliance_status] || COMPLIANCE_BADGE.needs_review;
  const filteredFindings =
    severityFilter === "all"
      ? report.findings
      : report.findings.filter((f) => f.severity === severityFilter);

  const evalItems = [
    {
      label: "Retrieval Relevance",
      value: Math.round(report.evaluation.retrieval_relevance * 100),
      icon: Gauge,
    },
    {
      label: "Citation Coverage",
      value: Math.round(report.evaluation.citation_coverage * 100),
      icon: FileCheck2,
    },
    {
      label: "Structured Output Validity",
      value: Math.round(report.evaluation.structured_output_validity * 100),
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Summary Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <span className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
                Intelligence Report
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${comp.cls}`}>
                {comp.label}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">{filename}</h2>
          </div>

          <a
            href={getExportUrl(docId)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF Report
          </a>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700">
          {report.executive_summary}
        </p>

        {report.key_entities.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500">Key Entities:</span>
            {report.key_entities.map((entity) => (
              <span
                key={entity}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
              >
                {entity}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Risk Charts */}
      <RiskCharts
        overallScore={report.overall_risk_score}
        overallSeverity={report.overall_severity}
        breakdown={report.risk_breakdown}
        findings={report.findings}
      />

      {/* LLM Evaluation Metrics */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              LLM Evaluation Metrics
            </span>
          </div>
          <span className="text-xs text-slate-400">{report.evaluation.notes}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {evalItems.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.label}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-slate-500" />
                  <span className="text-xs font-medium text-slate-700">{m.label}</span>
                </div>
                <span className="text-sm font-bold text-slate-900">{m.value}%</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Findings List */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Findings &amp; Evidence ({filteredFindings.length})
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["all", "critical", "high", "medium", "low"].map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                  severityFilter === sev
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No findings match the selected severity filter.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredFindings.map((f) => (
              <div
                key={f.id}
                className="rounded-lg border border-slate-200 bg-slate-50/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        SEV_BADGE[f.severity]
                      }`}
                    >
                      {f.severity}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{f.category}</span>
                    <h4 className="text-sm font-semibold text-slate-900">{f.title}</h4>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {f.page_citations.map((p) => (
                      <span
                        key={p}
                        className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700"
                      >
                        Page {p}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="mt-2 text-sm text-slate-700">{f.description}</p>

                {f.evidence && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                    <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="italic">&ldquo;{f.evidence}&rdquo;</span>
                  </div>
                )}

                {f.recommendation && (
                  <p className="mt-2 text-xs text-emerald-700">
                    <span className="font-semibold">Recommendation:</span> {f.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
