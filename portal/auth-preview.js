// Design-only preview. No submission, fetch, token, storage or credential collection.
const root=document.getElementById('screen'),tabs=[...document.querySelectorAll('[data-screen]')]
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
function field(label,placeholder,secret=false){const el=node('label',null,'field'),caption=node('span',label),input=node('input');input.type=secret?'password':'text';input.placeholder=placeholder;input.disabled=true;input.autocomplete='off';el.append(caption,input);return el}
function action(title){const b=node('button',title,'primary');b.type='button';b.disabled=true;return b}
const screens={
 login:()=>[node('h2','Entrar com CPF/CNPJ'),field('CPF ou CNPJ','Documento cadastrado'),field('Senha','Sua senha',true),action('Entrar'),node('p','O acesso é liberado pelo contador.','hint')],
 first:()=>[node('h2','Defina sua senha definitiva'),node('p','Ao receber uma senha temporária, você precisará substituí-la antes de acessar seus dados.','hint'),field('Senha temporária','Senha fornecida pelo contador',true),field('Nova senha','Pelo menos 15 caracteres',true),field('Confirmar nova senha','Repita a nova senha',true),action('Salvar nova senha')],
 forgot:()=>[node('h2','Recuperar acesso'),node('p','Solicite ao seu contador uma nova senha temporária. A senha anterior não pode ser recuperada ou exibida.','hint'),node('p','Quando a redefinição estiver disponível, o acesso anterior será encerrado.','hint'),action('Aguardar redefinição pelo contador')]
}
function render(name){if(!Object.hasOwn(screens,name))return;root.replaceChildren(...screens[name]());for(const t of tabs)t.setAttribute('aria-pressed',String(t.dataset.screen===name))}
for(const t of tabs)t.addEventListener('click',()=>render(t.dataset.screen))
render('login')
