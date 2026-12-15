CREATE OR REPLACE FUNCTION public.prevent_plan_self_upgrade()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT coalesce(private.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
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
$$;
CREATE TRIGGER profiles_protect_subscription_insert BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.prevent_plan_self_upgrade();
REVOKE EXECUTE ON FUNCTION public.prevent_plan_self_upgrade() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_plan_self_upgrade() TO service_role;

CREATE OR REPLACE FUNCTION public.protect_message_authority()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    IF NEW.role <> 'user' OR (TG_OP = 'UPDATE' AND OLD.role <> 'user') THEN
      RAISE EXCEPTION 'Only the server can write assistant or system messages' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.protect_message_authority() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_message_authority() TO service_role;
CREATE TRIGGER messages_protect_authority BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.protect_message_authority();