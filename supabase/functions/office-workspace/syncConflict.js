// Apply optimistic preconditions against the membership-filtered state. Never expose other members' data.
const keys={clients:'med_clientes',linkedCompanies:'med_cnpjs_vinculados',partners:'med_parceiros_trabalho',tasks:'med_tarefas',taskTemplates:'med_tarefas_modelos',processes:'med_processos',obligations:'med_obrigacoes',processModels:'med_processos_modelos',finance:'med_financeiro',financeAccounts:'med_financeiro_contas',financePayables:'med_financeiro_pagar',financeMovements:'med_financeiro_movimentos',financeCategories:'med_financeiro_categorias',financeRecurrences:'med_financeiro_recorrencias',financeClosings:'med_financeiro_fechamentos',financeCollectionEvents:'med_financeiro_cobrancas_eventos',financeConfig:'med_financeiro_configuracoes',settings:'med_configuracoes',departments:'med_departamentos',ui:'med_preferencias',history:'med_historico_painel',meta:'med_meta',lastBackup:'med_last_backup'}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k)
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
const equal=(a,b)=>JSON.stringify(canonical(a??null))===JSON.stringify(canonical(b??null))
const keyOf=(name,r)=>String(name==='departments'?r?.name:name==='financeClosings'?r?.competencia||r?.id:r?.id||'')
const conflict=name=>{throw Error('CONFLITO_MED: '+name+' foi alterado em outro acesso. Dados locais preservados; confira antes de salvar novamente.')}
export function reconcileGuardedPatch(visible={},patch={}){
 const result=structuredClone(patch||{})
 for(const [name,change] of Object.entries(result)){
  if(!own(keys,name)||!change||typeof change!=='object')continue
  const current=visible[keys[name]]
  if(Array.isArray(change.expected)){
   const expected=new Map(change.expected.map(e=>[String(e.key),e.record??null]))
   const records=new Map((Array.isArray(current)?current:[]).map(r=>[keyOf(name,r),r]))
   change.upserts=(change.upserts||[]).map(incoming=>{
    const id=keyOf(name,incoming),now=records.get(id)||null
    if(!expected.has(id))conflict(name)
    const before=expected.get(id)
    if(equal(now,before)||equal(now,incoming))return incoming
    // Only non-overlapping top-level task edits merge. Financial and nested changes require review.
    if(name!=='tasks'||!before||!now)conflict(name)
    const merged=structuredClone(now)
    for(const k of new Set([...Object.keys(before),...Object.keys(incoming)])){
     if(['__proto__','prototype','constructor'].includes(k))continue
     if(equal(before[k],incoming[k]))continue
     if(!equal(before[k],now[k])&&!equal(now[k],incoming[k]))conflict(name)
     if(own(incoming,k))merged[k]=incoming[k];else delete merged[k]
    }
    return merged
   })
   for(const raw of change.deletes||[]){const id=String(raw),now=records.get(id)||null;if(!expected.has(id)||now&&!equal(now,expected.get(id)))conflict(name)}
   delete change.expected
  }else if(own(change,'expectedValue')){
   if(current!==undefined&&!equal(current,change.expectedValue)&&!equal(current,change.replace))conflict(name)
   delete change.expectedValue
  }
 }
 return result
}
