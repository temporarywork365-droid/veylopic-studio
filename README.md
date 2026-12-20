# Veylopic Studio

[Project website](https://temporarywork365-droid.github.io/veylopic-studio/) · [Download v0.3.0](https://github.com/temporarywork365-droid/veylopic-studio/releases/download/v0.3.0/Veylopic-Studio.zip) · [Release notes](https://github.com/temporarywork365-droid/veylopic-studio/releases) · [Build checks](https://github.com/temporarywork365-droid/veylopic-studio/actions/workflows/check.yml)

**Free, MIT-licensed software. You host it. You choose your AI provider.**

Veylopic Studio provides the agent builder, workflow editor, monitoring tools and provider connectors. There is no hosted Studio account, shared inference server, bundled API key or included AI credit. You can use a computer you already own. No paid server is required for local use.

| What you need | Who provides it |
| --- | --- |
| Studio source code and provider connectors | This repository, free under MIT |
| Computer or server, storage, updates and backups | You |
| Model access | Your own provider account or a local model such as Ollama |
| Hosting fees, paid inference or third-party tool charges | You pay the services you choose directly |

**One installation per owner.** Share the repository or source archive with other people so they can start their own installation. Keep your running instance, .env and data directory private. Workspaces group projects inside a single installation and do not isolate different people.

The browser talks to the Studio backend at its own origin. Fonts are served locally. Each new installation starts without provider credentials. Your server contacts the models, tools and external services you choose. Review each endpoint before sending it data.

[Download development source (main)](https://github.com/temporarywork365-droid/veylopic-studio/archive/refs/heads/main.zip) · [Phone and desktop installation](#install-on-mobile-or-desktop) · [Security](SECURITY.md)

![Dashboard showing agent runs, elapsed time, tool calls and token usage with a local test model](docs/desktop.png)

[Mobile view](docs/mobile.png) · [Studio home](docs/home.png)

## Run locally

On Windows with Node.js 24 and npm installed, extract the ZIP and double-click **Start Studio.cmd**. The first launch downloads dependencies. Open the local address shown in the terminal. Keep the window open while using the app.

For manual installation on any supported system, use Node.js 24 with npm. Extract the source ZIP, open a terminal in the folder containing package.json and run the following commands. In Windows PowerShell you can use npm.cmd in place of npm.

```sh
npm ci
npm run setup
npm run build
npm start
```

Open [the dashboard](http://127.0.0.1:3000/?studio=1). Leave the server running. Setup generates a random credential encryption key in .env on first use. Back up .env privately along with data/. Existing .env files remain unchanged. If configuring manually, supply a unique 32-byte hex key. Losing the key prevents access to saved provider credentials.

## First execution

1. Select **Connect a provider**. Choose OpenAI, Anthropic, Gemini, xAI, OpenRouter, Groq, DeepSeek, Mistral, Ollama or a custom OpenAI-compatible endpoint. Use a trusted endpoint. Provider charges and tool support vary. For local Ollama, install a model and enter its exact name and the server URL, e.g. http://127.0.0.1:11434 on the same host.
2. Select **New agent**. Start with a template or enter your own instructions. Select the connection and model in Agent Builder and save. Review tool permissions before enabling any actions.
3. In **Agent Playground**, try “Write a three-line welcome note.” Open the dashboard in a second tab to follow progress. Use **Execution History** for outputs and event details.
4. Explore visual workflows, knowledge documents, saved memory, plugins and the testing center. Keep private data out of prompts and logs.

## Monitoring

The dashboard refreshes while visible, roughly every 3.5 seconds. Timers update each second. Total runtime sums durations including approval waits, so concurrent runs overlap. The server retains up to 500 recent runs across workspaces. Execution History lists the latest 100 for a workspace. Metrics use retained runs only. Agent filters include agents with recorded runs. Tokens depend on usage returned by the provider. The JSON download includes filtered run metadata without prompts or tool arguments. Treat names and model identifiers as private. Screen options are saved on this device.

## Install on mobile or desktop

Build and start the server first. In a supported browser use **Dashboard → Install App** or the browser install menu. On iPhone use Safari → Share → Add to Home Screen. The PWA opens the dashboard. It needs your running server for data and execution. It does not contain an offline model. A phone's localhost refers to the phone.

For phone access use a trusted private HTTPS reverse proxy on the server, pointing to 127.0.0.1:3000. Set OPENAGENT_AUTH_MODE=protected and a long random OPENAGENT_ADMIN_PASSCODE in .env before restarting. Restrict access to trusted devices, rate-limit login at the proxy and disable buffering for /api/runs/stream. Do not expose the development server or an unauthenticated instance. GitHub Pages cannot run the Express backend.

## Docker

Create .env with npm run setup or from .env.example. Set a persistent encryption key and a long random admin passcode. Run `docker compose up --build -d`. Compose publishes on host loopback and stores the JSON database in a named volume. In a container, localhost is the container itself. Use a reachable trusted provider URL.

## Runtime behavior

- Stop requests cancel further processing. Already completed external actions and usage billed by a provider cannot be reversed. Provider calls return a model response before text is displayed in batches. A stopped run preserves partial text. A step limit without a final answer is recorded as failed.
- Session notes last until the server restarts. Persistent notes are stored in the workspace file. Notes used in responses may appear in history. An archived agent keeps its configuration and cannot run until restored.
- Workflow nodes must be connected to Start. False conditions skip their branch. A join combines active inputs in edge order, separated by newlines. Review tool inputs before approving a workflow. Run agents that require interactive tool approval in Playground.
- Plugin selections are configuration metadata. Only implemented tools are callable by the engine. External agent URLs are references. Custom model endpoints must support OpenAI-compatible chat completions.
- Back up the data directory and encryption key before upgrading. If reading the database fails, the server stops without replacing the file. Check disk space and permissions, preserve the affected files and restore a verified backup.

## Ownership and terms

Veylopic Studio is independent software. Provider names identify compatible services. Their trademarks belong to their respective owners. No provider affiliation, endorsement, model license or permission to use a third party's data is implied.

You operate your installation. Only connect accounts, tools and data you are authorized to use. Review provider terms, fees, retention settings and applicable privacy requirements before sending data. Check model output and approve sensitive actions yourself. The software comes without warranty, subject to the [MIT license](LICENSE) and applicable law.

The MIT license covers the project's own code. Dependencies and fonts retain their respective licenses. See [third-party notices](THIRD_PARTY_NOTICES.md). Keep the license and notices when redistributing. A production build also includes bundled dependency licenses in `dist/dependency-licenses.md`.

## Existing local installations

Back up your database and matching encryption key together before upgrading. Stop the old process before opening its data with this version. Existing `OPENAGENT_*` configuration keys, `openagent.db.json` and export format identifiers are preserved for compatibility. If you change directories, explicitly point the new installation to the intended data directory and keep the original key. With Compose, keep the same project name and volume. Never run two instances against one file.

## Contributing and releases

- `npm run dev` starts Express with Vite for local development.
- `npm run lint` checks TypeScript. `npm test` runs unit tests and a protected-mode integration test against an isolated mock Ollama server. No real API key is needed.
- `npm run build` bundles the PWA and generates exports/veylopic-studio-source.zip from the explicit list in scripts/source.mjs. Update that list when adding files. Rebuild after changes.
- After building, run `npm run test:browser` with Microsoft Edge on Windows or Chrome elsewhere. Set BROWSER_PATH to override the executable. The suite starts a temporary isolated server and local mock model.
- Use the extracted source directory as the repository root. Keep .github, .gitignore and .env.example. Never commit .env, data, exports, node_modules or dist. For a fork, override VITE_REPO_URL in .env with its public GitHub URL and rebuild.
- Before a public release test on physical devices and with the intended providers. See [security notes](SECURITY.md), [contributing](CONTRIBUTING.md) and [license](LICENSE).
