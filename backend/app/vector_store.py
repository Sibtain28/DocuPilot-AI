import json
from functools import lru_cache
from pathlib import Path
import faiss
import numpy as np
from fastembed import TextEmbedding
from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.config import settings
from app.models import PageText


@lru_cache(maxsize=1)
def get_embedder() -> TextEmbedding:
    return TextEmbedding(model_name=settings.fastembed_model)


def _doc_dir(doc_id: str) -> Path:
    path = settings.data_dir / doc_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def _normalize(vectors: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms = np.where(norms == 0, 1.0, norms)
    return (vectors / norms).astype("float32")


def index_document(doc_id: str, pages: list[PageText]) -> int:
    """Chunk pages, embed with FastEmbed, and persist a FAISS cosine-similarity index."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=150,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks: list[dict] = []
    for p in pages:
        if not p.text.strip():
            continue
        splits = splitter.split_text(p.text)
        for idx, text in enumerate(splits):
            chunks.append(
                {
                    "chunk_id": f"p{p.page_number}_c{idx}",
                    "page": p.page_number,
                    "text": text,
                }
            )

    if not chunks:
        # Store empty chunks file so search returns gracefully
        doc_path = _doc_dir(doc_id)
        (doc_path / "chunks.json").write_text("[]", encoding="utf-8")
        return 0

    embedder = get_embedder()
    texts = [c["text"] for c in chunks]
    raw_embeddings = np.array(list(embedder.embed(texts)), dtype="float32")
    embeddings = _normalize(raw_embeddings)

    dim = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(embeddings)

    doc_path = _doc_dir(doc_id)
    faiss.write_index(index, str(doc_path / "index.faiss"))
    (doc_path / "chunks.json").write_text(json.dumps(chunks), encoding="utf-8")
    return len(chunks)


def search_document(doc_id: str, query: str, top_k: int = 5) -> list[dict]:
    """Retrieve top-k chunks for a document with cosine similarity scores."""
    doc_path = settings.data_dir / doc_id
    chunks_file = doc_path / "chunks.json"
    index_file = doc_path / "index.faiss"

    if not chunks_file.exists() or not index_file.exists():
        return []

    chunks = json.loads(chunks_file.read_text(encoding="utf-8"))
    if not chunks:
        return []

    index = faiss.read_index(str(index_file))
    embedder = get_embedder()
    q_vec = np.array(list(embedder.embed([query])), dtype="float32")
    q_vec = _normalize(q_vec)

    k = min(top_k, len(chunks))
    scores, indices = index.search(q_vec, k)

    results: list[dict] = []
    for score, idx in zip(scores[0], indices[0]):
        if idx < 0 or idx >= len(chunks):
            continue
        chunk = chunks[idx]
        # Clamp cosine similarity to [0, 1]
        sim = float(max(0.0, min(1.0, score)))
        results.append(
            {
                "chunk_id": chunk["chunk_id"],
                "page": chunk["page"],
                "text": chunk["text"],
                "score": round(sim, 4),
            }
        )
    return results
