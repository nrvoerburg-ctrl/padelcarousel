-- =====================================================================
-- Niels Padel Carousel – update 5: ronde overslaan en definitief stoppen
-- - Spelers kunnen tijdens het toernooi één ronde overslaan (ze krijgen
--   dan hun gemiddelde) en doen daarna vanzelf weer mee.
-- - Wie definitief stopt, kan zich niet zelf opnieuw aanmelden in
--   hetzelfde toernooi (de beheerder kan dat wel terugzetten).
--
-- Plak dit in Supabase → SQL Editor → New query → Run.
-- Veilig om vaker te draaien.
-- =====================================================================

alter table public.registrations add column if not exists paused boolean not null default false;
alter table public.rounds add column if not exists rested uuid[] not null default '{}';

-- Eén ronde overslaan (aan/uit)
create or replace function public.set_pause(t uuid, want boolean) returns void
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select status into st from tournaments where id = t;
  if st is distinct from 'running' then raise exception 'Het toernooi is niet bezig'; end if;
  update registrations set paused = want
   where tournament_id = t and player_id = auth.uid() and active;
  if not found then raise exception 'Je doet niet (meer) mee aan dit toernooi'; end if;
end;
$$;

-- Inschrijven / uitschrijven / definitief stoppen
create or replace function public.set_registration(t uuid, want boolean) returns void
language plpgsql security definer set search_path = public as $$
declare st text; existing boolean;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select status into st from tournaments where id = t;
  if st is null then raise exception 'Toernooi bestaat niet'; end if;
  if st = 'finished' then raise exception 'Dit toernooi is al afgelopen'; end if;

  select active into existing from registrations where tournament_id = t and player_id = auth.uid();

  if want then
    if st = 'running' and existing = false then
      raise exception 'Je bent gestopt met dit toernooi. Vraag de organisator als je toch weer mee wilt doen.';
    end if;
    insert into registrations (tournament_id, player_id, active, paused)
    values (t, auth.uid(), true, false)
    on conflict (tournament_id, player_id) do update set active = true, paused = false;
  else
    update registrations set active = false, paused = false
    where tournament_id = t and player_id = auth.uid();
  end if;
end;
$$;

-- Nieuwe ronde vastleggen (nu ook met wie vrijwillig overslaat)
drop function if exists public.create_round(uuid, int, uuid[], jsonb);
create or replace function public.create_round(
  t uuid, num int, sitouts uuid[], games jsonb, rested uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare st text; maxn int; rid uuid;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select status into st from tournaments where id = t;
  if st is distinct from 'running' then return null; end if;

  if not public.is_admin() and not exists (
    select 1 from registrations where tournament_id = t and player_id = auth.uid()
  ) then
    raise exception 'Je doet niet mee aan dit toernooi';
  end if;

  select coalesce(max(number), 0) into maxn from rounds where tournament_id = t;
  if num <> maxn + 1 then return null; end if;
  if exists (select 1 from matches where tournament_id = t and score_a is null) then
    return null;
  end if;

  begin
    insert into rounds (tournament_id, number, sitouts, rested)
    values (t, num, coalesce(sitouts, '{}'), coalesce(rested, '{}'))
    returning id into rid;
  exception when unique_violation then
    return null;
  end;

  insert into matches (round_id, tournament_id, court, a1, a2, b1, b2)
  select rid, t, (g ->> 'court')::int,
         (g ->> 'a1')::uuid, (g ->> 'a2')::uuid, (g ->> 'b1')::uuid, (g ->> 'b2')::uuid
  from jsonb_array_elements(games) g;

  -- wie deze ronde vrijwillig oversloeg, doet de volgende ronde weer mee
  update registrations set paused = false
   where tournament_id = t and player_id = any(coalesce(rested, '{}'));

  return rid;
end;
$$;

revoke all on function public.set_pause(uuid, boolean) from public, anon;
revoke all on function public.set_registration(uuid, boolean) from public, anon;
revoke all on function public.create_round(uuid, int, uuid[], jsonb, uuid[]) from public, anon;
grant execute on function public.set_pause(uuid, boolean) to authenticated;
grant execute on function public.set_registration(uuid, boolean) to authenticated;
grant execute on function public.create_round(uuid, int, uuid[], jsonb, uuid[]) to authenticated;
