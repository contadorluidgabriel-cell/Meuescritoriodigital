import {readFileSync,writeFileSync} from 'node:fs'
const replace=(s,a,b)=>{if(!s.includes(a))throw Error('Client center anchor: '+a.slice(0,140));return s.replace(a,b)}
export function applyClientCenterV1471(root){
 const path=root+'src/components/ClientsReact.jsx';let s=readFileSync(path,'utf8');if(s.includes('MED_CLIENT_CENTER_V1471'))return
 s="import ClientCenter from './ClientCenter.jsx'\nimport PortalAccessDirectory from './PortalAccessDirectory.jsx'\nimport PortalNoticeCenter from './PortalNoticeCenter.jsx'\n"+s
 s=replace(s,'return <div className="react-module-page client-page-v147">','return <div className="react-module-page client-page-v147">{!details?<>' )
 s=replace(s,'    <section className="react-module-card">','    <PortalAccessDirectory access={access} clients={office.clients} onSelect={setDetails}/>\n    <PortalNoticeCenter access={access}/>\n    <section className="react-module-card">')
 s=replace(s,'    {editing ? <Modal','    </>:null}\n    {editing ? <Modal')
 s=replace(s,'<ClientDetails client={(office.clients||[]).find(c=>String(c.id)===String(details.id))||details}','<ClientDetails key={details.id} previous={rows[rows.findIndex(c=>String(c.id)===String(details.id))-1]} next={rows.findIndex(c=>String(c.id)===String(details.id))>=0?rows[rows.findIndex(c=>String(c.id)===String(details.id))+1]:null} onSwitch={setDetails} client={(office.clients||[]).find(c=>String(c.id)===String(details.id))||details}')
 s=replace(s,'{details ? <ClientDetails','{details && (office.clients||[]).some(c=>String(c.id)===String(details.id)) ? <ClientDetails')
 s=replace(s,'{ setDetails(null); openEdit((office.clients||[]).find(c=>String(c.id)===String(details.id))||details) }','{ openEdit((office.clients||[]).find(c=>String(c.id)===String(details.id))||details) }')
 s=replace(s,'function ClientDetails({ client, update, office,','function ClientDetails({ client, update, office, previous, next, onSwitch,')
 const start=s.indexOf('function ClientDetails('),a=s.indexOf('  return <Modal',start),b=s.indexOf('\nfunction DetailList',a)
 if(a<0||b<a)throw Error('client detail body')
 const old=s.slice(a,b),responsibility=old.match(/<ClientPrimaryResponsible[^>]*\/>/)?.[0]||'null',followup=old.match(/<FollowUpLinked[^>]*\/>/)?.[0]||'null'
 s=s.slice(0,a)+`  return <ClientCenter access={access} client={client} tasks={tasks} processes={processes} obligations={obligations} charges={charges} financeTotals={financeTotals} outsourcing={outsourcing} partnerNames={clientPartners.map(p=>p.nome||p.razao).filter(Boolean).join(', ')} update={update} previous={previous} next={next} onSwitch={onSwitch} onClose={onClose} onEdit={onEdit} onOpenTasks={onOpenTasks} onNewProcess={onNewProcess} onOpenProcess={onOpenProcess} onOpenFinance={onOpenFinance} responsibility={${responsibility}} followup={${followup}}/>\n}\n`+s.slice(b)
 // Avoid leaving a blank list if a selected record disappears during refresh.
 s=replace(s,'{!details?<>','{!details||!(office.clients||[]).some(c=>String(c.id)===String(details.id))?<>')
 writeFileSync(path,'// MED_CLIENT_CENTER_V1471\n'+s)
}
