FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install --omit=dev

COPY . .

ENV PORT=3001
EXPOSE 3001

VOLUME ["/app/data"]

CMD ["node", "server.js"]
