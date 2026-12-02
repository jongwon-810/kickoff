# PR 03 Railway 백엔드 배포 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 백엔드(Spring Boot), MySQL, Redis를 Railway에 올리고 Vercel `/api` rewrites로 연결해, 배포 주소(`kickoff-bay.vercel.app`)에서 가입·로그인·새로고침 유지·팀 기능이 동작하게 한다.

**Architecture:** `backend/Dockerfile` 하나로 jar를 빌드해 실행한다(나중에 EC2로 옮겨도 같은 이미지). 접속 정보는 전부 환경 변수로 받는다(`application.yml`이 이미 그렇게 되어 있고, 빠진 `PORT`·Redis 비밀번호만 더한다). 브라우저는 계속 Vercel 주소만 보고, Vercel이 `/api`를 Railway 백엔드 주소로 넘긴다. 같은 출처가 유지되므로 Refresh 쿠키(`Path=/api/v1/auth`, `Secure`, `SameSite=Lax`)는 그대로 쓴다.

**Tech Stack:** Docker(`eclipse-temurin:21`), Railway(백엔드·MySQL·Redis), Vercel rewrites. 새 라이브러리 없음.

**Spec:** `docs/superpowers/specs/2026-11-27-match-service-design.md` (3장 기술 스택, 6.3, 6.8, 7장 `순서 변경 (2026-12-02)`)

## 두 개의 PR로 나눈다

Railway 주소는 서비스를 만들어야 알 수 있어서, 한 PR에서 끝낼 수 없다.

| PR | 내용 | 끝나는 조건 |
|---|---|---|
| `03-1` | `Dockerfile`, `application.yml` 보강, README 환경 변수 | 로컬에서 이미지를 빌드해 컨테이너로 `/api/v1/hello`가 200 |
| (종원) | Railway 서비스 만들기, 환경 변수 입력, 공개 주소 만들기 | Railway 주소의 `/api/v1/hello`가 200 |
| `03-2` | `vercel.json`에 `/api` rewrites, README 갱신 | 배포 주소에서 가입·로그인·새로고침 유지 |

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 시작할 때 현재 브랜치만 확인하고, 설계서·계획서 수정과 겹치면 종원이 새 브랜치(`feat/03-1-backend-container` 등)를 만든 뒤 시작한다.
- 문구·주석·문서는 한국어. 비밀 값(`JWT_SECRET`, DB 비밀번호)은 저장소·대화·PR 설명에 적지 않는다. 종원이 Railway 대시보드에 직접 입력한다.
- 컨테이너는 root로 실행하지 않는다. 로컬 기본값(`application.yml`의 더미 값)이 배포 이미지에 의미 있는 비밀로 박히지 않게, 이미지에는 환경 변수를 굽지 않는다.
- Railway·Vercel 문서에서 **확인하지 못한 것**은 사실처럼 적지 않고 아래 "배포하며 직접 확인"의 단계로 확인한 뒤 PR 문서에 결과를 적는다.
- 직접 작성한 코드 약 100줄 이내(설정과 Dockerfile 위주). 완료 기준은 `sh ./gradlew build`(`backend/`에서) 성공과 각 Task의 확인.

## 확인한 것과 확인하지 못한 것 (2026-12-02, 공식 문서)

**확인함**
- Railway는 소스 폴더 루트의 `Dockerfile`을 자동으로 쓴다. 경로를 바꾸려면 서비스 변수 `RAILWAY_DOCKERFILE_PATH`.
- Railway가 `PORT` 환경 변수를 넣어 주고 앱이 그 포트로 들어야 한다. 헬스체크 경로(예: `/api/v1/hello`)를 서비스 설정에 줄 수 있고 배포할 때만 확인한다. HTTPS는 Railway가 처리한다.
- MySQL 서비스 변수: `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQLDATABASE`, `MYSQL_URL`. Redis 서비스 변수: `REDISHOST`, `REDISUSER`, `REDISPORT`, `REDISPASSWORD`, `REDIS_URL`. 데이터베이스는 기본이 비공개(공개 접근을 켜야 TCP Proxy 생김).
- Vercel `rewrites`는 외부 주소를 목적지로 쓸 수 있다. 문법은 `{ "source": "/api/:path*", "destination": "https://호스트/api/:path*" }`(이름 붙은 매개변수 `:path*`). 먼저 일치한 규칙이 적용되므로 구체적인 규칙을 위에 둔다. **`$1` 형태는 문서에 없다.**
- 요금: Free는 월 $1 한도, 5~10분 동안 외부로 나가는 트래픽이 없으면 잠들고(문서 표현) 서비스당 0.5GB. Hobby는 월 $5(사용량 $5 포함). 신규 체험은 $5, 30일.

**확인하지 못함 → 배포하며 직접 확인 (Task 3)**
1. 모노레포 하위 폴더(`backend/`)를 서비스의 **Root Directory**로 쓰는 설정 위치와 빌드 컨텍스트 범위.
2. 다른 서비스 변수를 참조하는 문법(`${{서비스.변수}}`)과 비공개 호스트 이름 형태.
3. Redis에 비밀번호가 필요한지(변수는 노출되므로 필요하다고 보고 설정은 넣는다).
4. Railway MySQL의 버전(로컬은 8.4)과 서버 시간대(로컬은 UTC).
5. **Vercel rewrites가 `Set-Cookie`와 `Cookie`를 그대로 전달하는지**(문서에 명시 없음). 로그인 유지가 여기에 달려 있다.
6. 정적 파일과 rewrites 중 무엇이 먼저인지, 외부 rewrites의 시간 제한·본문 크기 제한(문서에 명시 없음).
7. 2026-04-06 이후 만든 Vercel 프로젝트는 외부 rewrites의 `Cache-Control`을 기본으로 따른다. 인증 응답이 CDN에 캐시되면 안 되므로 헤더를 확인한다.

## Review Focus

1. 이미지에 비밀이 들어 있지 않고 컨테이너가 root가 아니다. `docker build`가 테스트 없이 jar만 만든다 (Task 2)
2. `PORT`가 있으면 그 포트로, 없으면 8080으로 뜬다. Redis 비밀번호가 비어 있으면 로컬에서 그대로 접속된다 (Task 1)
3. Vercel rewrites 순서가 `/api` → SPA 대체 순이고, `/api`로 시작하는 요청이 `index.html`로 새지 않는다 (Task 4)
4. 인증 응답이 캐시되지 않는다(`Cache-Control`, `x-vercel-cache`). 새로고침해도 로그인이 유지된다 (Task 5)
5. 운영에서 Swagger와 API 문서가 404이고, DB·Redis에는 공개 주소가 없다 (Task 3, 5)

---

### Task 1: 백엔드 설정 보강 (PR 03-1)

**Files:**
- Modify: `backend/src/main/resources/application.yml`
- Test: 기존 테스트 전체

**Interfaces:**
- Produces: `application.yml`에 `server.port: ${PORT:8080}`. Redis 비밀번호는 yml에 빈 기본값을 두지 않고 스프링의 환경 변수 규칙(`SPRING_DATA_REDIS_USERNAME`, `SPRING_DATA_REDIS_PASSWORD`)으로 넣는다(빈 문자열이 비밀번호 없는 서버에 AUTH를 보낼 수 있어서). 로컬 기본값은 바뀌지 않는다.

- [ ] **Step 1: 지금 상태를 확인한다.** `server.port`와 Redis 비밀번호 설정이 없다(Grep으로 확인). `/api/v1/hello`는 `SecurityConfig`가 로그인 없이 열어 두므로 헬스체크 경로로 쓴다.
- [ ] **Step 2: 설정을 더한다.** `server.port`만 추가하고 주석으로 "Railway가 `PORT`를 넣어 준다"를 적는다. Redis 비밀번호는 yml에 쓰지 않고 이유를 주석으로 남긴다.
- [ ] **Step 3: 확인한다.** Run: `cd backend; .\gradlew.bat test` / Expected: 모두 통과(Testcontainers가 비밀번호 없는 Redis를 쓰므로 빈 값 동작이 함께 검증된다). 이어서 로컬 컨테이너를 켠 채 `$env:PORT='18081'`로 `bootRun`해서 `http://localhost:18081/api/v1/hello`가 200인지 본다.

### Task 2: Dockerfile (PR 03-1)

**Files:**
- Create: `backend/Dockerfile`, `backend/.dockerignore`
- Modify: `README.md` (환경 변수 표에 `PORT`, `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `JWT_SECRET` 설명과 이미지 빌드·실행 방법)

**Interfaces:**
- Produces: 멀티 스테이지 이미지. 빌드 단계는 `eclipse-temurin:21-jdk`에서 `sh ./gradlew --no-daemon bootJar`(Windows에서 커밋한 `gradlew`는 실행 권한이 없으므로 CI처럼 `sh`로 호출). 실행 단계는 `eclipse-temurin:21-jre`, 일반 사용자, `ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-jar", "app.jar"]`, `EXPOSE 8080`.
- `.dockerignore`: `build/`, `.gradle/`, `*.log`, `.idea/`

- [ ] **Step 1: 의존성 캐시 순서로 쓴다.** `gradle/`, `gradlew`, `settings.gradle`, `build.gradle`을 먼저 복사해 의존성을 받고, 그다음 `src`를 복사해 `bootJar`를 한다. `developmentOnly`의 `spring-boot-docker-compose`는 jar에 들어가지 않는다.
- [ ] **Step 2: jar 이름에 주의한다.** `jar`와 `bootJar`가 함께 켜져 있으면 `build/libs`에 `*-plain.jar`도 생겨 `*.jar` 복사가 실패하거나 엉뚱한 파일이 복사될 수 있다. `*-plain.jar`를 뺀 파일을 `app.jar`로 복사한다.
- [ ] **Step 3: 로컬에서 이미지를 만든다.** Docker Desktop을 켠 뒤, 저장소 루트에서 Run: `docker build -t kickoff-backend backend` / Expected: 성공, 테스트는 돌지 않는다(테스트는 CI 몫).
- [ ] **Step 4: 컨테이너로 확인한다.** 로컬 MySQL·Redis를 켠 상태에서 호스트 쪽 포트를 쓴다.

```powershell
docker compose -f infra/compose.local.yaml up -d --wait
docker run --rm -p 8081:8080 -e DB_URL=jdbc:mysql://host.docker.internal:3307/kickoff -e REDIS_HOST=host.docker.internal -e REDIS_PORT=6380 kickoff-backend
```

다른 터미널에서 `http://localhost:8081/api/v1/hello`가 200이고, 회원가입 → 로그인이 되는지 `curl.exe`나 Swagger로 본다. `docker image history`에 비밀이 없는지, `docker run --rm kickoff-backend id`가 root가 아닌지 확인한다.
- [ ] **Step 5: 전체 빌드.** Run: `cd backend; .\gradlew.bat build` / Expected: 성공. **여기서 멈추고 종원이 PR 03-1을 커밋한다.**

### Task 3: Railway 서비스 만들기 (종원이 직접. Claude는 `docs/pr/03-1`에 순서를 적는다)

계정·결제·비밀 값 입력은 종원이 한다. 순서는 이렇다.

- [ ] **Step 1: 요금제를 확인한다.** Free는 메모리 0.5GB와 절전 때문에 스프링 부트에 맞지 않을 수 있으므로 Hobby를 쓴다. 가입한 뒤 사용량 알림과 한도를 먼저 건다.
- [ ] **Step 2: 프로젝트와 서비스 세 개를 만든다.** GitHub 저장소로 백엔드 서비스를, 데이터베이스로 MySQL과 Redis를 추가한다. 백엔드의 **Root Directory를 `backend`로** 둔다(없으면 `RAILWAY_DOCKERFILE_PATH`). 위치를 못 찾으면 확인 항목 1로 기록한다.
- [ ] **Step 3: 백엔드 환경 변수를 넣는다.** 값은 대시보드의 변수 참조 기능으로 MySQL·Redis 서비스 변수를 가리키게 한다(문법은 Railway 변수 문서로 확인).

| 이름 | 값 |
|---|---|
| `DB_URL` | `jdbc:mysql://` + MySQL 호스트 + `:` + 포트 + `/` + 데이터베이스 이름 (`jdbc:` 접두사를 붙여야 한다. `MYSQL_URL`을 그대로 쓰면 안 된다) |
| `DB_USERNAME`, `DB_PASSWORD` | MySQL의 `MYSQLUSER`, `MYSQLPASSWORD` |
| `REDIS_HOST`, `REDIS_PORT` | Redis의 `REDISHOST`, `REDISPORT` |
| `SPRING_DATA_REDIS_USERNAME`, `SPRING_DATA_REDIS_PASSWORD` | Redis의 `REDISUSER`, `REDISPASSWORD` (비밀번호가 필요 없으면 넣지 않는다. 확인 항목 3) |
| `JWT_SECRET` | 32바이트 이상 임의 값. 아래 명령으로 만들어 **대시보드에 바로 붙여 넣고 다른 곳에 남기지 않는다** |
| `SPRINGDOC_API_DOCS_ENABLED`, `SPRINGDOC_SWAGGER_UI_ENABLED` | `false` (운영에서 API 문서를 닫는다) |

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

- [ ] **Step 4: 헬스체크와 공개 주소.** 헬스체크 경로를 `/api/v1/hello`로 한다. 백엔드에만 공개 도메인을 만들고, MySQL·Redis의 공개 접근은 켜지 않는다.
- [ ] **Step 5: 확인한다.** 배포 로그에서 Flyway가 `V1`, `V2`를 적용했는지, `SELECT VERSION()`·시간대(확인 항목 4)를 본다. `https://<백엔드 주소>/api/v1/hello`가 200이고 `/swagger-ui/index.html`이 404인지 본다.

### Task 4: Vercel rewrites (PR 03-2)

**Files:**
- Modify: `frontend/vercel.json`, `README.md`(배포 주소에는 아직 백엔드가 없다는 문장을 고친다)

**Interfaces:**
- Produces: `rewrites` 배열 첫 항목이 `{ "source": "/api/:path*", "destination": "https://<백엔드 주소>/api/:path*" }`, 그다음이 기존 SPA 대체 항목. `<백엔드 주소>`는 Task 3에서 종원이 알려 준다(비밀이 아니다).

- [ ] **Step 1: 규칙 순서를 지킨다.** 먼저 일치한 규칙이 적용되므로 `/api`가 위, SPA 대체가 아래다. 기존 대체 규칙은 `/api/`로 시작하면 제외하는 정규식이라 그대로 둔다.
- [ ] **Step 2: 실행 방법을 문서에 적는다.** Vercel은 푸시하면 미리보기가 만들어진다. 프론트 테스트·린트·빌드는 영향이 없지만 `npm run build --prefix frontend`를 한 번 돌린다. **여기서 멈추고 종원이 PR 03-2를 커밋한다.**

### Task 5: 배포 주소에서 확인 (PR 03-2 머지 후, 종원과 함께)

- [ ] **Step 1: 헤더를 본다.** Run: `curl.exe -i https://kickoff-bay.vercel.app/api/v1/hello` 를 두 번 / Expected: 200, 두 번째에도 `x-vercel-cache`가 `HIT`가 아니다(확인 항목 7).
- [ ] **Step 2: 로그인.** 브라우저에서 가입 → 로그인. 개발자 도구에서 `refresh_token` 쿠키가 `kickoff-bay.vercel.app`에 `HttpOnly`, `Secure`, `Path=/api/v1/auth`로 저장되는지 본다. 응답의 `Cache-Control`에 `no-store`가 있는지도 본다(확인 항목 5, 7).
- [ ] **Step 3: 새로고침.** `/me`에서 새로고침해도 로그인이 유지되고, 로그아웃하면 `/login`으로 가며, 로그아웃 뒤 새로고침하면 다시 로그인되지 않는지 본다. 팀 만들기와 `/teams/{id}` 새로고침(SPA 대체가 동작하는지)도 본다(확인 항목 6).
- [ ] **Step 4: 안 되면 기록한다.** 쿠키가 안 실리면 원인(항목 5)과 선택지를 PR 문서에 적고 종원과 정한다. 추측으로 고치지 않는다.
- [ ] **Step 5: PR 문서.** `docs/pr/03-1-...md`, `docs/pr/03-2-...md`에 읽는 순서, 문제 → 선택지(Railway·Render·Fly.io·AWS, EC2 보류 이유) → 결정, 확인 결과(위 7개 항목을 각각 맞았는지 틀렸는지), 남긴 것(MySQL 백업 방법, 자동 배포·CI 연동, AWS 이전), 브랜치와 커밋 메시지를 적는다.
