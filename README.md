# Amélie · Isa na Receita

Cronograma de estudos para o concurso de Analista-Tributário da Receita Federal: checklist do dia, progresso por disciplina, fases, trilhas e método.

É uma página única (`index.html`), sem build e sem dependências. As marcações ficam no navegador (localStorage); use o botão **Copiar backup** na aba Progresso de vez em quando.

## Salvar na nuvem (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com) (plano gratuito).
2. No **SQL Editor**, cole o conteúdo de `supabase.sql` e clique em **Run**.
3. Em **Settings → API**, copie a *Project URL* e a chave *anon/publishable* e coloque em `SUPA_URL` e `SUPA_KEY` no `index.html`.
4. Na aba Progresso, digite a mesma frase secreta em cada aparelho.

A chave *anon* pode ficar pública: a tabela só é acessada pelas funções `amelie_carregar` e `amelie_salvar`, e cada pessoa só alcança os dados da própria frase secreta.

A versão anterior da Amélie continua em `amelie-antiga.html`.

## Publicar no GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → Branch: `main`, pasta `/ (root)`.
