# Bot VOSTPT

Este projeto executa o bot Discord da VOSTPT e os processos agendados que
publicam informação nas redes sociais.

Consulta o [changelog completo](https://github.com/vostpt/bot/blob/master/CHANGELOG.md)
para alterações, correções e requisitos de atualização.

## Requisitos e instalação

Usa Node.js 20 ou 22. Instala as dependências:

```sh
npm ci
```

Cria a configuração local a partir do exemplo:

```bash
cp .env.example .env
```

Preenche as credenciais e os IDs dos canais necessários. A lista completa e as
opções para ativar/desativar tarefas estão em `.env.example`. Não guardes
segredos no Git.

## Executar o bot

Aplica as migrações da base de dados de desenvolvimento e inicia o bot:

```sh
npx sequelize-cli db:migrate --env development
npm start
```

Os comandos slash são registados no servidor configurado por `CLIENT_ID` e
`GUILD_ID`:

```sh
npm run commands:deploy
```

Para usar triggers e os comandos prefixados que ainda existem, ativa a intenção
privilegiada Message Content na aplicação Discord. O comando Corona fica
excluído do registo slash.

## Chat, agentes e telemetria

- Para ativar `!chat <pergunta>`, configura `LLM_CHAT_ENABLED=true` e
  preenche `LLM_API_KEY` e `LLM_MODEL` com a chave e o identificador do
  modelo do OpenRouter. As perguntas são enviadas ao fornecedor.
- `LLM_ALLOWED_CHANNELS` aceita IDs de canais separados por vírgulas e
  aplica-se ao chat e aos agentes. Deixa-o vazio para permitir todos os canais.
- Para ativar `!agent` e `!agents`, aplica as migrações na base de dados
  usada pelo bot, configura o OpenRouter e define `AGENTS_ENABLED=true`.
  Usa `!agent --help` para consultar as opções de agendamento e `!agents`
  para listar os agentes do servidor. Os resultados são enviados ao canal de
  criação e por mensagem direta ao criador.
- `LLM_CHAT_ONLY=true` ativa o chat e suspende os restantes comandos,
  triggers, tarefas periódicas do bot e o webhook Copernicus. Os agentes
  continuam disponíveis quando `AGENTS_ENABLED=true`. Para escrever perguntas
  no terminal após a ligação ao Discord, define `LLM_CHAT_LOCAL_INPUT=true`.
- Para exportar telemetria, define `OTEL_ENABLED=true` e configura
  `OTEL_EXPORTER_OTLP_ENDPOINT` e o protocolo conforme o coletor.

## Encurtar ligações no Twitter/X

Para encurtar as ligações HTTP e HTTPS no texto das publicações, configura
`LINK_SHORTENER_TOKEN` com um token do serviço. O endereço base
`LINK_SHORTENER_BASE_URL` usa HTTPS e tem o valor predefinido
`https://go.vost.pt`. O limite de espera por ligação distinta é de 5000 ms
(`LINK_SHORTENER_TIMEOUT_MS`). Define `LINK_SHORTENER_ENABLED=false` para
desativar a funcionalidade. Em caso de falha, a publicação mantém a ligação
original. O modo shadow mantém todas as ligações originais.

## Pré-visualizar publicações em segurança

Para consultar os dados atuais e imprimir as publicações que seriam feitas,
usa o [modo shadow](./pt-shadow-mode.md). Este modo usa uma base de dados SQLite
isolada e regista as saídas previstas para Discord, Twitter/X, Mastodon,
Facebook, Telegram e Bluesky sem as publicar.

```sh
npm run shadow
npm run shadow -- warnings weather
npm run shadow:watch
```

## Testes

Executa toda a suite de testes:

```sh
npm test -- --runInBand
```

Executa os testes offline de arranque e dos adaptadores:

```sh
npm run test:smoke
```

Os testes live opcionais autenticam-se nas APIs selecionadas, mas não publicam
mensagens. Ativa-os explicitamente e escolhe os serviços:

```sh
LIVE_SMOKE_TESTS=true LIVE_SMOKE_TARGETS=discord,twitter,telegram npm run test:smoke:live
```

Verifica o estilo do código:

```sh
npm run lint -- src/ config/ scripts/
```

Consulta [Modo shadow](./pt-shadow-mode.md) e [Testes](./pt-testing.md) para
mais detalhes.
