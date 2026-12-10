import {useEffect,useState,useRef} from 'react'
import {isPortalOwner,portalOwnerRequest} from '../lib/portalOwner.js'
import './portalOwner.css'
export default function PortalAccessDirectory({access,clients,onSelect}){
 const owner=isPortalOwner(access),workspace=access?.workspace?.id||''
 const [open,setOpen]=useState(false),[items,setItems]=useState(null),[error,setError]=useState('')
 const generation=useRef(0)
 useEffect(()=>{const ticket=++generation.current;setItems(null);setError('');if(!owner||!open)return;portalOwnerRequest(access,'list').then(r=>{if(ticket===generation.current)setItems(Array.isArray(r.accounts)?r.accounts:[])}).catch(()=>{if(ticket===generation.current)setError('Não foi possível consultar os acessos.')});return()=>{generation.current++}},[owner,workspace,open,access?.membership?.user_id])
 if(!owner)return null
 const prepared=(items||[]).filter(a=>a.status==='prepared').length
 return <section className="react-module-card med-portal-directory"><header><div><h2>Gestão do Portal do Cliente</h2><p>Controle de vínculos por CPF/CNPJ. Acesso externo desativado.</p></div><button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?'Recolher':'Gerenciar acessos'}</button></header>{open?<>{error?<p role="alert">{error}</p>:items===null?<p>Consultando vínculos…</p>:<><div className="med-portal-metrics"><article><small>Preparados</small><strong>{prepared}</strong></article><article><small>Cancelados</small><strong>{items.length-prepared}</strong></article><article><small>Acessos externos</small><strong>0</strong></article></div>{items.length?<div className="med-portal-records">{items.map(a=>{const c=(clients||[]).find(x=>String(x.id)===a.clientId);return <article key={a.clientId}><b>{c?.razao||c?.nome||'Cadastro não disponível'}</b><small>{a.status==='prepared'?'Preparado':'Cancelado'}{c?.status==='Inativo'?' · Cliente inativo':''}</small>{c?<button type="button" onClick={()=>onSelect(c)}>Abrir ficha</button>:null}</article>})}</div>:<p>Nenhum vínculo preparado. Abra a ficha do cliente para começar.</p>}</>}</>:null}</section>
}
