import io
import re
from dataclasses import dataclass

import fitz
from docx import Document as DocxDocument
from pptx import Presentation

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md"}
MAX_FILE_BYTES = 15 * 1024 * 1024  # 15 MB

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?system\s+prompt", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(in\s+)?developer\s+mode", re.IGNORECASE),
]


@dataclass(frozen=True)
class TextChunk:
    page_no: int
    content: str


def sanitize_text(text: str) -> str:
    """Remove null bytes/control characters and neutralize obvious prompt-injection strings."""
    cleaned = text.replace("\x00", "")
    cleaned = re.sub(r"[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", cleaned)
    for pattern in _INJECTION_PATTERNS:
        cleaned = pattern.sub("[filtered]", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def extract_pages(filename: str, data: bytes) -> list[tuple[int, str]]:
    """Extract (page_no, text) pairs from PDF, DOCX, PPTX, or plain text bytes."""
    lower = filename.lower()
    pages: list[tuple[int, str]] = []

    if lower.endswith(".pdf"):
        with fitz.open(stream=data, filetype="pdf") as pdf:
            for idx, page in enumerate(pdf, start=1):
                text = sanitize_text(page.get_text("text"))
                if text:
                    pages.append((idx, text))
    elif lower.endswith(".docx"):
        doc = DocxDocument(io.BytesIO(data))
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        text = sanitize_text("\n\n".join(paragraphs))
        if text:
            pages.append((1, text))
    elif lower.endswith(".pptx"):
        prs = Presentation(io.BytesIO(data))
        for idx, slide in enumerate(prs.slides, start=1):
            parts: list[str] = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    parts.append(shape.text_frame.text)
            text = sanitize_text("\n".join(parts))
            if text:
                pages.append((idx, text))
    elif lower.endswith((".txt", ".md")):
        text = sanitize_text(data.decode("utf-8", errors="replace"))
        if text:
            pages.append((1, text))
    else:
        raise ValueError(f"Unsupported file format for '{filename}'")

    return pages


def chunk_pages(
    pages: list[tuple[int, str]],
    target_words: int = 450,
    overlap_words: int = 75,
) -> list[TextChunk]:
    """Split extracted pages into ~500-800 token chunks with ~100 token overlap."""
    chunks: list[TextChunk] = []
    step = max(target_words - overlap_words, 50)

    for page_no, text in pages:
        words = text.split()
        if not words:
            continue
        if len(words) <= target_words:
            chunks.append(TextChunk(page_no=page_no, content=" ".join(words)))
            continue

        start = 0
        while start < len(words):
            end = min(start + target_words, len(words))
            chunks.append(TextChunk(page_no=page_no, content=" ".join(words[start:end])))
            if end == len(words):
                break
            start += step

    return chunks
