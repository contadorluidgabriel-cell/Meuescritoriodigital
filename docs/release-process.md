# Procedimento de publicação e reversão — MED e Portal

## 1. Preparar candidato
- Fixar o SHA do candidato e atualizar a versão de package.json. Manter o PR de homologação em rascunho.
- Registrar o estado dos dois domínios oficiais na Vercel: projeto, deployment ID, commit quando disponível, URL e estado. Guardar os IDs dos deployments anteriores para reversão.
- Executar build, regressão, contratos HTTP/Drive, empacotamento e navegador no GitHub Actions. Confirmar todos os resultados no SHA correspondente (ou merge de teste com base identificada); não promover se algum falhar. O pacote do Portal é gerado por homologacao/release/build.mjs; não confundir com a pasta portal/ de demonstração.
- Conferir /release.json em ambos os artefatos: application, version e sourceCommit. O SHA precisa coincidir com o checkout efetivamente compilado. Um SHA nulo ou divergente bloqueia a publicação.
- Para homologação gerenciada que use autenticação, usar Supabase isolado e dados fictícios, conforme o guia do pacote. Não usar produção como base para fixtures. Conferir isolamento, sessões, revogação e pasta Drive restrita com duas identidades de teste quando a mudança afetar essas áreas.

## 2. Aprovar e publicar
- Apresentar resultado e riscos. Mudanças em dados, migrações, autenticação, permissões, pipeline de publicação, merge na main ou infraestrutura oficial exigem aprovação específica.
- Preservar flags e segredos existentes; não mudar endereços oficiais. Não habilitar deploy automático ou promover preview para produção sem conferir as configurações. A aprovação do candidato não implica autorização para migrar banco ou alterar permissões.
- Preparar builds de produção sem atribuir os domínios; verificar a identidade do candidato, rotas e configuração autorizada. Promover somente os deployments de produção validados, não um preview que seria reconstruído. Se o ambiente impedir esta etapa, registrar bloqueio, sem declarar sucesso.

## 3. Conferir após publicar
- Verificar os dois aliases oficiais apontando para os deployments pretendidos, estado READY e /release.json. Conferir telas públicas, login e ausência de regressões, sem usar credenciais reais ou dados de terceiros.
- Quando necessário, executar fluxo autenticado com identidades de teste autorizadas, remover fixtures e registrar limpeza; para Drive, validar acesso individual e revogação no próprio Drive.
- Registrar data, SHA, versão, deployments, links de CI, testes e limitações. Sem verificação pós-publicação, não declarar atualização concluída.

## 4. Reversão
- Se houver regressão crítica, interromper liberação e voltar aos IDs de produção anteriormente registrados via rollback autorizado da Vercel; conferir ambos os aliases e fluxos. Não presumir que rollback da aplicação reverte SQL, sessões ou permissões Drive.
- Não executar reversão de banco, invalidar sessões em massa ou retirar compartilhamentos sem aprovação específica. Se a falha envolver exposição de dados, conter acesso de forma coordenada e preservar evidências.
- Registrar motivo, IDs, versão restaurada e verificação final.

## Registro de referência
11/12/2026: V16.4.1; fonte MED d0156af550f1067eb1033fdf95c6807d75dbe8c9. Deployments auditados: MED dpl_Fbzc9Ek6wv997DJTrveMbNCdbQN6; Portal dpl_J769UPFZVaKPE4wfMb1yfQkfijPg (SHA não exposto nos metadados Vercel). CI anterior: 653 testes automatizados e 45 verificações visuais aprovadas. Este registro não prova uma nova implantação nem uma nova validação autenticada. Conferir os IDs novamente antes de usar como referência de rollback.
