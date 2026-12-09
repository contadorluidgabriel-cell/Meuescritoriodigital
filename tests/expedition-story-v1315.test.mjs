import test from 'node:test'
import assert from 'node:assert/strict'
import { downloadExpeditionStory } from '../src/lib/expeditionStory.js'
function fixture({mime='image/jpeg',failClick=false}={}){
  const events=[],ctx=new Proxy({measureText:t=>({width:String(t).length*18})},{get:(target,key)=>target[key]||(()=>{})})
  const canvas={getContext:()=>ctx,toDataURL:(type,quality)=>{events.push([type,quality]);return 'data:'+mime+';base64,abc'}}
  const link={click(){events.push('click');if(failClick)throw Error('click failed')},remove(){events.push('remove')}}
  const doc={createElement:tag=>tag==='canvas'?canvas:link,body:{appendChild(node){assert.equal(node,link);events.push('append')}}}
  return {doc,canvas,link,events}
}
test('V13.1.5: one click generates a vertical JPEG and downloads it directly',()=>{const f=fixture();downloadExpeditionStory(f.doc,'opening','2026-12-09',{items:[{key:'task',value:2}]});assert.equal(f.canvas.width,1080);assert.equal(f.canvas.height,1920);assert.equal(f.link.download,'Meu-Escritorio-Digital-abertura-2026-12-09.jpg');assert.equal(f.link.href,'data:image/jpeg;base64,abc');assert.deepEqual(f.events,[['image/jpeg',0.94],'append','click','remove'])})
test('V13.1.5: closing downloads a distinct JPEG filename',()=>{const f=fixture();downloadExpeditionStory(f.doc,'closing','2026-12-09',{items:[]});assert.equal(f.link.download,'Meu-Escritorio-Digital-encerramento-2026-12-09.jpg')})
test('V13.1.5: rejects wrong image format rather than saving it with a JPEG extension',()=>{const f=fixture({mime:'image/png'});assert.throws(()=>downloadExpeditionStory(f.doc,'opening','2026-12-09',{}),/JPEG indisponível/);assert.deepEqual(f.events,[['image/jpeg',0.94]])})
test('V13.1.5: download element is cleaned up even if click fails',()=>{const f=fixture({failClick:true});assert.throws(()=>downloadExpeditionStory(f.doc,'closing','2026-12-09',{}),/click failed/);assert.equal(f.events.at(-1),'remove')})
