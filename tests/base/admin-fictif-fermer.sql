-- Verrouille le compte admin fictif après les tests : plus de droits, plus de session, mot de passe inconnu, connexion bloquée.
\set ON_ERROR_STOP 1
\set uid 'a0000000-0000-4000-8000-000000000099'
begin;
update public.profiles set super_admin = false where id = :'uid';
delete from auth.sessions where user_id = :'uid';
delete from auth.mfa_factors where user_id = :'uid';
update auth.users set encrypted_password = extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf')),
  banned_until = now() + interval '100 years' where id = :'uid';
commit;
