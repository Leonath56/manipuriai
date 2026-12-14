create or replace function public.get_admin_user_activity(user_ids uuid[])
returns table (user_id uuid, chat_count integer, message_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with chat_counts as (
    select c.user_id, count(*)::integer as chat_count
    from public.chats c
    where c.user_id = any(user_ids)
    group by c.user_id
  ),
  message_counts as (
    select m.user_id, count(*)::integer as message_count
    from public.messages m
    where m.user_id = any(user_ids)
    group by m.user_id
  )
  select
    requested.user_id,
    coalesce(cc.chat_count, 0)::integer as chat_count,
    coalesce(mc.message_count, 0)::integer as message_count
  from unnest(user_ids) as requested(user_id)
  left join chat_counts cc on cc.user_id = requested.user_id
  left join message_counts mc on mc.user_id = requested.user_id;
$$;

revoke all on function public.get_admin_user_activity(uuid[]) from public, anon, authenticated;
grant execute on function public.get_admin_user_activity(uuid[]) to service_role;