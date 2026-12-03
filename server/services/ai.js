/**
 * One client for any OpenAI-compatible Chat Completions API. Keys never leave
 * the server. Works with, for example:
 *   OpenAI      AI_BASE_URL=https://api.openai.com/v1                              (key required)
 *   Groq        AI_BASE_URL=https://api.groq.com/openai/v1                         (free key)
 *   Gemini      AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai (free key)
 *   OpenRouter  AI_BASE_URL=https://openrouter.ai/api/v1                           (free models)
 *   Ollama      AI_BASE_URL=http://localhost:11434/v1                              (local, no key)
 * The older OPENAI_* variable names still work.
 */
const env = (a, b, fallback = '') => process.env[a] || process.env[b] || fallback;

const settings = () => ({
  baseUrl: env('AI_BASE_URL', 'OPENAI_BASE_URL', 'https://api.openai.com/v1').replace(/\/$/, ''),
  apiKey: env('AI_API_KEY', 'OPENAI_API_KEY'),
  model: env('AI_MODEL', 'OPENAI_MODEL', 'gpt-4o-mini'),
  explicitBase: Boolean(process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL),
});

/** Configured when there is a key, or a custom endpoint such as a local Ollama. */
function isConfigured() {
  const s = settings();
  return Boolean(s.apiKey) || (s.explicitBase && !s.baseUrl.includes('api.openai.com'));
}

function describe() {
  const s = settings();
  let host = s.baseUrl;
  try { host = new URL(s.baseUrl).host; } catch { /* keep raw */ }
  return { configured: isConfigured(), host, model: s.model };
}

class AIError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const TIMEOUT_MS = 45000;

function withTimeout(signal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function post(body, signal) {
  const s = settings();
  const headers = { 'Content-Type': 'application/json' };
  if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`;
  const res = await fetch(`${s.baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    signal: withTimeout(signal),
    body: JSON.stringify({ model: s.model, ...body }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AIError(`AI provider returned ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
  return res;
}

/**
 * Stream a reply. Calls onDelta(text) for each chunk; resolves with the full text.
 */
async function streamChat({ system, messages, onDelta, signal, temperature = 0.5, maxTokens = 700 }) {
  const res = await post(
    { stream: true, temperature, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] },
    signal
  );
  if (!res.body) throw new AIError('AI provider sent no body', 502);
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return full;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices && json.choices[0] && json.choices[0].delta && json.choices[0].delta.content;
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        /* keep-alive or partial line */
      }
    }
  }
  return full;
}

/** Pull the first JSON object out of a reply (models sometimes wrap it in prose or fences). */
function parseJSON(text) {
  const cleaned = String(text || '').replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new AIError('AI reply was not JSON', 502);
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * Ask for a JSON object. Tries JSON mode first and retries without it for
 * providers that don't support response_format.
 */
async function completeJSON({ system, prompt, signal, temperature = 0.4, maxTokens = 1200 }) {
  const messages = [
    { role: 'system', content: `${system}\nReply with one JSON object only. No markdown, no commentary.` },
    { role: 'user', content: prompt },
  ];
  let res;
  try {
    res = await post({ temperature, max_tokens: maxTokens, messages, response_format: { type: 'json_object' } }, signal);
  } catch (e) {
    if (e.status !== 400 && e.status !== 422) throw e;
    res = await post({ temperature, max_tokens: maxTokens, messages }, signal);
  }
  const json = await res.json();
  const content = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
  return parseJSON(content);
}

const LANGUAGE_NAMES = { en: 'English', zu: 'isiZulu', xh: 'isiXhosa', af: 'Afrikaans', nso: 'Sepedi' };
const languageName = (code) => LANGUAGE_NAMES[code] || 'English';

module.exports = { isConfigured, describe, streamChat, completeJSON, parseJSON, languageName, AIError };
