import logging
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import async_session_factory
from app.models.rag import Chunk, Document
from app.services.rag.gemini import embed_texts
from app.services.rag.parser import chunk_pages, extract_pages

logger = logging.getLogger(__name__)


async def process_document_ingestion(
    db: AsyncSession,
    document_id: uuid.UUID,
    user_id: uuid.UUID,
    filename: str,
    data: bytes,
) -> Document | None:
    """Parse, chunk, embed, and persist chunks for an uploaded document."""
    result = await db.execute(
        select(Document).where(Document.id == document_id, Document.user_id == user_id)
    )
    doc = result.scalar_one_or_none()
    if doc is None:
        return None

    try:
        pages = extract_pages(filename, data)
        text_chunks = chunk_pages(pages)
        if not text_chunks:
            doc.status = "failed"
            doc.page_count = len(pages)
            await db.commit()
            return doc

        embeddings = await embed_texts([c.content for c in text_chunks])
        dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"

        for chunk_item, vector in zip(text_chunks, embeddings, strict=True):
            tsv_value = (
                func.to_tsvector("english", chunk_item.content)
                if dialect_name == "postgresql"
                else chunk_item.content.lower()
            )
            db.add(
                Chunk(
                    document_id=doc.id,
                    user_id=user_id,
                    content=chunk_item.content,
                    tsv=tsv_value,
                    embedding=vector,
                    page_no=chunk_item.page_no,
                )
            )

        doc.page_count = max((p for p, _ in pages), default=0)
        doc.status = "ready"
        await db.commit()
        await db.refresh(doc)
        return doc
    except Exception:
        logger.exception("Document ingestion failed for document_id=%s", document_id)
        await db.rollback()
        result = await db.execute(
            select(Document).where(Document.id == document_id, Document.user_id == user_id)
        )
        doc = result.scalar_one_or_none()
        if doc is not None:
            doc.status = "failed"
            await db.commit()
        return doc


async def run_document_ingestion_background(
    document_id: uuid.UUID,
    user_id: uuid.UUID,
    filename: str,
    data: bytes,
) -> None:
    """BackgroundTask entrypoint using its own async DB session."""
    async with async_session_factory() as session:
        await process_document_ingestion(session, document_id, user_id, filename, data)
