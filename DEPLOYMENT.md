# Deployment Guide

## Environments

| Mode | How to run | Backend URL | Served on |
|------|-----------|-------------|-----------|
| **Local dev** | `npm run dev` | `http://localhost:8000` (direct) | `http://localhost:5173` |
| **Docker (local test)** | `docker compose up` | nginx proxy → backend IP | `http://localhost:6002` |
| **Docker (production)** | pull from DockerHub + `docker compose up` | nginx proxy → backend IP | `http://localhost:6002` |

---

## Local Development

Requirements: backend running on `localhost:8000`, Node 20+.

```bash
cd FrontEnd/dashinterface
npm install        # first time only
npm run dev
```

The Vite dev server loads `FrontEnd/dashinterface/.env.development` automatically:
```
VITE_API_BASE=http://localhost:8000
```
All API calls go directly to the backend. No nginx, no Docker.

---

## Docker Build & DockerHub Publish

### 1. Update the backend URL in `nginx/default.conf`

Before building, confirm the backend host:port is correct.
Find this line in `nginx/default.conf` and update it (and the `/ws` line below it):

```nginx
proxy_pass http://72.60.199.165:8002/;
```

> This is the **only** place to change when the backend IP/port changes: `Dockerfile` and `Dockerfile.dev` both copy this file.
> The build bakes this URL into the nginx config — rebuild required after any change.

### 2. Build the image

```bash
# Run from repo root (MVP-Demo/)
docker build -f Dockerfile.dev -t thaarushi/freight-fe-beta:development .
```

### 3. Push to DockerHub

```bash
docker login
docker push thaarushi/freight-fe-beta:development
```

### 4. Deploy on server

```bash
docker compose pull
docker compose up -d
```

The `docker-compose.yml` pulls `thaarushi/freight-fe-beta:development` and exposes it on port `6002`.

---

## How the Proxy Works (Docker mode)

```
Browser → nginx :80 /api/* → backend :8002/*   (strips /api prefix)
Browser → nginx :80 /*     → React SPA (index.html fallback)
```

The frontend is built **without** `VITE_API_BASE`, so it defaults to `/api`. Nginx rewrites that to the real backend URL at runtime.

---

## Nginx Config (`nginx/`)

`nginx/default.conf` is the server block; `nginx/security-headers.conf` holds the security headers and is included in the server block and in every location that sets its own header (nginx drops inherited `add_header` lines in a block that has one).

| Setting | Value | Why |
|---------|-------|-----|
| `X-Content-Type-Options` | `nosniff` | No MIME sniffing of responses |
| `X-Frame-Options` | `DENY` | The app cannot be framed (clickjacking) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Other sites only see the origin, never app paths |
| `Permissions-Policy` | camera, microphone, geolocation, payment, usb off | The app uses none of them |
| `Content-Security-Policy-Report-Only` | see the file | Report-only until checked in production (below) |
| `Strict-Transport-Security` | commented out | Turn on only once the site is served over HTTPS only |
| `server_tokens` | `off` | No nginx version in headers and error pages |
| `Cache-Control` | `/assets/`: 1 year, `immutable`; everything else: `no-cache` | `/assets/` names change with every build; `index.html` and the other public files keep their names, so they are revalidated (304 when unchanged) |
| `gzip` | on for HTML, CSS, JS, JSON, SVG, text over 1 KB | Not for images, xlsx, pdf (already compressed) |
| `client_max_body_size` | `25m` | Tariff Excel sheets, quotation PDFs and KYC documents (the default 1 MB rejected larger uploads with 413) |
| `X-Forwarded-Proto` | passed to `/api/` and `/ws` | Keeps the browser's scheme when a TLS proxy in front sets it |
| `/ws` `proxy_read_timeout` / `proxy_send_timeout` | `1h` | The chat socket sends no pings; the 60 s default dropped idle sockets and slow AI replies |

### Switching the CSP to enforcing

The policy ships as `Content-Security-Policy-Report-Only`: browsers log violations in the console but block nothing. After a deploy:

1. Open the production site with the browser console open and go through every page, including the chat assistant (WebSocket), a quotation preview (opens in a new window: check its console too), saving a quotation PDF, a tariff upload and a KYC upload.
2. Look for `[Report Only] Refused to ...` messages. If a legitimate resource is reported, add its source to the matching directive in `nginx/security-headers.conf`. Older Safari versions may report the `wss://` chat socket against `connect-src 'self'`; if so add `wss://<your host>`.
3. When the console is clean, rename the header in `nginx/security-headers.conf` from `Content-Security-Policy-Report-Only` to `Content-Security-Policy`, rebuild and deploy, then repeat step 1.

### Turning on HSTS

Only when the site is reachable over HTTPS alone: uncomment the `Strict-Transport-Security` line in `nginx/security-headers.conf` (or set it on the TLS terminator). Browsers then refuse plain HTTP for this host for `max-age` seconds, so do not enable it while HTTP is still in use.

---

## Checklist Before Publishing to DockerHub

- [ ] Backend IP/port in `nginx/default.conf` `proxy_pass` is correct
- [ ] `npm run build` passes locally with zero errors (`npx tsc --noEmit`)
- [ ] Tested locally with `npm run dev` against `localhost:8000`
- [ ] `docker build` completes without errors
- [ ] Smoke-tested the Docker image locally on `localhost:6002` before pushing
- [ ] `docker push thaarushi/freight-fe-beta:development`

---

## Key Files

| File | Purpose |
|------|---------|
| `Dockerfile.dev` | Builds React app + nginx image for Docker deployment |
| `nginx/default.conf` | nginx server block: SPA fallback, `/api/` and `/ws` proxy, cache, gzip, upload limit |
| `nginx/security-headers.conf` | Security headers (CSP report-only), included by `default.conf` |
| `docker-compose.yml` | Pulls image from DockerHub, maps port 6002→80 |
| `FrontEnd/dashinterface/.env.development` | Vite env for local dev (`VITE_API_BASE=http://localhost:8000`) |
| `FrontEnd/dashinterface/vite.config.ts` | Vite config (dev server on port 5173) |
| `FrontEnd/dashinterface/src/api.ts` | All API calls — `BASE` reads from `VITE_API_BASE` or falls back to `/api` |
