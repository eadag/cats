# syntax=docker/dockerfile:1

# 在构建机器架构上安装依赖和编译 Angular，输出静态网页。
# Install dependencies and compile Angular on the build machine's architecture into static files.
FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY angular.json tsconfig*.json ./
COPY src ./src
COPY public ./public
RUN npm run build -- --configuration production

# 运行时只需要 Nginx 和编译后的网页，不运行 Angular 开发服务器。
# Serve compiled pages with Nginx at runtime without the Angular development server.
FROM nginx:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/dist/cats/browser/ /usr/share/nginx/html/
EXPOSE 80
