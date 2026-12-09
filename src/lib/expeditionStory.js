// Story exports use only aggregate counts and fixed public copy, never raw office records.
export const STORY_WIDTH=1080
export const STORY_HEIGHT=1920
const labels={
  task:['Tarefa concluída','Tarefas concluídas'],subtask:['Subtarefa realizada','Subtarefas realizadas'],
  process:['Processo concluído','Processos concluídos'],step:['Etapa de processo','Etapas de processos'],
  obligation:['Obrigação entregue','Obrigações entregues'],manual:['Registro de trabalho','Registros de trabalho']
}
const openingLabels={task:['Tarefa','Tarefas'],process:['Processo','Processos'],obligation:['Obrigação','Obrigações']}
const units={'pessoas':'Pessoas processadas','pessoa':'Pessoas processadas','declarações':'Declarações realizadas','declaração':'Declarações realizadas','documentos':'Documentos processados','documento':'Documentos processados','lançamentos':'Lançamentos realizados','lançamento':'Lançamentos realizados','unidades':'Unidades processadas','unidade':'Unidades processadas'}
export function buildStoryModel(phase,day,ritual,showCounts=true) {
  const weekly=phase==='weekly', closing=phase==='closing'||weekly
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||Number.isNaN(new Date(day+'T12:00:00').getTime()))throw Error('Data inválida')
  const start=weekly?ritual?.start:null
  if(weekly&&(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||Number.isNaN(new Date(start+'T12:00:00').getTime())||start>day))throw Error('Período inválido')
  const reopening=!closing&&Number(ritual?.number)>1
  const byKey=new Map()
  if(showCounts) for(const item of ritual?.items||[]) {
    const value=Number(item.value)
    if(!Number.isSafeInteger(value)||value<0||(closing&&value===0))continue
    const lookup=(closing?labels:openingLabels)[item.key]
    const unit=closing&&String(item.key).startsWith('quantity:')?String(item.key).slice(9).trim().toLowerCase():''
    const label=lookup?.[value===1?0:1]||(unit?units[unit]:null)
    if(!label)continue
    // Distinct quantitative units are never mixed; only recognized aliases are grouped.
    const key=lookup?item.key:'unit:'+label
    const previous=byKey.get(key)
    byKey.set(key,{label,value:previous?previous.value+value:value})
  }
  const all=[...byKey.values()]
  return {phase:weekly?'weekly':closing?'closing':'opening',day,start,reopening,
    title:weekly?'O trabalho da semana ganha forma.':closing?'Reconheça o que realizou até aqui.':reopening?'Vamos dar continuidade.':'Um novo dia. Um passo de cada vez.',
    subtitle:weekly?'Cada etapa contribui para o resultado.':closing?'O progresso deste expediente ficou registrado.':reopening?'O que já foi realizado permanece registrado.':'Organização, clareza e foco no essencial.',
    section:weekly?'RESULTADOS DA SEMANA ATÉ HOJE':closing?'RESULTADOS DO DIA ATÉ AQUI':'PLANEJAMENTO DO DIA',items:all.slice(0,8),extra:Math.max(0,all.length-8),showCounts:Boolean(showCounts)}
}
const font=(ctx,size,weight=400)=>{ctx.font=weight+' '+size+'px Arial, sans-serif'}
function lines(ctx,text,width) {
  const result=[];let line=''
  for(const word of String(text).split(/\s+/)) {
    const candidate=line?line+' '+word:word
    if(line&&ctx.measureText(candidate).width>width){result.push(line);line=word}else line=candidate
  }
  if(line)result.push(line)
  return result
}
function block(ctx,text,x,y,width,size,lineHeight,weight,color,maxLines=5) {
  font(ctx,size,weight);ctx.fillStyle=color
  let words=lines(ctx,text,width)
  while(words.length>maxLines&&size>16){size-=2;font(ctx,size,weight);words=lines(ctx,text,width)}
  for(let i=0;i<Math.min(words.length,maxLines);i++)ctx.fillText(words[i],x,y+i*lineHeight)
  return y+Math.min(words.length,maxLines)*lineHeight
}
function rect(ctx,x,y,w,h,r,fill,stroke) {
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}
}
function label(ctx,value,x,y,size,color,weight=600) {font(ctx,size,weight);ctx.fillStyle=color;ctx.fillText(value,x,y)}
export function drawExpeditionStory(canvas,model) {
  canvas.width=STORY_WIDTH;canvas.height=STORY_HEIGHT
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Canvas indisponível')
  const weekly=model.phase==='weekly',closing=model.phase==='closing'||weekly,bg=closing?'#14244D':'#F6F8FC',ink=closing?'#FFFFFF':'#101827',muted=closing?'#DCE8FF':'#52617A',accent=closing?'#B9D0FF':'#2456E8'
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1920)
  ctx.save();ctx.globalAlpha=closing?.18:.08;ctx.strokeStyle=accent;ctx.lineWidth=2
  for(const radius of [160,235,310]){ctx.beginPath();ctx.arc(1020,235,radius,0,Math.PI*2);ctx.stroke()}ctx.restore()
  ctx.fillStyle='#2456E8';ctx.fillRect(80,250,6,72)
  ctx.textBaseline='top'
  label(ctx,'Meu Escritório Digital',105,250,39,ink,800)
  const formatDate=value=>new Date(value+'T12:00:00').toLocaleDateString('pt-BR')
  label(ctx,weekly?formatDate(model.start)+' a '+formatDate(model.day):formatDate(model.day),105,302,27,muted,500)
  label(ctx,weekly?'RETROSPECTIVA SEMANAL':closing?'EXPEDIENTE ENCERRADO':model.reopening?'REABERTURA DO EXPEDIENTE':'ABERTURA DO EXPEDIENTE',80,386,26,accent,700)
  const titleEnd=block(ctx,model.title,80,448,920,82,92,800,ink,3)
  const subtitleEnd=block(ctx,model.subtitle,80,titleEnd+22,920,37,48,400,muted,2)
  let y=Math.max(815,subtitleEnd+44)
  ctx.fillStyle=closing?'#5971A9':'#D6E0F2';ctx.fillRect(80,y,920,2);y+=30
  label(ctx,model.section,80,y,25,accent,700);y+=55
  if(model.items.length){
    const colW=448,gap=24,cardH=126
    for(const [i,item] of model.items.entries()){
      const x=80+(i%2)*(colW+gap),cy=y+Math.floor(i/2)*(cardH+18)
      rect(ctx,x,cy,colW,cardH,22,closing?'#223A70':'#FFFFFF',closing?'#496095':'#DFE7F3')
      const value=item.value.toLocaleString('pt-BR');let size=53;font(ctx,size,800)
      while(ctx.measureText(value).width>colW-46&&size>24){size-=2;font(ctx,size,800)}
      label(ctx,value,x+22,cy+13,size,ink,800)
      block(ctx,item.label,x+22,cy+76,colW-44,26,29,500,muted,2)
    }
    y+=Math.ceil(model.items.length/2)*(cardH+18)
    if(model.extra)label(ctx,'Outros resultados no sistema.',80,y+4,24,muted,400)
  }else{
    block(ctx,model.showCounts?'Cada etapa importa, mesmo quando não aparece nos números.':'Uma rotina organizada faz diferença.',80,y,920,36,45,500,muted,3)
  }
  ctx.fillStyle=closing?'#5971A9':'#D6E0F2';ctx.fillRect(80,1600,920,2)
  label(ctx,weekly?'RETROSPECTIVA SEMANAL':'MEU EXPEDIENTE',80,1632,25,accent,700)
  label(ctx,'Contabilidade em movimento.',80,1675,30,muted,500)
  return canvas
}

/** Synchronous local download preserves the click gesture, including on mobile. */
export function downloadExpeditionStory(doc,phase,day,ritual) {
  const model=buildStoryModel(phase,day,ritual)
  const canvas=doc.createElement('canvas')
  drawExpeditionStory(canvas,model)
  const url=canvas.toDataURL('image/jpeg',0.94)
  if(!url.startsWith('data:image/jpeg;base64,'))throw Error('JPEG indisponível')
  const link=doc.createElement('a')
  link.href=url
  link.download='Meu-Escritorio-Digital-'+(model.phase==='weekly'?'semana-'+model.start:model.phase==='closing'?'encerramento':model.reopening?'reabertura':'abertura')+'-'+model.day+'.jpg'
  doc.body.appendChild(link)
  try{link.click()}finally{link.remove()}
}
