# OpenClaude Reader Sensor

Chrome/Edge Manifest V3 extension for local reading metadata collection.

It sends only structured metadata to `http://localhost:3000/api/browser-events`:

- URL, title, domain
- enter/leave timestamps
- active tab time
- visible page time
- max scroll depth

It does not send article body text, DOM snapshots, cookies, or full browsing history.

## Install for development

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Load unpacked and select this `browser-extension` directory.
4. Keep OpenClaude Web API running on `http://localhost:3000`.

Use the popup to pause collection or flush queued events.
