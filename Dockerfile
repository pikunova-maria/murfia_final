FROM node:20-slim

WORKDIR /app

# Инструменты сборки для нативных модулей (например, better-sqlite3)
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .

ARG APP_VERSION=local
ENV APP_VERSION=$APP_VERSION

RUN npm run build --if-present

EXPOSE 8080

CMD ["node", "server/index.js"]