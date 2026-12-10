// Install is optional; never require an installed app to use the portal.
let pending=null;
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pending=event});
window.addEventListener('appinstalled',()=>{pending=null;const d=document.querySelector('#install-dialog');if(d?.open)d.close()});
const dialog=document.createElement('dialog');dialog.id='install-dialog';dialog.setAttribute('aria-labelledby','install-title');
const title=document.createElement('h2');title.id='install-title';title.textContent='Instalar o portal';
const message=document.createElement('p');
const install=document.createElement('button');install.type='button';install.className='action primary';install.textContent='Instalar aplicativo';
const close=document.createElement('button');close.type='button';close.className='action';close.textContent='Fechar';close.addEventListener('click',()=>dialog.close());
dialog.append(title,message,install,close);document.body.append(dialog);
function instructions(){const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1);return ios?'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. Se disponível, mantenha Abrir como App da Web ativado.':'No navegador, abra o menu e procure Instalar aplicativo ou Adicionar à tela inicial. No computador, procure o ícone de instalação na barra de endereço.'}
window.addEventListener('portal-install-request',()=>{install.hidden=standalone()||!pending;install.style.display=install.hidden?'none':'';message.textContent=standalone()?'Você já está usando o portal no modo aplicativo.':pending?'Confirme a instalação pelo navegador.':instructions();if(!dialog.open)dialog.showModal()});
install.addEventListener('click',async()=>{const event=pending;if(!event)return;pending=null;try{await event.prompt();const choice=await event.userChoice;message.textContent=choice.outcome==='accepted'?'Instalação solicitada ao navegador.':'Você pode instalar depois pelo menu do navegador.'}catch{message.textContent=instructions()}finally{install.hidden=true;install.style.display='none'}});
if('serviceWorker' in navigator&&window.isSecureContext){navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{/* Portal remains usable without worker. */})}
