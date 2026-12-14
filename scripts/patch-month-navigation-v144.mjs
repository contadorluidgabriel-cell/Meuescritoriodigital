import {readFileSync,writeFileSync} from 'node:fs'
function edit(root,path,fn){const p=root+path;writeFileSync(p,fn(readFileSync(p,'utf8')))}
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Month navigation anchor missing: '+a.slice(0,160));return s.replace(a,b)}
export function applyMonthNavigationV144(root){
 edit(root,'src/components/FinanceCompleteReact.jsx',s=>{
  s="import MonthNavigator,{useMonthView} from './MonthNavigator.jsx'\nimport {monthBounds,automaticFinanceMonth} from '../lib/monthNavigation.js'\n"+s
  s=replace(s,"const [competence, setCompetence] = useState(currentMonth)","const [competence, setCompetence] = useMonthView('finance-main',currentMonth())")
  s=replace(s,"if (tab === 'planejamento' || !(office.financeRecurrences || []).some(item => item.ativo !== false)) return","if (!fullFinanceAdmin || !automaticFinanceMonth(competence,day,tab) || !(office.financeRecurrences || []).some(item => item.ativo !== false)) return")
  s=replace(s,"const generated = buildRecurringEntries(office, competence, prefix => uid(prefix))","const generated = buildRecurringEntries(office, competence, prefix => uid(prefix))")
  s=replace(s,"      draft.finance = [...(draft.finance || []), ...generated.receivables]\n      draft.financePayables = [...(draft.financePayables || []), ...generated.payables]","      const fresh=buildRecurringEntries(draft,competence,prefix=>uid(prefix))\n      draft.finance = [...(draft.finance || []), ...fresh.receivables]\n      draft.financePayables = [...(draft.financePayables || []), ...fresh.payables]")
  s=replace(s,"cashFlowByDay(office, { start: `${competence}-01`, end: `${competence}-31` })","cashFlowByDay(office, monthBounds(competence))")
  s=replace(s,"{!['planejamento','parceiros'].includes(tab)?<label>Competência<input type=\"month\" value={competence} onChange={e => setCompetence(e.target.value)} /></label>:null}","{!['planejamento','parceiros','receber','config'].includes(tab)?<MonthNavigator label={['movimentos','fluxo'].includes(tab)?'Mês do caixa':'Competência'} value={competence} onChange={setCompetence}/>:null}")
  s=replace(s,"<FinanceProReact office={office} update={update} sync={sync}","<FinanceProReact selectedCompetence={competence} onCompetenceChange={setCompetence} office={office} update={update} sync={sync}")
  s=replace(s,"<FinancePlanning office={office} update={update}/>","<FinancePlanning office={office} update={update} period={competence} onPeriodChange={setCompetence}/>")
  s=replace(s,"  function closeMonth() {","  function generateSelectedRecurrences(){\n    if(!fullFinanceAdmin)return\n    const rows=buildRecurringEntries(office,competence,prefix=>uid(prefix)),count=rows.receivables.length+rows.payables.length\n    if(!count){setNotice('Nenhum lançamento recorrente pendente neste mês.');return}\n    if(!window.confirm('Gerar '+count+' lançamento(s) recorrente(s) para '+monthLabel(competence)+'?'))return\n    update(draft=>{const fresh=buildRecurringEntries(draft,competence,prefix=>uid(prefix));draft.finance=[...(draft.finance||[]),...fresh.receivables];draft.financePayables=[...(draft.financePayables||[]),...fresh.payables]});setNotice('Recorrências geradas para '+monthLabel(competence)+'.')\n  }\n  function closeMonth() {")
  // Put explicit action alongside the navigation rather than creating records by browsing.
  s=replace(s,"<MonthNavigator label={['movimentos','fluxo'].includes(tab)?'Mês do caixa':'Competência'} value={competence} onChange={setCompetence}/>","<div className=\"med-month-actions\"><MonthNavigator label={['movimentos','fluxo'].includes(tab)?'Mês do caixa':'Competência'} value={competence} onChange={setCompetence}/>{fullFinanceAdmin&&competence!==currentMonth()&&(office.financeRecurrences||[]).some(r=>r.ativo!==false)?<button type=\"button\" onClick={generateSelectedRecurrences}>Gerar recorrências do mês</button>:null}</div>")
  s=s.replace(/buildRecurringEntries\((office|draft),\s*competence,\s*prefix\s*=>\s*uid\(prefix\)\)/g,'buildRecurringEntries($1, competence)')
  return s
 })
 edit(root,'src/components/FinanceProReact.jsx',s=>{
  s="import MonthNavigator,{useMonthView} from './MonthNavigator.jsx'\nimport {validMonth} from '../lib/monthNavigation.js'\n"+s
  s=replace(s,"export default function FinanceProReact({ office, update, sync,","export default function FinanceProReact({ selectedCompetence,onCompetenceChange, office, update, sync,")
  s=replace(s,"const [competence, setCompetence] = useState(currentCompetence), [status, setStatus]","const [localCompetence,setLocalCompetence]=useMonthView('finance-receivable',currentCompetence(),true),[allMonths,setAllMonths]=useState(false)\n  const competence=onCompetenceChange?(allMonths?'':selectedCompetence):localCompetence\n  function setCompetence(v){if(v!==''&&!validMonth(v))return;if(onCompetenceChange){setAllMonths(v==='');if(v)onCompetenceChange(v)}else setLocalCompetence(v)}\n  const [status, setStatus]")
  s=replace(s,'<label><span>Competência</span><input type="month" value={competence} onInput={event => setCompetence(event.currentTarget.value)} onChange={event => setCompetence(event.target.value)} /></label>','<MonthNavigator label="Competência" value={competence} onChange={setCompetence} allowAll/>')
  s=replace(s,"const billingVariation = previous.billed > 0 ?","const billingVariation = competence && previous.billed > 0 ?")
  s=replace(s,"{billingVariation == null ? 'Sem base no mês anterior'","{!competence?'Todas as competências':billingVariation == null ? 'Sem base no mês anterior'")
  s=replace(s,"setClientFilter(''); setPartnerFilter(''); setCompetence(''); setStatus(''); setQuery('')","setClientFilter(''); setPartnerFilter(''); setStatus(''); setQuery('')")
  s=s.replace(/, makeId: \(\) => uid\('fin'\)(?=\s*\}\))/g,'')
  return s
 })
 edit(root,'src/components/TasksReactBase.jsx',s=>{
  s="import MonthNavigator,{useMonthView} from './MonthNavigator.jsx'\nimport {taskMatchesMonth} from '../lib/monthNavigation.js'\n"+s
  s=replace(s,"const [competenciaFilter, setCompetenciaFilter] = useState(() => { const now = new Date(); return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') })","const [competenciaFilter, setCompetenciaFilter] = useMonthView('tasks-competence',undefined,true)")
  s=replace(s,"const [historyCompetencia, setHistoryCompetencia] = useState('')","const [historyCompetencia, setHistoryCompetencia] = useMonthView('tasks-history-competence','',true)")
  s=replace(s,"(!task.usaCompetencia || String(task.competencia || '') === competenciaFilter)","taskMatchesMonth(task,competenciaFilter)")
  s=replace(s,'<input type="month" value={competenciaFilter} onChange={event => { const value = event.target.value; if (value) setCompetenciaFilter(value) }} aria-label="Filtrar por competência" title="Filtrar por competência" />','<MonthNavigator label="Competência das tarefas" value={competenciaFilter} onChange={setCompetenciaFilter} allowAll/>')
  s=replace(s,"if (!completedWithinPeriod(task)) return false","if (!historyCompetencia && !completedWithinPeriod(task)) return false")
  s=replace(s,'<select value={historyPeriod} onChange={event => setHistoryPeriod(event.target.value)}>','<select value={historyCompetencia?\'0\':historyPeriod} onChange={event => {setHistoryCompetencia(\'\');setHistoryPeriod(event.target.value)}}>')
  s=replace(s,'<input type="month" value={historyCompetencia} onChange={event => setHistoryCompetencia(event.target.value)} aria-label="Competência do histórico" title="Filtrar histórico por competência" />','<MonthNavigator label="Competência do histórico" value={historyCompetencia} onChange={setHistoryCompetencia} allowAll/>')
  return s
 })
 edit(root,'src/components/ObligationsWorkspace.jsx',s=>{
  s="import MonthNavigator,{useMonthView} from './MonthNavigator.jsx'\nimport {obligationMatchesMonth} from '../lib/monthNavigation.js'\n"+s
  s=replace(s,"const [tab, setTab] = useState('pending')","const [tab, setTab] = useState('pending')\n  const [openMonth,setOpenMonth]=useMonthView('obligation-due-month','',true),[historyMonth,setHistoryMonth]=useMonthView('obligation-completion-month','',true)")
  s=replace(s,"const matchingRows = useMemo(() => (office.obligations || []).filter(matchesSearch), [matchesSearch, office.obligations])","const matchingRows = useMemo(() => (office.obligations || []).filter(matchesSearch).filter(item=>obligationMatchesMonth(item,tab==='completed'?historyMonth:openMonth,tab==='completed'?'history':'open')), [matchesSearch, office.obligations,tab,historyMonth,openMonth])")
  s=replace(s,'<div className="obligation-filters">','<div className="obligation-filters"><MonthNavigator label={tab===\'completed\'?\'Mês da conclusão\':\'Mês do vencimento\'} value={tab===\'completed\'?historyMonth:openMonth} onChange={tab===\'completed\'?setHistoryMonth:setOpenMonth} allowAll/>')
  s=s.replace("onClick={() => setTab('completed')}><small>Concluídas no mês","onClick={() => {setHistoryMonth(today().slice(0,7));setTab('completed')}}><small>Concluídas no mês")
  return s
 })
}
