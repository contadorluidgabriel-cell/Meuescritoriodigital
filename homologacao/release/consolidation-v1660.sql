-- No record rewrite or permission expansion: align document syntax with the existing broker.
-- A historical account's document is immutable, including if an earlier app version is restored.
set local lock_timeout='5s';
alter table med_security.portal_v16_notice_deliveries
 add constraint portal_v16_notice_document_format_v1660
 check (document_key ~ '^([0-9]{11}|[A-Z0-9]{12}[0-9]{2})$');
alter table med_security.portal_v16_notice_deliveries
 drop constraint portal_v16_notice_deliveries_document_key_check;
create function med_security.portal_v16_keep_document_binding() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.document_key is distinct from old.document_key then
  raise exception 'Portal identity binding cannot be reused' using errcode='23514';
 end if;
 return new;
end
$$;
revoke all on function med_security.portal_v16_keep_document_binding() from public,anon,authenticated,service_role;
create trigger portal_v16_keep_document_binding before update of document_key
 on med_security.portal_v16_accounts for each row
 execute function med_security.portal_v16_keep_document_binding();
