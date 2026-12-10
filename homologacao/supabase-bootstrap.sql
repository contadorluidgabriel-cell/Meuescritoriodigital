-- Supabase roles and JWT helpers needed by the isolated Auth/Storage services.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_storage_admin nologin;
create role supabase_auth_admin nologin;
create schema auth;
create schema storage;
create schema extensions;
grant usage on schema public,auth,storage,extensions to anon,authenticated,service_role;
grant all on schema storage to supabase_storage_admin;
grant all on schema auth to supabase_auth_admin;
create function auth.jwt() returns jsonb language sql stable set search_path='' as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
create function auth.uid() returns uuid language sql stable set search_path='' as $$
  select nullif(auth.jwt()->>'sub','')::uuid
$$;
create function auth.role() returns text language sql stable set search_path='' as $$
  select auth.jwt()->>'role'
$$;
create function auth.email() returns text language sql stable set search_path='' as $$
  select auth.jwt()->>'email'
$$;
