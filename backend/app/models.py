from datetime import datetime, timezone
from typing import Literal, Optional
from pydantic import BaseModel, Field


SeverityLevel = Literal["critical", "high", "medium", "low"]
DocumentStatus = Literal["uploaded", "processing", "completed", "failed"]


class PageText(BaseModel):
    page_number: int
    text: str
    used_ocr: bool = False


class Finding(BaseModel):
    id: str
    category: str
    title: str
    severity: SeverityLevel
    description: str
    evidence: str
    page_citations: list[int] = Field(default_factory=list)
    recommendation: str = ""


class RiskBreakdown(BaseModel):
    category: str
    score: int = Field(ge=0, le=100)
    finding_count: int = Field(ge=0)


class EvaluationMetrics(BaseModel):
    retrieval_relevance: float = Field(ge=0.0, le=1.0)
    citation_coverage: float = Field(ge=0.0, le=1.0)
    structured_output_validity: float = Field(ge=0.0, le=1.0)
    notes: str = ""


class AnalysisReport(BaseModel):
    document_id: str
    executive_summary: str
    overall_risk_score: int = Field(ge=0, le=100)
    overall_severity: SeverityLevel
    compliance_status: Literal["compliant", "partial", "non_compliant", "needs_review"]
    key_entities: list[str] = Field(default_factory=list)
    risk_breakdown: list[RiskBreakdown] = Field(default_factory=list)
    findings: list[Finding] = Field(default_factory=list)
    evaluation: EvaluationMetrics
    analyzed_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class DocumentMetadata(BaseModel):
    id: str
    filename: str
    file_size_bytes: int
    page_count: int
    chunk_count: int
    ocr_pages: int = 0
    ocr_available: bool = False
    status: DocumentStatus = "uploaded"
    current_node: Optional[str] = None
    error_message: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    report: Optional[AnalysisReport] = None


class Citation(BaseModel):
    page: int
    snippet: str
    score: float


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=12)


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation] = Field(default_factory=list)
    evaluation: EvaluationMetrics
