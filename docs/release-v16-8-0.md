# V16.8.0 — Candidato de estabilização

## Estado
Candidato na branch `estabilizacao/v16-8`, PR #165 em rascunho. Não representa publicação oficial. Congelamento funcional: apenas correções de regressão e bloqueios de homologação.

## Evidências anteriores à mudança de versão
- Fonte auditada: 38083692695a7d6118fca001f2654d7afea37b02.
- CI: https://github.com/contadorluidgabriel-cell/Meuescritoriodigital/actions/runs/49189424400 — 783 testes de código/contratos, 88 verificações de navegador; zero falhas; PDFs sintéticos renderizados; identidade dos dois pacotes conferida.
- Segurança isolada: https://github.com/contadorluidgabriel-cell/Meuescritoriodigital/actions/runs/49189424369.
- JavaScript inicial gzip: 275495 para 222005 bytes (-19,4%); total JS 349144 bytes; total CSS 65659 bytes. Portal JS público 29467 bytes, CSS 8898 bytes. Medições de artefatos, não de latência de produção.
- Nova versão requer repetir CI no SHA exato que será liberado.

## Referências de produção verificadas antes da preparação (13/12/2026, America/Belem)
| Aplicação | Domínio | Deployment anterior para eventual reversão | Estado |
|---|---|---|---|
| MED | meu-escritorio-digital.vercel.app | dpl_2nYVw8qxP8HSY1cNsbzGEHxbqZju | READY |
| Portal | portal-cliente-luid-gabriel.vercel.app | dpl_2MNDFRoKN3CtXC7xKYEkfMwtAkTP | READY |

MED oficial: SHA eb0ee473b33520ccb1e88e477b20e2e7657d7da3. O Portal anterior foi identificado pelo release.json na auditoria inicial como mesma fonte. Revalidar identidade dos aliases e configurações antes de qualquer promoção. Nenhuma alteração de produção, dados ou autorização foi executada.

## Bloqueios de homologação e liberação
- [ ] CI final do candidato, incluindo identidade 16.8.0 e navegador.
- [ ] Ambiente gerenciado isolado com credenciais exclusivas e dados sintéticos. Confirmar proteção antes de disponibilizar acesso. Não usar banco oficial para fixtures.
- [ ] Login, ativação, recuperação e revogação com duas identidades; mudança de conta, rede lenta, offline/online e retorno do aplicativo em segundo plano. Sessão de 4h mantida.
- [ ] Push em Android/iOS com aplicativo fechado e teste de opt-in/opt-out.
- [ ] Duas contas Google com pastas restritas distintas, revogação efetiva no Drive.
- [ ] Dois dispositivos gravando alterações distintas e conflitantes, sem perdas nem duplicidade de cobranças; teste de recuperação.
- [ ] Inspeção visual de PDFs renderizados e telas relevantes, inclusive mobile.
- [x] Recuperação lógica do banco sintético validada (CI 49191793386). Por decisão expressa do proprietário, a exportação integral do banco oficial foi adiada e não bloqueia a liberação exclusivamente de código, sem migração ou alteração de dados. A cópia JSON em Configurações > Dados e backup é somente o snapshot operacional do MED, não substitui backup do Supabase, CRM, Auth ou Drive.
- [ ] Decidir explicitamente sobre aplicação do SQL candidato de escopo push e eventual desligamento de integrações externas antigas. Não alterar banco ou CRM automaticamente. Otimizações de índices e RLS não são requisito de desempenho comprovado nesta escala.
- [ ] Aprovação específica para alterações de autenticação, permissões, migrações, merge e publicação. Manter gates, segredos e domínios.
- [ ] Preparar deployments sem atribuir domínios oficiais; conferir versão/SHA, segurança, teste autenticado isolado e configuração autorizada.
- [ ] Após autorização e promoção, confirmar aliases, release.json, rotas públicas e logs; registrar IDs e resultado. Em caso de falha crítica, seguir docs/release-process.md. Rollback de código não reverte banco ou Drive.

## Limites
CI utiliza fixtures e respostas simuladas, salvo testes SQL descartáveis. Não comprova entrega física de push, paridade do Auth gerenciado, permissão real do Drive, recuperação de backup nem concorrência real. A estabilidade da sessão do Portal foi validada no navegador simulado, não ainda publicada. Não declarar o candidato pronto para produção enquanto os bloqueios relevantes estiverem abertos.
