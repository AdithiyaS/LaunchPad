# syntax=docker/dockerfile:1.7
# Build context: repository root (the gate catalog in /spec is bundled into the jar).
# Base images are pinned to digests by Renovate (renovate.json, pinDigests) so builds are reproducible.

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY spec/gate-catalog.json /src/spec/gate-catalog.json
COPY apps/readiness-api/pom.xml /src/apps/readiness-api/pom.xml
WORKDIR /src/apps/readiness-api
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY apps/readiness-api/src ./src
# Tests run in the pipeline before this build; skipping here keeps the image build fast and deterministic.
RUN --mount=type=cache,target=/root/.m2 mvn -B -q package -DskipTests \
 && java -Djarmode=tools -jar target/readiness-api-*.jar extract --layers --launcher --destination /extracted

FROM eclipse-temurin:21-jre-alpine AS runtime
# Apply Alpine security fixes released after the base image was built (Trivy blocks fixable CRITICALs).
RUN apk upgrade --no-cache
RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app app
WORKDIR /app
# Dependency layers first: they change rarely, so image pushes and pulls stay small.
COPY --from=build --chown=app:app /extracted/dependencies/ ./
COPY --from=build --chown=app:app /extracted/spring-boot-loader/ ./
COPY --from=build --chown=app:app /extracted/snapshot-dependencies/ ./
COPY --from=build --chown=app:app /extracted/application/ ./
USER 10001:10001
EXPOSE 8080 8081
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
# Kubernetes uses the HTTP probes; this HEALTHCHECK only helps when running the image with plain Docker.
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s CMD wget -qO- http://127.0.0.1:8081/actuator/health/liveness || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
