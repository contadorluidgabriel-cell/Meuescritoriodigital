import { readFileSync, writeFileSync } from 'node:fs'
export function applyFinanceCustomizationV141(root){
  const path=root+'src/components/FinanceCompleteReact.jsx'
  let s=readFileSync(path,'utf8')
  if(s.includes('<FinanceOverviewCustom office='))return
  const start=s.indexOf('<section className="fc-metrics">'),end=s.indexOf('</section>',start)
  if(start<0||end<0)throw Error('Finance overview metrics missing')
  s="import FinanceOverviewCustom from './FinanceOverviewCustom.jsx'\n"+s.slice(0,start)+'<FinanceOverviewCustom office={office} update={update} day={day} competence={competence} enabled={fullFinanceAdmin}>'+s.slice(start+'<section className="fc-metrics">'.length,end)+'</FinanceOverviewCustom>'+s.slice(end+'</section>'.length)
  writeFileSync(path,s)
}
