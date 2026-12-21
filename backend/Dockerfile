# 배포용 이미지. GitHub Actions(backend-ci의 image 작업)가 ARM 러너에서 빌드해 GHCR에 올린다. 접속 정보는 이미지에 넣지 않고 실행할 때 환경 변수로 받는다.
# 테스트는 CI가 하므로 여기서는 jar만 만든다.

FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace

# 의존성부터 받아 두면 소스만 바뀐 빌드에서 캐시를 쓴다.
# Windows에서 커밋한 gradlew에는 실행 권한이 없으므로 sh로 호출한다(CI와 같다).
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
RUN sh ./gradlew --no-daemon dependencies > /dev/null

COPY src src
RUN sh ./gradlew --no-daemon bootJar

# build/libs에는 실행용 jar와 *-plain.jar가 함께 생긴다. plain이 아닌 쪽만 고른다.
RUN set -e; \
    for jar in build/libs/*.jar; do \
        case "$jar" in *-plain.jar) ;; *) cp "$jar" /workspace/app.jar ;; esac; \
    done; \
    test -f /workspace/app.jar

FROM eclipse-temurin:21-jre
WORKDIR /app

# root로 실행하지 않는다.
RUN useradd --system --uid 10001 --no-create-home app
USER app

COPY --from=build /workspace/app.jar app.jar

EXPOSE 8080
# 컨테이너 메모리 한도의 70%까지만 힙으로 쓴다(운영 서버는 compose.prod.yaml에서 512MB로 제한한다).
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]
