# Dependency image for Vite. Source is bind-mounted by docker-compose.dev.yml.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY contracts/package.json contracts/package.json
RUN npm ci --no-audit --no-fund \
    && mkdir -p /app/frontend/node_modules \
    && chown node:node /app/node_modules /app/frontend /app/frontend/node_modules
USER node
CMD ["npm", "run", "dev", "-w", "frontend", "--", "--port", "5173", "--strictPort"]
