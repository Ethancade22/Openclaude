import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scraper import extract_content


def test_extract_content_removes_navigation() -> None:
    html = """
    <html>
      <head><title>Readable Page</title></head>
      <body>
        <nav>Home Pricing Login</nav>
        <article>
          <h1>Readable Page</h1>
          <p>This is the important paragraph.</p>
          <p>It should remain in the extracted content.</p>
        </article>
        <footer>Copyright</footer>
      </body>
    </html>
    """

    item = extract_content(html, url="https://example.com/readable")

    assert item["title"] == "Readable Page"
    assert "important paragraph" in item["content"]
    assert "Pricing" not in item["content"]
    assert item["sourceType"] == "web"
