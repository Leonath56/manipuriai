-- Dates written through a signed-in session come from the database clock.
-- The server's privileged client and maintenance SQL are unaffected.
CREATE OR REPLACE FUNCTION public.pin_message_and_correction_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := pg_catalog.now();
    ELSE
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.pin_chat_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := pg_catalog.now();
    ELSE
      NEW.created_at := OLD.created_at;
    END IF;
    NEW.updated_at := pg_catalog.now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.pin_profile_dates()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := pg_catalog.now();
      NEW.last_login_at := CASE WHEN NEW.last_login_at IS NULL THEN NULL ELSE pg_catalog.now() END;
    ELSE
      NEW.created_at := OLD.created_at;
      -- Any attempt to change it records the real time of that request.
      IF NEW.last_login_at IS DISTINCT FROM OLD.last_login_at THEN
        NEW.last_login_at := pg_catalog.now();
      END IF;
    END IF;
    NEW.updated_at := pg_catalog.now();
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.pin_message_and_correction_dates() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pin_chat_dates() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pin_profile_dates() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER messages_pin_dates BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.pin_message_and_correction_dates();
CREATE TRIGGER manipuri_corrections_pin_dates BEFORE INSERT OR UPDATE ON public.manipuri_corrections
  FOR EACH ROW EXECUTE FUNCTION public.pin_message_and_correction_dates();
CREATE TRIGGER chats_pin_dates BEFORE INSERT OR UPDATE ON public.chats
  FOR EACH ROW EXECUTE FUNCTION public.pin_chat_dates();
CREATE TRIGGER profiles_pin_dates BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.pin_profile_dates();

-- Saved memory is private to its owner.
DROP POLICY IF EXISTS "Admins view all memory" ON public.user_memory;

-- One-statement refund, so simultaneous refunds are each applied.
CREATE OR REPLACE FUNCTION public.release_guest_message(p_session_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.guest_sessions
  SET message_count = message_count - 1
  WHERE id = p_session_id AND message_count > 0;
$$;
REVOKE ALL ON FUNCTION public.release_guest_message(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_guest_message(uuid) TO service_role;