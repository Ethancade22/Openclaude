from __future__ import annotations

import html
import uuid
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any


def fetch_feed(source_id: str, feed_url: str) -> dict[str, Any]:
    with urllib.request.urlopen(feed_url, timeout=15) as response:
        payload = response.read()
    return parse_feed(payload, source_id=source_id, feed_url=feed_url)


def parse_feed(payload: bytes | str, source_id: str, feed_url: str = "") -> dict[str, Any]:
    text = payload.decode("utf-8", errors="replace") if isinstance(payload, bytes) else payload
    fetched_at = utc_now()
    entries = parse_entries(text)
    items = [entry_to_content_item(entry, source_id, fetched_at) for entry in entries]
    return {
        "success": True,
        "items": items,
        "meta": {
            "sourceId": source_id,
            "fetchedAt": fetched_at,
            "newCount": len(items),
            "dedupedCount": len(items),
            "hasMore": False,
            "feedUrl": feed_url,
        },
    }


def parse_entries(feed_xml: str) -> list[dict[str, str]]:
    root = ET.fromstring(feed_xml)
    if strip_namespace(root.tag) == "rss" or root.find("channel") is not None:
        channel = root.find("channel")
        if channel is None:
            return []
        return [parse_rss_item(item) for item in channel.findall("item")]
    return [parse_atom_entry(entry) for entry in root.findall("{*}entry")]


def parse_rss_item(item: ET.Element) -> dict[str, str]:
    return {
        "title": text_of(item, "title"),
        "url": text_of(item, "link"),
        "content": text_of(item, "description"),
        "author": text_of(item, "author") or text_of(item, "{*}creator"),
        "published_at": normalize_date(text_of(item, "pubDate")),
    }


def parse_atom_entry(entry: ET.Element) -> dict[str, str]:
    link = ""
    for link_node in entry.findall("{*}link"):
        if link_node.attrib.get("rel", "alternate") == "alternate":
            link = link_node.attrib.get("href", "")
            break
    return {
        "title": text_of(entry, "{*}title"),
        "url": link,
        "content": text_of(entry, "{*}summary") or text_of(entry, "{*}content"),
        "author": text_of(entry, "{*}author/{*}name"),
        "published_at": normalize_date(text_of(entry, "{*}published") or text_of(entry, "{*}updated")),
    }


def entry_to_content_item(entry: dict[str, str], source_id: str, fetched_at: str) -> dict[str, Any]:
    url = entry["url"] or f"urn:openclaude:rss:{entry['title']}"
    content = clean_html(entry["content"])
    return {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, url)),
        "title": entry["title"] or "Untitled",
        "content": content,
        "summary": "",
        "url": url,
        "sourceId": source_id,
        "sourceType": "rss",
        "contentType": "article",
        "meta": {
            "author": entry["author"],
            "publishedAt": entry["published_at"],
        },
        "fetchedAt": fetched_at,
        "isRead": False,
        "entities": [],
    }


def text_of(node: ET.Element, path: str) -> str:
    child = node.find(path)
    if child is None or child.text is None:
        return ""
    return child.text.strip()


def strip_namespace(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def clean_html(value: str) -> str:
    text = value.replace("<![CDATA[", "").replace("]]>", "")
    output: list[str] = []
    in_tag = False
    for char in text:
        if char == "<":
            in_tag = True
            continue
        if char == ">":
            in_tag = False
            output.append(" ")
            continue
        if not in_tag:
            output.append(char)
    return " ".join(html.unescape("".join(output)).split())


def normalize_date(value: str) -> str:
    if not value:
        return ""
    try:
        parsed = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return value
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
