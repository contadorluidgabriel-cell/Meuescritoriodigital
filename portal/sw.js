// No CacheStorage, no storage of navigation, data, API or documents.
// Fail closed offline: show only a generic, data-free message.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET'||req.mode!=='navigate'||new URL(req.url).origin!==self.location.origin)return;
 event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal indisponível</title><body style="font:16px system-ui;margin:32px;max-width:480px"><h1>Sem conexão</h1><p>Conecte-se à internet para acessar o Portal do Cliente. Nenhum dado do cliente é salvo para acesso offline.</p><p><a href="./">Tentar novamente</a></p></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
