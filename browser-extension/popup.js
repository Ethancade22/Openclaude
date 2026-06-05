const statusEl = document.getElementById('status');
const toggleEl = document.getElementById('toggle');
const flushEl = document.getElementById('flush');

let paused = false;

async function refresh() {
  const state = await chrome.runtime.sendMessage({ type: 'openclaude-status' });
  paused = Boolean(state.paused);
  statusEl.textContent = `${paused ? '已暂停' : '正在本地记录'} · 队列 ${state.queue.length} 条`;
  toggleEl.textContent = paused ? '恢复记录' : '暂停记录';
}

toggleEl.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'openclaude-toggle-paused', paused: !paused });
  await refresh();
});

flushEl.addEventListener('click', async () => {
  const result = await chrome.runtime.sendMessage({ type: 'openclaude-flush-now' });
  statusEl.textContent = result.ok ? `已同步 ${result.sent} 条` : `同步失败，保留 ${result.queued} 条`;
  setTimeout(refresh, 900);
});

refresh();
