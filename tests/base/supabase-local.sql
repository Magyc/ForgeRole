-- Le minimum de Supabase nécessaire pour jouer schema.sql dans un Postgres vide (tests automatiques, jamais en ligne).
create extension if not exists pgcrypto;
do $$ begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create role supabase_auth_admin nologin bypassrls;
exception when duplicate_object then null; end $$;
create schema auth;
create schema storage;
create schema extensions;
create extension if not exists "uuid-ossp" schema extensions;
create function extensions.crypt(text, text) returns text language sql as 'select public.crypt($1, $2)';
create function extensions.gen_salt(text) returns text language sql as 'select public.gen_salt($1)';
grant usage on schema auth, storage, extensions to anon, authenticated, service_role;

create table auth.users (
  instance_id uuid, id uuid primary key, aud text, role text, email text unique, encrypted_password text,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz default now(),
  updated_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz,
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text
);
create table auth.identities (
  id uuid primary key, provider_id text, user_id uuid references auth.users(id) on delete cascade, identity_data jsonb, provider text,
  last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz
);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users(id) on delete cascade);
create table auth.mfa_factors (id uuid primary key, user_id uuid references auth.users(id) on delete cascade, status text);
create function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;

create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
$$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
