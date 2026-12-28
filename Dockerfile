# Step 1: test and build the site. If this fails, there is no image.
# The Node version is the one from mise.toml. A tag can be moved to other contents later, a digest (@sha256) can't.
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /site
ENV ASTRO_TELEMETRY_DISABLED=1
# First only the list of packages. As long as that doesn't change, Docker reuses the installed ones.
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# Which commit and which run this is, for "How this page got to you" (Trail.astro). Nothing secret: it ends up on the page.
ARG PUBLIC_COMMIT PUBLIC_COMMIT_DATE PUBLIC_RUN_ID PUBLIC_RUN_NUMBER
RUN npm test && npm run build && npm run size

# Step 2: only a web server and the finished files. No Node and no source code, so there is less to break into.
# This nginx is made to run without admin rights.
FROM nginxinc/nginx-unprivileged:1.31.7-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site/dist /usr/share/nginx/html
