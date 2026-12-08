import type { Complexity, Conversation, Message } from '../types';
import { authClient } from './auth';

// Reads Supabase client config from env (injected at build time)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Supabase publishable keys are designed to be public in browser apps.
const SUPABASE_ANON_KEY = 'sb_publishable_RbScKTvgbIN0mc_5kPTXgA_CcAchinM';

export class ApiError extends Error {
  code: string;
  constructor(message: string, code = 'ERROR') {
    super(message);
    this.code = code;
  }
}

export function isConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

const TEXTUAL = new Set(['pdf', 'text', 'csv', 'docx']);

function toContents(
  messages: Message[],
): { role: 'user' | 'model'; parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] }[] {
  return messages
    .filter((m) => !m.error)
    .map((m) => {
      const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [];
      let text = typeof m.content === 'string' && m.content.trim() ? m.content : '(see attachments)';
      if (m.attachments?.length) {
        const textParts: string[] = [];
        const inline: { mimeType: string; data: string }[] = [];
        for (const a of m.attachments) {
          if (!a || typeof a.data !== 'string') continue;
          if (TEXTUAL.has(a.kind)) {
            textParts.push(`--- Attached file: ${a.name} ---\n${a.data}\n--- End of ${a.name} ---`);
          } else if (a.kind === 'image' || a.kind === 'video') {
            const mime = a.type || (a.kind === 'image' ? 'image/png' : 'video/mp4');
            inline.push({ mimeType: mime, data: a.data });
          }
        }
        text = [text, ...textParts].filter(Boolean).join('\n\n');
        parts.push({ text });
        for (const i of inline.slice(0, 7)) parts.push({ inlineData: i });
      } else {
        parts.push({ text });
      }
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
}

function boundedContents(history: Message[]) {
  const all=toContents(history.filter(m=>!m.error).slice(-40));
  const chosen: typeof all=[];
  let budget=9_500_000;
  const encoder=new TextEncoder();
  for(let i=all.length-1;i>=0;i--){
    const item=all[i];
    const parts=item.parts.map(p=>'text' in p?{text:p.text.slice(0,95000)}:p);
    const next={...item,parts};
    const length=encoder.encode(JSON.stringify(next)).length;
    if(length>budget){if(i===all.length-1)throw new ApiError('Attachments are too large. Remove an attachment and try again.','TOO_LARGE');break;}
    chosen.unshift(next);budget-=length;
  }
  return chosen;
}

export async function buildMemorySummary(
  allConversations: Conversation[],
  currentConvId: string,
): Promise<string> {
  // Take the other conversations, newest first, most recent text per chat
  const others = allConversations
    .filter((c) => c.id !== currentConvId && c.messages.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  const lines: string[] = [];
  for (const conv of others) {
    const texts = conv.messages
      .filter((m) => !m.error && typeof m.content === 'string' && m.content.trim())
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'User' : 'Nexus'}: ${m.content.slice(0, 300)}`);
    if (texts.length) lines.push(`[${conv.title}]\n${texts.join('\n')}`);
  }
  return lines.join('\n\n').slice(0,5000);
}

export async function streamChat(
  history: Message[],
  complexity: Complexity,
  onDelta: (text: string) => void,
  signal?: AbortSignal,
  memory?: string,
  onStatus?: (status: "thinking" | "searching") => void,
): Promise<void> {
  if (!isConfigured()) {
    throw new ApiError(
      'AI chat is not connected yet. The Gemini backend function needs to be configured with an API key.',
      'NO_CONFIG',
    );
  }

  const url = `${SUPABASE_URL}/functions/v1/gemini-chat`;
  const { data: sessionData } = authClient
    ? await authClient.auth.getSession()
    : { data: { session: null } };
  const accessToken = sessionData.session?.access_token ?? SUPABASE_ANON_KEY;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    Apikey: SUPABASE_ANON_KEY ?? '',
  };
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ contents: boundedContents(history), complexity: ['simple', 'normal', 'detailed'].includes(complexity) ? complexity : 'normal', memory: memory?.slice(0,6000), ...(sessionData.session ? { sessionToken: accessToken } : {}) }),
    signal,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status}).`;
    let code = 'ERROR';
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
      if (body?.code) code = body.code;
    } catch {
      // non-JSON error body
    }
    // Preserve the backend's specific 429 message: it distinguishes Nexus
    // request limits from Google's separate Gemini project quota.
    throw new ApiError(msg, code);
  }

  if (!res.body) throw new ApiError('Empty response from AI service.', 'EMPTY');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        if(typeof json?.error==='string')throw new ApiError(json.error,typeof json.code==='string'?json.code:'UPSTREAM_ERROR');
        if (json?.status === "thinking" || json?.status === "searching") onStatus?.(json.status);
        const parts = json?.candidates?.[0]?.content?.parts;
        if (Array.isArray(parts)) {
          for (const p of parts) {
            if (typeof p?.text === 'string' && p.text) onDelta(p.text);
          }
        }
        const finish = json?.candidates?.[0]?.finishReason;
        if (finish && finish !== 'STOP' && finish !== 'MAX_TOKENS') {
          throw new ApiError(`The AI stopped unexpectedly (${finish}). Try rephrasing your message.`, 'FINISH');
        }
      } catch (e) {
        if (e instanceof ApiError) throw e;
        // partial/invalid JSON chunk — skip
      }
    }
  }
}
