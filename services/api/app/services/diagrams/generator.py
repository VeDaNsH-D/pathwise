import json
import re

from google.genai import types
from pydantic import BaseModel

from app.core.config import get_settings
from app.services.rag.gemini import _get_client, _safety_settings


class _DiagramPayload(BaseModel):
    title: str
    source_text: str


def validate_mermaid(code: str) -> bool:
    """Lightweight server-side syntax check for Mermaid flowcharts."""
    stripped = code.strip()
    if not re.match(r"^(flowchart|graph)\s+(TD|TB|BT|RL|LR)\b", stripped):
        return False
    if "-->" not in stripped and "---" not in stripped:
        return False
    for open_ch, close_ch in (("[", "]"), ("(", ")"), ("{", "}")):
        if stripped.count(open_ch) != stripped.count(close_ch):
            return False
    return True


def validate_markmap(markdown_text: str) -> bool:
    """Lightweight server-side syntax check for Markmap-compatible Markdown."""
    lines = [line.strip() for line in markdown_text.splitlines() if line.strip()]
    has_h1 = any(line.startswith("# ") for line in lines)
    has_h2 = any(line.startswith("## ") for line in lines)
    return has_h1 and has_h2


def _strip_code_fences(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^```[a-zA-Z]*\n?", "", cleaned)
    cleaned = re.sub(r"\n?```$", "", cleaned)
    return cleaned.strip()


async def generate_diagram_source(
    kind: str,
    context_text: str,
) -> tuple[str, str]:
    """Generate and validate Mermaid flowchart or Markmap Markdown, retrying once on failure."""
    settings = get_settings()
    client = _get_client()

    if kind == "flowchart":
        format_instructions = (
            "Generate a clear Mermaid flowchart starting with `flowchart TD`. "
            "Use simple node IDs (A, B, C...) and quoted labels like "
            '`A["Step 1"] --> B["Step 2"]`. '
            "Do NOT include markdown code fences."
        )
        validator = validate_mermaid
    else:
        format_instructions = (
            "Generate a Markmap-compatible Markdown mind map with one `# Main Topic` root heading, "
            "at least 3 `## Subtopic` branches, and `- detail` bullets under branches. "
            "Do NOT include markdown code fences."
        )
        validator = validate_markmap

    last_error = ""
    for attempt in range(2):
        retry_note = (
            f"\nPrevious attempt failed validation ({last_error}). Fix the syntax strictly."
            if attempt > 0
            else ""
        )
        prompt = (
            f"{format_instructions}{retry_note}\n\n"
            f"Source material / topic:\n{context_text[:3500]}"
        )
        response = await client.aio.models.generate_content(
            model=settings.GEMINI_CHAT_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                safety_settings=_safety_settings(),
                response_mime_type="application/json",
                response_schema=_DiagramPayload,
                temperature=0.3,
            ),
        )
        raw = response.text or "{}"
        data = json.loads(raw)
        title = str(data.get("title") or "Study Diagram")[:255]
        source_text = _strip_code_fences(str(data.get("source_text") or ""))

        if validator(source_text):
            return title, source_text
        last_error = f"invalid {kind} syntax"

    raise ValueError(f"Failed to generate valid {kind} diagram after retry")
