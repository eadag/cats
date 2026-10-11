# syntax=docker/dockerfile:1

# 编译阶段使用构建机器的架构；Java JAR 可在 x86 服务器运行。
# Compile on the build machine's architecture; the Java JAR also runs on the x86 server.
FROM --platform=$BUILDPLATFORM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build

# 先缓存 Maven 依赖，再复制业务代码，减少后续构建的重复下载。
# Cache Maven dependencies before copying source code to reduce downloads on subsequent builds.
COPY pom.xml ./
RUN mvn -B -ntp dependency:go-offline
COPY src ./src
# 测试在发布前单独执行；镜像构建不连接本地或云端数据库。
# Run tests separately before release; image builds do not connect to local or cloud databases.
RUN mvn -B -ntp -DskipTests package

# 将 AWS 美国东部的公开 RDS 根证书加入 Java 信任库，支持 VERIFY_IDENTITY。
# Add public RDS roots for us-east-1 to Java's truststore for VERIFY_IDENTITY connections.
# changeit 仅是公开证书信任库的密码，不是数据库密码；更新证书时重新构建镜像。
# changeit protects a public-certificate truststore, not database credentials; rebuild to refresh certificates.
RUN <<'EOF'
set -eu
mkdir -p /tmp/rds-certs
curl -fsSL --retry 3 https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem -o /tmp/rds-bundle.pem
cp "$JAVA_HOME/lib/security/cacerts" /tmp/cats-cacerts
awk '/-----BEGIN CERTIFICATE-----/ {n++; file=sprintf("/tmp/rds-certs/rds-%d.pem", n)} file {print > file} /-----END CERTIFICATE-----/ {close(file); file=""}' /tmp/rds-bundle.pem
test -f /tmp/rds-certs/rds-1.pem
for certificate in /tmp/rds-certs/*.pem; do
    keytool -importcert -noprompt -trustcacerts -keystore /tmp/cats-cacerts -storepass changeit -alias "cats-$(basename "$certificate" .pem)" -file "$certificate"
done
EOF

# 运行镜像仅包含 JRE、应用和公开证书，不包含源码、数据库密码或附件。
# Ship only the JRE, application and public certificates, without source code, database passwords or uploads.
FROM eclipse-temurin:21-jre-jammy AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 cats \
    && useradd --uid 10001 --gid cats --no-create-home --shell /usr/sbin/nologin cats \
    && mkdir -p /app/storage /app/certs \
    && chown 10001:10001 /app/storage
WORKDIR /app
COPY --from=build /build/target/cats-0.0.1-SNAPSHOT.jar /app/app.jar
COPY --from=build /tmp/cats-cacerts /app/certs/cacerts

# 给堆外内存留出空间；保留系统根证书并信任 RDS 根证书。
# Leave room for non-heap memory; trust both standard system roots and RDS roots.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65.0 -Djavax.net.ssl.trustStore=/app/certs/cacerts -Djavax.net.ssl.trustStorePassword=changeit" \
    CATS_STORAGE_PATH=/app/storage \
    TZ=Asia/Singapore
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
