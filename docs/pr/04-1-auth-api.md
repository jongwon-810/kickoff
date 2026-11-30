# PR 04-1 회원·인증 API

- 브랜치: `feat/04-1-auth-api`
- 커밋 메시지: `feat: 회원가입과 JWT 인증 API 추가`

## 무엇이 생기나

| API | 설명 | 로그인 |
|---|---|---|
| `POST /api/v1/auth/signup` | 가입 (201) | 불필요 |
| `POST /api/v1/auth/login` | Access 토큰(본문) + Refresh 토큰(쿠키) | 불필요 |
| `POST /api/v1/auth/reissue` | 쿠키로 두 토큰 재발급 | 불필요 |
| `POST /api/v1/auth/logout` | 이 기기의 Refresh 토큰 삭제 (204) | 불필요 |
| `GET·PATCH /api/v1/members/me` | 내 정보 조회, 닉네임·전화번호 수정 | 필요 |

화면은 PR 04-2에서 만듭니다.

## 읽는 순서
경로는 `backend/src/main/java/com/kickoff/` 기준입니다.

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `resources/db/migration/V1__create_member.sql`, `member/domain/Member.java` | 첫 테이블과 엔티티 |
| 2 | `member/dto/` | 입력 정리와 검증 규칙 |
| 3 | `member/service/MemberService.java` + `SignupTest` | 가입, 동시 가입 처리 |
| 4 | `global/security/SecurityConfig.java` + `SecurityConfigTest` | 어떤 요청에 로그인이 필요한지 |
| 5 | `global/security/JwtConfig.java`, `TokenService.java` | Access 토큰 서명과 발급 |
| 6 | `member/service/AuthService.java` + `LoginTest` | 로그인 |
| 7 | `global/security/RefreshTokenStore.java`, `RefreshCookie.java` + `RefreshTokenTest` | 재발급과 로그아웃 |
| 8 | `member/controller/` | HTTP와 서비스 연결 |
| 9 | `global/security/SecurityErrorHandler.java`, `global/error/ApiErrorController.java` | 컨트롤러 밖의 에러 |

## 요청 흐름
- **로그인:** `AuthController` → `AuthService.login` → 비밀번호 확인 → Access 토큰 서명 + Refresh 토큰을 Redis에 저장 → 본문과 쿠키로 응답
- **로그인이 필요한 요청:** 보안 필터가 `Authorization: Bearer` 토큰의 서명과 만료를 확인 → 컨트롤러가 토큰의 `sub`로 회원을 찾음. 이 과정에서 DB나 Redis의 세션을 조회하지 않습니다.

## 문제 → 선택지 → 결정

### Access 토큰 검증
- 선택지: 필터를 직접 만든다 / Spring Security의 OAuth2 Resource Server를 쓴다.
- 결정: Resource Server. 서명·만료 검증과 에러 처리가 검증된 코드이고, 직접 만든 필터에서 흔한 실수를 피합니다.

### Refresh 토큰의 형태
- 선택지: JWT / 난수 문자열.
- 결정: 난수. 로그아웃과 교체를 하려면 어차피 Redis를 확인해야 해서, JWT에 담을 정보가 없습니다.

### 저장과 교체
- Redis에는 SHA-256 해시만 저장합니다. 저장소가 노출돼도 토큰을 그대로 쓸 수 없습니다.
- 문제: 같은 토큰으로 동시에 재발급하면 토큰이 두 벌 생길 수 있습니다.
- 결정: `GETDEL`로 "꺼내기와 삭제"를 한 번에 합니다. 조회 후 삭제하는 두 단계였다면 두 요청이 모두 통과할 수 있습니다.
- 측정: 스레드 8개가 같은 토큰을 보내면 1개만 성공합니다.
- 실패한 재발급은 쿠키를 지우지 않습니다. 지우면 먼저 성공한 요청이 받은 새 쿠키가 사라질 수 있습니다.

### 쿠키와 CSRF
- `HttpOnly`(자바스크립트가 못 읽음), `Secure`(HTTPS), `SameSite=Lax`(다른 사이트의 POST에는 안 실림), `Path=/api/v1/auth`(인증 요청에만 실림).
- 다른 API는 쿠키가 아니라 헤더로 인증하므로 CSRF 토큰은 끕니다.
- `Secure` 쿠키는 Chrome에서 `http://localhost`에도 동작합니다. 같은 네트워크의 IP 주소로 접속하면 쿠키가 저장되지 않습니다.

### 만료된 토큰이 남은 요청
- 문제: 헤더에 만료된 토큰이 있으면, 로그인이 필요 없는 API도 401이 됩니다. 그러면 재발급을 할 수 없습니다.
- 결정: `/api/v1/auth/` 요청에서는 헤더를 읽지 않습니다.

### 동시 가입
- 문제: "이메일이 있는지 확인"과 "저장" 사이에 다른 요청이 끼어들 수 있습니다.
- 결정: 최종 판단은 DB의 unique 제약이 하고, 위반을 409로 바꿉니다.
- 측정: 스레드 8개가 같은 이메일로 가입하면 1명만 성공하고 7명은 409입니다. 이때 로그에 `Duplicate entry` 경고가 남는데, 이메일(개인정보)이 함께 기록됩니다.

### 이메일 비교 규칙
- 문제: MySQL 8.4의 기본 정렬 규칙은 대소문자와 악센트를 무시합니다. `kim@`이 있으면 다른 주소인 `kím@`도 "이미 가입된 이메일"이 되고, `kím@`으로 `kim@` 계정에 로그인할 수 있었습니다(비밀번호는 필요).
- 결정: `email` 컬럼만 `utf8mb4_0900_bin`으로 글자 그대로 비교합니다. 대소문자는 저장 전에 코드가 소문자로 맞춥니다.
- 시점: 마이그레이션 파일은 한 번 적용되면 고치지 않으므로, 머지 전에 바로잡았습니다.
- 측정: 악센트 테스트가 수정 전에는 409로 실패하고, 수정 후 통과합니다.

### 로그인 실패 응답
- 없는 이메일과 틀린 비밀번호는 같은 응답이고, 없는 이메일도 해시 비교를 해서 시간 차이로 알 수 없게 합니다.

### 서명 키
- 저장소에 기본 키를 두면, 배포할 때 설정을 빠뜨려도 서버가 알려진 키로 동작합니다.
- 결정: 기본값 없이, 비어 있으면 난수 키를 만듭니다. 32바이트보다 짧으면 시작에 실패합니다.

## 확인 방법
`backend`에서 `.\gradlew.bat test`. 실행해서 볼 때는 README의 "로컬 실행"을 따릅니다. 처음 실행하면 로컬 DB에 `member` 테이블이 생깁니다.

## 확인한 결과 (2026-11-29, 로컬)
- `./gradlew clean build` 성공, 테스트 63개 통과.
- 임시 MySQL·Redis 컨테이너에 빌드한 jar를 실행해 가입 201 → 중복 409 → 로그인 → 내 정보 200 → 재발급 200 → 이전 쿠키 401 → 로그아웃 204 → 재발급 401을 확인했습니다. 서버 로그에 비밀번호는 남지 않았습니다.
- Git Bash에서 한글을 `curl -d` 인자로 넣으면 인코딩이 깨져 400이 납니다. UTF-8 파일(`--data-binary @파일`)로 보내면 됩니다.
- **CI는 아직 실행되지 않았습니다.** 푸시 후 확인해야 합니다.

## 남겨 둔 것
- 로그인 시도 횟수 제한이 없습니다.
- 비밀번호 변경과 찾기가 없습니다.
- 로그아웃해도 이미 발급한 Access 토큰은 만료(최대 30분)까지 유효합니다.
- 여러 탭이 동시에 재발급하면 하나만 성공합니다. 화면(04-2)에서 처리합니다.
- Swagger UI에는 토큰을 넣는 설정이 없어, 로그인이 필요한 API는 Swagger에서 호출할 수 없습니다.
- API 문서의 공개 여부는 배포 때 정합니다.
- 폭이 없는 공백이나 제어 문자만으로 된 닉네임도 가입됩니다. 상대 팀에 닉네임을 보여주는 팀 PR에서 막습니다.
- 다시 로그인해도 이전 Refresh 토큰은 만료(14일)까지 유효합니다.
- Redis에 장애가 있으면 로그아웃이 500이 되고 쿠키가 남습니다.
- 401 응답에 `WWW-Authenticate` 헤더가 없습니다.
- 주소에 인코딩한 `/`(`%2F`)가 있으면 Tomcat의 HTML 400이 응답합니다.
- 제품 코드가 약 850줄로, 계획한 500줄을 넘었습니다.
