import { useState } from 'react'
import { buildStoryModel, drawExpeditionStory } from '../lib/expeditionStory.js'
export default function ExpeditionStoryExport({phase,day,ritual}) {
  const [showCounts,setShowCounts]=useState(true),[image,setImage]=useState(''),[error,setError]=useState('')
  const model=buildStoryModel(phase,day,ritual,showCounts)
  const signature=JSON.stringify(model)
  const [generatedFor,setGeneratedFor]=useState('')
  const preview=generatedFor===signature?image:''
  function generate(){
    try{
      const canvas=document.createElement('canvas')
      drawExpeditionStory(canvas,model)
      setImage(canvas.toDataURL('image/png'));setGeneratedFor(signature);setError('')
    }catch{setError('Não foi possível gerar a imagem. Tente novamente em outro navegador.')}
  }
  return <div className="med-story-export">
    <div className="med-story-head"><div><strong>Compartilhe seu expediente</strong><p>Story vertical · 1080 × 1920 · sem dados de clientes</p></div><button type="button" className="med-exp-secondary med-story-generate" onClick={generate}>{preview?'Gerar novamente':'Gerar Story'}</button></div>
    <label className="med-story-privacy"><input type="checkbox" checked={showCounts} onChange={e=>{setShowCounts(e.target.checked);setError('')}}/> Incluir números de produtividade</label>
    {error?<p role="alert">{error}</p>:null}
    {preview?<div className="med-story-preview"><img src={preview} alt="Prévia do Story do expediente"/><div><b>Pronto para compartilhar</b><p>Confira a imagem e salve no seu dispositivo. A publicação no Instagram é manual.</p><a className="med-story-download" href={preview} download={'MED-'+phase+'-'+day+'.png'}>Baixar PNG</a><button type="button" className="med-exp-secondary" onClick={()=>{setImage('');setGeneratedFor('')}}>Fechar prévia</button></div></div>:null}
  </div>
}
