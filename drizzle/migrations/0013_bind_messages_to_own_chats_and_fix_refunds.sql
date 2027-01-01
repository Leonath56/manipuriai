-- A message must belong to a chat owned by the same person, on insert and update.
DROP POLICY IF EXISTS "Users manage own messages" ON public.messages;
CREATE POLICY "Users manage own messages" ON public.messages
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.chats c
      WHERE c.id = messages.chat_id AND c.user_id = auth.uid()
    )
  );

-- Trial sessions hold network addresses: server only. Admin screens read a
-- limited column list through the server.
DROP POLICY IF EXISTS "Admins can view guest sessions" ON public.guest_sessions;
REVOKE ALL ON public.guest_sessions FROM PUBLIC, anon, authenticated;

-- Refund both counters a reservation charged. updated_at is the reservation
-- time, which gives the (India-time) day whose shared counter was charged.
CREATE OR REPLACE FUNCTION public.release_guest_message(p_session_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_day date;
BEGIN
  UPDATE public.guest_sessions
  SET message_count = message_count - 1
  WHERE id = p_session_id AND message_count > 0
  RETURNING (updated_at AT TIME ZONE 'Asia/Kolkata')::date INTO v_day;

  IF v_day IS NOT NULL THEN
    UPDATE public.guest_trial_daily
    SET used = used - 1
    WHERE usage_date = v_day AND used > 0;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.release_guest_message(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_guest_message(uuid) TO service_role;

-- Refund only the billing period that was charged.
CREATE FUNCTION public.refund_image_credits(_user_id uuid, _count integer, _period_start date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  new_used integer;
BEGIN
  UPDATE public.image_usage
  SET used = GREATEST(used - _count, 0), updated_at = pg_catalog.now()
  WHERE user_id = _user_id AND period_start = _period_start
  RETURNING used INTO new_used;
  RETURN COALESCE(new_used, 0);
END;
$$;
REVOKE ALL ON FUNCTION public.refund_image_credits(uuid, integer, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_image_credits(uuid, integer, date) TO service_role;
COMMENT ON FUNCTION public.refund_image_credits(uuid, integer) IS
  'DEPRECATED: replaced by refund_image_credits(uuid, integer, date), which refunds only the charged period.';