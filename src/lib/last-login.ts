import type { SupabaseClient } from "@supabase/supabase-js";

// Keep the coarse activity timestamp off the first-render critical path.
export async function recordLastLogin(
  client: SupabaseClient,
  storage: Pick<Storage, "getItem" | "setItem">,
  now = Date.now(),
) {
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return;

  // Ignore the old global key, which could mark failed writes as successful.
  const key = `mni:last-login-write:v2:${user.id}`;
  try {
    const last = Number(storage.getItem(key)) || 0;
    if (now - last < 6 * 60 * 60 * 1000) return;
  } catch {
    // Saving still works when browser storage is unavailable.
  }

  const { data, error } = await client
    .from("profiles")
    .update({ last_login_at: new Date(now).toISOString() })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();
  if (error || !data) return;

  try {
    storage.setItem(key, String(now));
  } catch {
    // The saved timestamp does not depend on the local throttle.
  }
}