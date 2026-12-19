lock table public.messages in share row exclusive mode;

create table public.user_message_totals (
  user_id uuid primary key,
  message_count bigint not null default 0,
  updated_at timestamptz not null default now()
);

revoke all on public.user_message_totals from public, anon, authenticated;
grant all on public.user_message_totals to service_role;
alter table public.user_message_totals enable row level security;

insert into public.user_message_totals (user_id, message_count)
select m.user_id, count(*) from public.messages m group by m.user_id;

create function public.track_message_totals_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_message_totals as t (user_id, message_count)
  select n.user_id, count(*) from new_rows n group by n.user_id
  on conflict (user_id) do update
    set message_count = t.message_count + excluded.message_count,
        updated_at = now();
  return null;
end;
$$;

create function public.track_message_totals_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_message_totals t
  set message_count = greatest(t.message_count - d.removed, 0),
      updated_at = now()
  from (select o.user_id, count(*) as removed from old_rows o group by o.user_id) d
  where t.user_id = d.user_id;
  return null;
end;
$$;

revoke all on function public.track_message_totals_insert() from public, anon, authenticated;
revoke all on function public.track_message_totals_delete() from public, anon, authenticated;

create trigger messages_track_totals_insert
after insert on public.messages
referencing new table as new_rows
for each statement execute function public.track_message_totals_insert();

create trigger messages_track_totals_delete
after delete on public.messages
referencing old table as old_rows
for each statement execute function public.track_message_totals_delete();

create index messages_created_at_idx on public.messages (created_at);

create or replace function public.get_admin_user_activity(user_ids uuid[])
returns table(user_id uuid, chat_count integer, message_count integer)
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
  )
  select
    requested.user_id,
    coalesce(cc.chat_count, 0)::integer as chat_count,
    coalesce(t.message_count, 0)::integer as message_count
  from unnest(user_ids) as requested(user_id)
  left join chat_counts cc on cc.user_id = requested.user_id
  left join public.user_message_totals t on t.user_id = requested.user_id;
$$;

create function public.get_admin_message_total()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(t.message_count), 0)::bigint from public.user_message_totals t;
$$;

revoke all on function public.get_admin_message_total() from public, anon, authenticated;
grant execute on function public.get_admin_message_total() to service_role;