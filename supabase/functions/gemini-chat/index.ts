const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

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
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const contents: Content[] = body?.contents;
    const complexity: string = body?.complexity ?? 'normal';
    const memory: string | undefined = body?.memory;

    if (!Array.isArray(contents) || contents.length === 0) {
      return new Response(JSON.stringify({ error: 'Missing conversation contents.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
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
