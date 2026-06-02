from __future__ import annotations

import re


def summarize(content: str, max_length: int = 200) -> str:
    normalized = " ".join(content.split())
    if len(normalized) <= max_length:
        return normalized

    sentences = split_sentences(normalized)
    output = ""
    for sentence in sentences:
        candidate = f"{output} {sentence}".strip()
        if len(candidate) > max_length:
            break
        output = candidate

    if output:
        return output
    return normalized[: max(0, max_length - 3)].rstrip() + "..."


def summarize_batch(items: list[str], max_length: int = 200) -> list[str]:
    return [summarize(item, max_length=max_length) for item in items]


def split_sentences(content: str) -> list[str]:
    sentences = re.split(r"(?<=[.!?。！？])\s+", content)
    return [sentence.strip() for sentence in sentences if sentence.strip()]
