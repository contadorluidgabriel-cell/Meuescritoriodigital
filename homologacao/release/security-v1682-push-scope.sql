-- Candidato V16.8.2. Validar em PostgreSQL descartável antes de qualquer aplicação.
-- Não executar em produção sem aprovação específica e conferência das políticas de accounts.
-- A visibilidade da conta é controlada pela RLS existente de portal_v16_accounts.
begin;
alter policy portal_v16_push_runtime on med_security.portal_v16_push_devices
  to med_portal_runtime
  using (exists (
    select 1 from med_security.portal_v16_accounts a
    where a.workspace_id=portal_v16_push_devices.workspace_id
      and a.client_id=portal_v16_push_devices.client_id
  ))
  with check (exists (
    select 1 from med_security.portal_v16_accounts a
    where a.workspace_id=portal_v16_push_devices.workspace_id
      and a.client_id=portal_v16_push_devices.client_id
  ));
commit;
