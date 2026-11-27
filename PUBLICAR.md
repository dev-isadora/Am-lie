# Como colocar o sistema de estudos no ar (de graça)

Mesmo esquema do Actra, mas separado: banco próprio no **Turso** e site próprio no **Render**.
Use as mesmas contas que você já tem (as do Actra). Tempo: uns 20 minutos.

## 1. Turso: criar o banco de dados
1. Entre em **app.turso.tech** com a sua conta (a do Actra).
2. **Create Database** → nome: `estudos` → região **AWS US East (Virginia)**.
3. Abra o banco e copie a **URL** (`libsql://...turso.io`).
4. **Create Token** → leitura e escrita, **sem expiração** → copie e guarde. Não compartilhe.

## 2. Render: publicar o site
1. Entre em **dashboard.render.com** com a sua conta (a do Actra).
2. **New → Web Service** → escolha o repositório deste sistema.
   - Se ele não aparecer: **Configure account** / **Configure GitHub App** → libere o repositório → volte.
3. Preencha:
   - **Name:** o nome do sistema (vira o endereço `nome.onrender.com`)
   - **Branch:** `main` · **Region:** Virginia (US East) · **Runtime:** Docker · **Instance Type:** Free
4. **Environment Variables:**

| Nome | Valor |
|---|---|
| `TURSO_DATABASE_URL` | URL do passo 1.3 |
| `TURSO_AUTH_TOKEN` | token do passo 1.4 |
| `ADMIN_EMAIL` | seu e-mail de login |
| `ADMIN_PASSWORD` | uma senha forte |
| `ADMIN_NAME` | Isa |

5. **Advanced → Health Check Path:** `/api/health`
6. **Deploy Web Service** e aguarde ficar **Live** (5 a 10 minutos).

## 3. cron-job.org: manter acordado
Crie um segundo cronjob (o do Actra continua) com a URL `https://SEU-LINK.onrender.com/api/health`, a cada 10 minutos.

## Se algo der errado
No Render, aba **Logs**: a linha `Sistema de estudos rodando ... (banco: Turso)` indica sucesso.
`Falha ao iniciar` costuma ser URL ou token do Turso copiados com erro.
