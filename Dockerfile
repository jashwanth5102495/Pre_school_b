FROM node:22-bookworm-slim

WORKDIR /app

# Install OpenSSL and CA certificates required by Prisma Client on Debian
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Install dependencies cleanly without optional local embedded-postgres binaries
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=optional && rm -rf node_modules/embedded-postgres node_modules/@embedded-postgres

# Copy source and build TypeScript + Prisma Client
COPY tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npx prisma generate && npm run build

ENV NODE_ENV=production
EXPOSE 5000

CMD ["sh", "-c", "npx prisma db push --accept-data-loss && node dist/server.js"]
