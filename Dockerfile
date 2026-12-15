FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN npm run build --if-present

ARG APP_VERSION=local
ENV APP_VERSION=$APP_VERSION

EXPOSE 8080

CMD ["node", "server/index.js"]