from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.features import Diagram
from app.models.rag import Chunk, Conversation, Document, Message
from app.models.user import User
from app.schemas.diagrams import DiagramGenerateRequest, DiagramOut
from app.services.diagrams.generator import generate_diagram_source

router = APIRouter(prefix="/diagrams", tags=["diagrams"])


async def _resolve_context(
    db: AsyncSession,
    user: User,
    payload: DiagramGenerateRequest,
) -> tuple[str, str | None]:
    if payload.message_id is not None:
        res = await db.execute(
            select(Message)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(Message.id == payload.message_id, Conversation.user_id == user.id)
        )
        msg = res.scalar_one_or_none()
        if msg is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Message not found",
            )
        return msg.content, None

    if payload.document_id is not None:
        doc_res = await db.execute(
            select(Document).where(
                Document.id == payload.document_id,
                Document.user_id == user.id,
            )
        )
        doc = doc_res.scalar_one_or_none()
        if doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found",
            )
        chunks_res = await db.execute(
            select(Chunk.content)
            .where(Chunk.document_id == doc.id, Chunk.user_id == user.id)
            .limit(6)
        )
        text = "\n\n".join(chunks_res.scalars().all())
        if not text:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Document has no extracted text yet",
            )
        return text, doc.filename

    if payload.topic and payload.topic.strip():
        return payload.topic.strip(), None

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Provide topic, message_id, or document_id",
    )


async def _create_diagram(
    kind: str,
    payload: DiagramGenerateRequest,
    user: User,
    db: AsyncSession,
) -> Diagram:
    context_text, fallback_title = await _resolve_context(db, user, payload)
    try:
        title, source_text = await generate_diagram_source(kind, context_text)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    diagram = Diagram(
        user_id=user.id,
        message_id=payload.message_id,
        type=kind,
        title=fallback_title or title,
        source_text=source_text,
    )
    db.add(diagram)
    await db.commit()
    await db.refresh(diagram)
    return diagram


@router.post("/flowchart", response_model=DiagramOut, status_code=status.HTTP_201_CREATED)
async def create_flowchart(
    payload: DiagramGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Diagram:
    """Generate and save a Mermaid flowchart from a topic, message, or document."""
    return await _create_diagram("flowchart", payload, current_user, db)


@router.post("/mindmap", response_model=DiagramOut, status_code=status.HTTP_201_CREATED)
async def create_mindmap(
    payload: DiagramGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Diagram:
    """Generate and save a Markmap mind map from a topic, message, or document."""
    return await _create_diagram("mindmap", payload, current_user, db)


@router.get("", response_model=list[DiagramOut])
async def list_diagrams(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[Diagram]:
    """List diagrams created by the authenticated user."""
    res = await db.execute(
        select(Diagram)
        .where(Diagram.user_id == current_user.id)
        .order_by(Diagram.created_at.desc())
    )
    return list(res.scalars().all())
