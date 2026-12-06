# Security deployment checklist

The repository contains the security changes, but GitHub commits do not deploy Supabase database migrations or Edge Functions by themselves.

## Required Supabase deployment

1. Apply `supabase/migrations/20261205052000_add_gemini_rate_limits.sql` to the Supabase project named in `supabase/config.toml`.
   - With the Supabase CLI linked to the correct project: run `supabase db push`.
   - Or open the Supabase SQL Editor and run the complete migration file.
2. Deploy the updated Edge Function: `supabase functions deploy gemini-chat`.
3. In Supabase Edge Function secrets, confirm `GEMINI_API_KEY` is set.
4. Confirm the Edge Function runtime has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Supabase normally injects these project values into Edge Functions. The function fails closed with HTTP 503 if it cannot reach the rate-limit RPC.
5. Optional: set a separate random `RATE_LIMIT_HMAC_SECRET` secret. If omitted, the function uses the service-role key as the HMAC secret. Never put either value in Vite client variables or Git.

The rate limit is 15 requests per minute and 200 per day per signed-in account. Guest traffic is grouped by the gateway IP address. Limits are stored in Supabase, not in an Edge Function instance's memory.

## Verification

GitHub Actions runs the following on pushes and pull requests to `main`:

- `npm ci`
- `npm audit` report
- `npm run typecheck`
- `npm run lint`
- `npm run build`

A green GitHub Actions run verifies the frontend build. It does not prove that the Supabase migration or Edge Function has been deployed.

## Public Git history

Deleting a file from the current branch does not erase it from earlier public commits. The private Bolt memory file and the old client-side gate were removed from the current tree, and the memory file is now ignored. If any active credential was ever committed, rotate it in the service that issued it.

Rewriting public Git history is a separate, disruptive operation: it changes commit IDs and requires anyone with an existing clone to re-clone or carefully reset. Do not force-push rewritten history without coordinating that change.
