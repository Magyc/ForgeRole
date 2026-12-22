-- =====================================================================
--  Site de TEST seulement : ouvre la bêta et ferme les comptes fictifs au public.
--  Joué à chaque publication sur la branche test ; chaque bloc ne sert qu'une fois,
--  les réglages faits ensuite dans « Réglages du site » sont gardés.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
do $$
begin
  -- garde-fou : refuse toute base sans les données fictives (donc la vraie)
  if not exists (select 1 from public.forge_secrets where cle = 'donnees_test_version') then
    raise exception 'Base sans données fictives : bêta refusée.';
  end if;
  if not exists (select 1 from public.forge_secrets where cle = 'beta_code') then
    insert into public.forge_secrets (cle, valeur) values ('beta_code', 'FORGE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)));
    update public.forge_reglages set beta = '{"fin": "2027-02-28", "max": 60}', courriels_par_jour = 20 where id = 1;
  end if;
  -- comptes fictifs : plus de mot de passe connu, sessions déjà ouvertes et doubles authentifications retirées
  if not exists (select 1 from public.forge_secrets where cle = 'comptes_fictifs_fermes') then
    update auth.users set encrypted_password = extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf'))
      where email like '%@forgerole-test.invalid';
    delete from auth.sessions where user_id in (select id from auth.users where email like '%@forgerole-test.invalid');
    delete from auth.mfa_factors where user_id in (select id from auth.users where email like '%@forgerole-test.invalid');
    insert into public.forge_secrets (cle, valeur) values ('comptes_fictifs_fermes', '1');
  end if;
end $$;
commit;
