# MED V16.0 · Portal do Cliente em homologação

Esta implementação roda em loopback e usa cadastros, contas, publicações e PDFs sintéticos. A ficha usa o componente `ClientCenter` do MED. A configuração oficial do portal não inclui esta rota de homologação. O fluxo antigo mantém o comportamento anterior.

## Executar localmente

Pré-requisitos: Node 24, Docker Compose, pnpm do repositório e Chromium para o teste de navegador. O projeto Docker usa portas locais 54321, 54322 e 54991 a 54993. A interface usa `http://localhost:3000`. Use uma instância dedicada e preserve os volumes caso já estejam em uso.

```sh
node scripts/restore-lockfile.mjs
pnpm install --frozen-lockfile
npm ci --prefix homologacao
node homologacao/local-stack.mjs
```

Quando os serviços estiverem prontos, em outro terminal, na raiz do repositório:

```sh
node homologacao/seed.mjs
node homologacao/serve.mjs
```

- Ficha no MED em `/homologacao/med.html`. As credenciais de teste ficam no arquivo local ignorado `homologacao/.env.local`.
- Portal em `/homologacao/portal/`.
- O servidor usa o mesmo endereço e a mesma origem para a interface e a API do portal. Os cookies são seguros, restritos ao host e aceitos pelo Chromium em localhost.
- `node homologacao/local-stack.mjs --stop` interrompe os containers de homologação e preserva os volumes. Interrompa também os processos Node quando terminar.

## Validação

Com o gateway e a aplicação em execução:

```sh
node --test homologacao/portal.test.mjs
node homologacao/browser.mjs
```

Os testes trabalham com Auth e Storage locais reais e fixtures sintéticas. O primeiro cobre permissões, recuperação, expiração, uso único, revogação, último acesso à API interna, suspensão, controle de tentativas, compartilhamento de documentos e isolamento dos seis módulos. O segundo exercita a ficha e o portal no Chromium em 320, 390, 768 e 1440 px. Execute as suítes em sequência. Elas alteram os vínculos sintéticos e deixam registros de auditoria.

## Operação e limites

- O painel homologa emissão e recuperação por código individual de 30 minutos. O contador verifica o canal e entrega o código. O código e o token de sessão são registrados por hash; senhas ficam sob gestão do Supabase Auth. A sessão tem duração máxima de quatro horas.
- A leitura consulta o snapshot do escritório permitido, valida a titularidade e devolve projeções restritas. As cobranças usam o cálculo do MED. Agenda usa vencimentos registrados e obrigações publicadas. Comunicados e lembretes são exibidos dentro do portal.
- A publicação de documentos usa arquivos previamente cadastrados em bucket privado. A homologação prepara PDFs sintéticos. O download passa pelo servidor e revalida sessão, vínculo, permissão e publicação. A ingestão de arquivos reais pelo MED e os canais externos de notificação ainda precisam de implementação e validação.
- O stack reduzido aplica o esquema de referência com os controles do portal. Ele não reproduz todos os serviços nem todas as funções internas de um projeto Supabase gerenciado. A versão reduzida do Storage destina-se exclusivamente a testes privados. A paridade com os componentes gerenciados, a política de senhas comprometidas e o comportamento da infraestrutura hospedada são verificações de pré-liberação.
- O desligamento local equivale a parar o servidor. Antes de qualquer implantação, definir a rota de servidor na Vercel com gate fechado, separar credenciais e papéis de execução, conferir migrações e validar a reversão em ambiente isolado. A aplicação em produção depende de aprovação depois da homologação.

## Ordem de liberação e reversão

1. Antes da publicação, validar em ambiente gerenciado isolado as políticas RLS, o Auth, o Storage, os headers, a sessão no domínio do portal e os endpoints internos MED/CRM. Verificar o processo operacional de entrega do código, retenção, recuperação de backups e atendimento a pedidos de exclusão ou correção conforme a LGPD.
2. Com aprovação explícita, instalar as mudanças aditivas com o acesso externo fechado, conferir o MED e o portal oficiais e habilitar somente o escritório previsto. Limitar o primeiro grupo de clientes ao piloto aprovado.
3. Se for preciso reverter, primeiro fechar a autorização externa no servidor, invalidar as sessões do portal e bloquear novas emissões. Restaurar o deployment anterior do portal mantendo ambos os endereços. Preservar vínculos, auditoria e solicitações para reconciliação. Qualquer migração reversa que remova dados exige avaliação e autorização próprias.
