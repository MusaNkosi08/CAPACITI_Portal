import { reactive } from 'vue';

// Module-level so every component shares one toast stack.
const state = reactive({ items: [] });
let seq = 0;

function push(type, text, timeout = 5000) {
  const id = ++seq;
  state.items.push({ id, type, text });
  if (timeout) setTimeout(() => dismiss(id), type === 'error' ? Math.max(timeout, 8000) : timeout);
  return id;
}

function dismiss(id) {
  const i = state.items.findIndex((x) => x.id === id);
  if (i !== -1) state.items.splice(i, 1);
}

export function useToast() {
  return {
    items: state.items,
    success: (text) => push('success', text),
    error: (text) => push('error', text),
    info: (text) => push('info', text),
    dismiss,
  };
}
