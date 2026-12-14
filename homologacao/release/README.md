# Pacote hospedável do Portal V16.0

Este pacote prepara os arquivos estáticos e a função Node.js para o endereço oficial do Portal do Cliente. A montagem local não publica nem configura a Vercel. A função rejeita o login quando o acesso está desligado. O MED preserva a ficha anterior por padrão. O painel da V16 na ficha depende de `VITE_MED_PORTAL_V16_ENABLED=true` no build do MED.

```sh
npm ci --prefix homologacao
node --test homologacao/release/http.test.mjs
node homologacao/release/build.mjs /tmp/med-v16-release
```

A raiz gerada contém `public/`, a função do portal, a configuração da Vercel e as dependências de execução. Ela exclui credenciais e rotas de fixtures. O pacote usa o link da pasta restrita do Google Drive. As rotas de upload e download de PDFs do ambiente local ficam fora do pacote público.

Ao emitir ou recuperar o acesso pela ficha, use **Copiar mensagem para o cliente**. Ela inclui um link de uso único que preenche o código e o endereço para os próximos acessos. O cliente informa o CPF ou CNPJ cadastrado e cria a senha. O código manual fica em **Ver mensagem**.

## Condições para a liberação

1. Validar a instalação e a reversão de `homologacao/schema.sql`, `runtime-views.sql` e `runtime-role.sql`, nessa ordem em projeto Supabase isolado. A versão de produção foi consultada em modo leitura e não tinha as tabelas V16 nem o papel de execução no momento da preparação. As duas views do schema MED projetam apenas sessões do proprietário autorizado e identidades externas do escritório vinculadas ao portal. Elas evitam alterar políticas do schema gerenciado `auth`. O papel inicial tem `NOLOGIN`; conceder login e segredo apenas no ambiente aprovado. O SQL não cria identidades ou registros de clientes.
2. Validar uma build privada em ambiente gerenciado com dados sintéticos, incluindo rotas Vercel, TLS do banco, login CPF/CNPJ, sessão, revogação, compartilhamento do Drive e regressões do MED. Para o Preview privado, configure `MED_PORTAL_STAGE_ENABLED=true`, `MED_PORTAL_STAGE_MED_HOST` com o host do MED de teste e as credenciais de um Supabase dedicado. A função de Preview recusa o projeto de produção e os domínios oficiais. Confirme a proteção do deployment antes de habilitar o Preview. Configure o build do MED de teste com `VITE_MED_PORTAL_V16_PREVIEW_URL` apontando para o host protegido do portal. Nenhum Preview com dados reais deve ser usado como teste.
3. Para o ambiente oficial, configurar apenas no servidor `MED_PORTAL_SUPABASE_URL`, `MED_PORTAL_DATABASE_URL` para o papel dedicado com `sslmode=verify-full`, `MED_PORTAL_DATABASE_CA` com o certificado CA público em PEM baixado das configurações do banco no Supabase, `MED_PORTAL_SUPABASE_PUBLISHABLE_KEY`, `MED_PORTAL_SUPABASE_SERVER_KEY` e `MED_PORTAL_RATE_LIMIT_KEY`. O Preview gerenciado também aceita `MED_PORTAL_DATABASE_CA`. O backend aceita o domínio Supabase do MED. O painel administrativo aceita a origem oficial do MED e uma sessão do proprietário verificada. Nenhuma chave privada usa prefixo `VITE_`.
4. Depois da aprovação do resultado, preparar a restauração da versão atual e verificar os domínios oficiais. Manter `MED_PORTAL_ENABLED` fechado até a instalação e conferência do banco, da função e do painel administrativo. Validar o piloto antes de liberar outros clientes do próprio escritório.
5. Para desligar, retirar a habilitação no servidor e reaplicar o deployment anterior. Invalidar as sessões registradas do portal na janela de manutenção aprovada. No Drive, retirar a permissão dos clientes cujo acesso precise ser encerrado. Preservar os registros necessários para auditoria e a operação do MED.

O teste local do pacote verifica respostas HTTP e controles de origem. A Vercel, o projeto gerenciado e a reversão hospedada ainda não foram exercitados por este pacote.

## Operação do Google Drive

A ficha do cliente explica que a revogação do portal e a remoção de permissões no Drive são operações distintas. A aba Documentos orienta o cliente a usar a conta Google que recebeu o compartilhamento. Os contratos de link são validados pelo CI; essa validação não substitui o teste com duas contas Google distintas. O projeto Supabase oficial continua sendo o destino de produção. A validação local segue isolada; não usar o banco oficial para fixtures e não alterar os gates de acesso sem aprovação.

## Revisão V16.1–V16.4

- Ficha: estado visual isolado por cliente, indicação de permissões salvas e alterações ainda não salvas, estado de consulta e tentativa novamente.
- Portal: apresentação responsiva com módulos autorizados, totais derivados dos valores já calculados pelo servidor, filtros de competência/situação e progresso informado pelo MED; testes de contratos e navegador com respostas sintéticas.
- Pré-implantação: conferir, em ambiente isolado, a migração aditiva, privilégios mínimos do papel de execução, rejeição de usuários externos nas rotas internas MED/CRM, revogação, limites de tentativas e paridade do Auth gerenciado. Confirmar o compartilhamento restrito do Drive com duas contas Google e retirada da permissão. Conferir build do pacote, proteção do Preview, rollback e domínios antes de solicitar aprovação. Nenhum gate, credencial, esquema, serviço ou deployment de produção foi alterado por esta revisão de apresentação. A prova de autorização e a homologação gerenciada permanecem pendentes.

## Verificação automatizada de empacotamento

O CI monta o pacote em diretório temporário e confere a lista de arquivos, referências de CSS/JS, manifest, service worker, headers no-store/noindex, configuração sem deploy Git automático e ausência de arquivos de fixture no artefato. Não publica nem conecta ao banco. Execute `node --test homologacao/release/package.test.mjs` após `npm ci --prefix homologacao`. O teste de navegador de apresentação utiliza respostas sintéticas; a prova do Auth gerenciado e do isolamento em ambiente real continua uma etapa separada.

## Consolidação V16.4.2

O pacote gera `public/release.json` com a versão única de package.json, identificação da aplicação e SHA do checkout (ou metadado Git da Vercel quando o checkout não está disponível). O CI verifica a identidade do pacote e os contratos HTTP, sem ativar serviços ou modificar o banco. Não publicar pacote sem SHA confirmado. O histórico acima descreve as condições de preparação da V16; a publicação V16.4.1 foi informada pelo proprietário e os aliases foram auditados em 11/12/2026. Não pressupor que os testes locais equivalem a nova homologação gerenciada. Consulte [o procedimento de liberação e reversão](../../docs/release-process.md).
