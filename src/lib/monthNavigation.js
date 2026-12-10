export const MIN_YEAR=2000,MAX_YEAR=2100
export const MONTHS=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
export const validMonth=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value)&&Number(value.slice(0,4))>=MIN_YEAR&&Number(value.slice(0,4))<=MAX_YEAR
export function monthKey(date=new Date()){return String(date.getFullYear()).padStart(4,'0')+'-'+String(date.getMonth()+1).padStart(2,'0')}
export function shiftMonth(value,delta){if(!validMonth(value)||!Number.isInteger(delta))return '';const n=Number(value.slice(0,4))*12+Number(value.slice(5))-1+delta;const y=Math.floor(n/12),m=n%12+1;return y>=MIN_YEAR&&y<=MAX_YEAR?y+'-'+String(m).padStart(2,'0'):''}
export function withYear(value,year){const y=Number(year);return validMonth(value)&&Number.isInteger(y)&&y>=MIN_YEAR&&y<=MAX_YEAR?String(y)+'-'+value.slice(5):''}
export function monthBounds(value){if(!validMonth(value))return {start:'',end:''};const y=Number(value.slice(0,4)),m=Number(value.slice(5));const d=new Date(y,m,0,12).getDate();return {start:value+'-01',end:value+'-'+String(d).padStart(2,'0')}}
export function monthDate(value){return validMonth(value)?new Date(Number(value.slice(0,4)),Number(value.slice(5))-1,1,12):null}
export function monthLabel(value){return validMonth(value)?MONTHS[Number(value.slice(5))-1]+' de '+value.slice(0,4):'Todos os meses'}
export function taskMatchesMonth(task,value){return !value||!task.competencia||task.usaCompetencia===false||String(task.competencia)===value}
export function obligationMatchesMonth(row,value,mode='open'){if(!value)return true;const links=row.clientes||[];if(!links.length)return mode!=='history'&&String(row.vencimento||'').slice(0,7)===value;return links.some(link=>{const closed=['concluida','nao se aplica'].includes(String(link.status||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());if(mode==='open'&&closed)return false;if(mode==='history'&&link.status&&!closed)return false;return String(mode==='history'?link.concluidoEm||'':link.vencimento||row.vencimento||'').slice(0,7)===value})}
// Current-period automation is independent of the visible month. Historical/future generation requires an explicit action.
export function automaticFinanceMonth(selected,day,tab){const current=String(day||'').slice(0,7);return validMonth(current)&&selected===current&&!['planejamento','parceiros','config'].includes(tab)?current:''}
