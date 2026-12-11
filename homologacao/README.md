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
node --test homologacao/drive-documents.test.mjs homologacao/portal.test.mjs
node homologacao/browser.mjs
```

Os testes trabalham com Auth e Storage locais reais e fixtures sintéticas. O primeiro cobre permissões, recuperação, expiração, uso único, revogação, último acesso à API interna, suspensão, controle de tentativas, envio e publicação de documentos, download, despublicação e isolamento dos seis módulos. O segundo exercita a ficha e o portal no Chromium em 320, 390, 768 e 1440 px. Execute as suítes em sequência. Em uma instância local já preparada pela revisão anterior, aplique somente `homologacao/document-upload.sql` antes da primeira execução com envio de PDF. Elas alteram os vínculos sintéticos e deixam registros de auditoria.

## Operação e limites

- O painel homologa emissão e recuperação por código individual de 30 minutos. O contador verifica o canal e entrega o código. O código e o token de sessão são registrados por hash; senhas ficam sob gestão do Supabase Auth. A sessão tem duração máxima de quatro horas.
- A leitura consulta o snapshot do escritório permitido, valida a titularidade e devolve projeções restritas. As cobranças usam o cálculo do MED. Agenda usa vencimentos registrados e obrigações publicadas. Comunicados e lembretes são exibidos dentro do portal.
- A aba Documentos exibe o link da pasta do Google Drive cadastrada na ficha do próprio cliente, desde que o vínculo esteja ativo e tenha permissão de Documentos. O servidor valida o domínio, o formato e a exclusividade da pasta. O Google Drive autentica o cliente e controla quem pode abrir a pasta. O bucket local serve para testes de PDFs sintéticos.
- O stack reduzido aplica o esquema de referência com os controles do portal. Ele não reproduz todos os serviços nem todas as funções internas de um projeto Supabase gerenciado. A versão reduzida do Storage destina-se exclusivamente a testes privados. A paridade com os componentes gerenciados, a política de senhas comprometidas e o comportamento da infraestrutura hospedada são verificações de pré-liberação.
- O desligamento local equivale a parar o servidor. Antes de qualquer implantação, definir a rota de servidor na Vercel com gate fechado, separar credenciais e papéis de execução, conferir migrações e validar a reversão em ambiente isolado. A aplicação em produção depende de aprovação depois da homologação.

## Ordem de liberação e reversão

1. Antes da publicação, validar em ambiente gerenciado isolado as políticas RLS, o Auth, o Storage, os headers, a sessão no domínio do portal e os endpoints internos MED/CRM. Verificar o processo operacional de entrega do código, retenção, recuperação de backups e atendimento a pedidos de exclusão ou correção conforme a LGPD.
2. Com aprovação explícita, instalar as mudanças aditivas com o acesso externo fechado, conferir o MED e o portal oficiais e habilitar somente o escritório previsto. Limitar o primeiro grupo de clientes ao piloto aprovado.
3. Se for preciso reverter, primeiro fechar a autorização externa no servidor, invalidar as sessões do portal e bloquear novas emissões. Restaurar o deployment anterior do portal mantendo ambos os endereços. Preservar vínculos, auditoria e solicitações para reconciliação. Qualquer migração reversa que remova dados exige avaliação e autorização próprias.

## Infraestrutura da próxima homologação

A consulta ao Supabase encontrou a organização no plano gratuito e nenhuma branch de desenvolvimento no projeto MED. Há um segundo projeto, cuja consulta de metadados retornou erro de conexão. Confirme a finalidade dele e valide o isolamento antes de aplicar qualquer esquema. Os projetos oficiais da Vercel não listaram ambientes personalizados. Um Preview precisará de proteção verificada e de credenciais exclusivas de um Supabase confirmado para testes.

### Compartilhamento das pastas no Google Drive

No Drive, mantenha cada pasta como **Restrita** e adicione o e-mail Google do cliente com a permissão **Leitor**. Na ficha desse cliente no MED, preencha o campo Google Drive com o link da pasta e habilite a permissão Documentos. O portal exibe um botão para abrir a pasta. Esse caminho dispensa projeto no Google Cloud, token do Drive e uma cópia dos arquivos no Supabase.

Ao revogar o vínculo no MED, o botão deixa de aparecer. Para revogar também o acesso de quem já guardou o link, remova o e-mail do cliente na tela de compartilhamento do Drive.

## Atualização V16.6.0 do ambiente local

Novas instâncias criadas por seed.mjs incluem a tabela de comunicados (papel local) e a proteção do vínculo de documento. Para uma instância local antiga, confira o esquema primeiro e aplique as migrações faltantes em transação, substituindo med_portal_runtime por med_portal_local na migração de comunicados. Não execute o seed em uma instância que já tenha dados. O roteiro legado de navegador anterior à V16.5 não representa a navegação atual; a suíte audit/browser.mjs é a regressão de interface atual. A suíte integrada portal.test.mjs requer Docker, Auth e Storage locais; não equivale ao CI simulado.
