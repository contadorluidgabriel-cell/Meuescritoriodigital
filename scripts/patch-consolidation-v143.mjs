import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path;writeFileSync(p,fn(readFileSync(p,'utf8')))}
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Consolidation anchor missing: '+a.slice(0,150));return s.replace(a,b)}
export function applyConsolidationV143(root){
 edit(root,'src/lib/financeComplete.js',s=>{
   s=replace(s,"    if (normalize(charge.status) === 'cancelado') return\n    chargePayments(charge).forEach(payment => {","    // Canceled commitments still retain actual cash receipts.\n    chargePayments(charge).forEach(payment => {")
   s=replace(s,"      const exists = (office.finance || []).some(row => String(row.recorrenciaId || '') === String(recurrence.id) && String(row.competencia || '') === competence)","      const exists = (office.finance || []).some(row => String(row.competencia || '') === competence && (String(row.recorrenciaId || '') === String(recurrence.id) || recurrence.categoriaId === 'rec-honorarios' && recurrence.clienteId && row.origem === 'recorrente' && String(row.clienteId) === String(recurrence.clienteId))) || (recurrence.categoriaId === 'rec-honorarios' && recurrence.clienteId && receivables.some(row=>row.categoriaId==='rec-honorarios'&&String(row.clienteId)===String(recurrence.clienteId)))")
   return s
 })
 edit(root,'src/components/FinanceCompleteReact.jsx',s=>{
   s=replace(s,'<label>Competência<input type="month" value={competence} onChange={e => setCompetence(e.target.value)} /></label>',"{!['planejamento','parceiros'].includes(tab)?<label>Competência<input type=\"month\" value={competence} onChange={e => setCompetence(e.target.value)} /></label>:null}")
   return s
 })
}
