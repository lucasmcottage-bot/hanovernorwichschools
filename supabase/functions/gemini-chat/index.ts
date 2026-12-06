import { GoogleGenAI } from "npm:@google/genai@3.7.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MAX_BODY_BYTES = 10 * 1024 * 1024;
const MAX_MESSAGES = 40;
const MAX_PARTS_PER_MESSAGE = 8;
const MAX_INLINE_DATA_CHARS = 9_000_000;
const ALLOWED_MEDIA_TYPES = new Set([
  "image/png", "image/jpeg", "image/webp", "image/gif",
  "video/mp4", "video/quicktime", "video/webm", "application/pdf",
]);

async function readLimitedBody(req: Request): Promise<string> {
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) throw new Error("BODY_TOO_LARGE");
  if (!req.body) throw new Error("EMPTY_BODY");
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
        throw new Error("BODY_TOO_LARGE");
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

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}
interface Content {
  role: "user" | "model";
  parts: Part[];
}

function isValidContents(value: unknown): value is Content[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_MESSAGES) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const content = item as Content;
    if ((content.role !== "user" && content.role !== "model") ||
        !Array.isArray(content.parts) || content.parts.length === 0 ||
        content.parts.length > MAX_PARTS_PER_MESSAGE) return false;
    return content.parts.every((part) => {
      if (!part || typeof part !== "object") return false;
      if (typeof part.text === "string") return part.text.length <= 100_000;
      const media = part.inlineData;
      return !!media && typeof media.mimeType === "string" &&
        ALLOWED_MEDIA_TYPES.has(media.mimeType) &&
        typeof media.data === "string" && media.data.length > 0 &&
        media.data.length <= MAX_INLINE_DATA_CHARS &&
        /^[A-Za-z0-9+/]+=*$/.test(media.data);
    });
  });
}

function getProjectApiKeys(): string[] {
  const keys: string[] = [];
  const legacyAnon = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacyAnon) keys.push(legacyAnon);

  try {
    const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (publishable && typeof publishable === "object") {
      for (const value of Object.values(publishable)) {
        if (typeof value === "string" && value.length > 0) keys.push(value);
      }
    }
  } catch {
    // Older projects may not expose the publishable-key dictionary.
  }
  return [...new Set(keys)];
}

// verify_jwt is disabled so this function can accept both legacy anon JWTs
// and modern publishable keys. Validate the project key and any user JWT here.
async function authorizeRequest(req: Request): Promise<boolean> {
  const apiKey = req.headers.get("apikey") ?? "";
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const knownKeys = getProjectApiKeys();

  if (!apiKey || !knownKeys.includes(apiKey) || !bearer) return false;

  // Guest requests use the project's public API key as their bearer token.
  if (knownKeys.includes(bearer)) return true;

  // Signed-in requests must carry a real, valid Supabase user session.
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!supabaseUrl) return false;
  try {
    const response = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: {
        apikey: apiKey,
        Authorization: "Bearer " + bearer,
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function checkRateLimit(req: Request): Promise<boolean> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Rate limiting is not configured.");

  let userId: string | null = null;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (bearer) {
    try {
      const payload = bearer.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")));
      if (typeof claims.sub === "string" && claims.sub !== "anon") userId = claims.sub;
    } catch {
      // Publishable keys and anonymous tokens are grouped by client IP below.
    }
  }

  const forwarded = req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const identity = userId ? "user:" + userId : forwarded ? "ip:" + forwarded : "anonymous:shared";

  const hmacKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(Deno.env.get("RATE_LIMIT_HMAC_SECRET") ?? serviceRoleKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(identity));
  const clientHash = Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0")).join("");

  const consume = async (window: "minute" | "day", limit: number, seconds: number) => {
    const response = await fetch(supabaseUrl + "/rest/v1/rpc/consume_gemini_rate_limit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
      },
      body: JSON.stringify({
        p_bucket: "gemini:v1:" + window + ":" + clientHash,
        p_limit: limit,
        p_window_seconds: seconds,
      }),
    });
    if (!response.ok) throw new Error("Rate-limit service unavailable.");
    return await response.json() === true;
  };

  if (!await consume("minute", 15, 60)) return false;
  return await consume("day", 200, 86400);
}

const SYSTEM_PROMPTS: Record<string, string> = {
  simple: "You are Nexus, a friendly AI assistant. Answer in 1-3 short, plain sentences. Skip jargon. Prefer everyday words over technical detail. Do not use markdown headings.",
  normal: "You are Nexus, a helpful and knowledgeable AI assistant. Give clear, well-structured answers of moderate length (1-3 short paragraphs). Use markdown formatting when it helps.",
  detailed: "You are Nexus, an expert AI assistant. Give thorough, in-depth answers with examples, caveats and clear structure where helpful.",
};

function buildInteractionInput(contents: Content[], memory?: string) {
  const input: Array<Record<string, unknown>> = [];
  for (const message of contents.filter((item) => item.parts.length)) {
    const role = message.role === "model" ? "Nexus" : "User";
    for (const part of message.parts) {
      if (typeof part.text === "string") {
        input.push({ type: "text", text: role + ":\n" + part.text });
      } else if (part.inlineData) {
        const mime = part.inlineData.mimeType;
        if (mime.startsWith("image/")) {
          input.push({ type: "image", data: part.inlineData.data, mime_type: mime });
        } else if (mime.startsWith("video/")) {
          input.push({ type: "video", data: part.inlineData.data, mime_type: mime });
        } else if (mime === "application/pdf") {
          input.push({ type: "document", data: part.inlineData.data, mime_type: mime });
        }
      }
    }
  }
  if (memory?.trim()) {
    input.unshift({
      type: "text",
      text: "Relevant notes from earlier conversations (use only when relevant):\n" + memory.trim().slice(-6000),
    });
  }
  return input;
}

function sseText(text: string): Uint8Array {
  return new TextEncoder().encode("data: " + JSON.stringify({
    candidates: [{ content: { parts: [{ text }] } }],
  }) + "\n\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method === "GET") {
    return new Response(JSON.stringify({
      ok: true,
      configured: Boolean(Deno.env.get("GEMINI_API_KEY")),
      api: "interactions",
      model: Deno.env.get("GEMINI_MODEL") ?? "gemini-4-hydrogen",
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed." }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return new Response(JSON.stringify({ error: "Content-Type must be application/json." }), {
      status: 415, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    if (!await authorizeRequest(req)) {
      return new Response(JSON.stringify({ error: "Unauthorized. Refresh the page and try again.", code: "UNAUTHORIZED" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readLimitedBody(req));
    } catch (error) {
      const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
      return new Response(JSON.stringify({
        error: tooLarge ? "Request body is too large." : "Invalid JSON request body.",
      }), {
        status: tooLarge ? 413 : 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contents = body?.contents;
    const complexity = typeof body?.complexity === "string" ? body.complexity : "normal";
    const memory = typeof body?.memory === "string" ? body.memory : undefined;
    if (!isValidContents(contents)) {
      return new Response(JSON.stringify({ error: "Missing conversation contents." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!["simple", "normal", "detailed"].includes(complexity) || (memory && memory.length > 6000)) {
      return new Response(JSON.stringify({ error: "Invalid request options." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let allowed: boolean;
    try {
      allowed = await checkRateLimit(req);
    } catch {
      return new Response(JSON.stringify({
        error: "The AI service is temporarily unavailable. Please try again shortly.",
      }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "60" },
      });
    }
    if (!allowed) {
      return new Response(JSON.stringify({
        error: "Usage limit reached. Please wait before sending another message.",
      }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "60" },
      });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({
        error: "The Gemini API key is not configured. Add GEMINI_API_KEY to Supabase Edge Function secrets.",
        code: "NO_KEY",
      }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-4-hydrogen";
    const ai = new GoogleGenAI({ apiKey });
    const responseStream = await ai.interactions.create({
      model,
      input: buildInteractionInput(contents, memory),
      system_instruction: SYSTEM_PROMPTS[complexity] ?? SYSTEM_PROMPTS.normal,
      generation_config: {
        thinking_level: complexity === "simple" ? "low" : complexity === "detailed" ? "high" : "medium",
        max_output_tokens: complexity === "simple" ? 1024 : complexity === "detailed" ? 4096 : 2048,
      },
      stream: true,
      store: false,
    });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of responseStream) {
            if (event.event_type === "step.delta" && event.delta?.type === "text" &&
                typeof event.delta.text === "string" && event.delta.text) {
              controller.enqueue(sseText(event.delta.text));
            }
          }
          controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
          controller.close();
        } catch (error) {
          const status = typeof (error as { status?: unknown })?.status === "number"
            ? (error as { status: number }).status : 0;
          const message = error instanceof Error ? error.message : "Gemini request failed.";
          const safeMessage = status === 429
            ? "Gemini usage limit reached. Please try again later."
            : status === 403
            ? "Gemini rejected this API key or project. Check the key's API access and project settings."
            : "Gemini request failed: " + message.slice(0, 500);
          controller.enqueue(sseText(safeMessage));
          controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const status = typeof (error as { status?: unknown })?.status === "number"
      ? (error as { status: number }).status : 0;
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    return new Response(JSON.stringify({
      error: status === 429 ? "Gemini usage limit reached. Please try again later." :
        status === 403 ? "Gemini rejected this API key or project. Check the key's API access and project settings." :
        "Gemini request failed: " + message.slice(0, 500),
      code: status === 429 ? "QUOTA" : status === 403 ? "FORBIDDEN" : "UPSTREAM_ERROR",
    }), {
      status: status === 429 ? 429 : 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
