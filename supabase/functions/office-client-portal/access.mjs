export const sections=['finance','services','documents','notices','obligations'];
export const emailKey=v=>typeof v==='string'?v.trim().toLowerCase():'';
export const permissions=v=>Object.fromEntries(sections.map(k=>[k,v?.[k]===true]));
export const isOwner=(user,workspace,membership)=>!!user?.id&&user.app_metadata?.portal_only!==true&&workspace?.owner_user_id===user.id&&membership?.user_id===user.id&&membership?.role==='admin'&&membership?.status==='active';
export const isPortalUser=user=>!!user?.id&&user.app_metadata?.portal_only===true;
export const matchesGrant=(grant,user,client)=>isPortalUser(user)&&!!user.email_confirmed_at&&grant?.status==='active'&&grant.user_id===user.id&&!!emailKey(user.email)&&emailKey(grant.email)===emailKey(user.email)&&!!client?.id&&String(client.id)===String(grant.client_id)&&client.status==='Ativo';
export const publicGrant=g=>({clientId:g.client_id,workspaceId:g.workspace_id,permissions:permissions(g.permissions)});
