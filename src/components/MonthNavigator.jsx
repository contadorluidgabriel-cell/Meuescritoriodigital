import {useState,useEffect} from 'react'
import {MIN_YEAR,MAX_YEAR,MONTHS,validMonth,monthKey,shiftMonth,withYear,monthLabel} from '../lib/monthNavigation.js'
import './month-navigation.css'
function storageKey(key){try{return 'med-month-view:'+String(localStorage.getItem('med_active_user_id')||'local')+':'+key}catch{return 'med-month-view:local:'+key}}
export function useMonthView(key,initial=monthKey(),allowAll=false){
 const [value,setValue]=useState(()=>{try{const saved=sessionStorage.getItem(storageKey(key));if(validMonth(saved)||allowAll&&saved==='')return saved}catch{}return initial})
 useEffect(()=>{try{sessionStorage.setItem(storageKey(key),value)}catch{}},[key,value])
 function change(next){setValue(old=>{const v=typeof next==='function'?next(old):next;return validMonth(v)||allowAll&&v===''?v:old})}
 return [value,change]
}
export default function MonthNavigator({value,onChange,label='Competência',allowAll=false,current=monthKey()}){
 const active=validMonth(value)?value:current,year=Number(active.slice(0,4)),month=active.slice(5)
 const years=Array.from({length:MAX_YEAR-MIN_YEAR+1},(_,i)=>MIN_YEAR+i)
 const prev=shiftMonth(active,-1),next=shiftMonth(active,1)
 return <div className="med-month-nav" role="group" aria-label={label}><span className="med-month-label">{label}</span><div className="med-month-controls">
 <button type="button" aria-label={label+' · Mês anterior'} title="Mês anterior" disabled={!prev} onClick={()=>onChange(prev)}>‹</button>
 <select aria-label={label+' · Mês'} value={validMonth(value)?month:''} onChange={e=>onChange(e.target.value?String(year)+'-'+e.target.value:'')}>
 {allowAll?<option value="">Todos os meses</option>:null}{MONTHS.map((m,i)=><option key={m} value={String(i+1).padStart(2,'0')}>{m}</option>)}</select>
 <select aria-label={label+' · Ano'} value={year} onChange={e=>onChange(withYear(active,e.target.value))}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select>
 <button type="button" aria-label={label+' · Próximo mês'} title="Próximo mês" disabled={!next} onClick={()=>onChange(next)}>›</button>
 <button type="button" className="med-month-now" disabled={value===current} onClick={()=>onChange(current)}>Mês atual</button>
 </div><span className="med-month-sr" role="status">{monthLabel(value)}</span></div>
}
