-- Durable rate limits for the public Gemini edge function.
-- The table is only writable through the SECURITY INVOKER RPC by service_role.
CREATE TABLE IF NOT EXISTS public.gemini_rate_limits (
  bucket text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 0)
);

ALTER TABLE public.gemini_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gemini_rate_limits FROM anon, authenticated, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gemini_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_gemini_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_count integer;
BEGIN
  IF p_bucket IS NULL OR length(p_bucket) < 20 OR length(p_bucket) > 160
     OR p_limit < 1 OR p_limit > 10000
     OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;

  INSERT INTO public.gemini_rate_limits (bucket, window_started_at, request_count)
  VALUES (p_bucket, v_now, 1)
  ON CONFLICT (bucket) DO UPDATE
    SET window_started_at = CASE
          WHEN public.gemini_rate_limits.window_started_at
               <= v_now - make_interval(secs => p_window_seconds)
          THEN v_now
          ELSE public.gemini_rate_limits.window_started_at
        END,
        request_count = CASE
          WHEN public.gemini_rate_limits.window_started_at
               <= v_now - make_interval(secs => p_window_seconds)
          THEN 1
          ELSE public.gemini_rate_limits.request_count + 1
        END
  RETURNING request_count INTO v_count;

  -- Opportunistically prune expired buckets without a scheduled job.
  IF mod(abs(hashtext(p_bucket)::bigint), 100) = 0 THEN
    DELETE FROM public.gemini_rate_limits
    WHERE window_started_at < v_now - interval '2 days';
  END IF;

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_gemini_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_gemini_rate_limit(text, integer, integer) TO service_role;
