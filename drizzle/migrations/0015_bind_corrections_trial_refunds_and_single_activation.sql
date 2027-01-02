-- Corrections start as pending and may only point at the sender's own chat and message.
DROP POLICY IF EXISTS "Users can insert their own corrections" ON public.manipuri_corrections;
CREATE POLICY "Users can insert their own corrections" ON public.manipuri_corrections
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND (
      chat_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.chats c
        WHERE c.id = manipuri_corrections.chat_id AND c.user_id = auth.uid()
      )
    )
    AND (
      message_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.messages m
        WHERE m.id = manipuri_corrections.message_id
          AND m.chat_id = manipuri_corrections.chat_id
          AND m.user_id = auth.uid()
      )
    )
  );

-- Reserve a trial message and report which India-time day was charged. now() is
-- fixed for the transaction, so it is the same day reserve_guest_message charges.
CREATE FUNCTION public.reserve_guest_trial(p_guest_id text, p_name text, p_user_agent text, p_ip_hint text, p_limit integer)
RETURNS TABLE(session_id uuid, charged_on date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  session_id := public.reserve_guest_message(p_guest_id, p_name, p_user_agent, p_ip_hint, p_limit);
  IF session_id IS NULL THEN
    RETURN;
  END IF;
  charged_on := (pg_catalog.now() AT TIME ZONE 'Asia/Kolkata')::date;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.reserve_guest_trial(text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_guest_trial(text, text, text, text, integer) TO service_role;

-- Refund exactly the day the failed request was charged to.
CREATE FUNCTION public.refund_guest_trial(p_session_id uuid, p_charged_on date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.guest_sessions
  SET message_count = message_count - 1
  WHERE id = p_session_id AND message_count > 0;
  IF FOUND THEN
    UPDATE public.guest_trial_daily
    SET used = used - 1
    WHERE usage_date = p_charged_on AND used > 0;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.refund_guest_trial(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_guest_trial(uuid, date) TO service_role;
COMMENT ON FUNCTION public.release_guest_message(uuid) IS
  'DEPRECATED: replaced by refund_guest_trial(uuid, date), which refunds the day that was charged.';

-- Mark an order paid and grant its plan in one step, once per order. The caller
-- computes the window from the profile it read; if the profile changed since,
-- nothing is written and 'changed' tells the caller to recompute.
CREATE FUNCTION public.activate_paid_plan(
  _user_id uuid, _order_id text, _payment_id text, _signature text,
  _plan public.subscription_plan, _start timestamptz, _end timestamptz,
  _expected_plan public.subscription_plan, _expected_end timestamptz DEFAULT NULL
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_status text;
  v_plan public.subscription_plan;
  v_end timestamptz;
BEGIN
  SELECT p.status INTO v_status FROM public.payments p
  WHERE p.razorpay_order_id = _order_id AND p.user_id = _user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status = 'paid' THEN
    RETURN 'already_paid';
  END IF;

  SELECT pr.plan, pr.subscription_end INTO v_plan, v_end FROM public.profiles pr
  WHERE pr.id = _user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_plan IS DISTINCT FROM _expected_plan OR v_end IS DISTINCT FROM _expected_end THEN
    RETURN 'changed';
  END IF;

  UPDATE public.payments
  SET status = 'paid', razorpay_payment_id = _payment_id, razorpay_signature = _signature, updated_at = pg_catalog.now()
  WHERE razorpay_order_id = _order_id AND user_id = _user_id;
  UPDATE public.profiles
  SET plan = _plan, subscription_start = _start, subscription_end = _end, subscription_status = 'active'
  WHERE id = _user_id;
  RETURN 'activated';
END;
$$;
REVOKE ALL ON FUNCTION public.activate_paid_plan(uuid, text, text, text, public.subscription_plan, timestamptz, timestamptz, public.subscription_plan, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_paid_plan(uuid, text, text, text, public.subscription_plan, timestamptz, timestamptz, public.subscription_plan, timestamptz) TO service_role;