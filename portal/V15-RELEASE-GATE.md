# V15 — Portal do Cliente / segurança e autenticação
Substitui o planejado V14.7.4.1. Endereço canônico: https://portal-cliente-luid-gabriel.vercel.app/.
- Código: bloqueios explícitos de identidade externa nas rotinas CRM, Google Tasks, acompanhamentos e aceitação de convites internos; reforço das rotinas de provisionamento e gestão do portal.
- SQL separado, não aplicado: barreira de vínculo interno e RLS restritiva para tabelas legadas. Confirmado: service_role não tem SELECT em auth.users. Trigger privado SECURITY DEFINER com search_path fixo, sem EXECUTE público e sem ampliar acesso de service_role; testar as rotinas de escrita em ambiente isolado; não usar em produção sem teste.
- Sessão em sessionStorage limitada à aba, com rotação e limpeza no logout, revogação revalidada, CSP. Não garante permanência após fechamento do aplicativo; avaliar cookie HttpOnly/BFF para sessão persistente. Nenhum dado contábil gravado no navegador. Dados reais seguem desabilitados.
- Testar envio de magic link e redirect oficial, reabertura em PWA, expiração, dois usuários A/B, convite interno, funções ativas, RLS, alterações de permissões e acesso revogado. Nenhuma conta externa criada ou migração aplicada.
- Não publicar auth-preview.html como index até a homologação. Não habilitar CLIENT_PORTAL_AUTH_ENABLED nem CLIENT_PORTAL_ENABLED antes dos testes. Não confundir proteção no repositório com deploy do MED/CRM.
- Próximas versões sugeridas: V15.1 homologação e autenticação funcional; V15.2 integração controlada; V15.3 auditoria e liberação.
