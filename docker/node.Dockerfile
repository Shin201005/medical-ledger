FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY contracts/package.json contracts/package.json
RUN npm ci --no-audit --no-fund
COPY --chown=node:node . .
RUN mkdir -p /deployment && chown node:node /deployment
USER node
CMD ["npm","start","-w","backend"]
