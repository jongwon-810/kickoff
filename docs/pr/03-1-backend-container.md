# PR 03-1 배포용 백엔드 컨테이너

- 브랜치: `feat/03-1-backend-container`
- 커밋 메시지: `feat: 백엔드 배포용 컨테이너 추가`

백엔드를 Railway에 올리기 위한 준비입니다. 실제 배포(Railway 서비스 만들기)와 Vercel 연결은 이 PR에 없고, 아래 "다음 단계"에 있습니다. 계획은 `docs/superpowers/plans/2026-12-02-pr03-railway-deploy.md`입니다.

## 읽는 순서
1. `backend/src/main/resources/application.yml` — `server.port` 한 줄과 Redis 주석
2. `backend/Dockerfile`, `backend/.dockerignore`
3. `README.md` — 환경 변수 표와 이미지 빌드·실행 방법
4. `docs/superpowers/specs/2026-11-27-match-service-design.md` — 배포 방식이 EC2에서 Railway로 바뀐 부분(3장 인프라, 6.3, 6.8, 7장, 8장)

## 문제
Vercel 배포 주소에는 백엔드가 없어 로그인, 팀, 내 정보 화면이 동작하지 않았습니다(`/me`에 "로그인 상태를 확인하지 못했습니다" 표시).

## 선택지 → 결정
| 선택지 | 판단 |
|---|---|
| EC2 + Nginx + HTTPS + DuckDNS (원래 계획) | 설정이 며칠 걸림. MVP 이후로 미룸 |
| **Railway (백엔드·MySQL·Redis)** | 대시보드 설정으로 끝나고 MySQL·Redis를 같은 곳에 둘 수 있음. 선택 |
| Render, Fly.io | 관리형 MySQL이 없어 DB를 따로 붙여야 함 |

`Dockerfile`로 패키징하므로 나중에 EC2나 다른 곳으로 옮겨도 같은 이미지를 씁니다.

## 이 PR이 하는 것
- **`server.port: ${PORT:8080}`**: Railway는 `PORT`로 포트를 정해 줍니다. 없으면 8080이라 로컬 동작은 그대로입니다.
- **Redis 비밀번호는 yml에 쓰지 않았습니다.** 빈 기본값(`${REDIS_PASSWORD:}`)을 두면 비밀번호 없는 서버에 `AUTH`를 보낼 수 있습니다. 대신 배포 환경에서 `SPRING_DATA_REDIS_USERNAME`, `SPRING_DATA_REDIS_PASSWORD` 환경 변수로 넣습니다(스프링 기본 규칙).
- **멀티 스테이지 `Dockerfile`**: 빌드 단계(JDK)에서 `bootJar`만 만들고(테스트는 CI 몫), 실행 단계(JRE)에 jar만 복사합니다.
  - `build/libs`에는 `kickoff-…-SNAPSHOT.jar`와 `-plain.jar`가 같이 생겨서 plain이 아닌 쪽만 `app.jar`로 복사합니다.
  - Windows에서 커밋한 `gradlew`는 실행 권한이 없어 CI처럼 `sh ./gradlew`로 부릅니다.
  - root가 아닌 사용자(uid 10001)로 실행하고, 이미지에는 접속 정보나 비밀 값이 없습니다.
  - 컨테이너 메모리의 70%까지만 힙으로 씁니다(`-XX:MaxRAMPercentage=70`).

## 확인 결과 (2026-12-02, 이 PC)
| 확인 | 결과 |
|---|---|
| `docker build -t kickoff-backend backend` | 성공 |
| 컨테이너 실행(로컬 MySQL·Redis에 연결) 후 `GET /api/v1/hello` | 200 |
| 컨테이너 사용자 | `uid=10001(app)`, root 아님 |
| 컨테이너로 가입 → 로그인 → 쿠키로 재발급 | 201 → 200 → 200 |
| 로그인 응답의 쿠키 | `Secure; HttpOnly; SameSite=Lax; Path=/api/v1/auth` |
| 로그인·`hello` 응답의 `Cache-Control` | `no-cache, no-store, max-age=0, must-revalidate` |
| 토큰 없이 `GET /api/v1/members/me` | 401 |
| `PORT=9090`으로 실행 | 9090에서 `hello` 200 |
| `SPRINGDOC_*_ENABLED=false`로 실행 | `/swagger-ui/index.html`, `/v3/api-docs` 모두 404 (끄지 않으면 200) |
| `jar` 안의 `spring-boot-docker-compose` | 없음 (MySQL·Redis 드라이버는 있음) |
| `cd backend; .\gradlew.bat build` | 성공, 테스트 167개 통과 |

확인에 만든 계정은 `verify-03-…@example.com`이고 로컬 DB에만 있습니다.

## 실행 방법
README의 "배포용 이미지"를 따릅니다. Docker Desktop이 켜져 있어야 합니다.

## 아직 확인하지 못한 것
- **Redis 비밀번호가 필요한 서버로의 접속**: 로컬 Redis는 비밀번호가 없습니다. `SPRING_DATA_REDIS_PASSWORD`가 실제로 쓰이는지는 Railway에서 확인합니다.
- **Railway의 Root Directory 설정, 변수 참조 문법, MySQL 버전·시간대**: 공식 문서로 확인하지 못해 배포하면서 확인합니다(계획서의 "확인하지 못함" 1~4).
- **Vercel rewrites의 쿠키 전달, 정적 파일과의 순서, 인증 응답 캐시**: PR 03-2에서 확인합니다(5~7). 이 PR의 응답은 원본 서버에서 이미 `Cache-Control: no-store`를 보냅니다.

## 다음 단계
1. 이 PR을 커밋·머지합니다.
2. **종원이 Railway에서** 서비스 3개(백엔드, MySQL, Redis)를 만들고 환경 변수를 넣습니다. 순서와 변수 표는 계획서의 Task 3에 있습니다. 끝나면 백엔드 공개 주소(`https://….up.railway.app`)를 알려 주세요. 비밀 값은 알려 주지 않아도 됩니다.
3. PR 03-2에서 `frontend/vercel.json`의 `/api` rewrites를 연결합니다.
