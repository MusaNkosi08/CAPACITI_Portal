/**
 * CAPACITI Placement Assistant. The system prompt and the provider key live
 * on the server only. With an AI provider configured, replies come from the
 * model; without one (or if it fails), the offline coach answers instead.
 */
const ai = require('./ai');
const coach = require('./coach');

const SYSTEM_PROMPT =
  'You are the CAPACITI Placement Assistant. You help candidates understand their placement journey and prepare for it. ' +
  'You can: explain each stage (Enrolled, In Training, Work Ready, Placed, Completed), explain what scorecards measure, ' +
  'suggest what to upload to their portfolio, give CV advice, answer technical skills questions relevant to their stream ' +
  '(Web Development, Software Engineering, IT Support, Data Analytics, Cloud Computing), and help them prepare for interviews. ' +
  'You cannot access personal data, cannot change statuses, cannot make placement decisions, and cannot give legal or HR advice. ' +
  'If asked something outside this scope, politely redirect. Keep answers concise and encouraging. ' +
  'Format with short paragraphs, **bold** for key terms and "- " bullet lists. Do not use tables or headings.';

const MAX_TURNS = 20;
const MAX_CHARS = 4000;

/** Keep only well-formed user/assistant turns, trimmed to sane sizes. */
function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
    .filter((m) => m.content.trim().length > 0)
    .slice(-MAX_TURNS);
}

function systemFor({ stream, language }) {
  return (
    SYSTEM_PROMPT +
    (stream ? ` The candidate's stream is ${stream}.` : '') +
    ` Reply in ${ai.languageName(language)} unless the candidate writes in another language.`
  );
}

/**
 * Answer the conversation. Calls send(event, data) with:
 *   meta  { mode: 'ai' | 'offline', reason? }
 *   delta { text }
 * Resolves when the reply is complete. Never throws for provider problems:
 * it falls back to the offline coach instead.
 */
async function reply({ messages, stream, language, signal, send, intent }) {
  const question = messages[messages.length - 1].content;

  if (ai.isConfigured()) {
    let sentAny = false;
    try {
      send('meta', { mode: 'ai' });
      await ai.streamChat({
        system: systemFor({ stream, language }),
        messages,
        signal,
        onDelta: (text) => {
          sentAny = true;
          send('delta', { text });
        },
      });
      if (sentAny) return;
    } catch (e) {
      if (signal && signal.aborted) return;
      console.error('[chat] AI provider failed, using offline coach:', e.message);
      if (sentAny) {
        send('delta', { text: '\n\n' });
        send('meta', { mode: 'offline', reason: 'interrupted' });
        return;
      }
    }
    send('meta', { mode: 'offline', reason: 'providerError' });
  } else {
    send('meta', { mode: 'offline', reason: 'notConfigured' });
  }

  for (const part of coach.chunks(coach.answer(question, stream, intent))) {
    if (signal && signal.aborted) return;
    send('delta', { text: part });
    await new Promise((r) => setTimeout(r, 12));
  }
}

module.exports = { SYSTEM_PROMPT, sanitizeMessages, reply };
