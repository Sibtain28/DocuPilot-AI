import re
from app.models import EvaluationMetrics, Finding


def evaluate_report(
    findings: list[Finding],
    page_count: int,
    retrieval_scores: list[float],
    schema_valid: bool,
    repaired: bool = False,
) -> EvaluationMetrics:
    # 1. Retrieval relevance: mean similarity of retrieved chunks used in analysis
    if retrieval_scores:
        retrieval_relevance = round(sum(retrieval_scores) / len(retrieval_scores), 3)
    else:
        retrieval_relevance = 0.0

    # 2. Citation coverage: proportion of findings with valid page citations and evidence
    if findings:
        valid_cited = 0
        for f in findings:
            has_valid_page = any(1 <= p <= max(1, page_count) for p in f.page_citations)
            has_evidence = bool(f.evidence and len(f.evidence.strip()) >= 10)
            if has_valid_page and has_evidence:
                valid_cited += 1
        citation_coverage = round(valid_cited / len(findings), 3)
    else:
        citation_coverage = 1.0

    # 3. Structured output validity
    if schema_valid and not repaired:
        structured_output_validity = 1.0
    elif schema_valid and repaired:
        structured_output_validity = 0.75
    else:
        structured_output_validity = 0.0

    notes = (
        f"Evaluated {len(findings)} findings across {page_count} pages; "
        f"mean retrieval similarity={retrieval_relevance:.2f}."
    )
    return EvaluationMetrics(
        retrieval_relevance=retrieval_relevance,
        citation_coverage=citation_coverage,
        structured_output_validity=structured_output_validity,
        notes=notes,
    )


def evaluate_chat(
    answer: str,
    retrieved_chunks: list[dict],
    page_count: int,
) -> EvaluationMetrics:
    scores = [c["score"] for c in retrieved_chunks]
    retrieval_relevance = round(sum(scores) / len(scores), 3) if scores else 0.0

    # Check how many cited pages in the answer match retrieved pages
    cited_pages = [int(m) for m in re.findall(r"(?:Page|p\.?)\s*(\d+)", answer, re.IGNORECASE)]
    retrieved_pages = {c["page"] for c in retrieved_chunks}

    if cited_pages:
        valid = sum(1 for p in cited_pages if p in retrieved_pages or 1 <= p <= max(1, page_count))
        citation_coverage = round(valid / len(cited_pages), 3)
    elif retrieved_chunks:
        # Answer didn't explicitly cite [Page N], partial credit if chunks were grounded
        citation_coverage = 0.4
    else:
        citation_coverage = 0.0

    structured_output_validity = 1.0 if answer.strip() else 0.0

    return EvaluationMetrics(
        retrieval_relevance=retrieval_relevance,
        citation_coverage=citation_coverage,
        structured_output_validity=structured_output_validity,
        notes=f"Grounded in {len(retrieved_chunks)} retrieved chunks.",
    )
