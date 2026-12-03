import { nextTick, onBeforeUnmount, watch } from 'vue';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keeps Tab focus inside containerRef while active() is true and restores
 * focus to the previously focused element afterwards.
 */
export function useFocusTrap(containerRef, active, { onEscape, initial } = {}) {
  let previous = null;

  function onKeydown(e) {
    if (!active()) return;
    if (e.key === 'Escape' && onEscape) {
      e.preventDefault();
      onEscape();
      return;
    }
    if (e.key !== 'Tab' || !containerRef.value) return;
    const nodes = [...containerRef.value.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
    if (!nodes.length) { e.preventDefault(); return; }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  watch(active, async (on) => {
    if (on) {
      previous = document.activeElement;
      document.addEventListener('keydown', onKeydown, true);
      await nextTick();
      const target = (initial && initial()) || (containerRef.value && containerRef.value.querySelector(FOCUSABLE)) || containerRef.value;
      if (target) target.focus();
    } else {
      document.removeEventListener('keydown', onKeydown, true);
      if (previous && previous.focus) previous.focus();
      previous = null;
    }
  }, { immediate: true });

  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown, true));
}
