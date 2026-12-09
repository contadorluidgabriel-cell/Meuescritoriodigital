import { downloadExpeditionStory } from '../lib/expeditionStory.js'
export default function ExpeditionStoryExport({phase,day,ritual}) {
  function generate(){
    try{downloadExpeditionStory(document,phase,day,ritual)}
    catch{window.alert('Não foi possível gerar a imagem JPEG. Tente novamente.')}
  }
  return <button type="button" className="med-story-icon" aria-label="Compartilhar expediente — baixar JPEG" title="Compartilhar — baixar JPEG" onClick={generate}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M7 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2"/></svg>
  </button>
}
