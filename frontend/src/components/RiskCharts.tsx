"use client";

import React from "react";
import { Finding, RiskBreakdown, SeverityLevel } from "@/lib/types";

interface RiskChartsProps {
  overallScore: number;
  overallSeverity: SeverityLevel;
  breakdown: RiskBreakdown[];
  findings: Finding[];
}

const SEVERITY_COLORS: Record<SeverityLevel, { bar: string; text: string; ring: string }> = {
  critical: { bar: "bg-red-500", text: "text-red-600", ring: "#ef4444" },
  high: { bar: "bg-orange-500", text: "text-orange-600", ring: "#f97316" },
  medium: { bar: "bg-amber-500", text: "text-amber-600", ring: "#f59e0b" },
  low: { bar: "bg-emerald-500", text: "text-emerald-600", ring: "#10b981" },
};

export function RiskCharts({ overallScore, overallSeverity, breakdown, findings }: RiskChartsProps) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, overallScore));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const color = SEVERITY_COLORS[overallSeverity] || SEVERITY_COLORS.medium;

  const counts: Record<SeverityLevel, number> = {
    critical: findings.filter((f) => f.severity === "critical").length,
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Radial Risk Score */}
      <div className="flex items-center gap-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="relative h-28 w-28 shrink-0">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="10"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={color.ring}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-900">{clamped}</span>
            <span className="text-[10px] font-medium text-slate-400 uppercase">/ 100</span>
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Overall Risk
          </p>
          <p className={`mt-1 text-lg font-bold capitalize ${color.text}`}>
            {overallSeverity} Risk
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
            <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">{counts.critical} Crit</span>
            <span className="rounded bg-orange-50 px-1.5 py-0.5 text-orange-700">{counts.high} High</span>
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">{counts.medium} Med</span>
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">{counts.low} Low</span>
          </div>
        </div>
      </div>

      {/* Category Risk Breakdown */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Risk Breakdown by Category
          </h3>
          <span className="text-xs text-slate-400">0 = Safe, 100 = Critical</span>
        </div>
        <div className="space-y-3">
          {breakdown.map((item) => {
            const barColor =
              item.score >= 75
                ? "bg-red-500"
                : item.score >= 55
                ? "bg-orange-500"
                : item.score >= 30
                ? "bg-amber-500"
                : "bg-emerald-500";
            return (
              <div key={item.category}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{item.category}</span>
                  <span className="font-semibold text-slate-900">
                    {item.score}/100{" "}
                    <span className="font-normal text-slate-400">
                      ({item.finding_count} {item.finding_count === 1 ? "finding" : "findings"})
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${Math.max(4, item.score)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
