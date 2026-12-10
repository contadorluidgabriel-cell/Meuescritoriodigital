// Standalone static demonstration. Deliberately no live login, network calls, local storage or client data.
const example={client:{name:'Alfa Empresarial LTDA'},finance:[{description:'Honorários de dezembro',competence:'12/2026',due:'15/12/2026',total:400,cash:250,balance:150,status:'Parcial'}],services:[{title:'Regularização empresarial',description:'Aguardando análise do órgão responsável.',progress:60,status:'Em andamento'}],documents:[{title:'Guia de exemplo — não é um documento real'}],notices:[{title:'Documentação mensal',body:'Exemplo de comunicado do escritório.'}]}
const root=document.querySelector('#app'),tabs=[['home','Início'],['finance','Financeiro'],['services','Meus serviços'],['documents','Documentos'],['notices','Comunicados']]
let tab='home'
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const add=(parent,...nodes)=>{parent.append(...nodes);return parent}
const money=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const button=(text,fn,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b}
const card=(...nodes)=>add(el('section',undefined,'card'),...nodes)
const go=t=>{tab=t;render()}
function service(s){const track=el('div',undefined,'track'),bar=el('i');bar.style.width=s.progress+'%';track.append(bar);track.setAttribute('role','progressbar');track.setAttribute('aria-valuenow',s.progress);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-label','Progresso do serviço');return card(el('h2',s.title),el('p',s.description),track,el('small',s.progress+'% · '+s.status,'caption'))}
function render(){root.replaceChildren();add(root,el('h1','Portal do Cliente'),el('p',example.client.name),el('div','Demonstração com dados fictícios. Login e acesso real ainda não estão habilitados.','notice'));const nav=el('nav');nav.setAttribute('aria-label','Seções do portal');for(const [id,label] of tabs){const b=button(label,()=>go(id),'');if(id===tab)b.setAttribute('aria-current','page');nav.append(b)}root.append(nav)
 if(tab==='home'){const c=example.finance[0];root.append(card(el('h2','Honorário em aberto'),el('strong',money(c.balance),'metric'),el('p','Vencimento: '+c.due),button('Consultar financeiro',()=>go('finance'),'primary')));const grid=el('div',undefined,'grid');for(const [id,label,desc] of [['services','Meus serviços','Acompanhe o andamento'],['documents','Documentos','Guias e arquivos publicados'],['notices','Comunicados','Informações do escritório']])grid.append(card(el('h2',label),el('p',desc),button('Consultar '+label.toLowerCase(),()=>go(id))));root.append(grid);root.append(service(example.services[0]))}
 if(tab==='finance'){for(const c of example.finance)root.append(card(el('h2',c.description),el('p','Competência: '+c.competence+' · '+c.status),el('p','Valor: '+money(c.total)),el('p','Recebido: '+money(c.cash)),el('strong','Saldo: '+money(c.balance),'metric')))}
 if(tab==='services')for(const s of example.services)root.append(service(s))
 if(tab==='documents')for(const d of example.documents)root.append(card(el('h2',d.title),el('p','Nenhum arquivo disponível na demonstração.')))
 if(tab==='notices')for(const n of example.notices)root.append(card(el('h2',n.title),el('p',n.body)))
}
render();
