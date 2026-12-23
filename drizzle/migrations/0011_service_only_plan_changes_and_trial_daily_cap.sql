CREATE OR REPLACE FUNCTION public.prevent_plan_self_upgrade()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Only the server's privileged client (verified payment) may set plan fields.
  -- Admins are deliberately not exempt: an admin session is still a browser session.
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.plan <> 'free' OR NEW.subscription_start IS NOT NULL OR NEW.subscription_end IS NOT NULL OR NEW.subscription_status <> 'free' THEN
        RAISE EXCEPTION 'Subscription changes require verified payment' USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.plan IS DISTINCT FROM OLD.plan OR NEW.subscription_start IS DISTINCT FROM OLD.subscription_start OR NEW.subscription_end IS DISTINCT FROM OLD.subscription_end OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status THEN
      RAISE EXCEPTION 'Subscription changes require verified payment' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TABLE public.guest_trial_daily (
  usage_date date PRIMARY KEY,
  used integer NOT NULL DEFAULT 0
);
ALTER TABLE public.guest_trial_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_trial_daily FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.guest_trial_daily TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_guest_message(p_guest_id text, p_name text, p_user_agent text, p_ip_hint text, p_limit integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  -- Ceiling on trial replies per day across all visitors, so the public trial
  -- can never cost more than a known amount however many addresses are used.
  v_daily_cap CONSTANT integer := 500;
  v_ip text := coalesce(nullif(btrim(p_ip_hint), ''), 'unknown');
  v_id uuid;
  v_count integer;
  v_ip_used integer;
  v_day_used integer;
BEGIN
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

  INSERT INTO public.guest_trial_daily AS d (usage_date, used)
  VALUES ((pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date, 1)
  ON CONFLICT (usage_date) DO UPDATE SET used = d.used + 1 WHERE d.used < v_daily_cap
  RETURNING d.used INTO v_day_used;
  IF v_day_used IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_id IS NOT NULL THEN
    UPDATE public.guest_sessions
    SET name = p_name, message_count = message_count + 1, updated_at = pg_catalog.now()
    WHERE id = v_id;
    RETURN v_id;
  END IF;

  INSERT INTO public.guest_sessions (guest_id, name, message_count, user_agent, ip_hint)
  VALUES (p_guest_id, p_name, 1, p_user_agent, v_ip)
  ON CONFLICT (guest_id) DO NOTHING
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_guest_message(text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_guest_message(text, text, text, text, integer) TO service_role;