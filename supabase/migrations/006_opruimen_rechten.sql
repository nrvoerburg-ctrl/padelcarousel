-- =====================================================================
-- Niels Padel Carousel – update 6: interne functies afschermen
-- handle_new_user draait alleen als trigger bij een nieuw account;
-- is_admin is alleen nodig voor ingelogde gebruikers.
-- =====================================================================

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
