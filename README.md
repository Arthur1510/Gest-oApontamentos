# Gestão Integrada de Apontamentos BIM

Plataforma web para registro e acompanhamento de apontamentos de compatibilização de projetos,
importação de relatórios RSC em PDF, dashboards, apresentações, relatórios A4 e controle de
orçamentos, contratos e medições.

Construída com Next.js 16, React 19, Tailwind CSS 4 e Supabase (banco Postgres, autenticação e storage).

## 1. Requisitos

- Node.js 20 ou superior
- Um projeto no [Supabase](https://supabase.com) (o plano gratuito é suficiente para começar)

## 2. Banco de dados

1. No painel do Supabase, abra **SQL Editor**.
2. Cole e execute o conteúdo de [`schema.sql`](schema.sql). Ele cria as tabelas, as políticas de acesso
   e o bucket de imagens `clashes`.
3. Em **Authentication → Users**, crie os usuários que poderão acessar o sistema.

> As políticas do `schema.sql` liberam leitura e escrita para qualquer cliente com a chave anônima.
> Antes de usar em produção, revise-as para restringir o acesso a usuários autenticados.

## 3. Variáveis de ambiente

Copie `.env.local.example` para `.env.local` e preencha com os dados de **Project Settings → API** do
seu projeto Supabase:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<seu-projeto>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<sua-chave-anon>
```

O arquivo `.env.local` não é versionado. Nunca use a chave `service_role` nessas variáveis, pois
tudo que começa com `NEXT_PUBLIC_` fica visível no navegador.

## 4. Identidade visual

Toda a marca fica em um único arquivo: [`src/config/brand.ts`](src/config/brand.ts).

| Campo          | Onde aparece                                                   |
| -------------- | -------------------------------------------------------------- |
| `name`         | Cabeçalhos, menu lateral, capas de relatório, título da aba    |
| `shortName`    | Texto usado como logotipo (menu, login, capas)                 |
| `website`      | Rodapé do login e das apresentações (deixe `''` para ocultar)  |
| `productName`  | Título da aba do navegador                                     |
| `colors.*`     | Paleta completa da interface, gráficos e relatórios            |

As cores são aplicadas como variáveis CSS e usadas pelos utilitários Tailwind `brand-*`
(`bg-brand`, `text-brand-accent`, `from-brand-accent to-brand-secondary` etc.). Para trocar o favicon,
substitua `src/app/favicon.ico`.

O título do dashboard executivo exportado em Excel fica no modelo `public/templates/template_orcamentos.xlsx`
e pode ser editado diretamente no Excel, mantendo os nomes das abas.

## 5. Executar

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:3000
npm run build      # build de produção
npm start          # servidor de produção
```

## Estrutura

```
src/
  app/            páginas (apontamentos, RSC, dashboard, apresentação, relatórios, orçamentos, projetos, login)
  components/     componentes de interface por módulo
  config/brand.ts identidade visual
  lib/            cliente Supabase, parsers de PDF, exportação Excel, utilitários
  types/          tipos TypeScript do domínio
schema.sql        estrutura do banco de dados
```
