-- =====================================================================
-- PadelCarousel – database-opzet voor Supabase
-- Plak dit hele bestand in Supabase → SQL Editor → New query → Run.
-- Je kunt het veilig opnieuw draaien op een lege database.
-- =====================================================================

-- ---------- Beheerders ----------------------------------------------
create table if not exists public.admins (
  email text primary key
);
insert into public.admins (email) values ('nr.voerburg@gmail.com')
  on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- Tabellen --------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date not null,
  courts int[] not null default '{1,2,3,4,5,6,7,8}',
  status text not null default 'open' check (status in ('open', 'running', 'finished')),
  created_at timestamptz not null default now()
);

create table if not exists public.registrations (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  active boolean not null default true,      -- false = uitgeschreven / gestopt
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);

create table if not exists public.rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  number int not null,
  sitouts uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (tournament_id, number)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  court int not null,
  a1 uuid not null references public.profiles (id),
  a2 uuid not null references public.profiles (id),
  b1 uuid not null references public.profiles (id),
  b2 uuid not null references public.profiles (id),
  score_a int,
  score_b int,
  entered_by uuid references public.profiles (id),
  entered_at timestamptz,
  constraint valid_score check (
    (score_a is null and score_b is null)
    or (score_a between 0 and 21 and score_b between 0 and 21
        and score_a <> score_b and greatest(score_a, score_b) = 21)
  )
);

create index if not exists matches_tournament_idx on public.matches (tournament_id);
create index if not exists rounds_tournament_idx on public.rounds (tournament_id);

-- ---------- Profiel automatisch aanmaken bij registratie --------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Rechten (Row Level Security) ------------------------------
alter table public.admins        enable row level security;
alter table public.profiles      enable row level security;
alter table public.tournaments   enable row level security;
alter table public.registrations enable row level security;
alter table public.rounds        enable row level security;
alter table public.matches       enable row level security;

-- Iedereen die is ingelogd mag alles lezen (het is een clubapp).
drop policy if exists read_all on public.profiles;
create policy read_all on public.profiles for select to authenticated using (true);
drop policy if exists read_all on public.tournaments;
create policy read_all on public.tournaments for select to authenticated using (true);
drop policy if exists read_all on public.registrations;
create policy read_all on public.registrations for select to authenticated using (true);
drop policy if exists read_all on public.rounds;
create policy read_all on public.rounds for select to authenticated using (true);
drop policy if exists read_all on public.matches;
create policy read_all on public.matches for select to authenticated using (true);

-- Eigen naam aanpassen; beheerder mag alle namen aanpassen.
drop policy if exists update_own on public.profiles;
create policy update_own on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Beheerder mag alles schrijven.
drop policy if exists admin_all on public.tournaments;
create policy admin_all on public.tournaments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.registrations;
create policy admin_all on public.registrations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.rounds;
create policy admin_all on public.rounds for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.matches;
create policy admin_all on public.matches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Spelers schrijven alleen via de functies hieronder.

-- ---------- Inschrijven / uitschrijven / stoppen ----------------------
create or replace function public.set_registration(t uuid, want boolean) returns void
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select status into st from tournaments where id = t;
  if st is null then raise exception 'Toernooi bestaat niet'; end if;
  if st = 'finished' then raise exception 'Dit toernooi is al afgelopen'; end if;

  if want then
    insert into registrations (tournament_id, player_id, active)
    values (t, auth.uid(), true)
    on conflict (tournament_id, player_id) do update set active = true;
  else
    update registrations set active = false
    where tournament_id = t and player_id = auth.uid();
  end if;
end;
$$;

-- ---------- Score invoeren --------------------------------------------
create or replace function public.submit_score(m uuid, sa int, sb int) returns void
language plpgsql security definer set search_path = public as $$
declare r public.matches; st text;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select * into r from matches where id = m;
  if not found then raise exception 'Wedstrijd niet gevonden'; end if;

  if not public.is_admin() then
    if auth.uid() not in (r.a1, r.a2, r.b1, r.b2) then
      raise exception 'Alleen spelers van deze wedstrijd kunnen de score invoeren';
    end if;
    select status into st from tournaments where id = r.tournament_id;
    if st <> 'running' then raise exception 'Het toernooi is niet bezig'; end if;
    if r.score_a is not null then
      raise exception 'De score is al ingevoerd. Vraag de organisator om te corrigeren.';
    end if;
    if sa is null or sb is null then raise exception 'Vul beide scores in'; end if;
  end if;

  if sa is not null and not (sa between 0 and 21 and sb between 0 and 21
                             and sa <> sb and greatest(sa, sb) = 21) then
    raise exception 'Ongeldige score: de winnaar heeft 21, de verliezer 0 t/m 20';
  end if;

  update matches
     set score_a = sa, score_b = sb,
         entered_by = case when sa is null then null else auth.uid() end,
         entered_at = case when sa is null then null else now() end
   where id = m;
end;
$$;

-- ---------- Nieuwe ronde vastleggen -----------------------------------
-- De app berekent de indeling; deze functie controleert en slaat op.
-- Als twee telefoons tegelijk een ronde maken, wint de eerste en
-- krijgt de tweede gewoon null terug.
create or replace function public.create_round(t uuid, num int, sitouts uuid[], games jsonb)
returns uuid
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
    insert into rounds (tournament_id, number, sitouts)
    values (t, num, coalesce(sitouts, '{}'))
    returning id into rid;
  exception when unique_violation then
    return null;
  end;

  insert into matches (round_id, tournament_id, court, a1, a2, b1, b2)
  select rid, t, (g ->> 'court')::int,
         (g ->> 'a1')::uuid, (g ->> 'a2')::uuid, (g ->> 'b1')::uuid, (g ->> 'b2')::uuid
  from jsonb_array_elements(games) g;

  return rid;
end;
$$;

-- ---------- Toegang voor de app ---------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on function public.set_registration(uuid, boolean) from public, anon;
revoke all on function public.submit_score(uuid, int, int) from public, anon;
revoke all on function public.create_round(uuid, int, uuid[], jsonb) from public, anon;
grant execute on function public.set_registration(uuid, boolean) to authenticated;
grant execute on function public.submit_score(uuid, int, int) to authenticated;
grant execute on function public.create_round(uuid, int, uuid[], jsonb) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------- Live updates ----------------------------------------------
do $$
declare tbl text;
begin
  foreach tbl in array array['tournaments', 'registrations', 'rounds', 'matches'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
