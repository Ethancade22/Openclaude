import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from parser import parse_feed


def test_parse_rss_feed() -> None:
    xml = """<?xml version="1.0"?>
    <rss version="2.0">
      <channel>
        <title>Test Feed</title>
        <item>
          <title>Article One</title>
          <link>https://example.com/one</link>
          <description><![CDATA[<p>Hello <b>world</b></p>]]></description>
          <author>Ada</author>
          <pubDate>Fri, 15 May 2026 01:00:00 GMT</pubDate>
        </item>
      </channel>
    </rss>
    """

    result = parse_feed(xml, source_id="test-feed")

    assert result["success"] is True
    assert result["meta"]["newCount"] == 1
    item = result["items"][0]
    assert item["title"] == "Article One"
    assert item["content"] == "Hello world"
    assert item["sourceType"] == "rss"
    assert item["isRead"] is False
