import json
import re
from typing import Any, Callable, Optional, TypedDict
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from langgraph.graph import END, START, StateGraph

from app.config import settings
from app.evaluation import evaluate_report
from app.models import AnalysisReport, Finding, PageText, RiskBreakdown, SeverityLevel
from app.vector_store import search_document


class WorkflowState(TypedDict):
    doc_id: str
    filename: str
    page_count: int
    pages: list[PageText]
    extraction_data: dict[str, Any]
    compliance_data: dict[str, Any]
    risk_data: dict[str, Any]
    retrieval_scores: list[float]
    schema_valid: bool
    repaired: bool
    report: Optional[AnalysisReport]


def _get_llm() -> ChatGroq:
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is not configured. Set it in your environment or .env file.")
    return ChatGroq(
        api_key=settings.groq_api_key,
        model=settings.groq_model,
        temperature=0.1,
        max_tokens=2048,
    )


def _parse_json_response(raw: str) -> tuple[dict[str, Any], bool]:
    """Extract JSON from LLM response; returns (data, repaired_flag)."""
    text = raw.strip()
    # Strip markdown code fences if present
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        return json.loads(text), False
    except json.JSONDecodeError:
        # Attempt to locate outermost JSON object
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(text[start : end + 1]), True
            except json.JSONDecodeError:
                pass
        return {}, True


def _format_context(pages: list[PageText], retrieved: list[dict], max_chars: int = 9000) -> str:
    """Combine opening pages and top retrieved chunks with explicit [Page N] markers."""
    parts: list[str] = []
    seen_snippets: set[str] = set()

    # Always include first 2 pages for document header/overview context
    for p in pages[:2]:
        if p.text.strip():
            snippet = p.text[:1800]
            parts.append(f"[Page {p.page_number}]\n{snippet}")
            seen_snippets.add(snippet[:80])

    for chunk in retrieved:
        snippet = chunk["text"].strip()
        if snippet[:80] not in seen_snippets:
            parts.append(f"[Page {chunk['page']}] (relevance={chunk['score']})\n{snippet}")
            seen_snippets.add(snippet[:80])

    combined = "\n\n---\n\n".join(parts)
    return combined[:max_chars]


def _normalize_severity(val: str) -> SeverityLevel:
    v = (val or "medium").lower().strip()
    if v in ("critical", "high", "medium", "low"):
        return v  # type: ignore[return-value]
    return "medium"


def build_analysis_graph(progress_cb: Optional[Callable[[str], None]] = None):
    def notify(node: str) -> None:
        if progress_cb:
            progress_cb(node)

    def extraction_node(state: WorkflowState) -> dict[str, Any]:
        notify("extraction")
        llm = _get_llm()
        retrieved = search_document(
            state["doc_id"],
            "parties entities effective date scope obligations key terms deliverables",
            top_k=6,
        )
        scores = [c["score"] for c in retrieved]
        context = _format_context(state["pages"], retrieved)

        prompt = (
            f"Analyze the document '{state['filename']}' ({state['page_count']} pages).\n"
            "Extract key structural information and return ONLY valid JSON with this exact schema:\n"
            "{\n"
            '  "document_type": "string",\n'
            '  "key_entities": ["string"],\n'
            '  "core_obligations": [{"obligation": "string", "page": 1, "evidence": "exact quote"}],\n'
            '  "summary_points": ["string"]\n'
            "}\n\n"
            f"DOCUMENT EXCERPTS:\n{context}"
        )
        resp = llm.invoke(
            [
                SystemMessage(content="You are an expert document intelligence extraction agent. Output strict JSON only."),
                HumanMessage(content=prompt),
            ]
        )
        data, repaired = _parse_json_response(str(resp.content))
        return {
            "extraction_data": data,
            "retrieval_scores": state["retrieval_scores"] + scores,
            "repaired": state["repaired"] or repaired,
            "schema_valid": state["schema_valid"] and bool(data),
        }

    def compliance_node(state: WorkflowState) -> dict[str, Any]:
        notify("compliance")
        llm = _get_llm()
        retrieved = search_document(
            state["doc_id"],
            "compliance regulatory GDPR HIPAA SOC2 audit privacy data protection governing law",
            top_k=6,
        )
        scores = [c["score"] for c in retrieved]
        context = _format_context(state["pages"], retrieved)

        prompt = (
            f"Review '{state['filename']}' for regulatory, legal, and policy compliance.\n"
            f"Extracted context: {json.dumps(state['extraction_data'])[:2500]}\n\n"
            "Return ONLY valid JSON with this exact schema:\n"
            "{\n"
            '  "compliance_status": "compliant | partial | non_compliant | needs_review",\n'
            '  "findings": [\n'
            "    {\n"
            '      "category": "Compliance & Privacy",\n'
            '      "title": "short title",\n'
            '      "severity": "critical | high | medium | low",\n'
            '      "description": "what was found",\n'
            '      "evidence": "direct quote from document",\n'
            '      "page_citations": [1],\n'
            '      "recommendation": "actionable remediation"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
            f"DOCUMENT EXCERPTS:\n{context}"
        )
        resp = llm.invoke(
            [
                SystemMessage(content="You are a senior compliance auditor. Cite exact page numbers from [Page N] markers. Output strict JSON only."),
                HumanMessage(content=prompt),
            ]
        )
        data, repaired = _parse_json_response(str(resp.content))
        return {
            "compliance_data": data,
            "retrieval_scores": state["retrieval_scores"] + scores,
            "repaired": state["repaired"] or repaired,
            "schema_valid": state["schema_valid"] and bool(data),
        }

    def risk_analysis_node(state: WorkflowState) -> dict[str, Any]:
        notify("risk_analysis")
        llm = _get_llm()
        retrieved = search_document(
            state["doc_id"],
            "liability indemnification termination penalty SLA breach security confidentiality payment",
            top_k=6,
        )
        scores = [c["score"] for c in retrieved]
        context = _format_context(state["pages"], retrieved)

        prompt = (
            f"Perform a comprehensive risk analysis on '{state['filename']}'.\n"
            f"Extracted context: {json.dumps(state['extraction_data'])[:2000]}\n\n"
            "Return ONLY valid JSON with this exact schema:\n"
            "{\n"
            '  "risk_breakdown": [\n'
            '    {"category": "Legal & Liability", "score": 0, "finding_count": 0},\n'
            '    {"category": "Compliance & Privacy", "score": 0, "finding_count": 0},\n'
            '    {"category": "Financial & Commercial", "score": 0, "finding_count": 0},\n'
            '    {"category": "Operational & Security", "score": 0, "finding_count": 0}\n'
            "  ],\n"
            '  "findings": [\n'
            "    {\n"
            '      "category": "Legal & Liability | Financial & Commercial | Operational & Security",\n'
            '      "title": "short title",\n'
            '      "severity": "critical | high | medium | low",\n'
            '      "description": "detailed risk explanation",\n'
            '      "evidence": "direct quote from document",\n'
            '      "page_citations": [1],\n'
            '      "recommendation": "mitigation step"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
            f"DOCUMENT EXCERPTS:\n{context}"
        )
        resp = llm.invoke(
            [
                SystemMessage(content="You are an enterprise risk analyst. Score each category 0-100 (100 = highest risk). Cite exact page numbers from [Page N]. Output strict JSON only."),
                HumanMessage(content=prompt),
            ]
        )
        data, repaired = _parse_json_response(str(resp.content))
        return {
            "risk_data": data,
            "retrieval_scores": state["retrieval_scores"] + scores,
            "repaired": state["repaired"] or repaired,
            "schema_valid": state["schema_valid"] and bool(data),
        }

    def report_generation_node(state: WorkflowState) -> dict[str, Any]:
        notify("report_generation")
        llm = _get_llm()

        ext = state["extraction_data"]
        comp = state["compliance_data"]
        risk = state["risk_data"]

        raw_findings = (comp.get("findings") or []) + (risk.get("findings") or [])
        findings: list[Finding] = []
        for idx, item in enumerate(raw_findings, start=1):
            if not isinstance(item, dict):
                continue
            pages = [
                int(p)
                for p in (item.get("page_citations") or [1])
                if isinstance(p, (int, float, str)) and str(p).isdigit()
            ]
            pages = [max(1, min(state["page_count"], p)) for p in pages] or [1]
            findings.append(
                Finding(
                    id=f"F-{idx:03d}",
                    category=str(item.get("category") or "General"),
                    title=str(item.get("title") or f"Finding {idx}"),
                    severity=_normalize_severity(str(item.get("severity") or "medium")),
                    description=str(item.get("description") or ""),
                    evidence=str(item.get("evidence") or ""),
                    page_citations=sorted(set(pages)),
                    recommendation=str(item.get("recommendation") or ""),
                )
            )

        breakdown: list[RiskBreakdown] = []
        for b in risk.get("risk_breakdown") or []:
            if isinstance(b, dict):
                score = max(0, min(100, int(float(b.get("score") or 0))))
                count = max(0, int(float(b.get("finding_count") or 0)))
                breakdown.append(
                    RiskBreakdown(
                        category=str(b.get("category") or "General"),
                        score=score,
                        finding_count=count,
                    )
                )

        if not breakdown:
            breakdown = [
                RiskBreakdown(category="Legal & Liability", score=35, finding_count=0),
                RiskBreakdown(category="Compliance & Privacy", score=30, finding_count=0),
                RiskBreakdown(category="Financial & Commercial", score=25, finding_count=0),
                RiskBreakdown(category="Operational & Security", score=25, finding_count=0),
            ]

        overall_score = round(sum(b.score for b in breakdown) / len(breakdown))
        if overall_score >= 75:
            overall_severity: SeverityLevel = "critical"
        elif overall_score >= 55:
            overall_severity = "high"
        elif overall_score >= 30:
            overall_severity = "medium"
        else:
            overall_severity = "low"

        summary_prompt = (
            f"Write a concise, executive-level 3-4 sentence summary for '{state['filename']}' "
            f"(overall risk score {overall_score}/100, {len(findings)} findings).\n"
            f"Key points: {json.dumps(ext.get('summary_points', []))}\n"
            f"Compliance status: {comp.get('compliance_status', 'needs_review')}\n"
            f"Top findings: {json.dumps([f.title for f in findings[:5]])}\n"
            "Return plain text only (no JSON, no markdown headings)."
        )
        summary_resp = llm.invoke(
            [
                SystemMessage(content="You are an executive risk & document intelligence advisor."),
                HumanMessage(content=summary_prompt),
            ]
        )
        executive_summary = str(summary_resp.content).strip()

        raw_status = str(comp.get("compliance_status") or "needs_review").lower().strip()
        if raw_status not in ("compliant", "partial", "non_compliant", "needs_review"):
            raw_status = "needs_review"

        entities = [str(e) for e in (ext.get("key_entities") or []) if e][:12]
        evaluation = evaluate_report(
            findings=findings,
            page_count=state["page_count"],
            retrieval_scores=state["retrieval_scores"],
            schema_valid=state["schema_valid"],
            repaired=state["repaired"],
        )

        report = AnalysisReport(
            document_id=state["doc_id"],
            executive_summary=executive_summary,
            overall_risk_score=overall_score,
            overall_severity=overall_severity,
            compliance_status=raw_status,  # type: ignore[arg-type]
            key_entities=entities,
            risk_breakdown=breakdown,
            findings=findings,
            evaluation=evaluation,
        )
        return {"report": report}

    graph = StateGraph(WorkflowState)
    graph.add_node("extraction", extraction_node)
    graph.add_node("compliance", compliance_node)
    graph.add_node("risk_analysis", risk_analysis_node)
    graph.add_node("report_generation", report_generation_node)

    graph.add_edge(START, "extraction")
    graph.add_edge("extraction", "compliance")
    graph.add_edge("compliance", "risk_analysis")
    graph.add_edge("risk_analysis", "report_generation")
    graph.add_edge("report_generation", END)

    return graph.compile()


def run_document_analysis(
    doc_id: str,
    filename: str,
    pages: list[PageText],
    progress_cb: Optional[Callable[[str], None]] = None,
) -> AnalysisReport:
    app = build_analysis_graph(progress_cb=progress_cb)
    initial_state: WorkflowState = {
        "doc_id": doc_id,
        "filename": filename,
        "page_count": len(pages),
        "pages": pages,
        "extraction_data": {},
        "compliance_data": {},
        "risk_data": {},
        "retrieval_scores": [],
        "schema_valid": True,
        "repaired": False,
        "report": None,
    }
    final_state = app.invoke(initial_state)
    report = final_state.get("report")
    if report is None:
        raise RuntimeError("Workflow completed without generating a report.")
    return report
