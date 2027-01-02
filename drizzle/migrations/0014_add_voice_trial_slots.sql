CREATE TABLE public.voice_trial_slots (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slot smallint NOT NULL CHECK (slot IN (1, 2)),
  reservation uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, slot)
);

REVOKE ALL ON TABLE public.voice_trial_slots FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.voice_trial_slots TO service_role;

-- No policies on purpose: anon and authenticated are denied everything.
ALTER TABLE public.voice_trial_slots ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.voice_trial_slots IS
  'Two lifetime voice generations per account. Server only, through public.voice_trial(). Stores no text or audio.';

CREATE FUNCTION public.voice_trial(_user_id uuid, _action text, _reservation uuid)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_rows integer;
  v_remaining integer;
BEGIN
  IF _action IS NULL OR _action NOT IN ('status', 'reserve', 'complete', 'release') THEN
    RAISE EXCEPTION 'Invalid voice trial action' USING ERRCODE = '22023';
  END IF;
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'A user id is required' USING ERRCODE = '22023';
  END IF;
  IF _action <> 'status' AND _reservation IS NULL THEN
    RAISE EXCEPTION 'A reservation id is required' USING ERRCODE = '22023';
  END IF;

  -- One caller at a time per user, held until the transaction ends.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('voice_trial:' || _user_id::text, 0)
  );

  -- Reclaim abandoned reservations. Completed slots never expire.
  DELETE FROM public.voice_trial_slots AS s
  WHERE s.user_id = _user_id
    AND NOT s.completed
    AND s.created_at < pg_catalog.clock_timestamp() - interval '5 minutes';

  IF _action = 'reserve' THEN
    INSERT INTO public.voice_trial_slots (user_id, slot, reservation, created_at)
    SELECT _user_id, c.slot, _reservation, pg_catalog.clock_timestamp()
    FROM (VALUES (1::smallint), (2::smallint)) AS c(slot)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.voice_trial_slots AS s
      WHERE s.user_id = _user_id AND s.slot = c.slot
    )
    ORDER BY c.slot
    LIMIT 1;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN -1;
    END IF;
  ELSIF _action = 'complete' THEN
    UPDATE public.voice_trial_slots AS s
    SET completed = true
    WHERE s.user_id = _user_id AND s.reservation = _reservation AND NOT s.completed;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN -1;
    END IF;
  ELSIF _action = 'release' THEN
    DELETE FROM public.voice_trial_slots AS s
    WHERE s.user_id = _user_id AND s.reservation = _reservation AND NOT s.completed;
  END IF;

  SELECT 2 - pg_catalog.count(*)::integer INTO v_remaining
  FROM public.voice_trial_slots AS s
  WHERE s.user_id = _user_id;
  RETURN v_remaining;
END;
$function$;

REVOKE ALL ON FUNCTION public.voice_trial(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.voice_trial(uuid, text, uuid) TO service_role;