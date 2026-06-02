from __future__ import annotations

import html
import re
import urllib.request
import uuid
from datetime import datetime, timezone
from html.parser import HTMLParser
from typing import Any


class ReadabilityParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.title_parts: list[str] = []
        self.body_parts: list[str] = []
        self.current_tag = ""
        self.skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.current_tag = tag
        if tag in {"script", "style", "nav", "header", "footer", "aside"}:
            self.skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style", "nav", "header", "footer", "aside"} and self.skip_depth > 0:
            self.skip_depth -= 1
        self.current_tag = ""

    def handle_data(self, data: str) -> None:
        text = " ".join(html.unescape(data).split())
        if not text:
            return
        if self.current_tag == "title":
            self.title_parts.append(text)
            return
        if self.skip_depth == 0:
            self.body_parts.append(text)


def scrape_url(url: str) -> dict[str, Any]:
    request = urllib.request.Request(url, headers={"User-Agent": "OpenClaude/0.1"})
    with urllib.request.urlopen(request, timeout=20) as response:
        html_text = response.read().decode("utf-8", errors="replace")
    return extract_content(html_text, url=url)


def extract_content(html_text: str, url: str) -> dict[str, Any]:
    parser = ReadabilityParser()
    parser.feed(html_text)
    title = parser.title_parts[0] if parser.title_parts else title_from_heading(html_text)
    content = "\n\n".join(chunk for chunk in parser.body_parts if len(chunk) > 1)
    fetched_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    return {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, url)),
        "title": title or url,
        "content": content,
        "summary": "",
        "url": url,
        "sourceId": "web-scraper",
        "sourceType": "web",
        "contentType": "article",
        "meta": {"publishedAt": "", "language": ""},
        "fetchedAt": fetched_at,
        "isRead": False,
        "entities": [],
    }


def title_from_heading(html_text: str) -> str:
    match = re.search(r"<h1[^>]*>(.*?)</h1>", html_text, re.IGNORECASE | re.DOTALL)
    if not match:
        return ""
    return re.sub(r"<[^>]+>", "", html.unescape(match.group(1))).strip()
