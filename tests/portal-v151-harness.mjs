export async function runPortalTests(sources,access){
 const logic=new Function(access.replaceAll('export const','const')+'\nreturn {emailKey,isPortalUser,matchesGrant,publicGrant,isOwner,permissions}')();
 const checks=[];
 const assert=(name,v)=>{checks.push({name,pass:!!v})};
 const owner={id:'owner',email:'owner@example.test',app_metadata:{}},a={id:'a',email:'a@example.test',email_confirmed_at:'2026-12-10',app_metadata:{portal_only:true}},b={id:'b',email:'b@example.test',email_confirmed_at:'2026-12-10',app_metadata:{portal_only:true}},member={id:'member',email:'member@example.test',app_metadata:{}};
 const grant=(id,uid,email,w='w')=>({workspace_id:w,client_id:id,user_id:uid,email,status:'active',permissions:{finance:true},updated_at:'2026-12-10'});
 function fixture(){
  const rows={office_workspaces:[{id:'w',owner_user_id:'owner'},{id:'other',owner_user_id:'someone'}],office_members:[{id:'mo',workspace_id:'w',user_id:'owner',email:owner.email,role:'admin',status:'active'},{id:'mm',workspace_id:'w',user_id:'member',email:member.email,role:'member',status:'active'},{id:'reserved',workspace_id:'other',email:'reserved@example.test',status:'invited'}],crm_members:[],office_workspace_snapshots:[{workspace_id:'w',payload:{med_clientes:[{id:'ca',status:'Ativo',secret:'PRIVATE'},{id:'cb',status:'Ativo'},{id:'cc',status:'Ativo'},{id:'cd',status:'Inativo'},{id:'ce',status:'Ativo'}]}}],client_portal_grants:[grant('ca','a',a.email),grant('cb','b',b.email)]};
  const users={owner,a,b,member},mail=[],env={CLIENT_PORTAL_AUTH_ENABLED:'true',SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'secret-test',SUPABASE_ANON_KEY:'anon-test'},control={mailFail:false,revokeOnRead:false,grantReads:0};
  const ok=data=>({data,error:null}),err=()=>({data:null,error:{message:'test error'}});
  function from(name){let filter=[],mode='select',payload,limit=Infinity;const q={select(){return q},eq(k,v){filter.push(r=>r[k]===v);return q},ilike(k,v){const value=v.replace(/\\([\\%_])/g,'$1');filter.push(r=>String(r[k]||'').toLowerCase()===value.toLowerCase());return q},not(k,op,v){filter.push(r=>r[k]!==v&&r[k]!==undefined);return q},limit(n){limit=n;return q},update(v){mode='update';payload=v;return q},insert(v){mode='insert';payload=v;return q},then(resolve,reject){return Promise.resolve(run()).then(resolve,reject)},single(){const r=run();return Promise.resolve(r.error||r.data.length!==1?err():ok(r.data[0]))},maybeSingle(){const r=run();return Promise.resolve(r.error||r.data.length>1?err():ok(r.data[0]||null))}};
   function run(){if(!rows[name])return err();if(name==='client_portal_grants'&&mode==='select'){control.grantReads++;if(control.revokeOnRead&&control.grantReads===2)rows[name][0].status='revoked'}
    let selected=rows[name].filter(r=>filter.every(f=>f(r))).slice(0,limit);
    if(mode==='update')selected=selected.map(r=>Object.assign(r,payload));if(mode==='insert'){const r={...payload};rows[name].push(r);selected=[r]}return ok(selected.map(r=>JSON.parse(JSON.stringify(r))))}
   return q
  }
  const db={from,auth:{getUser:async token=>({data:{user:users[token]||null},error:users[token]?null:{message:'bad token'}}),admin:{getUserById:async id=>({data:{user:users[id]||null},error:users[id]?null:{message:'missing'}}),createUser:async input=>{if(Object.values(users).some(u=>u.email===input.email))return {data:{user:null},error:{message:'exists'}};const u={id:'new'+Object.keys(users).length,...input};users[u.id]=u;return {data:{user:u},error:null}}}}};
  const mailer={auth:{signInWithOtp:async input=>{mail.push(input);return {error:control.mailFail?{message:'smtp failed'}:null}}}};
  const createClient=(url,key)=>key==='secret-test'?db:mailer;
  class MockResponse{constructor(body,options={}){this.body=body;this.status=options.status||200;this.headers=options.headers||{}}async json(){return JSON.parse(this.body)}}
  function handler(n){let h;const Deno={env:{get:k=>env[k]},serve:fn=>{h=fn}};const source=sources[n].replace(/^import .*$/gm,'').replace(/:unknown\b|:any\b/g,'').replace(/(Deno\.env\.get\('[^']+'\))!(?!=)/g,'$1');new Function('Deno','createClient','Response',...Object.keys(logic),source)(Deno,createClient,MockResponse,...Object.values(logic));return h}
  async function call(n,token,input={},method='POST'){const h=handler(n);const r=await h({method,headers:{get:k=>k.toLowerCase()==='authorization'&&token?'Bearer '+token:''},json:async()=>input,text:async()=>JSON.stringify(input)});return {status:r.status,body:r.body?await r.json():null,headers:r.headers}}
  return {rows,users,mail,env,control,call}
 }
 let f=fixture(),r;
 r=await f.call('auth','a');assert('A only sees A',r.status===200&&r.body.grants.length===1&&r.body.grants[0].clientId==='ca');assert('no accounting payload',r.body.dataEnabled===false&&!JSON.stringify(r.body).includes('PRIVATE'));
 r=await f.call('auth','b',{client_id:'ca'});assert('B cannot request A',r.status===200&&r.body.grants.length===1&&r.body.grants[0].clientId==='cb');
 assert('no token denied',(await f.call('auth',null)).status===401);assert('bad token denied',(await f.call('auth','not-a-user')).status===403);assert('internal owner denied at portal',(await f.call('auth','owner')).status===403);
 f.users.a={...a,email_confirmed_at:null};assert('unconfirmed identity denied',(await f.call('auth','a')).status===403);f.users.a=a;
 f.rows.office_workspace_snapshots[0].payload.med_clientes[0].status='Inativo';assert('inactive client denied',(await f.call('auth','a')).status===403);
 f=fixture();f.control.revokeOnRead=true;assert('concurrent revocation denied',(await f.call('auth','a')).status===403);
 f=fixture();f.env.CLIENT_PORTAL_AUTH_ENABLED='false';assert('auth kill switch',(await f.call('auth','a')).status===503);assert('admin kill switch',(await f.call('admin','owner')).status===503);assert('login kill switch',(await f.call('login',null,{email:a.email})).status===503&&f.mail.length===0);
 f=fixture();const input={workspace_id:'w',client_id:'ca',action:'get'};assert('non-owner cannot administer',(await f.call('admin','member',input)).status===403);assert('portal cannot administer',(await f.call('admin','a',input)).status===403);assert('owner cannot cross workspace',(await f.call('admin','owner',{...input,workspace_id:'other'})).status===403);
 r=await f.call('admin','owner',input);assert('owner gets grant',r.status===200&&r.body.grant.user_id==='a');
 r=await f.call('admin','owner',{...input,action:'permissions',permissions:{finance:'true',services:true,admin:true}});assert('strict permission update',r.status===200&&r.body.grant.permissions.finance===false&&r.body.grant.permissions.services===true&&!('admin' in r.body.grant.permissions));
 r=await f.call('admin','owner',{...input,action:'revoke'});assert('revoke grant',r.status===200&&r.body.grant.status==='revoked');assert('revoked token cannot read',(await f.call('auth','a')).status===403);
 f=fixture();r=await f.call('admin','owner',{workspace_id:'w',client_id:'cc',action:'invite',email:'reserved@example.test'});assert('reserved internal email denied',r.status===409&&f.mail.length===0);
 r=await f.call('admin','owner',{workspace_id:'w',client_id:'cd',action:'invite',email:'new@example.test'});assert('inactive company cannot be invited',r.status===409&&f.mail.length===0);
 r=await f.call('admin','owner',{workspace_id:'w',client_id:'cc',action:'invite',email:'new_%@example.test',permissions:{finance:true}});assert('invite creates portal-only user',r.status===200&&f.users[r.body.grant.user_id].app_metadata.portal_only===true);assert('invite uses official redirect and no signup',f.mail.length===1&&f.mail[0].options.shouldCreateUser===false&&f.mail[0].options.emailRedirectTo==='https://portal-cliente-luid-gabriel.vercel.app/');
 r=await f.call('admin','owner',{workspace_id:'w',client_id:'ce',action:'invite',email:a.email});assert('existing portal can get second company',r.status===200&&r.body.grant.user_id==='a');r=await f.call('auth','a');assert('both authorized companies only',r.status===200&&r.body.grants.length===2&&!r.body.grants.some(g=>g.clientId==='cb'));
 f=fixture();f.control.mailFail=true;r=await f.call('admin','owner',{...input,action:'resend'});assert('mail error explicit to admin',r.status===200&&r.body.delivery==='failed');
 f=fixture();r=await f.call('login',null,{email:'unknown@example.test'});assert('unknown email generic no mail',r.status===200&&r.body.ok&&f.mail.length===0);
 r=await f.call('login',null,{email:owner.email});assert('internal email no mail',r.status===200&&f.mail.length===0);
 r=await f.call('login',null,{email:a.email});assert('authorized email sends one link',r.status===200&&f.mail.length===1&&f.mail[0].options.shouldCreateUser===false);
 f.rows.client_portal_grants[0].status='revoked';r=await f.call('login',null,{email:a.email});assert('revoked email no additional mail',r.status===200&&f.mail.length===1);
 assert('no-store headers',r.headers['Cache-Control']==='no-store');
 return checks
}