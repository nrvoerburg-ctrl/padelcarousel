-- =====================================================================
-- Niels Padel Carousel – update 4: beheerders beheren in de app
-- Een beheerder kan op de pagina Spelers andere spelers beheerder maken
-- of de rechten weer intrekken (niet die van zichzelf).
--
-- Plak dit in Supabase → SQL Editor → New query → Run.
-- Veilig om vaker te draaien.
-- =====================================================================

update public.admins set email = lower(email) where email <> lower(email);

drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select to authenticated
  using (public.is_admin());

drop policy if exists admins_add on public.admins;
create policy admins_add on public.admins for insert to authenticated
  with check (public.is_admin() and email = lower(email));

drop policy if exists admins_remove on public.admins;
create policy admins_remove on public.admins for delete to authenticated
  using (public.is_admin() and email <> lower(coalesce(auth.jwt() ->> 'email', '')));

grant select, insert, delete on public.admins to authenticated;
