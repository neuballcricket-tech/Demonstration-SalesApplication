# ============================================================
# Stage 1 — Build the React frontend
# ============================================================
FROM node:22-alpine AS builder

WORKDIR /build
COPY FrontEnd/dashinterface/package.json FrontEnd/dashinterface/package-lock.json ./
RUN npm ci

COPY FrontEnd/dashinterface/ ./

# No VITE_API_BASE → defaults to "/api" (proxied by nginx)
# No VITE_WS_URL  → auto-detects from window.location (proxied by nginx)
# npm run build = type check (tsc -b) + vite build; a type error fails the image build
RUN npm run build


# ============================================================
# Stage 2 — Serve with nginx + reverse proxy to backend
# ============================================================
FROM nginx:alpine

# Copy built assets
COPY --from=builder /build/dist /usr/share/nginx/html

# Nginx config: SPA + API proxy + WebSocket proxy, security and cache headers
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/security-headers.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
