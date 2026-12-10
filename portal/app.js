import {createAgenda} from './agenda-view.js';
import {civilToday,shiftMonth,formatDate,monthLabel} from './agenda.mjs';
// Demonstration only. No real accounts, client records or remote APIs.
const today=civilToday(),month=today.slice(0,7);
const example={client:{name:'Alfa Empresarial LTDA',regime:'Simples Nacional',activity:'Comércio varejista (exemplo)',employees:'Sim',office:'Contador Luid Gabriel'},finance:[{id:'demo-honorario',description:'Honorários mensais',competence:month,due:month+'-10',total:400,cash:250,balance:150,status:'Parcial',payments:[{date:month+'-05',amount:250}]},{id:'demo-anterior',description:'Honorários mensais',competence:shiftMonth(month,-1),due:shiftMonth(month,-1)+'-10',total:400,cash:400,balance:0,status:'Quitado',payments:[{date:shiftMonth(month,-1)+'-10',amount:400}]}],services:[{title:'Regularização empresarial',description:'Aguardando análise do órgão responsável.',progress:60,status:'Em andamento'}],documents:[{title:'Guia de exemplo — não é um documento real'}],notices:[{title:'Documentação mensal',body:'Exemplo de comunicado do escritório.'}]};
const tabs=[['home','Início','Início'],['finance','Financeiro','Financeiro'],['services','Meus serviços','Serviços'],['documents','Documentos','Arquivos'],['agenda','Agenda','Agenda'],['company','Minha empresa','Empresa'],['requests','Solicitações','Pedidos'],['notices','Comunicados','Avisos']];
const paths={company:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M9 21v-6h6v6"/>',requests:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 4h8m-8 4h4"/>',agenda:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/>',home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',finance:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',services:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h4"/>',documents:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/>',notices:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',arrow:'<path d="m9 18 6-6-6-6"/>',install:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 6v8m-3-3 3 3 3-3m-5 4h4"/>',check:'<path d="m5 12 4 4L19 6"/>'};
const root=document.querySelector('#app'),nav=document.querySelector('#navigation');
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const add=(parent,...nodes)=>{parent.append(...nodes);return parent};
const money=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function icon(name){const n=document.createElement('span');n.className='icon';n.setAttribute('aria-hidden','true');n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';return n}
const card=(...nodes)=>add(el('section',undefined,'card'),...nodes);
const link=(label,id,cls='action')=>{const a=el('a',undefined,cls);a.href='#'+id;return add(a,el('span',label),icon('arrow'))};
const heading=(label,title,desc)=>add(el('section',undefined,'page-heading'),el('span',label,'eyebrow'),el('h1',title),el('p',desc));
const labelValue=(label,value)=>add(el('div',undefined,'detail'),el('span',label),el('strong',value));
const agenda=createAgenda({el,add,card,heading,link,example,render:()=>render(false)});
const bell=document.querySelector('#notification-bell');
const navLinks=new Map();let financeFilter='all';
for(const [id,label,short] of tabs){const a=el('a',undefined,'nav-item');a.href='#'+id;a.setAttribute('aria-label',label);if(['company','requests','notices'].includes(id))a.classList.add('desktop-extra');add(a,icon(id),el('span',label,'desktop-label'),el('span',short,'mobile-label'));navLinks.set(id,a);if(id==='company')nav.append(el('span','RELACIONAMENTO','nav-group-label'));nav.append(a)}
function service(s){const track=el('div',undefined,'track'),bar=el('i');bar.style.width=Math.max(0,Math.min(100,s.progress))+'%';track.append(bar);track.setAttribute('role','progressbar');track.setAttribute('aria-valuenow',s.progress);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-label','Progresso do serviço');return card(add(el('div',undefined,'row'),el('span','SERVIÇO EM ANDAMENTO','eyebrow'),el('span',s.status,'status')),el('h2',s.title),el('p',s.description),track,el('small',s.progress+'% concluído','caption'))}
function shortcut(id,label,desc){const a=el('a',undefined,'shortcut');a.href='#'+id;return add(a,add(el('span',undefined,'shortcut-icon'),icon(id)),add(el('div'),el('strong',label),el('small',desc)),icon('arrow'))}
function summaryTile(id,label,value,detail){const body=add(el(id?'a':'section',undefined,'summary-tile'),add(el('div',undefined,'summary-copy'),el('span',label,'summary-label'),el('small',detail)),el('strong',value,'summary-value'));if(id){body.href='#'+id;body.prepend(add(el('span',undefined,'summary-icon'),icon(id)))}return body}
function sectionTitle(title,id){const h=el('div',undefined,'section-title');h.append(el('h2',title));if(id)h.append(link('Ver todos',id,'text-link'));return h}
function render(moveFocus=false){const hash=location.hash.slice(1),tab=tabs.some(t=>t[0]===hash)||['notifications','more'].includes(hash)?hash:'home';if(bell){bell.replaceChildren(icon('notices'),el('span','Notificações','bell-label'));if(agenda.unread())bell.append(el('span',String(agenda.unread()),'bell-count'));bell.setAttribute('aria-label','Central de notificações'+(agenda.unread()?' · '+agenda.unread()+' não lidas':''));}for(const [id,a] of navLinks){if(id===tab)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}const more=document.querySelector('.more-button');if(more)more.setAttribute('aria-current', ['more','company','requests','notices'].includes(tab)?'page':'false');root.replaceChildren();
root.dataset.page=tab;const info=add(el('div',undefined,'notice demo-notice'),el('span','Demonstração','demo-indicator'),el('span','Dados fictícios. Acesso real em preparação.'));root.append(info);
if(tab==='home'){
 const welcome=heading('ÁREA DO CLIENTE',example.client.name,'Acompanhe seus compromissos e serviços contábeis.');welcome.append(el('span',monthLabel(month),'period-label'));root.append(welcome);
 const open=example.finance.filter(c=>c.balance>0),c=open[0],openTotal=open.reduce((a,x)=>a+x.balance,0);
 const hero=add(el('section',undefined,'hero'),add(el('div',undefined,'row'),el('span','HONORÁRIOS EM ABERTO','eyebrow'),icon('finance')),el('strong',money(openTotal),'metric'),el('p',c?'Vencimento: '+formatDate(c.due):'Nenhum honorário em aberto'),link('Consultar financeiro','finance','hero-action'));
 const metrics=add(el('div',undefined,'home-metrics'),summaryTile('services','Serviços em andamento',String(example.services.filter(s=>s.status==='Em andamento').length),'Acompanhar progresso'),summaryTile('requests','Solicitações',String(0),'Nenhuma pendência de exemplo'));
 const overview=add(el('div',undefined,'overview-grid'),hero,metrics);
 root.append(overview,sectionTitle('Acesso rápido'));
 const grid=el('div',undefined,'shortcuts');grid.append(shortcut('services','Meus serviços','Acompanhe o andamento'),shortcut('documents','Documentos','Guias e arquivos'),shortcut('notices','Comunicados','Avisos do escritório'),shortcut('company','Minha empresa','Dados cadastrais'));
 root.append(grid);
 const servicePanel=add(el('div',undefined,'dashboard-service'),sectionTitle('Serviço em andamento','services'),service(example.services[0]));
 root.append(add(el('div',undefined,'dashboard-bottom'),agenda.preview(),servicePanel));
 const install=add(el('section',undefined,'install-card'),add(el('div',undefined,'install-copy'),add(el('span',undefined,'install-icon'),icon('install')),add(el('div'),el('h2','Portal no seu celular'),el('p','Adicione o portal à tela inicial.'))));const b=el('button','Como instalar','action install-button');b.type='button';b.addEventListener('click',()=>window.dispatchEvent(new Event('portal-install-request')));install.append(b);root.append(install)
}
if(tab==='finance'){
 root.append(heading('HONORÁRIOS','Financeiro','Consulte cobranças, pagamentos e vencimentos.'));
 const open=example.finance.filter(c=>c.balance>0),paid=example.finance.reduce((sum,c)=>sum+c.cash,0);
 root.append(add(el('div',undefined,'finance-summary'),summaryTile(null,'Saldo em aberto',money(open.reduce((sum,c)=>sum+c.balance,0)),open.length+' cobrança(s)'),summaryTile(null,'Pagamentos registrados',money(paid),'Valores de exemplo')));
 const filters=el('div',undefined,'filter-row');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filtrar cobranças');
 for(const [id,title] of [['all','Todas'],['open','Em aberto'],['paid','Quitadas']]){const b=el('button',title,'filter-button');b.type='button';b.setAttribute('aria-pressed',String(financeFilter===id));b.addEventListener('click',()=>{financeFilter=id;render(false);root.querySelector('.filter-button[aria-pressed=true]')?.focus()});filters.append(b)}
 root.append(sectionTitle('Cobranças'),filters);
 const visible=example.finance.filter(c=>financeFilter==='all'||(financeFilter==='open'?c.balance>0:c.balance===0));
 if(!visible.length)root.append(card(el('p','Nenhuma cobrança neste filtro.')));
 for(const c of visible){
  const status=el('span',c.status,'status '+(c.balance===0?'status-paid':'status-open'));
  const detail=card(add(el('div',undefined,'charge-header'),add(el('div'),el('span','COMPETÊNCIA '+monthLabel(c.competence),'eyebrow'),el('h2',c.description)),status),add(el('div',undefined,'charge-data'),labelValue('Valor total',money(c.total)),labelValue('Valor recebido',money(c.cash)),labelValue('Vencimento',formatDate(c.due))));detail.classList.add('charge-card');
  if(c.balance>0)detail.append(add(el('div',undefined,'balance'),el('span','Saldo em aberto'),el('strong',money(c.balance),'metric')));
  const history=el('details',undefined,'payment-details');history.append(el('summary','Histórico de pagamentos'));for(const p of c.payments||[])history.append(labelValue(formatDate(p.date),money(p.amount)));detail.append(history,el('p','Segunda via de fatura indisponível na demonstração.','caption invoice-note'));root.append(detail)
 }
}
if(tab==='company'){root.append(heading('CADASTRO','Minha empresa','Informações mantidas pelo seu contador.'),card(el('h2',example.client.name),labelValue('Regime tributário',example.client.regime),labelValue('Atividade',example.client.activity),labelValue('Possui funcionários',example.client.employees),labelValue('Escritório responsável',example.client.office),el('p','Cadastro fictício, somente leitura. Alterações reais serão feitas pelo escritório.','caption invoice-note')))}
if(tab==='requests'){root.append(heading('ATENDIMENTO','Solicitações','Acompanhe pendências e pedidos ao escritório.'),card(el('h2','Nenhuma solicitação pendente'),el('p','O envio de pedidos e documentos será disponibilizado quando o acesso real estiver habilitado.')))}
if(tab==='more'){root.append(heading('PORTAL DO CLIENTE','Mais opções','Informações e atalhos do portal.'),add(el('div',undefined,'more-list'),shortcut('company','Minha empresa','Dados cadastrais'),shortcut('requests','Solicitações','Pedidos e pendências'),shortcut('notices','Comunicados','Avisos do escritório'),shortcut('agenda','Agenda','Próximos vencimentos')),card(el('h2','Acesso ao portal'),el('p','A autenticação ainda está em preparação.'),el('a','Visualizar tela de acesso','action')));const a=root.querySelector('.action:last-child');if(a)a.href='./auth-preview.html'}
if(tab==='services'){root.append(heading('MINHA EMPRESA','Meus serviços','Acompanhe o andamento dos serviços solicitados.'));for(const s of example.services)root.append(service(s))}
if(tab==='documents'){root.append(heading('MINHA EMPRESA','Documentos','Guias e arquivos disponibilizados pelo escritório.'));for(const d of example.documents)root.append(card(add(el('div',undefined,'empty-icon'),icon('documents')),el('h2',d.title),el('p','Nenhum arquivo disponível na demonstração.')))}
if(tab==='agenda')agenda.agenda(root);if(tab==='notifications')agenda.notifications(root);
if(tab==='notices'){root.append(heading('MINHA EMPRESA','Comunicados','Informações e orientações do escritório.'));for(const n of example.notices)root.append(card(el('span','COMUNICADO DE EXEMPLO','eyebrow'),el('h2',n.title),el('p',n.body)))}
root.append(el('p','Portal do Cliente · V15.7.1 · demonstração','version'));if(moveFocus){root.focus({preventScroll:true});window.scrollTo(0,0)}}
window.addEventListener('hashchange',()=>{if(location.hash!=='#app')render(true)});render();
