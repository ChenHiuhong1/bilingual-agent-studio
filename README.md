# Bilingual Agent Studio · 双语指令工作台

A small, dependency-free Node.js web app with three tools:

1. **Long-sentence translation** — translate Chinese ⇄ English long, nested sentences while preserving logical structure, terminology, and register.
2. **Agent prompt** — rewrite an informal Chinese request into a clear, executable **English** instruction for an AI coding/research agent.
3. **Chinese prompt refinement** — polish a rough Chinese prompt into a clearer, well-structured **Chinese** prompt optimized for Chinese-friendly LLMs (GLM, Qwen, DeepSeek, ERNIE, Kimi, …).

It works with any OpenAI-compatible `/chat/completions` endpoint.

## API modes

- **Server default** — the host sets one API key in environment variables and every visitor shares it.
- **Bring your own key** — each user enters their own Base URL, model, and API key in the in-app settings drawer. That config is stored only in their browser's `localStorage` and sent with each request; it is never written to the server's disk.

The app also runs without any key for layout, local sentence/clause splitting, history, and configuration checks. Translation, agent-prompt, and refinement requests need a key.

## Run locally

PowerShell:

```powershell
$env:TRANSLATOR_API_KEY="your_api_key"
$env:TRANSLATOR_BASE_URL="https://open.bigmodel.cn/api/paas/v4"
$env:TRANSLATOR_MODEL="glm-5.1"
node server.js
```

Then open <http://localhost:4173>.

On Windows you can also double-click `start-app.bat`. If no `.env` file exists, the app still starts and each user can enter their own API settings in the UI.

See `.env.example` for every supported variable.

## Deploy publicly

This is built for public deployment behind a TLS-terminating platform (the platform provides HTTPS; the app trusts `X-Forwarded-*` when `TRUST_PROXY=true`).

### Render (one click via `render.yaml`)

The included `render.yaml` provisions a free web service. Push the repo to GitHub, create a new **Blueprint** in Render, and (optionally) set `TRANSLATOR_API_KEY` as a secret in the dashboard. Health checks hit `/healthz`.

### Docker (any host)

```bash
docker build -t bilingual-agent-studio .
docker run -p 4173:4173 \
  -e NODE_ENV=production \
  -e TRUST_PROXY=true \
  -e TRANSLATOR_API_KEY=your_server_default_key \
  -e TRANSLATOR_BASE_URL=https://open.bigmodel.cn/api/paas/v4 \
  -e TRANSLATOR_MODEL=glm-5.1 \
  bilingual-agent-studio
```

The image runs as the non-root `node` user and ships a container `HEALTHCHECK`.

### Any Node.js host

```bash
NODE_ENV=production TRUST_PROXY=true \
TRANSLATOR_API_KEY=your_server_default_key \
HOST=0.0.0.0 PORT=4173 \
node server.js
```

For a public app where every user brings their own key, omit `TRANSLATOR_API_KEY`.

> **Always terminate TLS at your platform/proxy.** This app speaks plain HTTP and relies on the proxy for HTTPS. When the request arrives over TLS it emits `Strict-Transport-Security`.

Health check endpoint: `/healthz`.

## Security

The server (pure Node standard library, no third-party packages) implements:

- **Strict security headers** on every response: `Content-Security-Policy` (default-src 'self', no inline scripts), `X-Frame-Options: DENY` + `frame-ancestors 'none'` (clickjacking), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and `Strict-Transport-Security` (HSTS, sent only over TLS).
- **SSRF protection** on user-supplied provider URLs — requires https, blocks `localhost`/`*.local`/`*.internal`/metadata hostnames, resolves DNS and rejects any private, loopback, link-local, CGNAT, or reserved address (covers the `169.254.169.254` cloud-metadata vector). Redirects are never followed. An optional `ALLOWED_PROVIDER_HOSTS` allowlist tightens this further.
- **CSRF / cross-origin defence** — the JSON API rejects cross-site `Origin`s and requires `Content-Type: application/json`, so it can't be driven by a hidden form on another site.
- **Per-IP rate limiting** with `Retry-After`/`X-RateLimit-*` headers and automatic bucket cleanup. Proxy-aware via `TRUST_PROXY` so a direct-facing deployment can't be IP-spoofed.
- **Input hardening** — request-body byte cap, input character cap, provider-config length/format validation, and stripping of CR/LF from header-bound values (header-injection guard).
- **Path-traversal protection** for static files, plus connection timeouts (`requestTimeout`, `headersTimeout`) to resist slowloris.
- **Terse logging** that never records request bodies or secrets, and an upstream-call timeout via `AbortController`.

## Project layout

```
server.js                 # HTTP server, API proxy, security, prompt builders
public/index.html         # UI markup (three modes, settings drawer)
public/styles.css         # design system (dark/light, per-mode accents)
public/app.js             # client logic
public/sw.js              # offline shell cache
public/manifest.webmanifest, public/icon.svg
Dockerfile, render.yaml   # public deployment
.env.example              # all configuration options
```
