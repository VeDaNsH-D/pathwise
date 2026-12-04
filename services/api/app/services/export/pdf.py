import html
import io
from datetime import UTC, datetime

from google.genai import types
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from app.core.config import get_settings
from app.models.features import Diagram
from app.models.rag import Message
from app.services.rag.gemini import _get_client, _safety_settings


async def generate_study_notes_summary(title: str, messages: list[Message]) -> str:
    """Use the configured Gemini model to synthesize a conversation into study notes."""
    settings = get_settings()
    client = _get_client()

    transcript = "\n\n".join(
        f"{'Student' if m.role == 'user' else 'Tutor'}: {m.content}" for m in messages
    )
    response = await client.aio.models.generate_content(
        model=settings.GEMINI_CHAT_MODEL,
        contents=(
            f"Create concise, well-structured study notes from this tutoring session '{title}'. "
            "Include: 1) Key Concepts, 2) Core Explanations & Examples, 3) Common Pitfalls / "
            "Review Questions.\n\n"
            f"{transcript}"
        ),
        config=types.GenerateContentConfig(
            safety_settings=_safety_settings(),
            temperature=0.3,
        ),
    )
    return (response.text or "").strip()


def _safe_para_text(text: str) -> str:
    return html.escape(text).replace("\n", "<br/>")


def render_conversation_pdf(
    title: str,
    messages: list[Message],
    *,
    summary_text: str | None = None,
    diagrams: list[Diagram] | None = None,
) -> bytes:
    """Render a conversation or study-notes summary into a PDF byte buffer."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title=title,
    )
    styles = getSampleStyleSheet()
    meta_style = ParagraphStyle(
        "Meta",
        parent=styles["Normal"],
        fontSize=9,
        textColor="#64748b",
        spaceAfter=10,
    )
    role_style = ParagraphStyle(
        "Role",
        parent=styles["Heading4"],
        spaceBefore=8,
        spaceAfter=2,
    )
    cite_style = ParagraphStyle(
        "Citations",
        parent=styles["Normal"],
        fontSize=8.5,
        textColor="#475569",
        leftIndent=10,
        spaceBefore=2,
        spaceAfter=6,
    )

    story = [
        Paragraph(_safe_para_text(f"Pathwise — {title}"), styles["Title"]),
        Paragraph(
            f"Exported on {datetime.now(UTC).strftime('%Y-%m-%d %H:%M UTC')}",
            meta_style,
        ),
        Spacer(1, 0.1 * inch),
    ]

    if summary_text is not None:
        story.append(Paragraph("Study Notes Summary", styles["Heading2"]))
        story.append(Spacer(1, 0.08 * inch))
        story.append(Paragraph(_safe_para_text(summary_text), styles["Normal"]))
    else:
        for msg in messages:
            role_label = "Student" if msg.role == "user" else "Pathwise Tutor"
            ts = msg.created_at.strftime("%Y-%m-%d %H:%M") if msg.created_at else ""
            story.append(Paragraph(_safe_para_text(f"{role_label} ({ts})"), role_style))
            story.append(Paragraph(_safe_para_text(msg.content), styles["Normal"]))
            if msg.sources:
                cites = ", ".join(
                    f"[{s.get('filename', 'source')}, p.{s.get('page_no', 1)}]"
                    for s in msg.sources
                )
                story.append(Paragraph(_safe_para_text(f"Sources: {cites}"), cite_style))
            story.append(Spacer(1, 0.08 * inch))

    if diagrams:
        story.append(Spacer(1, 0.12 * inch))
        story.append(Paragraph("Saved Visual Diagrams", styles["Heading2"]))
        for diag in diagrams:
            story.append(
                Paragraph(
                    _safe_para_text(f"{diag.title} ({diag.type})"),
                    role_style,
                )
            )
            story.append(Paragraph(_safe_para_text(diag.source_text), cite_style))

    doc.build(story)
    return buffer.getvalue()
