-- V15.3: private server tables. RLS is already enabled, no client policy exists.
revoke all on table public.office_audit_log, public.office_invite_links, public.office_members, public.office_user_workspace_preferences, public.office_workspace_snapshots, public.office_workspaces, public.todoist_workspace_config from public, anon, authenticated;
-- Push client access remains authenticated and owner-scoped; remove unused anonymous privileges.
revoke all on table public.office_push_preferences, public.office_push_subscriptions from public, anon;
