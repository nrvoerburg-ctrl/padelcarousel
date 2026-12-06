-- =====================================================================
-- Niels Padel Carousel – update 3: spelerslijst voor de beheerder
-- Geeft de beheerder één overzicht van alle spelers, inclusief
-- e-mailadres (dat staat in het inlogsysteem van Supabase).
--
-- Plak dit in Supabase → SQL Editor → New query → Run.
-- Veilig om vaker te draaien.
-- =====================================================================

create or replace function public.admin_players()
returns table (
  id uuid,
  name text,
  email text,
  phone text,
  member boolean,
  level numeric,
  note text,
  created_at timestamptz
)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then
    raise exception 'Alleen voor de beheerder';
  end if;
  return query
    select p.id, p.name, u.email::text, d.phone, d.member, d.level, d.note, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.player_details d on d.id = p.id
    order by lower(p.name);
end;
$$;

revoke all on function public.admin_players() from public, anon;
grant execute on function public.admin_players() to authenticated;
