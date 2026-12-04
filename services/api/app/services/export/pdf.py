import html
import io
import re
from datetime import UTC, datetime

from google.genai import types
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, StyleSheet1, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Flowable, Paragraph, Preformatted, SimpleDocTemplate, Spacer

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


def _clean_latex_math(text: str) -> str:
    """Strip $...$ / $$...$$ LaTeX delimiters and convert common commands to Unicode."""
    replacements = {
        r"\ge": "≥",
        r"\geq": "≥",
        r"\le": "≤",
        r"\leq": "≤",
        r"\ne": "≠",
        r"\neq": "≠",
        r"\approx": "≈",
        r"\times": "×",
        r"\cdot": "·",
        r"\rightarrow": "→",
        r"\to": "→",
        r"\leftarrow": "←",
        r"\infty": "∞",
        r"\sum": "∑",
        r"\prod": "∏",
        r"\sqrt": "√",
        r"\in": "∈",
        r"\notin": "∉",
        r"\subset": "⊂",
        r"\subseteq": "⊆",
        r"\cup": "∪",
        r"\cap": "∩",
        r"\forall": "∀",
        r"\exists": "∃",
        r"\pm": "±",
        r"\alpha": "α",
        r"\beta": "β",
        r"\gamma": "γ",
        r"\theta": "θ",
        r"\lambda": "λ",
        r"\pi": "π",
        r"\sigma": "σ",
        r"\omega": "ω",
        r"\Omega": "Ω",
        r"\Theta": "Θ",
    }

    def _convert_expr(expr: str) -> str:
        out = expr
        for cmd, sym in replacements.items():
            out = re.sub(re.escape(cmd) + r"(?![a-zA-Z])", sym, out)
        out = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", out)
        out = re.sub(r"\\text\{([^{}]+)\}", r"\1", out)
        out = re.sub(r"_\{([^{}]+)\}", r"\1", out)
        out = re.sub(r"\^\{([^{}]+)\}", r"^\1", out)
        out = re.sub(r"_([A-Za-z0-9])", r"\1", out)
        return out.strip()

    cleaned = re.sub(r"\$\$(.+?)\$\$", lambda m: _convert_expr(m.group(1)), text, flags=re.S)
    cleaned = re.sub(r"(?<!\$)\$([^$\n]+?)\$(?!\$)", lambda m: _convert_expr(m.group(1)), cleaned)
    return cleaned


def _inline_md_to_rml(text: str) -> str:
    """Convert inline Markdown (**bold**, *italic*, `code`) into ReportLab markup."""
    escaped = html.escape(_clean_latex_math(text))
    # Inline code first so asterisks inside code aren't treated as bold/italic
    escaped = re.sub(
        r"`([^`]+)`",
        r'<font face="Courier" size="9">\1</font>',
        escaped,
    )
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escaped)
    escaped = re.sub(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)", r"<i>\1</i>", escaped)
    return escaped


def _markdown_to_flowables(text: str, styles: StyleSheet1) -> list[Flowable]:
    """Convert Markdown text into formatted ReportLab flowables."""
    bullet_style = ParagraphStyle(
        "BulletItem",
        parent=styles["Normal"],
        leftIndent=16,
        firstLineIndent=-10,
        spaceAfter=4,
    )
    code_style = ParagraphStyle(
        "CodeBlock",
        parent=styles["Code"] if "Code" in styles else styles["Normal"],
        fontName="Courier",
        fontSize=8.5,
        leftIndent=12,
        backColor="#f1f5f9",
        spaceBefore=4,
        spaceAfter=6,
    )

    flowables: list[Flowable] = []
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Fenced code block
        if stripped.startswith("```"):
            code_lines: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            flowables.append(Preformatted("\n".join(code_lines), code_style))
            continue

        # Headings
        heading_match = re.match(r"^(#{1,3})\s+(.+)$", stripped)
        if heading_match:
            level = len(heading_match.group(1))
            style_name = {1: "Heading2", 2: "Heading3", 3: "Heading4"}[level]
            flowables.append(
                Paragraph(_inline_md_to_rml(heading_match.group(2)), styles[style_name])
            )
            i += 1
            continue

        # Bullet list items (* or -)
        bullet_match = re.match(r"^[-*]\s+(.+)$", stripped)
        if bullet_match:
            flowables.append(
                Paragraph(f"&bull; {_inline_md_to_rml(bullet_match.group(1))}", bullet_style)
            )
            i += 1
            continue

        # Numbered list items
        num_match = re.match(r"^(\d+\.)\s+(.+)$", stripped)
        if num_match:
            flowables.append(
                Paragraph(
                    f"<b>{html.escape(num_match.group(1))}</b> "
                    f"{_inline_md_to_rml(num_match.group(2))}",
                    bullet_style,
                )
            )
            i += 1
            continue

        # Regular paragraph (collect consecutive non-special lines)
        para_lines = [stripped]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if (
                not nxt
                or nxt.startswith(("```", "#", "- ", "* "))
                or re.match(r"^\d+\.\s+", nxt)
            ):
                break
            para_lines.append(nxt)
            i += 1
        flowables.append(Paragraph(_inline_md_to_rml(" ".join(para_lines)), styles["Normal"]))
        flowables.append(Spacer(1, 0.05 * inch))

    return flowables


def render_conversation_pdf(
    title: str,
    messages: list[Message],
    *,
    summary_text: str | None = None,
    diagrams: list[Diagram] | None = None,
) -> bytes:
    """Render a conversation or study-notes summary into a formatted PDF byte buffer."""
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
        spaceAfter=4,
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

    story: list[Flowable] = [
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
        story.extend(_markdown_to_flowables(summary_text, styles))
    else:
        for msg in messages:
            role_label = "Student" if msg.role == "user" else "Pathwise Tutor"
            ts = msg.created_at.strftime("%Y-%m-%d %H:%M") if msg.created_at else ""
            story.append(Paragraph(_safe_para_text(f"{role_label} ({ts})"), role_style))
            story.extend(_markdown_to_flowables(msg.content, styles))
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
