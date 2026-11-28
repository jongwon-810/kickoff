# PR 01 백엔드 뼈대

- 브랜치: `feat/01-backend-skeleton`
- 커밋 메시지: `feat: 백엔드 뼈대와 테스트 기반 추가`

## 무엇이 생기나
`GET /api/v1/hello`, 공통 에러 응답, 로컬 MySQL·Redis, 컨테이너 기반 테스트, API 문서, CI.
로그인, 제품 엔티티, 마이그레이션은 아직 없습니다(PR 04부터).

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/build.gradle` | 의존성, QueryDSL 설정, 테스트 시간대 |
| 2 | `KickoffApplication.java`, `global/hello/HelloController.java` | 가장 작은 요청 흐름 |
| 3 | `HelloControllerTest.java` | `@WebMvcTest`: 웹 계층만 띄우는 테스트 |
| 4 | `GlobalExceptionHandlerTest.java` | 어떤 에러가 어떤 응답이 되는지 |
| 5 | `global/error/` 4개 파일 | `ErrorCode` → `BusinessException` → `ErrorResponse` → `GlobalExceptionHandler` |
| 6 | `application.yml`, `infra/compose.local.yaml` | 접속 설정과 로컬 환경 |
| 7 | `TestcontainersConfig.java`, `KickoffApplicationTest.java` | 실제 DB로 도는 테스트 |
| 8 | `QuerydslCompatTest.java`, `compat/querydsl/CompatEntity.java` | Q 클래스와 UTC 저장 |
| 9 | `.github/workflows/backend-ci.yml` | CI |

`gradlew`, `gradlew.bat`, `gradle/wrapper/`는 Gradle이 생성한 파일이라 읽지 않아도 됩니다.

## 문제 → 선택지 → 결정

### Spring Boot 버전
- 문제: 어느 버전에서 시작할지.
- 선택지: 4.2.0(2026-11-19 갱신된 첫 릴리스), 4.1.3.
- 결정: 4.1.3. 패치가 쌓인 버전을 고르고 springdoc은 짝이 맞는 3.1.1을 씁니다.

### QueryDSL
- 문제: 원본(`com.querydsl`)은 유지보수가 멈춘 상태라 Hibernate 7과 함께 쓰기 어렵습니다.
- 결정: OpenFeign 포크를 BOM으로 가져옵니다. BOM 안에서 모듈 버전이 서로 달라(apt 7.8, jpa 7.8.2) 모듈에 버전을 직접 적으면 내려받기에 실패할 수 있습니다.

### 에러 응답
- 문제: 스프링이 만드는 404·405·415 본문은 우리 형식과 다릅니다.
- 결정: `ResponseEntityExceptionHandler`를 상속해 상태 코드는 유지하고 본문만 바꿉니다. 처리하지 못한 예외는 로그에만 남기고 응답에는 내부 메시지를 넣지 않습니다.

### 테스트 DB
- 선택지: H2, 로컬에 설치한 MySQL, Testcontainers.
- 결정: Testcontainers. H2는 공간 인덱스와 잠금 동작이 MySQL과 달라 이후 검색·동시성 테스트를 믿기 어렵습니다.

### 로컬 포트
- PC에 설치된 MySQL(3306)과 겹치지 않게 3307, 6380을 씁니다.

### 시각 저장
- 문제: PC와 서버의 시간대가 달라도 DB에는 같은 기준으로 저장해야 합니다.
- 결정: 시각 필드는 `Instant`만 씁니다. Hibernate JDBC 시간대와 로컬 MySQL 시간대도 UTC로 둡니다.
- 주의: `Instant`는 시간대 설정이 없어도 Hibernate가 UTC로 저장합니다. 설정이 작용하는 것은 `java.util.Date` 같은 타입입니다. `LocalDateTime`은 변환되지 않으므로 `LocalDateTime.now()`를 저장하면 KST가 들어갈 수 있습니다.
- 측정: 테스트 JVM을 KST로 실행합니다. 설정을 지우면 `Date` 테스트가 `09:00`으로 저장되어 실패하는 것을 확인했습니다. `Instant` 테스트는 설정과 무관하게 통과합니다.

## 확인 방법
README의 "로컬 실행"과 "테스트"를 따릅니다.

## 확인한 결과 (2026-11-27, 로컬)
- `./gradlew clean build` 성공, 테스트 14개 통과.
- Compose를 띄우고 빌드한 jar를 실행해 `/api/v1/hello` 200, 없는 URL 404 `NOT_FOUND`를 확인했습니다. `bootRun`은 따로 실행하지 않았습니다.
- **CI는 아직 실행되지 않았습니다.** 푸시 후 GitHub Actions에서 확인해야 합니다.

## 남겨 둔 것
- Swagger UI와 API 문서는 기본으로 열려 있습니다. 배포(PR 03) 때 공개 여부를 정합니다.
- 마이그레이션이 없어 `No migrations found` 경고가 납니다. PR 04에서 첫 파일이 생기면 사라집니다.
- 공통 형식이 적용되지 않는 경로가 있습니다. 서블릿 필터의 예외와 `/error`, `Accept: text/html`이나 `application/xml`만 보낸 요청입니다. PR 04에서 보안 필터를 넣을 때 함께 처리합니다.
- 컨트롤러 클래스에 `@Validated`를 붙이면 파라미터 검증 실패가 500이 됩니다. 붙이지 않는 것을 규칙으로 합니다.
- JDK 21이 없는 환경에서 자동으로 내려받는 설정은 없습니다.
