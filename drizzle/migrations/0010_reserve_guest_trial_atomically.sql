CREATE INDEX IF NOT EXISTS guest_sessions_ip_hint_idx ON public.guest_sessions (ip_hint);

CREATE OR REPLACE FUNCTION public.reserve_guest_message(
  p_guest_id text,
  p_name text,
  p_user_agent text,
  p_ip_hint text,
  p_limit integer
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ip text := coalesce(nullif(btrim(p_ip_hint), ''), 'unknown');
  v_id uuid;
  v_count integer;
  v_ip_used integer;
BEGIN
  -- One reservation at a time per network address, so parallel requests with
  -- different trial cookies cannot each see an unused allowance.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_ip, 0));

  SELECT id, message_count INTO v_id, v_count
  FROM public.guest_sessions
  WHERE guest_id = p_guest_id
  FOR UPDATE;

  SELECT coalesce(sum(message_count), 0)::integer INTO v_ip_used
  FROM public.guest_sessions
  WHERE ip_hint = v_ip;

  IF greatest(coalesce(v_count, 0), v_ip_used) >= p_limit THEN
    RETURN NULL;
  END IF;

  IF v_id IS NOT NULL THEN
    UPDATE public.guest_sessions
    SET name = p_name, message_count = message_count + 1, updated_at = now()
    WHERE id = v_id;
    RETURN v_id;
  END IF;

  INSERT INTO public.guest_sessions (guest_id, name, message_count, user_agent, ip_hint)
  VALUES (p_guest_id, p_name, 1, p_user_agent, v_ip)
  ON CONFLICT (guest_id) DO NOTHING
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_guest_message(text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_guest_message(text, text, text, text, integer) TO service_role;