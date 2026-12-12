# VOSTPT Bot

See the [complete changelog](https://github.com/vostpt/bot/blob/master/CHANGELOG.md)
for changes, fixes, and upgrade requirements.

This project runs the VOSTPT Discord bot and its scheduled information feeds to
social networks.

## Requirements and installation

Use Node.js 20 or 22. Install dependencies with:

```sh
npm ci
```

Create local configuration from the template:

```bash
cp .env.example .env
```

Fill in credentials and channel IDs for the services you want to use. The full
list and scheduled-job switches are in `.env.example`. Keep real secrets out of
Git.

## Run the bot

Apply the local development database migrations, then start the bot:

```sh
npx sequelize-cli db:migrate --env development
npm start
```

Slash commands are registered to the guild configured by `CLIENT_ID` and
`GUILD_ID`:

```sh
npm run commands:deploy
```

The Discord application needs the Message Content intent enabled for triggers
and the remaining prefix commands. Corona is excluded from slash registration.

## Chat, agents, and telemetry

- To enable `!chat <question>`, set `LLM_CHAT_ENABLED=true` and provide an
  OpenRouter key and model identifier in `LLM_API_KEY` and `LLM_MODEL`.
  Questions are sent to the provider.
- `LLM_ALLOWED_CHANNELS` takes comma-separated channel IDs and applies to
  chat and agent commands. Leave it empty to allow all channels.
- To enable `!agent` and `!agents`, apply the migrations to the bot's
  database, configure OpenRouter, and set `AGENTS_ENABLED=true`. Run
  `!agent --help` for scheduling options and `!agents` for the guild's agent
  list. Answers are sent to the channel where the agent was created and as
  a direct message to its creator.
- `LLM_CHAT_ONLY=true` enables chat and suspends the other commands, message
  triggers, the bot's routine jobs, and the Copernicus webhook. Agents remain
  available when `AGENTS_ENABLED=true`. Set `LLM_CHAT_LOCAL_INPUT=true` to
  enter questions in the terminal after the bot connects to Discord.
- To export telemetry, set `OTEL_ENABLED=true` and configure
  `OTEL_EXPORTER_OTLP_ENDPOINT` and the protocol for your collector.

## Shorten links on Twitter/X

To shorten HTTP(S) links in post text, set `LINK_SHORTENER_TOKEN` to a token
issued by the service. `LINK_SHORTENER_BASE_URL` requires HTTPS and defaults
to `https://go.vost.pt`. The default timeout per distinct URL is 5000 ms
(`LINK_SHORTENER_TIMEOUT_MS`). Disable the feature with
`LINK_SHORTENER_ENABLED=false`. A failed request leaves the original URL in
the post. Shadow mode keeps all original URLs.

## Preview posts safely

To fetch current upstream data and print the publications that would be made,
use [Shadow mode](./shadow-mode.md). It uses an isolated SQLite database and
logs planned Discord, Twitter/X, Mastodon, Facebook, Telegram, and Bluesky
outputs instead of publishing them.

```sh
npm run shadow
npm run shadow -- warnings weather
npm run shadow:watch
```

## Tests

Run the full automated test suite:

```sh
npm test -- --runInBand
```

Run the offline startup and adapter smoke tests:

```sh
npm run test:smoke
```

Optional live smoke tests authenticate with selected APIs but do not publish
posts. Enable them explicitly and choose targets as needed:

```sh
LIVE_SMOKE_TESTS=true LIVE_SMOKE_TARGETS=discord,twitter,telegram npm run test:smoke:live
```

Run lint checks:

```sh
npm run lint -- src/ config/ scripts/
```

See [Shadow mode](./shadow-mode.md) and [Testing](./testing.md) for details.
