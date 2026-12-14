# Meu Escritório Digital (MED)

Sistema operacional do escritório Contador Luid Gabriel (React/Vite, Supabase, Vercel) e Portal do Cliente. O Drive individual restrito é a fonte dos documentos do cliente.

## Versões e ambientes

- Fonte: a versão em `package.json` identifica o candidato a release, não a versão necessariamente publicada.
- Produção: [MED](https://meu-escritorio-digital.vercel.app/) e [Portal do Cliente](https://portal-cliente-luid-gabriel.vercel.app/). Base informada e auditada em 11/12/2026: V16.4.1.
- Homologação: `med-v16-homologacao`, PR #161 em rascunho; deploy Git bloqueado nesta branch. Não incorporar à main nem mudar os aliases oficiais sem verificar a estratégia de produção e obter aprovação para mudanças críticas.
- A partir da V16.4.2, os dois artefatos geram `/release.json` (versão, aplicação e SHA da fonte). O pacote do Portal usa a mesma versão do MED. SHA ausente significa origem não confirmada; não liberar artefatos sem correspondência com o commit aprovado.

## Testes locais

Use Node compatível com as dependências e pnpm fixado em package.json.
```sh
corepack enable
node scripts/restore-lockfile.mjs
pnpm install --frozen-lockfile
pnpm build
pnpm test
npm ci --prefix homologacao
node --test homologacao/drive-documents.test.mjs homologacao/portal/presentation.test.mjs homologacao/release/http.test.mjs homologacao/release/package.test.mjs
```

O GitHub Actions executa regressão, build, contratos e navegador Chromium com registros sintéticos. Não usar cadastros reais em fixtures. Para empacotar o Portal, consulte [o guia do pacote](homologacao/release/README.md). Para liberação, consulte [o procedimento de publicação e reversão](docs/release-process.md).

Não versionar segredos, arquivos de ambiente ou credenciais; não publicar fixtures. Não alterar permissões do Drive, autenticação ou o banco de produção para executar testes locais.
