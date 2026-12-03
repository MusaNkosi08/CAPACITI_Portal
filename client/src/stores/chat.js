import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { authHeaders } from '@/composables/session';

const KEY = 'capaciti.chat';
let seq = Date.now();

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    // A reply cut off by a reload keeps whatever had already arrived.
    return Array.isArray(saved)
      ? saved
        .map((m) => (m.status === 'streaming' && m.content ? { ...m, status: 'done' } : m))
        .filter((m) => m.status === 'done')
      : [];
  } catch {
    return [];
  }
}

/**
 * Chat history lives in this tab for the session (it survives a reload) and
 * is cleared on logout. The system prompt is on the server; we only send
 * user/assistant turns.
 */
export const useChatStore = defineStore('chat', () => {
  // { id, role: 'user'|'assistant', content, status: 'done'|'streaming'|'error', errorKey, mode: 'ai'|'offline' }
  const messages = ref(restore());
  const streaming = ref(false);
  let controller = null;

  watch(messages, (list) => {
    try { sessionStorage.setItem(KEY, JSON.stringify(list.slice(-40))); } catch { /* ignore */ }
  }, { deep: true });

  function history() {
    return messages.value
      .filter((m) => m.status === 'done' && m.content)
      .map((m) => ({ role: m.role, content: m.content }));
  }

  async function run(intent) {
    messages.value.push({ id: ++seq, role: 'assistant', content: '', status: 'streaming', errorKey: null, mode: null });
    const target = messages.value[messages.value.length - 1]; // reactive proxy
    streaming.value = true;
    controller = new AbortController();

    const fail = (key) => {
      target.status = 'error';
      target.errorKey = key;
    };

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ messages: history(), intent }),
        signal: controller.signal,
      });
      if (res.status === 429) { fail('chat.rateLimited'); return; }
      if (!res.ok || !res.body) { fail('chat.errorGeneric'); return; }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const event = (/^event: (.+)$/m.exec(block) || [])[1];
          const dataLine = (/^data: (.*)$/m.exec(block) || [])[1];
          let data = {};
          try { data = JSON.parse(dataLine || '{}'); } catch { data = {}; }
          if (event === 'meta') target.mode = data.mode;
          else if (event === 'delta') target.content += data.text || '';
          else if (event === 'error') { fail(data.error || 'chat.errorGeneric'); finished = true; }
          else if (event === 'done') finished = true;
        }
      }
      if (target.status === 'streaming') {
        if (target.content.trim()) target.status = 'done';
        else fail('chat.errorGeneric');
      }
    } catch (e) {
      if (e.name !== 'AbortError') fail('chat.errorGeneric');
      else if (target.status === 'streaming') target.status = target.content ? 'done' : 'error';
    } finally {
      streaming.value = false;
      controller = null;
    }
  }

  /** intent: optional topic from a suggestion chip (stages, scorecard, portfolio, interview, tech). */
  async function send(text, intent) {
    const content = text.trim();
    if (!content || streaming.value) return;
    messages.value.push({ id: ++seq, role: 'user', content, status: 'done', errorKey: null, mode: null });
    await run(intent);
  }

  /** Drop the failed assistant reply and ask again. */
  async function retry() {
    if (streaming.value) return;
    const last = messages.value[messages.value.length - 1];
    if (last && last.role === 'assistant' && last.status === 'error') messages.value.pop();
    await run();
  }

  function stop() {
    if (controller) controller.abort();
  }

  function clear() {
    if (controller) controller.abort();
    messages.value = [];
    streaming.value = false;
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  }

  return { messages, streaming, send, retry, stop, clear };
});
