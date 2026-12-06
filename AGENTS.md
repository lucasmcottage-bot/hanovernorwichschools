# Project instructions

## Gemini backend
- The Gemini API key belongs only in Supabase Edge Function secrets as `GEMINI_API_KEY`. Never place it in browser code, GitHub source, build variables, or logs.
- Gemini requests run through `supabase/functions/gemini-chat/index.ts`, not directly from the browser.
- Use Google's official `@google/genai` SDK and the Interactions API (`client.interactions.create`).
- Check the official Gemini Docs MCP server configured in `.vscode/mcp.json` before changing SDK calls, model names, streaming events, or multimodal input.
- Keep the model configurable through the Supabase `GEMINI_MODEL` secret. The current default is `gemini-4-hydrogen`.
- Keep guest requests rate-limited; signed-in Supabase user JWTs must be validated in the Edge Function. Guest requests use the public Supabase key in both headers.

## Deployment and checks
- GitHub Pages is built from the `main` branch with GitHub Actions.
- Run `npm ci`, `npm run typecheck`, `npm run lint`, and `npm run build` before shipping frontend changes.
- The Gemini live smoke test is in `.github/workflows/gemini-smoke-test.yml`. It uses the existing GitHub Actions Supabase public-key secrets and never reads the Gemini API key.
- Do not commit `.env` files, Supabase service-role keys, secret keys, or API keys.
