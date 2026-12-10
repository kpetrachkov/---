FROM mirror.gcr.io/library/node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3001 3002

CMD ["node", "server-mongo.js"]
