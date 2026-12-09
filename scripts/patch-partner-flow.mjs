import { readFileSync, writeFileSync } from 'node:fs'
import { applyClientDeletionPatch } from './patch-client-deletion.mjs'

export function applyPartnerFlowPatch(root) {
  // Este é o último patch de vite.config.js: os anchors do cadastro já estão estabilizados.
  applyClientDeletionPatch(root)
  const path = `${root}src/components/FinanceCompleteReact.jsx`
  let source = readFileSync(path, 'utf8')
  if (source.includes('<PartnerDeskReact office={office}')) return
  const importAnchor = "import FinanceProReact from './FinanceProReact.jsx'"
  // A proteção multiusuário antecede a condição de aba com fullFinanceAdmin &&.
  const partnerStart = source.indexOf("tab === 'parceiros' ?")
  const partnerEnd = partnerStart >= 0 ? source.indexOf('</section> : null}', partnerStart) : -1
  if (!source.includes(importAnchor) || partnerStart < 0 || partnerEnd < partnerStart) throw Error('Partner desk patch anchor missing')
  source=source.slice(0,partnerStart)+"tab === 'parceiros' ? <PartnerDeskReact office={office} update={update} onOpenReceivables={()=>setTab('receber')}/> : null}"+source.slice(partnerEnd+'</section> : null}'.length)
  source=source.replace(importAnchor,importAnchor+"\nimport PartnerDeskReact from './PartnerDeskReact.jsx'")
  writeFileSync(path, source)
}
