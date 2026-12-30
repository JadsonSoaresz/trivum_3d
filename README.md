# Trivum 3D

Sistema de gestão para empresas de impressão 3D: leva o pedido do orçamento à entrega e mostra quanto cada peça custou.
Cobre a fase MVP do documento de requisitos.

## Rodar na sua máquina

Precisa só do Node.js 20.9 ou mais novo. O banco já vem embutido.

```
npm install
npm run build
npm start
```

Abra http://localhost:3000 e cadastre sua empresa. Na primeira vez, o servidor leva alguns segundos para criar o banco.
Para usar no celular, abra o endereço "Network" que aparece no terminal, com o aparelho na mesma rede.

Para programar, use `npm run dev`.

### Ver com dados de exemplo

Com o sistema fechado, rode `npm run demo`. Entre com `dono@demo.local` e a senha `demo1234`. Não rode em produção.

## Quem acessa

Várias empresas usam a mesma instalação, cada uma com seu cadastro e sem ver os dados das outras. Dentro da empresa não há
níveis de acesso: todo usuário vê e faz tudo. Os clientes da empresa não entram no sistema; recebem o PDF e as mensagens.

## Colocar em produção

Copie `.env.example` para `.env` e preencha:

- `DATABASE_URL`: connection string do Supabase ou de outro Postgres. As tabelas são criadas na primeira partida.
- `APP_URL`: endereço público, com `https://`. Também ativa o cookie seguro.
- `SMTP_URL` e `SMTP_REMETENTE`: e-mail de recuperação de senha. Sem isso, o link aparece no terminal.
- `BACKUP_DIR`: pasta das cópias, de preferência em outro disco.

Use um servidor com disco permanente (VPS, Railway, Render com volume), porque os anexos ficam em `DADOS_DIR`.
A Vercel não serve sem adaptar o armazenamento de arquivos. Mantenha uma única instância e coloque um proxy com HTTPS
na frente, que defina o cabeçalho `X-Forwarded-For`.

## Backup

Com o banco embutido, o sistema grava uma cópia por dia em `data/backups` e guarda 30 dias. Com `DATABASE_URL`, a cópia do
banco fica por conta do provedor, e o sistema copia só os anexos. Para restaurar, feche o sistema e rode:

```
npm run restaurar -- data/backups/banco-AAAA-MM-DD.tar.gz
```

O banco atual não é apagado: fica guardado ao lado, com outro nome.

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `db/migrations` | tabelas, visões, auditoria e isolamento por empresa (RLS) |
| `src/lib/calculo.ts` | cálculo do orçamento, usado na tela e no servidor |
| `src/lib/servicos` | regras de negócio (RN-01 a RN-16) |
| `src/acoes` | gravações, sempre com conferência de sessão |
| `src/app` | telas e rotas |
| `testes` | testes do cálculo e das regras (`npm test`) |

Para mudar o banco, crie `003_nome.sql` em `db/migrations`. Nunca edite uma migração já aplicada.
