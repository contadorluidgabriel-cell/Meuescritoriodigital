-- Execute only within a transaction and ROLLBACK, synthetic identities.
create temp table portal155_results(test text,passed boolean) on commit drop; grant insert on portal155_results to authenticated;
insert into auth.users(id,email,aud,role,raw_app_meta_data,raw_user_meta_data,email_confirmed_at) values
('f1550000-0000-4000-8000-000000000001','med155-owner-a@example.invalid','authenticated','authenticated','{}','{}',now()),
('f1550000-0000-4000-8000-000000000002','med155-owner-b@example.invalid','authenticated','authenticated','{}','{}',now()),
('f1550000-0000-4000-8000-000000000003','med155-portal@example.invalid','authenticated','authenticated','{"portal_only":true}','{}',now()),
('f1550000-0000-4000-8000-000000000004','med155-collab@example.invalid','authenticated','authenticated','{}','{}',now());
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values ('f1550000-0000-4000-8000-000000000011','f1550000-0000-4000-8000-000000000001',now(),now(),'aal1'),('f1550000-0000-4000-8000-000000000012','f1550000-0000-4000-8000-000000000002',now(),now(),'aal1'),('f1550000-0000-4000-8000-000000000013','f1550000-0000-4000-8000-000000000003',now(),now(),'aal1'),('f1550000-0000-4000-8000-000000000014','f1550000-0000-4000-8000-000000000004',now(),now(),'aal1');
insert into public.office_workspaces(id,name,owner_user_id) values('f1550000-0000-4000-8000-000000000021','TEST A','f1550000-0000-4000-8000-000000000001'),('f1550000-0000-4000-8000-000000000022','TEST B','f1550000-0000-4000-8000-000000000002');
insert into public.office_members(workspace_id,user_id,email,role,status) values ('f1550000-0000-4000-8000-000000000021','f1550000-0000-4000-8000-000000000001','med155-owner-a@example.invalid','admin','active'),('f1550000-0000-4000-8000-000000000022','f1550000-0000-4000-8000-000000000002','med155-owner-b@example.invalid','admin','active'),('f1550000-0000-4000-8000-000000000021','f1550000-0000-4000-8000-000000000004','med155-collab@example.invalid','collaborator','active');
insert into public.office_workspace_snapshots(workspace_id,payload) values('f1550000-0000-4000-8000-000000000021','{"med_clientes":[{"id":"same","status":"Ativo"},{"id":"inactive","status":"Inativo"}]}'),('f1550000-0000-4000-8000-000000000022','{"med_clientes":[{"id":"same","status":"Ativo"}]}');
insert into public.crm_workspaces(id,name) values('f1550000-0000-4000-8000-000000000031','TEST CRM');
do $$ begin
 begin insert into public.office_members(workspace_id,user_id,email,role,status) values('f1550000-0000-4000-8000-000000000021','f1550000-0000-4000-8000-000000000003','med155-portal@example.invalid','collaborator','active');insert into portal155_results values('portal membership denied',false);exception when insufficient_privilege then insert into portal155_results values('portal membership denied',true);end;
 begin insert into public.office_members(workspace_id,email,role,status) values('f1550000-0000-4000-8000-000000000021','MED155-PORTAL@example.invalid','collaborator','invited');insert into portal155_results values('portal email invite denied',false);exception when insufficient_privilege then insert into portal155_results values('portal email invite denied',true);end;
 begin insert into public.office_workspaces(name,owner_user_id) values('Forbidden','f1550000-0000-4000-8000-000000000003');insert into portal155_results values('portal office ownership denied',false);exception when insufficient_privilege then insert into portal155_results values('portal office ownership denied',true);end;
 begin insert into public.crm_members(workspace_id,user_id,role) values('f1550000-0000-4000-8000-000000000031','f1550000-0000-4000-8000-000000000003','admin');insert into portal155_results values('portal CRM membership denied',false);exception when insufficient_privilege then insert into portal155_results values('portal CRM membership denied',true);end;
end $$;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
insert into portal155_results values('owner initial empty',public.med_portal_draft('get','f1550000-0000-4000-8000-000000000021','same')->'grant'='null'::jsonb);
insert into portal155_results values('owner saves draft only',public.med_portal_draft('save','f1550000-0000-4000-8000-000000000021','same','A@example.invalid','{"finance":true,"documents":"true"}')->'grant'->>'status'='draft');
insert into portal155_results values('strict permissions and gate off',public.med_portal_draft('get','f1550000-0000-4000-8000-000000000021','same') @> '{"grant":{"email":"a@example.invalid","permissions":{"finance":true,"documents":false,"services":false,"notices":false}},"dataEnabled":false}');
do $$ begin
 begin perform public.med_portal_draft('get','f1550000-0000-4000-8000-000000000022','same');insert into portal155_results values('foreign office denied',false);exception when insufficient_privilege then insert into portal155_results values('foreign office denied',true);end;
 begin perform public.med_portal_draft('activate','f1550000-0000-4000-8000-000000000021','same');insert into portal155_results values('activation denied',false);exception when insufficient_privilege then insert into portal155_results values('activation denied',true);end;
 begin perform public.med_portal_draft('save','f1550000-0000-4000-8000-000000000021','inactive','a@example.invalid','{}');insert into portal155_results values('inactive client denied',false);exception when raise_exception then insert into portal155_results values('inactive client denied',true);end;
 begin perform 1 from public.client_portal_grants;insert into portal155_results values('direct grant read denied',false);exception when insufficient_privilege then insert into portal155_results values('direct grant read denied',true);end;
 begin insert into public.client_portal_publications(workspace_id,client_id,kind,title) values('f1550000-0000-4000-8000-000000000021','same','notice','Test');insert into portal155_results values('direct publication denied',false);exception when insufficient_privilege then insert into portal155_results values('direct publication denied',true);end;
end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000002","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000012"}',true);
set local role authenticated;
insert into portal155_results values('same client id other office empty',public.med_portal_draft('get','f1550000-0000-4000-8000-000000000022','same')->'grant'='null'::jsonb);
insert into portal155_results values('other owner independent save',public.med_portal_draft('save','f1550000-0000-4000-8000-000000000022','same','b@example.invalid','{}')->'grant'->>'email'='b@example.invalid');
reset role;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000004","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000014"}',true);
set local role authenticated;
do $$ begin begin perform public.med_portal_draft('get','f1550000-0000-4000-8000-000000000021','same');insert into portal155_results values('collaborator denied',false);exception when insufficient_privilege then insert into portal155_results values('collaborator denied',true);end;end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000003","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000013"}',true);
set local role authenticated;
do $$ begin begin perform public.med_portal_draft('get','f1550000-0000-4000-8000-000000000021','same');insert into portal155_results values('external user admin denied',false);exception when insufficient_privilege then insert into portal155_results values('external user admin denied',true);end;end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000099"}',true);
set local role authenticated;
do $$ begin begin perform public.med_portal_draft('get','f1550000-0000-4000-8000-000000000021','same');insert into portal155_results values('missing session denied',false);exception when insufficient_privilege then insert into portal155_results values('missing session denied',true);end;end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"f1550000-0000-4000-8000-000000000001","role":"authenticated","session_id":"f1550000-0000-4000-8000-000000000011"}',true);
set local role authenticated;
insert into portal155_results values('revocation clears permissions',public.med_portal_draft('revoke','f1550000-0000-4000-8000-000000000021','same') @> '{"grant":{"status":"revoked","permissions":{"finance":false,"services":false,"documents":false,"notices":false}}}');
reset role;
insert into portal155_results select 'other office unchanged',count(*)=1 from public.client_portal_grants where workspace_id='f1550000-0000-4000-8000-000000000022' and email='b@example.invalid' and status='draft';
insert into portal155_results select 'no active grants created',count(*)=0 from public.client_portal_grants where status='active';
insert into portal155_results select 'anonymous RPC denied',not has_function_privilege('anon','public.med_portal_draft(text,uuid,text,text,jsonb)','EXECUTE');
select * from portal155_results order by test;
