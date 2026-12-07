export type SeverityLevel = "critical" | "high" | "medium" | "low";
export type DocumentStatus = "uploaded" | "processing" | "completed" | "failed";

export interface Finding {
  id: string;
  category: string;
  title: string;
  severity: SeverityLevel;
  description: string;
  evidence: string;
  page_citations: number[];
  recommendation: string;
}

export interface RiskBreakdown {
  category: string;
  score: number;
  finding_count: number;
}

export interface EvaluationMetrics {
  retrieval_relevance: number;
  citation_coverage: number;
  structured_output_validity: number;
  notes: string;
}

export interface AnalysisReport {
  document_id: string;
  executive_summary: string;
  overall_risk_score: number;
  overall_severity: SeverityLevel;
  compliance_status: "compliant" | "partial" | "non_compliant" | "needs_review";
  key_entities: string[];
  risk_breakdown: RiskBreakdown[];
  findings: Finding[];
  evaluation: EvaluationMetrics;
  analyzed_at: string;
}

export interface DocumentMetadata {
  id: string;
  filename: string;
  file_size_bytes: number;
  page_count: number;
  chunk_count: number;
  ocr_pages: number;
  ocr_available: boolean;
  status: DocumentStatus;
  current_node: string | null;
  error_message: string | null;
  created_at: string;
  report: AnalysisReport | null;
}

export interface Citation {
  page: number;
  snippet: string;
  score: number;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
  evaluation: EvaluationMetrics;
}

export interface HealthStatus {
  status: string;
  groq_configured: boolean;
  groq_model: string;
  ocr_available: boolean;
}
