import html
import fitz  # PyMuPDF
from app.models import DocumentMetadata


def _esc(val: str) -> str:
    return html.escape(val or "")


def generate_report_pdf(doc: DocumentMetadata) -> bytes:
    """Render an AnalysisReport into a clean multi-page PDF using PyMuPDF Story."""
    if not doc.report:
        raise ValueError("Document has no analysis report to export.")

    r = doc.report
    sev_colors = {
        "critical": "#dc2626",
        "high": "#ea580c",
        "medium": "#d97706",
        "low": "#16a34a",
    }
    sev_color = sev_colors.get(r.overall_severity, "#2563eb")

    breakdown_rows = "".join(
        f"""
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">{_esc(b.category)}</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;">{b.score}/100</td>
          <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">{b.finding_count}</td>
        </tr>
        """
        for b in r.risk_breakdown
    )

    findings_html = ""
    for f in r.findings:
        fc = sev_colors.get(f.severity, "#475569")
        pages_str = ", ".join(f"p. {p}" for p in f.page_citations) or "N/A"
        findings_html += f"""
        <div style="margin-bottom:12px;padding:10px;border:1px solid #e2e8f0;border-left:4px solid {fc};background:#f8fafc;">
          <div style="font-size:11pt;font-weight:bold;color:#0f172a;">
            [{_esc(f.severity.upper())}] {_esc(f.title)}
            <span style="font-size:9pt;color:#64748b;font-weight:normal;"> — {_esc(f.category)} ({_esc(pages_str)})</span>
          </div>
          <p style="margin:5px 0;font-size:9.5pt;color:#334155;">{_esc(f.description)}</p>
          <p style="margin:4px 0;font-size:9pt;color:#475569;font-style:italic;">Evidence: "{_esc(f.evidence)}"</p>
          {f'<p style="margin:4px 0 0 0;font-size:9pt;color:#0f766e;"><strong>Recommendation:</strong> {_esc(f.recommendation)}</p>' if f.recommendation else ''}
        </div>
        """

    entities_str = ", ".join(_esc(e) for e in r.key_entities) or "None extracted"

    html_content = f"""
    <html>
    <body style="font-family:Helvetica,Arial,sans-serif;color:#0f172a;font-size:10pt;line-height:1.45;">
      <div style="border-bottom:2px solid #2563eb;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:9pt;color:#2563eb;font-weight:bold;letter-spacing:1px;">DOCUPILOT AI — INTELLIGENCE REPORT</div>
        <h1 style="margin:4px 0;font-size:18pt;color:#0f172a;">{_esc(doc.filename)}</h1>
        <div style="font-size:9pt;color:#64748b;">
          Pages: {doc.page_count} | Chunks: {doc.chunk_count} | Analyzed: {_esc(r.analyzed_at[:19].replace('T', ' '))} UTC
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;background:#f8fafc;border:1px solid #e2e8f0;">
        <tr>
          <td style="padding:10px;width:33%;">
            <div style="font-size:8.5pt;color:#64748b;">OVERALL RISK SCORE</div>
            <div style="font-size:18pt;font-weight:bold;color:{sev_color};">{r.overall_risk_score}/100 ({_esc(r.overall_severity.upper())})</div>
          </td>
          <td style="padding:10px;width:33%;">
            <div style="font-size:8.5pt;color:#64748b;">COMPLIANCE STATUS</div>
            <div style="font-size:13pt;font-weight:bold;color:#0f172a;">{_esc(r.compliance_status.replace('_', ' ').upper())}</div>
          </td>
          <td style="padding:10px;width:34%;">
            <div style="font-size:8.5pt;color:#64748b;">EVALUATION QUALITY</div>
            <div style="font-size:9.5pt;color:#334155;">
              Relevance: {int(r.evaluation.retrieval_relevance * 100)}% |
              Citations: {int(r.evaluation.citation_coverage * 100)}% |
              Schema: {int(r.evaluation.structured_output_validity * 100)}%
            </div>
          </td>
        </tr>
      </table>

      <h2 style="font-size:12pt;color:#1e293b;margin:12px 0 6px 0;">Executive Summary</h2>
      <p style="margin:0 0 12px 0;color:#334155;">{_esc(r.executive_summary)}</p>

      <h2 style="font-size:12pt;color:#1e293b;margin:12px 0 6px 0;">Key Entities</h2>
      <p style="margin:0 0 14px 0;color:#334155;">{entities_str}</p>

      <h2 style="font-size:12pt;color:#1e293b;margin:12px 0 6px 0;">Risk Breakdown</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:9.5pt;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px 8px;text-align:left;border-bottom:1px solid #cbd5e1;">Category</th>
            <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #cbd5e1;">Risk Score</th>
            <th style="padding:6px 8px;text-align:right;border-bottom:1px solid #cbd5e1;">Findings</th>
          </tr>
        </thead>
        <tbody>{breakdown_rows}</tbody>
      </table>

      <h2 style="font-size:12pt;color:#1e293b;margin:12px 0 8px 0;">Findings &amp; Evidence ({len(r.findings)})</h2>
      {findings_html or '<p style="color:#64748b;">No significant findings reported.</p>'}
    </body>
    </html>
    """

    story = fitz.Story(html=html_content)
    writer = fitz.DocumentWriter( fitz.MemoryBuffer() ) if hasattr(fitz, "MemoryBuffer") else None

    # Standard in-memory PDF generation via Story.write_with_document
    out_doc = fitz.open()
    mediabox = fitz.paper_rect("a4")
    where = mediabox + (36, 36, -36, -36)

    more = True
    while more:
        device = out_doc.new_page(width=mediabox.width, height=mediabox.height)
        # Note: Story.place returns (more, filled) on a rect; we draw via story.draw(page_dev)
        break

    # Cleanest PyMuPDF Story -> bytes pattern using Temporary/BytesIO buffer via DocumentWriter
    import io
    buf = io.BytesIO()
    out_doc.close()
    doc_writer = fitz.DocumentWriter(buf)
    more = True
    while more:
        dev = doc_writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(dev, None)
        doc_writer.end_page()
    doc_writer.close()
    return buf.getvalue()
