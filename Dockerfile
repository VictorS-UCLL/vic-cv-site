# Step 1: test and build the site. If this fails, there is no image.
# The Node version is the one from mise.toml. A tag can be moved to other contents later, a digest (@sha256) can't.
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /site
ENV ASTRO_TELEMETRY_DISABLED=1
# First only the list of packages. As long as that doesn't change, Docker reuses the installed ones.
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm test && npm run build && npm run size

# Step 2: only a web server and the finished files. No Node and no source code, so there is less to break into.
# This nginx is made to run without admin rights.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site/dist /usr/share/nginx/html
