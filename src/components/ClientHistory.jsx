import {useState} from 'react'
import {appendClientNote,clientTimeline} from '../lib/clientProfile.js'
import {today,uid} from '../lib/storage.js'
export default function ClientHistory({client,tasks,processes,charges,update}){
 const [note,setNote]=useState(''),[limit,setLimit]=useState(20)
 const timeline=clientTimeline(client,tasks,processes,charges)
 function save(){if(!note.trim()||!update)return;const next=note.trim();const result=update(d=>{d.clients=(d.clients||[]).map(c=>String(c.id)===String(client.id)?appendClientNote(c,{texto:next},uid('atend'),today()):c)});if(result!==false)setNote('')}
 return <section className="client-history"><h3>Histórico de atendimento</h3><p>Movimentações registradas nos módulos e anotações deste cliente.</p>{update?<div className="client-note"><label>Registrar atendimento<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={2000} placeholder="Informação relevante sobre o atendimento"/></label><button type="button" disabled={!note.trim()} onClick={save}>Registrar atendimento</button></div>:null}<ol>{timeline.slice(0,limit).map(r=><li key={r.key}><small>{r.date.split('-').reverse().join('/')}</small><div><b>{r.title}</b><p>{r.detail}</p></div></li>)}</ol>{!timeline.length?<p>Nenhuma movimentação com data registrada.</p>:null}{timeline.length>limit?<button type="button" onClick={()=>setLimit(v=>v+20)}>Mostrar mais</button>:null}</section>
}
