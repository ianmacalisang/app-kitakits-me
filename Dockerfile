# To use this Dockerfile, you have to set `output: 'standalone'` in your next.config.mjs file.
# From https://github.com/vercel/next.js/blob/canary/examples/with-docker/Dockerfile

FROM node:22.17.0-alpine AS base

# Install dependencies only when needed
FROM base AS deps
# Check https://github.com/nodejs/docker-node/tree/b4117f9333da4138b03a546ec926ef50a31506c3#nodealpine to understand why libc6-compat might be needed.
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies based on the preferred package manager
COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* .npmrc ./
RUN \
  if [ -f yarn.lock ]; then yarn --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm i --frozen-lockfile; \
  else echo "Lockfile not found." && exit 1; \
  fi


# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the build.
# ENV NEXT_TELEMETRY_DISABLED 1

# next.config.ts only emits .next/standalone when BUILD_STANDALONE is set —
# Vercel builds skip it entirely.
ENV BUILD_STANDALONE=1

# Server Actions encrypt bound/closure args with a per-build key by default —
# a fresh key every image build means every deploy permanently breaks actions
# still referenced by stale clients ("Failed to find Server Action"). Pinning
# NEXT_SERVER_ACTIONS_ENCRYPTION_KEY at build time keeps bound args decryptable
# across deploys (and across replicas, if ever scaled). Set it as a Coolify
# build variable (`openssl rand -base64 32`). The value is baked into the
# server-actions manifest, so no runtime env is needed.
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
ENV NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$NEXT_SERVER_ACTIONS_ENCRYPTION_KEY

# Per-deployment ID -> Next.js version-skew protection: `?dpl=` on static
# assets, deployment-id headers on nav requests/responses, and automatic hard
# reloads for clients on an old build. Coolify passes SOURCE_COMMIT as a build
# arg automatically. Empty/unset simply disables the feature.
ARG SOURCE_COMMIT
ENV NEXT_DEPLOYMENT_ID=${SOURCE_COMMIT}

RUN \
  if [ -f yarn.lock ]; then yarn run build; \
  elif [ -f package-lock.json ]; then npm run build; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm run build; \
  else echo "Lockfile not found." && exit 1; \
  fi

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
# Uncomment the following line in case you want to disable telemetry during runtime.
# ENV NEXT_TELEMETRY_DISABLED 1

# The standalone server reads NEXT_DEPLOYMENT_ID at runtime to stamp
# deployment-id headers — must match the build-time value so skew detection
# compares equal IDs. ARG is re-declared per-stage; same Coolify build arg.
ARG SOURCE_COMMIT
ENV NEXT_DEPLOYMENT_ID=${SOURCE_COMMIT}

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Remove this line if you do not have this folder
COPY --from=builder /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

# server.js is created by next build from the standalone output
# https://nextjs.org/docs/pages/api-reference/next-config-js/output
CMD HOSTNAME="0.0.0.0" node server.js
