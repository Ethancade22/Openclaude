const API_URL = 'http://localhost:3000/api/browser-events';
const STORAGE_KEYS = {
  paused: 'openclaude.paused',
  queue: 'openclaude.eventQueue'
};
const FLUSH_DELAY_MS = 5000;
const MAX_QUEUE = 200;

let flushTimer;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ [STORAGE_KEYS.paused]: false, [STORAGE_KEYS.queue]: [] });
  chrome.alarms.create('openclaude-flush', { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'openclaude-flush') flushQueue();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'openclaude-reading-event') {
    enqueue(message.event);
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === 'openclaude-status') {
    getState().then(sendResponse);
    return true;
  }

  if (message?.type === 'openclaude-toggle-paused') {
    setPaused(Boolean(message.paused)).then(sendResponse);
    return true;
  }

  if (message?.type === 'openclaude-flush-now') {
    flushQueue().then(sendResponse);
    return true;
  }

  return false;
});

async function enqueue(event) {
  const state = await getState();
  if (state.paused || !isValidEvent(event)) return;
  const queue = [...state.queue, event].slice(-MAX_QUEUE);
  await chrome.storage.local.set({ [STORAGE_KEYS.queue]: queue });
  scheduleFlush();
}

function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => flushQueue(), FLUSH_DELAY_MS);
}

async function flushQueue() {
  const state = await getState();
  if (state.paused || state.queue.length === 0) return { ok: true, sent: 0, queued: state.queue.length };

  const batch = state.queue.slice(0, 50);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client: { extensionVersion: chrome.runtime.getManifest().version, browser: 'chrome_mv3' },
        events: batch
      })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const remaining = state.queue.slice(batch.length);
    await chrome.storage.local.set({ [STORAGE_KEYS.queue]: remaining });
    return { ok: true, sent: batch.length, queued: remaining.length };
  } catch (error) {
    return { ok: false, error: String(error), queued: state.queue.length };
  }
}

async function getState() {
  const data = await chrome.storage.local.get([STORAGE_KEYS.paused, STORAGE_KEYS.queue]);
  return {
    paused: Boolean(data[STORAGE_KEYS.paused]),
    queue: Array.isArray(data[STORAGE_KEYS.queue]) ? data[STORAGE_KEYS.queue] : []
  };
}

async function setPaused(paused) {
  await chrome.storage.local.set({ [STORAGE_KEYS.paused]: paused });
  return getState();
}

function isValidEvent(event) {
  return Boolean(
    event &&
    typeof event.visitId === 'string' &&
    typeof event.url === 'string' &&
    /^https?:\/\//.test(event.url) &&
    ['enter', 'heartbeat', 'leave'].includes(event.eventType)
  );
}
