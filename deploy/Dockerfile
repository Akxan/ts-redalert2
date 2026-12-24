# Runs a finished build: the context is the folder that "npm run release" makes.
FROM node:24-alpine
WORKDIR /game
COPY . .
USER node
EXPOSE 8080
HEALTHCHECK CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz
CMD ["node", "--max-old-space-size=256", "server/server.mjs"]
