-- Ouvre le compte admin fictif, le temps des tests automatiques (base de TEST seulement).
-- Le mot de passe est tiré au sort à chaque passage (:mdp) et n'est écrit nulle part ; la double authentification
-- est activée par le test lui-même. Entre deux passages, le compte est verrouillé (admin-fictif-fermer.sql) :
-- personne ne peut s'y connecter, et il n'apparaît pas dans « Changer de compte ».
\set ON_ERROR_STOP 1
\set uid 'a0000000-0000-4000-8000-000000000099'
\set adresse 'admin.fictif@forgerole-test.invalid'
begin;
-- garde-fou : refuse toute base sans les données fictives (donc la vraie)
do $$ begin
  if not exists (select 1 from public.forge_secrets where cle = 'donnees_test_version') then
    raise exception 'Base sans données fictives : compte admin fictif refusé.';
  end if;
end $$;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', :'uid', 'authenticated', 'authenticated', :'adresse', '', now(),
          '{"provider":"email","providers":["email"]}', '{"cgu_acceptees_le":"oui"}', now(), now(), '', '', '', '')
  on conflict (id) do nothing;
insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), :'uid', :'uid', jsonb_build_object('sub', :'uid', 'email', :'adresse', 'email_verified', true), 'email', now(), now(), now()
  where not exists (select 1 from auth.identities where user_id = :'uid');
delete from auth.sessions where user_id = :'uid';
delete from auth.mfa_factors where user_id = :'uid';
update auth.users set encrypted_password = extensions.crypt(:'mdp', extensions.gen_salt('bf')), banned_until = null where id = :'uid';
update public.profiles set prenom = 'Admin', nom = 'Fictif', super_admin = true where id = :'uid';
commit;
