// Calendar dates are civil ISO dates. All arithmetic is in UTC, never parsed in local time.
// General rules reviewed 2026-12-10. For actual clients require a verified jurisdiction/calendar
// and per-competence exception review. This demo is not a statutory calendar.
export const rules={
 salary:{label:'5º dia útil — salários',category:'Trabalhista',rule:'CLT, art. 459, § 1º; sábado conta como dia útil, domingos e feriados não.',source:'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm'},
 dasMei:{label:'DAS-MEI',category:'Tributário',rule:'Dia 20 do mês seguinte à competência; prorrogação se não houver expediente bancário.',source:'https://www8.receita.fazenda.gov.br/SimplesNacional/Servicos/Grupo.aspx?grp=8&id=16'},
 das:{label:'DAS — Simples Nacional',category:'Tributário',rule:'Dia 20 do mês seguinte à competência; prorrogação se não houver expediente bancário.',source:'https://www.gov.br/pt-br/servicos/declarar-apuracoes-mensais-do-simples-nacional'},
 fgts:{label:'FGTS mensal',category:'Trabalhista',rule:'Dia 20 do mês seguinte à competência; antecipação se não houver expediente bancário.',source:'https://www.gov.br/pt-br/servicos/emissao-de-guia-para-recolhimento-do-fgts-atraves-do-fgts-digital'},
 dae:{label:'DAE eSocial — MEI empregador',category:'Trabalhista',rule:'Dia 20 do mês seguinte à competência, antecipado quando não houver expediente bancário.',source:'https://www.gov.br/esocial/pt-br/microempreendedor-individual/manual-web-mei/'}
};
const pad=n=>String(n).padStart(2,'0');
const parse=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Data inválida');const d=new Date(s+'T12:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('Data inválida');return d};
const iso=d=>d.toISOString().slice(0,10);
export const addDays=(s,n)=>{const d=parse(s);d.setUTCDate(d.getUTCDate()+n);return iso(d)};
export const diffDays=(a,b)=>Math.round((+parse(b)-+parse(a))/86400000);
export const shiftMonth=(m,n)=>{const d=parse(m+'-01');d.setUTCMonth(d.getUTCMonth()+n);return iso(d).slice(0,7)};
export const monthLength=m=>Number(addDays(shiftMonth(m,1)+'-01',-1).slice(-2));
export const weekday=s=>parse(s).getUTCDay();
export const formatDate=s=>s.split('-').reverse().join('/');
export const monthLabel=m=>parse(m+'-01').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
export const civilToday=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
export function fifthSalaryDay(month,holidays=[]){const off=new Set(holidays);let count=0;for(let i=1;i<=monthLength(month);i++){const date=month+'-'+pad(i);if(weekday(date)!==0&&!off.has(date)&&++count===5)return date}throw Error('Calendário salarial inválido')}
export function adjustBank(date,direction,holidays=[]){if(![-1,1].includes(direction))throw Error('Direção inválida');const off=new Set(holidays);for(let i=0;i<31;i++){if(![0,6].includes(weekday(date))&&!off.has(date))return date;date=addDays(date,direction)}throw Error('Calendário bancário inválido')}
const verified=(calendar,month)=>calendar?.verifiedMonths?.includes(month)===true&&Array.isArray(calendar.bankHolidays)&&Array.isArray(calendar.salaryHolidays);
export function statutoryEvents(month,profile,calendar={},exceptions={},demo=false){
 if(!demo&&!verified(calendar,month))return [];
 const result=[],competence=shiftMonth(month,-1),scope=profile?.regime;
 const add=(key,due)=>{const override=exceptions[key+'|'+competence];if(override){parse(override);due=override}result.push({id:key+'|'+competence,key,title:rules[key].label,category:rules[key].category,date:due,competence,rule:rules[key].rule,source:rules[key].source,status:'unknown',estimated:demo||!verified(calendar,month),override:!!override})};
 if(scope==='mei')add('dasMei',adjustBank(month+'-20',1,calendar.bankHolidays));
 if(scope==='simples')add('das',adjustBank(month+'-20',1,calendar.bankHolidays));
 if(profile?.employees===true){add('salary',fifthSalaryDay(month,calendar.salaryHolidays));if(scope==='mei')add('dae',adjustBank(month+'-20',-1,calendar.bankHolidays));else if(scope==='simples')add('fgts',adjustBank(month+'-20',-1,calendar.bankHolidays))}
 return result;
}
// Only scoped, explicitly authorized financial projection records may be passed here.
// Unknown tax payment status is never converted into delinquency.
export function financialEvents(charges=[]){return charges.flatMap(c=>{if(!c?.id||!Number.isFinite(c.balance)||c.balance<=0||['Cancelado','Quitado','Recebido'].includes(c.status))return [];try{parse(c.due)}catch{return []}return [{id:'finance|'+c.id+'|'+c.due,key:'finance',title:c.description||'Honorários contábeis',category:'Financeiro',date:c.due,competence:c.competence,status:'open',balance:c.balance,estimated:false}]})}
export function uniqueEvents(events){return [...new Map(events.map(e=>[e.id,e])).values()].sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR'))}
export function reminders(events,today,offsets=[3,1,0],late=true){
 parse(today);const valid=[...new Set(offsets.filter(n=>[7,3,1,0].includes(n)))];
 return uniqueEvents(events).flatMap(e=>{const remaining=diffDays(today,e.date);if(e.status==='paid'||e.status==='cancelled')return [];if(remaining<0)return late&&e.status==='open'?[{...e,notificationId:e.id+'|late',when:'Vencido',message:'Existe saldo em aberto. Confira a cobrança.'}]:[];if(!valid.includes(remaining))return [];return [{...e,notificationId:e.id+'|'+remaining,when:remaining===0?'Hoje':'Em '+remaining+(remaining===1?' dia':' dias'),message:e.status==='open'?'Confira a cobrança e as informações de pagamento.':'Lembrete de prazo. Consulte a guia e confirme a data com o escritório.'}]});
}
