const HEARTBEAT_MS = 15000;
const ACTIVE_WINDOW_MS = 30000;

const visitId = crypto.randomUUID();
const enteredAt = new Date().toISOString();
let activeTimeMs = 0;
let visibleTimeMs = 0;
let maxScrollDepth = 0;
let lastTick = Date.now();
let lastActivity = Date.now();
let sentLeave = false;

function tick() {
  const now = Date.now();
  const delta = now - lastTick;
  lastTick = now;

  if (document.visibilityState === 'visible') {
    visibleTimeMs += delta;
    if (document.hasFocus() && now - lastActivity <= ACTIVE_WINDOW_MS) {
      activeTimeMs += delta;
    }
  }
  maxScrollDepth = Math.max(maxScrollDepth, getScrollDepth());
}

function markActivity() {
  lastActivity = Date.now();
  tick();
}

function getScrollDepth() {
  const doc = document.documentElement;
  const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
  return Math.max(0, Math.min(1, window.scrollY / scrollable));
}

function buildEvent(eventType) {
  tick();
  return {
    id: `${visitId}:${eventType}:${Date.now()}`,
    visitId,
    eventType,
    url: location.href,
    title: document.title,
    domain: location.hostname,
    enteredAt,
    leftAt: eventType === 'leave' ? new Date().toISOString() : undefined,
    activeTimeMs,
    visibleTimeMs,
    maxScrollDepth,
    source: 'browser_extension',
    createdAt: new Date().toISOString()
  };
}

function sendEvent(eventType) {
  if (eventType === 'leave' && sentLeave) return;
  if (eventType === 'leave') sentLeave = true;
  chrome.runtime.sendMessage({ type: 'openclaude-reading-event', event: buildEvent(eventType) });
}

['scroll', 'pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach((name) => {
  window.addEventListener(name, markActivity, { passive: true });
});

document.addEventListener('visibilitychange', () => {
  sendEvent(document.visibilityState === 'hidden' ? 'heartbeat' : 'heartbeat');
});
window.addEventListener('pagehide', () => sendEvent('leave'));
window.addEventListener('beforeunload', () => sendEvent('leave'));

sendEvent('enter');
setInterval(() => sendEvent('heartbeat'), HEARTBEAT_MS);
