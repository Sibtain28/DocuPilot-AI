from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from app.config import settings
from app.evaluation import evaluate_chat
from app.models import ChatResponse, Citation
from app.vector_store import search_document


def answer_question(doc_id: str, filename: str, page_count: int, question: str, top_k: int = 5) -> ChatResponse:
    if not settings.groq_api_key:
        raise RuntimeError("GROQ_API_KEY is not configured. Set it in your environment or .env file.")

    retrieved = search_document(doc_id, question, top_k=top_k)
    if not retrieved:
        return ChatResponse(
            answer="No indexed text chunks were found for this document. If this is a scanned PDF, ensure OCR is available or re-upload a text-searchable PDF.",
            citations=[],
            evaluation=evaluate_chat("", [], page_count),
        )

    context_blocks = [
        f"[Page {c['page']}] (similarity={c['score']})\n{c['text']}"
        for c in retrieved
    ]
    context = "\n\n---\n\n".join(context_blocks)

    llm = ChatGroq(
        api_key=settings.groq_api_key,
        model=settings.groq_model,
        temperature=0.1,
        max_tokens=1024,
    )

    system_msg = (
        "You are DocuPilot AI, a precise document intelligence assistant. "
        "Answer the user's question ONLY using the provided document excerpts. "
        "Always cite page numbers inline like [Page 3] when referencing facts. "
        "If the answer is not in the excerpts, state that clearly."
    )
    user_msg = (
        f"Document: {filename} ({page_count} pages)\n"
        f"Question: {question}\n\n"
        f"Excerpts:\n{context}"
    )

    resp = llm.invoke([SystemMessage(content=system_msg), HumanMessage(content=user_msg)])
    answer = str(resp.content).strip()

    citations = [
        Citation(
            page=c["page"],
            snippet=c["text"][:260] + ("..." if len(c["text"]) > 260 else ""),
            score=c["score"],
        )
        for c in retrieved
    ]
    evaluation = evaluate_chat(answer, retrieved, page_count)
    return ChatResponse(answer=answer, citations=citations, evaluation=evaluation)
