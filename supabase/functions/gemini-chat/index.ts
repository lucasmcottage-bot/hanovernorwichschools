const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const MAX_BODY_BYTES = 10 * 1024 * 1024;
const MAX_MESSAGES = 40;
const MAX_PARTS_PER_MESSAGE = 8;
const MAX_INLINE_DATA_CHARS = 9_000_000;
const ALLOWED_MEDIA_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'video/mp4', 'video/quicktime', 'video/webm',
]);

async function readLimitedBody(req: Request): Promise<string> {
  const declaredLength = Number(req.headers.get('content-length') || 0);
  if (declaredLength > MAX_BODY_BYTES) throw new Error('BODY_TOO_LARGE');
  if (!req.body) throw new Error('EMPTY_BODY');

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error('BODY_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function isValidContents(value: unknown): value is Content[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return false;
  return value.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const content = item as Content;
    if ((content.role !== 'user' && content.role !== 'model') ||
        !Array.isArray(content.parts) ||
        content.parts.length === 0 ||
        content.parts.length > MAX_PARTS_PER_MESSAGE) return false;

    return content.parts.every((part) => {
      if (!part || typeof part !== 'object') return false;
      if (typeof part.text === 'string') return part.text.length <= 100_000;
      const media = part.inlineData;
      return !!media &&
        typeof media.mimeType === 'string' &&
        ALLOWED_MEDIA_TYPES.has(media.mimeType) &&
        typeof media.data === 'string' &&
        media.data.length > 0 &&
        media.data.length <= MAX_INLINE_DATA_CHARS &&
        /^[A-Za-z0-9+/]+=*$/.test(media.data);
    });
  });
}

async function checkRateLimit(req: Request): Promise<boolean> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Rate limiting is not configured.');
  }

  // Supabase verifies the JWT before invoking this function (verify_jwt = true).
  // Use a stable authenticated user ID when available; guests are grouped by gateway IP.
  let userId: string | null = null;
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\\s+/i, '');
  if (bearer) {
    try {
      const payload = bearer.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')));
      if (typeof claims.sub === 'string' && claims.sub !== 'anon') userId = claims.sub;
    } catch {
      // The gateway validates the token; malformed claims fall back to IP grouping.
    }
  }

  const forwarded = req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-real-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const identity = userId ? `user:${userId}` : forwarded ? `ip:${forwarded}` : null;
  if (!identity) throw new Error('Client identity is unavailable.');

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(Deno.env.get('RATE_LIMIT_HMAC_SECRET') ?? serviceRoleKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(identity));
  const clientHash = Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

  const consume = async (window: 'minute' | 'day', limit: number, seconds: number) => {
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_gemini_rate_limit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        p_bucket: `gemini:v1:${window}:${clientHash}`,
        p_limit: limit,
        p_window_seconds: seconds,
      }),
    });
    if (!response.ok) throw new Error('Rate-limit service unavailable.');
    return await response.json() === true;
  };

  const minuteAllowed = await consume('minute', 15, 60);
  if (!minuteAllowed) return false;
  return await consume('day', 200, 86400);
}

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

interface Content {
  role: 'user' | 'model';
  parts: Part[];
}

export const SYSTEM_PROMPTS: Record<string, string> = {
  simple:
    'You are Nexus, a friendly AI assistant. Answer in 1-3 short, plain sentences. Skip jargon. Prefer everyday words over technical detail. Do not use markdown headings.',
  normal:
    'You are Nexus, a helpful and knowledgeable AI assistant. Give clear, well-structured answers of moderate length (1-3 short paragraphs). Use markdown formatting (bold, lists, code blocks) when it helps.',
  detailed:
    'You are Nexus, an expert AI assistant. Give thorough, in-depth answers: explain reasoning, include examples, caveats and structured markdown (headings, lists, code blocks) where helpful.',
};

// A soft cap so the memory block never dominates the prompt (tokens = cost)
function buildMemoryBlock(history: string | undefined): string {
  if (!history || !history.trim()) return '';
  const trimmed = history.trim().slice(-6000);
  return `\n\nHere is what you remember from the user's earlier chats (other conversations). Use it naturally when relevant — for example if the user told you their name, preferences or ongoing projects. If it is not relevant to the current question, ignore it:\n---\n${trimmed}\n---`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ ok: true, configured: Boolean(Deno.env.get('GEMINI_API_KEY')) }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return new Response(JSON.stringify({ error: 'Content-Type must be application/json.' }), {
      status: 415,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readLimitedBody(req));
    } catch (error) {
      const tooLarge = error instanceof Error && error.message === 'BODY_TOO_LARGE';
      return new Response(JSON.stringify({ error: tooLarge ? 'Request body is too large.' : 'Invalid JSON request body.' }), {
        status: tooLarge ? 413 : 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const contents: Content[] = body?.contents as Content[];
    const complexity = typeof body?.complexity === 'string' ? body.complexity : 'normal';
    const memory = typeof body?.memory === 'string' ? body.memory : undefined;

    if (!isValidContents(contents)) {
      return new Response(JSON.stringify({ error: 'Missing conversation contents.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['simple', 'normal', 'detailed'].includes(complexity) || (memory && memory.length > 6000)) {
      return new Response(JSON.stringify({ error: 'Invalid request options.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let allowed: boolean;
    try {
      allowed = await checkRateLimit(req);
    } catch {
      return new Response(JSON.stringify({ error: 'The AI service is temporarily unavailable. Please try again shortly.' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' },
      });
    }
    if (!allowed) {
      return new Response(JSON.stringify({ error: 'Usage limit reached. Please wait before sending another message.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': '60' },
      });
    }

    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error:
            'The Gemini API key is not configured yet. Add it as the GEMINI_API_KEY secret for this function, then try again.',
          code: 'NO_KEY',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const model = 'gemini-3.5-flash-lite'; // free-tier model (2.5 Flash was retired Dec 2026) — never auto-upgrade to paid

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          contents,
          systemInstruction: {
            parts: [
              {
                text:
                  (SYSTEM_PROMPTS[complexity] ?? SYSTEM_PROMPTS.normal) + buildMemoryBlock(memory),
              },
            ],
          },
          generationConfig: { temperature: 0.6, maxOutputTokens: 4096 },
        }),
      },
    );

    if (!upstream.ok || !upstream.body) {
      let msg = `Gemini request failed (${upstream.status}).`;
      let code = 'UPSTREAM_ERROR';
      try {
        const errBody = await upstream.json();
        const m = errBody?.error?.message;
        if (m) msg = `Gemini API error: ${m}`;
        if (upstream.status === 429) {
          code = 'QUOTA';
          msg =
            'The free Gemini quota has run out for now. The API allows a limited number of requests per minute and per day on the free tier — please try again later. No paid calls will be made.';
        } else if (upstream.status === 403) {
          code = 'FORBIDDEN';
        } else if (upstream.status === 404) {
          code = 'NO_MODEL';
          // Keep Google's message so we know exactly why the model is unavailable
          msg = m
            ? `The Gemini model is not available for this API key. Google says: ${m}`
            : 'The Gemini model is not available for this API key. Check that the key has free-tier access.';
        }
      } catch {
        // non-JSON upstream error body
      }
      return new Response(JSON.stringify({ error: msg, code }), {
        status: upstream.status === 429 ? 429 : 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Stream SSE chunks straight through to the browser
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        const decoder = new TextDecoder();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
          }
        } catch {
          // client disconnected or upstream aborted
        } finally {
          controller.close();
          reader.releaseLock();
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
