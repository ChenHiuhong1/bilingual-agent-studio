# syntax=docker/dockerfile:1
FROM node:22-alpine

# Drop privileges: run as the built-in non-root "node" user.
WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY public ./public

ENV NODE_ENV=production
ENV PORT=4173
ENV HOST=0.0.0.0
ENV TRUST_PROXY=true

EXPOSE 4173
USER node

# Container-level health check hitting the app's own endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4173)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
