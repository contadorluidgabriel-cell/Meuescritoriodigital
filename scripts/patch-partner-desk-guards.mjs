import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,file,fn){const path=root+file;const s=readFileSync(path,'utf8');writeFileSync(path,fn(s))}
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Partner desk guard anchor missing: '+a.slice(0,130));return s.replace(a,b)}
export function applyPartnerDeskGuards(root){
  edit(root,'src/components/FinanceProReact.jsx',s=>{
    s=replace(s,"if (currentCharge?.compartilhadoAcertoPagamento)","if (currentCharge?.compartilhadoAcertoPagamento || (currentCharge?.compartilhadoAcertos || []).some(r=>!r.voidedAt))")
    s=replace(s,"    if (!editingShared) return","    if (!editingShared) return\n    if ((finance.find(c=>String(c.id)===String(editingShared))?.compartilhadoAcertos||[]).some(r=>!r.voidedAt)) { setNotice('Corrija o acerto em Parceiros antes de alterar a divisão.'); setEditingShared(''); return }")
    s=replace(s,"Valores entram aqui após o cliente quitar a cobrança e saem quando o acerto é liquidado.","Valores proporcionais aos recebimentos efetivos do cliente. Registre os acertos em Financeiro → Parceiros.")
    s=replace(s,"{shared ? <button type=\"button\" onClick={() => setEditingShared(String(charge.id))}>Divisão</button> : null}","{shared ? <button type=\"button\" disabled={(charge.compartilhadoAcertos||[]).some(r=>!r.voidedAt)} title={(charge.compartilhadoAcertos||[]).some(r=>!r.voidedAt)?'Divisão protegida por acertos registrados':''} onClick={() => setEditingShared(String(charge.id))}>Divisão</button> : null}")
    return s
  })
  // Old division editor remains for configuration and legacy reconciliation, but must not post a second settlement for the new ledger.
  edit(root,'src/components/SharedFinanceEditor.jsx',s=>{
    s=replace(s,"    const normalized = normalizeSharedCharge(draft, client)","    if ((charge?.compartilhadoAcertos || []).some(r=>!r.voidedAt)) { setError('Use Financeiro → Parceiros para corrigir acertos individuais.'); return }\n    if (receiver !== 'CadaUm' && draft.compartilhadoAcertoStatus === SETTLEMENT_DONE && (charge?.compartilhadoAcertoStatus !== SETTLEMENT_DONE || Array.isArray(charge?.compartilhadoAcertos))) { setError('Registre novos acertos em Financeiro → Parceiros.'); return }\n    const normalized = normalizeSharedCharge(draft, client)")
    return s
  })
}
