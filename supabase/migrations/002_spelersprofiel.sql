-- =====================================================================
-- PadelCarousel – update 2: spelersprofiel
-- 06-nummer, lid Pim Mulier, niveau (5 t/m 8 in stappen van 0,5),
-- opmerkingen. Alleen zichtbaar voor de speler zelf en de beheerder.
--
-- Plak dit in Supabase → SQL Editor → New query → Run.
-- Veilig om vaker te draaien.
-- =====================================================================

create table if not exists public.player_details (
  id uuid primary key references public.profiles (id) on delete cascade,
  phone text check (phone is null or phone ~ '^06[0-9]{8}$'),
  member boolean,
  level numeric(3, 1) check (level is null or (level between 5 and 8 and level * 2 = floor(level * 2))),
  note text check (note is null or char_length(note) <= 500),
  updated_at timestamptz not null default now()
);

alter table public.player_details enable row level security;

drop policy if exists own_or_admin_read on public.player_details;
create policy own_or_admin_read on public.player_details for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists own_or_admin_insert on public.player_details;
create policy own_or_admin_insert on public.player_details for insert to authenticated
  with check (id = auth.uid() or public.is_admin());

drop policy if exists own_or_admin_update on public.player_details;
create policy own_or_admin_update on public.player_details for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

grant select, insert, update on public.player_details to authenticated;

-- Bij een nieuw account: profiel + gegevens uit het aanmeldformulier opslaan.
-- Ongeldige waarden worden genegeerd (dan vraagt de app ze later opnieuw).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text := regexp_replace(coalesce(meta ->> 'phone', ''), '[^0-9]', '', 'g');
  v_level numeric;
  v_member boolean;
begin
  insert into public.profiles (id, name)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'name'), ''), split_part(new.email, '@', 1)), 40)
  )
  on conflict (id) do nothing;

  if v_phone like '316%' then v_phone := '0' || substr(v_phone, 3); end if;
  if v_phone like '00316%' then v_phone := '0' || substr(v_phone, 5); end if;
  if v_phone !~ '^06[0-9]{8}$' then v_phone := null; end if;

  begin
    v_level := (meta ->> 'level')::numeric;
    if not (v_level between 5 and 8 and v_level * 2 = floor(v_level * 2)) then v_level := null; end if;
  exception when others then v_level := null;
  end;

  v_member := case meta ->> 'member' when 'true' then true when 'false' then false else null end;

  insert into public.player_details (id, phone, member, level, note)
  values (new.id, v_phone, v_member, v_level, left(nullif(trim(meta ->> 'note'), ''), 500))
  on conflict (id) do nothing;

  return new;
end;
$$;
