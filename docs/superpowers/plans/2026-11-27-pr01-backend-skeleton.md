# PR 01 백엔드 뼈대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로컬과 CI에서 테스트가 통과하는 Spring Boot 백엔드 뼈대를 만든다 (Hello API, 공통 에러 응답, MySQL·Redis, 테스트 기반).

**Architecture:** 저장소 루트에 `backend/`(Gradle 단일 모듈)와 `infra/`(로컬 Compose)를 둔다. 공통 코드는 `com.kickoff.global`에 둔다. 웹 계층 테스트는 슬라이스 테스트, DB·Redis가 필요한 테스트는 Testcontainers를 쓴다.

**Tech Stack:** Java 21, Spring Boot 4.1.3, Gradle 9.8.2(Groovy DSL), Spring Data JPA, QueryDSL(OpenFeign) BOM 7.8.2, Flyway, MySQL 8.4, Redis 8, springdoc-openapi 3.1.1, JUnit + Testcontainers 2

**Spec:** `docs/superpowers/specs/2026-11-27-match-service-design.md`

## Global Constraints

- **`git add`·commit·push·브랜치 생성을 하지 않는다.** 변경은 작업 트리에 남기고, PR 끝에서 멈춘다.
- API 경로는 `/api/v1` 아래. 에러 본문은 `{ "code": "...", "message": "..." }`, `@RestControllerAdvice` 한 곳에서 처리.
- 시각은 UTC로 저장한다.
- 이번 PR에는 Spring Security, 제품 엔티티, 제품 마이그레이션을 넣지 않는다 (PR 04부터).
- 직접 작성한 코드는 약 500줄 이내.
- Gradle 플러그인: `org.springframework.boot` 4.1.3, `io.spring.dependency-management` 1.1.7.
- 로컬 포트: MySQL `127.0.0.1:3307`, Redis `127.0.0.1:6380` (PC에 설치된 MySQL의 3306과 충돌 방지).
- 저장소에는 로컬 전용 더미 비밀번호만 둔다.
- 주석, 문서, 에러 메시지는 한국어.
- Task 3부터 Docker Desktop이 실행 중이어야 한다.

## Review Focus

1. 없는 URL 호출 → Spring 기본 본문이 아니라 404 `NOT_FOUND` 공통 형식 (Task 2)
2. 깨진 JSON·검증 실패 → 400 `INVALID_INPUT` 공통 형식 (Task 2)
3. 예상 못 한 예외 → 500 `INTERNAL_ERROR`, 예외 메시지는 응답에 노출하지 않음 (Task 2)
4. 지원하지 않는 메서드·Content-Type → 405·415가 유지되고 공통 형식 (Task 2)
5. PC 시간대가 KST여도 DB에는 UTC로 저장 (Task 4)

---

### Task 1: 프로젝트 골격과 Hello API

**Files:**
- Create: `.gitignore`, `.gitattributes`
- Create: `backend/settings.gradle`, `backend/build.gradle`, Gradle wrapper
- Create: `backend/src/main/java/com/kickoff/KickoffApplication.java`
- Create: `backend/src/main/java/com/kickoff/global/hello/HelloController.java`
- Create: `backend/src/main/resources/application.yml`
- Test: `backend/src/test/java/com/kickoff/global/hello/HelloControllerTest.java`

**Interfaces:**
- Produces: `GET /api/v1/hello` → 200 `{"message":"hello"}`; 루트 패키지 `com.kickoff`

- [ ] **Step 1: 빌드 설정을 만든다**

`rootProject.name = 'kickoff'`, `group = 'com.kickoff'`, Java toolchain 21. 의존성은 `spring-boot-starter-webmvc`, 테스트 `spring-boot-starter-webmvc-test`, `testRuntimeOnly 'org.junit.platform:junit-platform-launcher'`. `tasks.named('test')`에 `useJUnitPlatform()`과 `jvmArgs '-Duser.timezone=Asia/Seoul'`.

`.gitignore`: `.gradle/`, `build/`, `.env`, `*.log`, `node_modules/`, `.idea/`. `.gitattributes`: `gradlew text eol=lf`, `*.bat text eol=crlf`.

- [ ] **Step 2: 캐시에 있는 Gradle로 wrapper를 만든다**

Run (Git Bash, `backend/`): `~/.gradle/wrapper/dists/gradle-9.8.2-bin/*/gradle-9.8.2/bin/gradle wrapper --gradle-version 9.8.2`
Expected: `BUILD SUCCESSFUL`, `gradlew`, `gradle/wrapper/gradle-wrapper.jar` 생성

- [ ] **Step 3: 실패하는 테스트를 쓴다**

`@WebMvcTest(HelloController.class)`, `MockMvcTester mvc` 주입.

```java
@Test
void hello를_반환한다() {
    assertThat(mvc.get().uri("/api/v1/hello"))
        .hasStatusOk()
        .bodyJson().extractingPath("$.message").isEqualTo("hello");
}
```

- [ ] **Step 4: 실패를 확인한다**

Run: `./gradlew test`
Expected: FAIL, `HelloController`를 찾을 수 없다는 컴파일 오류

- [ ] **Step 5: `KickoffApplication`, `HelloController`를 구현한다**

`HelloController.hello()`는 중첩 record `HelloResponse(String message)`를 반환한다. `application.yml`에는 `spring.application.name: kickoff`.

- [ ] **Step 6: 통과를 확인한다**

Run: `./gradlew test`
Expected: `BUILD SUCCESSFUL`

### Task 2: 공통 에러 응답

**Files:**
- Create: `backend/src/main/java/com/kickoff/global/error/{ErrorCode,BusinessException,ErrorResponse,GlobalExceptionHandler}.java`
- Modify: `backend/build.gradle` (`spring-boot-starter-validation`)
- Test: `backend/src/test/java/com/kickoff/global/error/GlobalExceptionHandlerTest.java`

**Interfaces:**
- Produces:
  - `enum ErrorCode { INVALID_INPUT(400), NOT_FOUND(404), METHOD_NOT_ALLOWED(405), UNSUPPORTED_MEDIA_TYPE(415), INTERNAL_ERROR(500) }`, `HttpStatus status()`, `String message()`. 기능별 코드는 이후 PR에서 여기에 추가
  - `class BusinessException extends RuntimeException`, 생성자 `BusinessException(ErrorCode code)`, `ErrorCode code()`
  - `record ErrorResponse(String code, String message)`, `static ErrorResponse of(ErrorCode code)`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

테스트 클래스 안에 중첩 `@RestController FailingController`를 두고 `@WebMvcTest` + `@Import`로 올린다.
- `GET /test/business` → `throw new BusinessException(ErrorCode.NOT_FOUND)`
- `POST /test/body` → `@Valid @RequestBody Body(@NotBlank String name)`
- `GET /test/boom` → `throw new IllegalStateException("db password leaked")`

| 테스트 | 요청 | 기대 상태 / `$.code` |
|---|---|---|
| `비즈니스_예외` | GET /test/business | 404 / `NOT_FOUND` |
| `검증_실패` | POST /test/body `{"name":""}` | 400 / `INVALID_INPUT` |
| `깨진_JSON` | POST /test/body `{` | 400 / `INVALID_INPUT` |
| `없는_URL` | GET /api/v1/none | 404 / `NOT_FOUND` |
| `지원하지_않는_메서드` | DELETE /test/business | 405 / `METHOD_NOT_ALLOWED` |
| `지원하지_않는_타입` | POST /test/body, `text/plain` | 415 / `UNSUPPORTED_MEDIA_TYPE` |
| `예상_못한_예외` | GET /test/boom | 500 / `INTERNAL_ERROR`, 본문에 `leaked` 없음 |

모든 테스트에서 `$.message`가 비어 있지 않은지도 확인한다.

- [ ] **Step 2: 실패 확인** — Run: `./gradlew test` / Expected: FAIL (타입 없음)

- [ ] **Step 3: 구현한다**

`GlobalExceptionHandler`는 `ResponseEntityExceptionHandler`를 상속하고 `handleExceptionInternal`을 재정의해 프레임워크 예외의 원래 상태를 유지한 채 본문만 `ErrorResponse`로 바꾼다. 표에 없는 4xx는 `INVALID_INPUT`, 5xx는 `INTERNAL_ERROR`. `Exception` 핸들러는 스택 트레이스를 로그로 남긴다.

- [ ] **Step 4: 통과 확인** — Run: `./gradlew test` / Expected: `BUILD SUCCESSFUL`

### Task 3: 로컬 MySQL·Redis와 Testcontainers

**Files:**
- Create: `infra/compose.local.yaml`
- Modify: `backend/build.gradle`, `backend/src/main/resources/application.yml`
- Test: `backend/src/test/java/com/kickoff/support/TestcontainersConfig.java`
- Test: `backend/src/test/java/com/kickoff/KickoffApplicationTest.java`

**Interfaces:**
- Produces: `@TestConfiguration(proxyBeanMethods = false) public class TestcontainersConfig` — 이후 통합 테스트는 `@Import(TestcontainersConfig.class)`로 사용

- [ ] **Step 1: 의존성을 추가한다**

구현: `spring-boot-starter-data-jpa`, `spring-boot-starter-flyway`, `flyway-mysql`, `spring-boot-starter-data-redis`, `runtimeOnly 'com.mysql:mysql-connector-j'`.
테스트: `spring-boot-starter-data-jpa-test`, `spring-boot-starter-data-redis-test`, `spring-boot-testcontainers`, `org.testcontainers:testcontainers-junit-jupiter`, `org.testcontainers:testcontainers-mysql`.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`@SpringBootTest`, `@Import(TestcontainersConfig.class)`, `JdbcTemplate jdbc`와 `StringRedisTemplate redis` 주입.

```java
@Test
void MySQL_8에_연결한다() {
    assertThat(jdbc.queryForObject("select version()", String.class)).startsWith("8.4");
}

@Test
void Redis에_읽고_쓴다() {
    redis.opsForValue().set("ping", "pong");
    assertThat(redis.opsForValue().get("ping")).isEqualTo("pong");
}
```

- [ ] **Step 3: 실패 확인** — Run: `./gradlew test` / Expected: FAIL (`TestcontainersConfig` 없음)

- [ ] **Step 4: 구현한다**

`TestcontainersConfig`: `@Bean @ServiceConnection`으로 `org.testcontainers.mysql.MySQLContainer("mysql:8.4")`, `@ServiceConnection(name = "redis")`로 `GenericContainer<>("redis:8-alpine")`(포트 6379 노출).

`application.yml`:

| 키 | 값 |
|---|---|
| `spring.datasource.url` | `${DB_URL:jdbc:mysql://localhost:3307/kickoff}` |
| `spring.datasource.username` / `password` | `${DB_USERNAME:kickoff}` / `${DB_PASSWORD:kickoff-local}` |
| `spring.data.redis.host` / `port` | `${REDIS_HOST:localhost}` / `${REDIS_PORT:6380}` |
| `spring.jpa.open-in-view` | `false` |
| `spring.jpa.hibernate.ddl-auto` | `validate` |
| `spring.jpa.properties.hibernate.jdbc.time_zone` | `UTC` |

`compose.local.yaml`: `mysql:8.4`(DB·사용자·비밀번호는 위 기본값, root 비밀번호 `root-local`, `--default-time-zone=+00:00`, `--character-set-server=utf8mb4`, 볼륨 `mysql-data`, healthcheck), `redis:8-alpine`(healthcheck).

- [ ] **Step 5: 통과 확인** — Run: `./gradlew test` / Expected: `BUILD SUCCESSFUL`

- [ ] **Step 6: 로컬 실행 확인**

Run: `docker compose -f infra/compose.local.yaml up -d --wait` → `./gradlew bootRun`(백그라운드) → `curl -s http://localhost:8080/api/v1/hello`
Expected: `{"message":"hello"}`. 확인 후 bootRun을 종료한다.

### Task 4: QueryDSL 호환성과 UTC 저장 확인

**Files:**
- Modify: `backend/build.gradle`
- Test: `backend/src/test/java/compat/querydsl/CompatEntity.java`
- Test: `backend/src/test/java/com/kickoff/QuerydslCompatTest.java`

**Interfaces:**
- Consumes: `TestcontainersConfig`
- Produces: Q 클래스 생성 설정 (이후 PR은 엔티티만 추가하면 됨)

테스트 엔티티는 다른 테스트의 스키마 검증에 걸리지 않도록 `com.kickoff` 밖의 `compat.querydsl` 패키지에 둔다.

- [ ] **Step 1: 의존성을 추가한다**

`implementation`, `annotationProcessor`, `testAnnotationProcessor`에 `platform('io.github.openfeign.querydsl:querydsl-bom:7.8.2')`. `implementation 'io.github.openfeign.querydsl:querydsl-jpa'`. 두 annotation processor 설정에 `'io.github.openfeign.querydsl:querydsl-apt::jpa'`와 `'jakarta.persistence:jakarta.persistence-api'`.
모듈 버전은 직접 적지 않는다. BOM 안에서 모듈별 버전이 다르다(예: apt 7.8, jpa 7.8.2).

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`CompatEntity`: `Long id`(identity), `String name`, `Instant happenedAt`, 생성자 `CompatEntity(String name, Instant happenedAt)`.
`QuerydslCompatTest`: `@SpringBootTest(properties = "spring.jpa.hibernate.ddl-auto=create-drop")`, `@Transactional`, `@Import(TestcontainersConfig.class)`, 중첩 `@TestConfiguration`에 `@EntityScan("compat.querydsl")`.

```java
@Test
void QueryDSL로_조회한다() {
    em.persist(new CompatEntity("a", Instant.parse("2026-11-28T00:00:00Z")));
    var q = QCompatEntity.compatEntity;
    var found = new JPAQueryFactory(em).selectFrom(q).where(q.name.eq("a")).fetchOne();
    assertThat(found.getName()).isEqualTo("a");
}

@Test
void 시간대가_KST여도_UTC로_저장한다() {
    em.persist(new CompatEntity("b", Instant.parse("2026-11-28T00:00:00Z")));
    em.flush();
    var raw = em.createNativeQuery(
        "select cast(happened_at as char) from compat_entity where name = 'b'", String.class).getSingleResult();
    assertThat((String) raw).startsWith("2026-11-28 00:00:00");
}
```

- [ ] **Step 3: 실행한다** — Run: `./gradlew clean test` / Expected: `BUILD SUCCESSFUL`, `build/generated` 아래에 `QCompatEntity.java`. Step 1의 설정이 틀렸으면 `QCompatEntity` 컴파일 오류가 난다. 호환되지 않으면 버전을 임의로 바꾸지 말고 원인을 보고한다.

### Task 5: API 문서, CI, PR 설명

**Files:**
- Modify: `backend/build.gradle` (`org.springdoc:springdoc-openapi-starter-webmvc-ui:3.1.1`)
- Modify: `backend/src/test/java/com/kickoff/KickoffApplicationTest.java`
- Create: `.github/workflows/backend-ci.yml`, `docs/pr/01-backend-skeleton.md`
- Modify: `README.md`

- [ ] **Step 1: 실패하는 테스트를 추가한다** (`@AutoConfigureMockMvc`, `MockMvcTester mvc`)

```java
@Test
void API_문서에_hello가_있다() {
    assertThat(mvc.get().uri("/v3/api-docs"))
        .hasStatusOk()
        .bodyText().contains("/api/v1/hello");
}
```

- [ ] **Step 2: 실패 확인** — Run: `./gradlew test` / Expected: FAIL, 404
- [ ] **Step 3: springdoc 의존성을 추가한다**
- [ ] **Step 4: 통과 확인** — Run: `./gradlew clean build` / Expected: `BUILD SUCCESSFUL`
- [ ] **Step 5: CI를 작성한다**

이름 `backend-ci`. `pull_request`와 `main` push, 경로 필터 `backend/**`, `.github/workflows/backend-ci.yml`. `ubuntu-latest`, `actions/checkout@v7`, `actions/setup-java@v6`(temurin 21), `gradle/actions/setup-gradle@v6`, `working-directory: backend`에서 `sh ./gradlew build`(Windows에서 커밋하면 실행 권한이 없으므로 `sh`로 호출). CI 실행 결과는 푸시 후에만 확인할 수 있다.

- [ ] **Step 6: README와 PR 설명을 쓴다**

README: 준비물(JDK 21, Docker Desktop), Compose 실행, 서버 실행, 테스트, Swagger 주소 `/swagger-ui/index.html`.
PR 설명: 읽는 순서, 문제 → 선택지 → 결정(Boot 4.1.3, QueryDSL 포크와 BOM, 로컬 포트, Testcontainers), 확인 방법, 실제 테스트 결과, 브랜치 이름 `feat/01-backend-skeleton`, 커밋 메시지 `feat: 백엔드 뼈대와 테스트 기반 추가`.

- [ ] **Step 7: 멈추고 보고한다**

Run: `git status --short`
Expected: 새 파일이 모두 커밋되지 않은 상태. 종원이 읽고 커밋·푸시·PR 생성을 한다.
