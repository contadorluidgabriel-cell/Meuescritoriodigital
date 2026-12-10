import {readFileSync,writeFileSync} from 'node:fs'
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('Client V14.7 anchor missing: '+a.slice(0,160));return s.replace(a,b)}
export function applyClientV147(root){
 const path=root+'src/components/ClientsReact.jsx';let s=readFileSync(path,'utf8');if(s.includes('MED_CLIENT_V147'))return
 s="import {clientMatchesSearch,clientProfileError,clientFinanceTotals,clientObligations,activeClientProcesses} from '../lib/clientProfile.js'\nimport {paymentSummary,effectiveChargeStatus} from '../lib/financePro.js'\nimport ClientHistory from './ClientHistory.jsx'\nimport '../client-v147.css'\n"+s
 s=replace(s,"  const obligations = office.obligations.filter(item => (item.clientes || []).some(link => String(link.clienteId) === clientId))","  const obligations = clientObligations(office,clientId)")
 const a=s.indexOf('  const financeTotals = charges.reduce('),b=s.indexOf('  const canCharge',a)
 if(a<0||b<a)throw Error('client totals anchor')
 s=s.slice(0,a)+"  const financeTotals=clientFinanceTotals(charges,today())\n"+s.slice(b)
 s=replace(s,"processes.filter(item => !/conclu/i.test(item.status)).length","activeClientProcesses(processes).length")
 s=replace(s,"<strong>{money(charge.valor)}</strong>","<div><strong>{money(paymentSummary(charge).receivedCash)} recebido</strong><small>{money(effectiveChargeStatus(charge,today())==='Cancelado'?0:paymentSummary(charge).balance)} a receber</small></div>")
 s=replace(s,"const matchesQuery = !query || normalize(`${clientName(client)} ${client.fantasia || ''} ${client.documento || ''} ${documentDigits(client.documento)} ${client.id}`).includes(normalize(query))","const matchesQuery = clientMatchesSearch(client,query)")
 s=replace(s,'onClick={() => setClientView(id)}','onClick={() => {setClientView(id);setQuery(\'\')}}')
 s=replace(s,'<div className="react-module-page">','<div className="react-module-page client-page-v147">')
 s=replace(s,"    const normalizedDocument = documentDigits(editing.documento)","    const previous=(office.clients||[]).find(c=>String(c.id)===String(editing.id))\n    const profileError=clientProfileError(editing,previous);if(profileError){setError(profileError);return}\n    const normalizedDocument = documentDigits(editing.documento)")
 s=replace(s,"client.id !== editing.id && documentDigits(client.documento)","String(client.id) !== String(editing.id) && documentDigits(client.documento)")
 s=replace(s,"if (isNew && client.tipo === 'PJ' && selectedTemplates.size)","if (isNew && client.status!=='Inativo' && client.tipo === 'PJ' && selectedTemplates.size)")
 s=replace(s,"const shouldCreateServices = isNew && editing.tipo === 'PF'","const shouldCreateServices = isNew && editing.status!=='Inativo' && editing.tipo === 'PF'")
 s=replace(s,"    update(draft => {\n      draft.clients = isNew ?","    if(previous?.status==='Inativo'&&client.status==='Ativo'){if(previous.dataSaida)client.comunicacoes=[...(client.comunicacoes||[]),{id:uid('atend'),data:previous.dataSaida,tipo:'Saída registrada',texto:previous.motivoSaida||'Saída anterior'}];client.dataSaida='';client.motivoSaida=''}\n    update(draft => {\n      draft.clients = isNew ?")
 s=replace(s,"  function setClientType(type) {","  function setClientType(type) { if(editing?.id&&editing.tipo!==type){setError('O tipo do cadastro existente não pode ser alterado. Cadastre outra pessoa ou empresa se necessário.');return}")
 s=replace(s,'<select value={editing.tipo} onChange={event => setClientType(event.target.value)}>','<select disabled={Boolean(editing.id)} value={editing.tipo} onChange={event => setClientType(event.target.value)}>')
 s=replace(s,'<ClientDetails client={details} office={office}','<ClientDetails client={(office.clients||[]).find(c=>String(c.id)===String(details.id))||details} update={update} office={office}')
 s=replace(s,'openEdit(details) }}','openEdit((office.clients||[]).find(c=>String(c.id)===String(details.id))||details) }}')
 s=replace(s,'function ClientDetails({ client, office,','function ClientDetails({ client, update, office,')
 s=replace(s,"['tasks','Tarefas']","['tasks','Tarefas'],['history','Histórico']")
 s=replace(s,'    <div className="client-summary">','    <div className="client-details-v147"><div className="client-summary">')
 const detailEnd=s.indexOf('  </Modal>',s.indexOf('function ClientDetails('));if(detailEnd<0)throw Error('client details closing anchor');s=s.slice(0,detailEnd)+"    {tab==='history'?<ClientHistory client={client} tasks={tasks} processes={processes} charges={charges} update={update}/>:null}</div>\n"+s.slice(detailEnd)
 for(const [a,b] of [['<span>{formatDocument(client.documento, client.tipo)','<span data-label="CPF/CNPJ">{formatDocument(client.documento, client.tipo)'],['<span>{client.tributacao','<span data-label="Tributação">{client.tributacao'],["<span>{(client.departamentos","<span data-label=\"Departamentos\">{(client.departamentos"],['<span>{client.relacionamento}','<span data-label="Relacionamento">{client.relacionamento}']])s=replace(s,a,b)
 writeFileSync(path,'// MED_CLIENT_V147\n'+s)
}
