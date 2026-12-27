# Nudge

Point at your running app, say what should change, and get a pull request.

[![Demo: a note on a page becomes a pull request](docs/demo.gif)](docs/demo.mp4)

**GIF stuck or slow to load? [Watch the demo video](https://github.com/vsumit89/nudge/blob/main/docs/demo.mp4)**

<sub>A real request, with the agent's 9 minutes sped up.</sub>

1. **Point.** With the browser extension, click an element or draw a box, and write a note in plain words.
2. **The agent works.** A coding agent changes the code in a locked-down Docker sandbox, inside the rules you set for the repo.
3. **Your team approves.** Lint and type checks run, a pull request opens, and a person reviews it.

Runs asked for by a Requester wait until a Reviewer or Admin approves them.

## How it works

![Nudge's architecture: the extension and dashboard talk to the API, which runs the agent in Docker and opens pull requests on GitHub](docs/architecture.png)

1. The extension sends your note, with the files behind what you pointed at.
2. If a Requester sent it, a Reviewer or Admin approves it in the dashboard.
3. The API gets your code from GitHub and puts a copy in a new sandbox, with the note.
4. The agent works there. It reaches the AI model only through the proxy, which holds the key.
5. The API takes the changed files, undoes anything your rules don't allow, and runs your checks.
6. The API opens the pull request.

To edit the diagram, open [docs/architecture.excalidraw](docs/architecture.excalidraw) at [excalidraw.com](https://excalidraw.com).

## What's in here

| Folder | What it is |
| --- | --- |
| `backend/` | The API (FastAPI, Postgres) and the agent that runs in Docker |
| `packages/dashboard/` | The web app: requests, repos, rules, settings |
| `packages/extension/` | The Chrome extension people point with |
| `packages/source/` | A Vite plugin that labels elements with their file and line |
| `packages/shared/` | Types and design tokens used by the others |
| `packages/playground/` | A small page to try the extension on |

## Before you start

You need:

- [Node.js](https://nodejs.org) 22 or newer
- [uv](https://docs.astral.sh/uv/), which also installs the right Python
- [Docker](https://docs.docker.com/get-docker/), running on the same machine as the API
- Chrome 120 or newer
- A Google account, to create a sign-in client
- For real pull requests: a GitHub account that can create a GitHub App
- For the real agent: a [Sarvam](https://docs.sarvam.ai) API key, or [another model](#use-another-model)

The app you want to change must be built with **React and Vite**, and its code must be on GitHub.

## Run it on your computer

### 1. Install

```sh
git clone <this repo's address> nudge
cd nudge
npm ci
npm run build
npm run pack:source
cp backend/.env.example backend/.env
```

Never commit `backend/.env`. Git already ignores it.

### 2. Set up Google sign-in

Everyone signs in with Google, so this step is required.

1. Open [Google Cloud Console > Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth client ID** of type **Web application**.
2. Under **Authorized redirect URIs**, add `http://localhost:5183/api/v1/auth/google/callback`.
3. Put the client's ID and secret in `backend/.env`, as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### 3. Start it

```sh
npm run db:up        # Postgres in Docker, on port 5435
npm run db:migrate
```

Then start these, each in its own terminal:

```sh
npm run dev:api        # http://localhost:4000
npm run dev:dashboard  # http://localhost:5183
npm run dev:playground # http://localhost:5184, optional
```

Open <http://localhost:5183>, sign in, and create an organization. You become its Admin.

### 4. Add the extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and pick `packages/extension/dist`.
3. Open a page and press **Alt+N** (**Option+N** on a Mac).

You can now try everything with the **Simulated runner**, which needs no keys and changes no code.

### 5. Connect GitHub

[Create a GitHub App](https://github.com/settings/apps/new) with these settings:

| Setting | Value |
| --- | --- |
| Homepage URL | `http://localhost:5183` |
| Callback URL | `http://localhost:5183/api/v1/github/callback` |
| Request user authorization (OAuth) during installation | On |
| Webhook > Active | Off |
| Repository permissions > Contents | Read and write |
| Repository permissions > Pull requests | Read and write |

Then:

1. Create a **client secret** and a **private key** on the app's page. Keep the downloaded `.pem` file outside this folder.
2. Fill in the four `GITHUB_` settings in `backend/.env`. `GITHUB_APP_SLUG` is the last part of the app's address: `github.com/apps/<slug>`.
3. Restart the API, then connect a repo in the dashboard under **Repos**.

### 6. Turn on the agent

1. Put your key in `backend/.env` as `SARVAM_API_KEY`, and restart the API.
2. In the dashboard, open the repo's **Setup** tab, choose **Nudge agent** and a model, and save.
3. Check **Rules**: which paths it may change, its limits, and which checks must pass.
4. Set a monthly budget under **Settings**, in the currency the model's host charges in. Costs in another currency don't count towards it.

The first run takes longer, because it builds the sandbox image.

The agent sends your code to the model's host. The sandbox itself has no internet access and never holds your keys.

### 7. Prepare your app

The Vite plugin tells Nudge which file each element comes from. It isn't on npm, so install the file that `npm run pack:source` made. In your app's folder:

```sh
npm i -D /path/to/nudge/packages/source/nudge-source-0.1.0.tgz
```

```ts
// vite.config.ts
import nudge from '@nudge/source/vite';

export default defineConfig({
  plugins: [nudge(), react()],
});
```

If you commit that change, copy the `.tgz` into your app's repo and install it from there. Otherwise installing fails on other machines, and in the agent's sandbox.

Last, enter your app's address under **Setup**, open the app and press **Alt+N**. More about the plugin: [packages/source/README.md](packages/source/README.md).

## Host it for your team

You need a Linux server with Docker, and a domain. These steps use `nudge.example.com`.

> **Who can sign in:** anyone with a Google account who can reach your Nudge can sign in and create their own organization, and their runs would use your model key. Set the Google consent screen to **Internal** (Google Workspace only), or keep Nudge behind a VPN.

**1. Settings.** Follow the steps above on the server, but with your domain. In `backend/.env`:

```sh
DASHBOARD_URL=https://nudge.example.com
GOOGLE_REDIRECT_URI=https://nudge.example.com/api/v1/auth/google/callback
COOKIE_SECURE=true
DATABASE_URL=postgresql://user:password@host:5432/nudge
```

Change the addresses in the Google client and the GitHub App to match. The included Postgres is meant for development: it uses a simple password and only accepts connections from the same machine. Use your own database, and back it up.

**2. Build and migrate.**

```sh
npm ci
NUDGE_URL=https://nudge.example.com npm run build
npm run pack:source
npm run db:migrate
```

`NUDGE_URL` makes the extension use your server instead of localhost.

**3. Run the API.** Keep it running with systemd or similar:

```sh
uv run --directory backend --no-dev uvicorn app.main:app --port 4000
```

- Run **one** process only, without `--workers`. Runs in progress live in that process.
- Its user must be allowed to use Docker. That is as powerful as root, so give Nudge its own server.
- Each run can use 2 CPUs and 4 GB of memory. `MAX_SANDBOXES` sets how many can work at once.

**4. Serve the dashboard.** Any web server works if it sends `/api/...` to the API **without** the `/api` part, and doesn't hold back live updates. With [Caddy](https://caddyserver.com), which also sets up HTTPS:

```caddyfile
nudge.example.com {
	handle_path /api/* {
		reverse_proxy 127.0.0.1:4000 {
			flush_interval -1
		}
	}
	handle {
		root * /srv/nudge/packages/dashboard/dist
		try_files {path} /index.html
		file_server
	}
}
```

**5. Share the extension.** Give your team the `packages/extension/dist` folder you just built, to load as in step 4 above. Then invite people under **Settings**.

**6. Label your staging site.** Build it with `NUDGE=1 vite build`. Labelled builds show file paths and line numbers to anyone who can open them, so don't do this for production.

**To update:** pull the new version, repeat step 2, restart the API, and reload the extension.

## Use another model

Any host with an OpenAI-compatible API can work, if the model is good at calling tools.

1. Add the model, its address, the name of its key setting and its prices to `MODELS` in `backend/app/agent/models.py`.
2. Add its ID to the Nudge agent's models in both `backend/app/harness.py` and `packages/shared/src/harness.ts`.
3. Put the key in `backend/.env`, restart the API and rebuild the dashboard.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `Missing setting ...` when the API starts | Fill that setting in `backend/.env` |
| Google says `redirect_uri_mismatch` | The address in Google must match `GOOGLE_REDIRECT_URI` exactly |
| The extension says the page isn't connected | Add the page's address under the repo's **Setup** tab |
| The extension says there are no source labels | Add the Vite plugin, and for a built site use `NUDGE=1` |
| A run can't start its sandbox | Check that Docker is running and the API's user can use it |

## Work on Nudge

```sh
npm run typecheck
npm run lint:api
npm run test:api        # needs the database, and Docker for the agent tests
npm run test:source && npm run test:shared && npm run test:extension
```

Conventions are in [AGENTS.md](AGENTS.md).

`claude-code`, `codex-cli`, `gemini-cli` and `opencode` appear in the list of workers but aren't built yet. **Connection test** only works on the project's own demo repo.
