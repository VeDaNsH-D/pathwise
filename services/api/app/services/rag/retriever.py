import math
import re
import uuid
from dataclasses import dataclass

from pgvector.sqlalchemy import Vector
from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rag import Chunk, Document

RRF_K = 60


@dataclass(frozen=True)
class RetrievedChunk:
    chunk_id: uuid.UUID
    document_id: uuid.UUID
    filename: str
    page_no: int
    content: str
    score: float


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def _rrf_merge(
    vector_ranked: list[RetrievedChunk],
    fts_ranked: list[RetrievedChunk],
    top_k: int,
) -> list[RetrievedChunk]:
    scores: dict[uuid.UUID, float] = {}
    by_id: dict[uuid.UUID, RetrievedChunk] = {}

    for rank, item in enumerate(vector_ranked, start=1):
        scores[item.chunk_id] = scores.get(item.chunk_id, 0.0) + 1.0 / (RRF_K + rank)
        by_id[item.chunk_id] = item

    for rank, item in enumerate(fts_ranked, start=1):
        scores[item.chunk_id] = scores.get(item.chunk_id, 0.0) + 1.0 / (RRF_K + rank)
        by_id[item.chunk_id] = item

    ordered_ids = sorted(scores.keys(), key=lambda cid: scores[cid], reverse=True)[:top_k]
    return [
        RetrievedChunk(
            chunk_id=by_id[cid].chunk_id,
            document_id=by_id[cid].document_id,
            filename=by_id[cid].filename,
            page_no=by_id[cid].page_no,
            content=by_id[cid].content,
            score=scores[cid],
        )
        for cid in ordered_ids
    ]


async def retrieve_relevant_chunks(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    query: str,
    query_embedding: list[float],
    top_k: int = 6,
    document_ids: list[uuid.UUID] | None = None,
) -> list[RetrievedChunk]:
    """Hybrid search (pgvector cosine + full-text) merged with RRF, always filtered by user_id."""
    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"

    if dialect_name == "postgresql":
        return await _retrieve_postgres(
            db,
            user_id=user_id,
            query=query,
            query_embedding=query_embedding,
            top_k=top_k,
            document_ids=document_ids,
        )
    return await _retrieve_fallback(
        db,
        user_id=user_id,
        query=query,
        query_embedding=query_embedding,
        top_k=top_k,
        document_ids=document_ids,
    )


async def _retrieve_postgres(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    query: str,
    query_embedding: list[float],
    top_k: int,
    document_ids: list[uuid.UUID] | None,
) -> list[RetrievedChunk]:
    candidate_limit = max(top_k * 3, 20)

    vec_stmt = (
        select(Chunk.id, Chunk.document_id, Document.filename, Chunk.page_no, Chunk.content)
        .join(Document, Document.id == Chunk.document_id)
        .where(
            Chunk.user_id == user_id,
            Document.user_id == user_id,
            Document.status == "ready",
            Chunk.embedding.is_not(None),
        )
    )
    if document_ids:
        vec_stmt = vec_stmt.where(Chunk.document_id.in_(document_ids))
    vec_stmt = vec_stmt.order_by(
        cast(Chunk.embedding, Vector(768)).cosine_distance(query_embedding)
    ).limit(candidate_limit)

    vec_rows = (await db.execute(vec_stmt)).all()
    vec_ranked = [
        RetrievedChunk(
            chunk_id=r.id,
            document_id=r.document_id,
            filename=r.filename,
            page_no=r.page_no,
            content=r.content,
            score=0.0,
        )
        for r in vec_rows
    ]

    ts_query = func.plainto_tsquery("english", query)
    tsv_col = cast(Chunk.tsv, TSVECTOR)
    fts_stmt = (
        select(Chunk.id, Chunk.document_id, Document.filename, Chunk.page_no, Chunk.content)
        .join(Document, Document.id == Chunk.document_id)
        .where(
            Chunk.user_id == user_id,
            Document.user_id == user_id,
            Document.status == "ready",
            tsv_col.op("@@")(ts_query),
        )
    )
    if document_ids:
        fts_stmt = fts_stmt.where(Chunk.document_id.in_(document_ids))
    fts_stmt = fts_stmt.order_by(func.ts_rank_cd(tsv_col, ts_query).desc()).limit(
        candidate_limit
    )

    fts_rows = (await db.execute(fts_stmt)).all()
    fts_ranked = [
        RetrievedChunk(
            chunk_id=r.id,
            document_id=r.document_id,
            filename=r.filename,
            page_no=r.page_no,
            content=r.content,
            score=0.0,
        )
        for r in fts_rows
    ]

    return _rrf_merge(vec_ranked, fts_ranked, top_k=top_k)


async def _retrieve_fallback(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    query: str,
    query_embedding: list[float],
    top_k: int,
    document_ids: list[uuid.UUID] | None,
) -> list[RetrievedChunk]:
    stmt = (
        select(
            Chunk.id,
            Chunk.document_id,
            Document.filename,
            Chunk.page_no,
            Chunk.content,
            Chunk.embedding,
        )
        .join(Document, Document.id == Chunk.document_id)
        .where(
            Chunk.user_id == user_id,
            Document.user_id == user_id,
            Document.status == "ready",
        )
    )
    if document_ids:
        stmt = stmt.where(Chunk.document_id.in_(document_ids))

    rows = (await db.execute(stmt)).all()
    if not rows:
        return []

    query_terms = {t for t in re.findall(r"\w+", query.lower()) if len(t) > 2}

    vec_scored: list[tuple[float, RetrievedChunk]] = []
    fts_scored: list[tuple[int, RetrievedChunk]] = []

    for r in rows:
        item = RetrievedChunk(
            chunk_id=r.id,
            document_id=r.document_id,
            filename=r.filename,
            page_no=r.page_no,
            content=r.content,
            score=0.0,
        )
        if r.embedding:
            vec_scored.append((_cosine_similarity(query_embedding, r.embedding), item))
        if query_terms:
            lower_content = r.content.lower()
            hits = sum(1 for term in query_terms if term in lower_content)
            if hits > 0:
                fts_scored.append((hits, item))

    vec_scored.sort(key=lambda pair: pair[0], reverse=True)
    fts_scored.sort(key=lambda pair: pair[0], reverse=True)

    return _rrf_merge(
        [item for _, item in vec_scored[:20]],
        [item for _, item in fts_scored[:20]],
        top_k=top_k,
    )
