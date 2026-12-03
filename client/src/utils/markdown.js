/**
 * Tiny, safe markdown for assistant replies: paragraphs, **bold**, *italic*,
 * `code`, "- " bullet lists and "1. " numbered lists. Everything is
 * HTML-escaped first, so model output can never inject markup or scripts.
 * Links are not turned into anchors on purpose.
 */
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(s) {
  return s
    .replace(/`([^`]+)`/g, '<code class="rounded bg-surface px-1 py-0.5 text-[0.92em]">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
}

export function renderMarkdown(text) {
  const lines = escape(String(text || '')).split('\n');
  const out = [];
  let list = null; // 'ul' | 'ol'
  let para = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const closeList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flushPara();
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) {
        closeList();
        out.push(kind === 'ul' ? '<ul class="my-1.5 list-disc space-y-1 pl-5">' : '<ol class="my-1.5 list-decimal space-y-1 pl-5">');
        list = kind;
      }
      out.push(`<li>${inline((bullet || numbered)[1])}</li>`);
    } else if (!line.trim()) {
      flushPara();
      closeList();
    } else {
      closeList();
      para.push(line.replace(/^#{1,6}\s+/, ''));
    }
  }
  flushPara();
  closeList();
  return out.join('');
}
