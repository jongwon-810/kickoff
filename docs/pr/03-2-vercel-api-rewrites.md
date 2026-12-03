# PR 03-2 Vercel에서 백엔드로 연결

- 브랜치: `feat/03-2-vercel-api-rewrites`
- 커밋 메시지: `feat: 배포 화면에서 Railway 백엔드로 연결`

Railway에 올린 백엔드(03-1의 이미지)를 Vercel 화면과 연결합니다. 계획은 `docs/superpowers/plans/2026-12-02-pr03-railway-deploy.md`입니다.

## 읽는 순서
1. `frontend/vercel.json`
2. `README.md` — Vercel 배포와 백엔드 연결 설명(61줄 근처)
3. 이 문서의 "Railway에서 확인한 것"

## 문제
Vercel 배포 주소에는 `/api`를 받아 줄 백엔드가 없어, 로그인·팀·내 정보 화면이 "로그인 상태를 확인하지 못했습니다"를 보였습니다.

## 결정
`rewrites`의 첫 규칙으로 `/api/:path*`를 Railway 백엔드 주소로 넘깁니다.

```json
{ "source": "/api/:path*", "destination": "https://kickoff-production-52bd6240.up.railway.app/api/:path*" }
```

- Vercel 문서의 외부 주소 rewrites 문법(`:path*`)을 그대로 썼습니다. 이전에 생각했던 `$1` 형태는 문서에 없습니다.
- 먼저 일치한 규칙이 적용되므로 `/api` 규칙이 위, 기존 SPA 대체 규칙(`/api/`로 시작하지 않는 모든 주소 → `index.html`)이 아래입니다.
- 브라우저는 계속 Vercel 주소만 보므로 Refresh 쿠키(`Path=/api/v1/auth`, `Secure`, `HttpOnly`, `SameSite=Lax`)를 바꾸지 않고 씁니다. 백엔드 주소는 비밀이 아니라 저장소에 둡니다.

## Railway에서 확인한 것 (2026-12-02)
계획서의 "확인하지 못함" 항목 중 Railway 쪽 결과입니다.

| 항목 | 결과 |
|---|---|
| 1. Root Directory | kickoff 서비스 Settings → Source에서 `backend`로 지정하면 됨. **Builder 기본값이 Railpack이라 Dockerfile로 직접 바꿔야 함** |
| 2. 변수 참조 | `${{MySQL.MYSQLHOST}}` 형태가 Raw Editor에서 그대로 동작. 접속 주소는 `mysql.railway.internal:3306/railway` |
| 3. Redis 비밀번호 | `SPRING_DATA_REDIS_USERNAME`·`SPRING_DATA_REDIS_PASSWORD`를 참조로 넣고 로그인 → 재발급(Redis 사용)이 200. 비밀번호가 필수인지는 따로 확인하지 않음 |
| 4. MySQL | 8.4.13(로컬 8.4와 같음). 서버 시간대는 확인하지 않음(앱은 Hibernate 설정으로 UTC 저장) |

배포 로그: Flyway가 `V1`, `V2`를 적용하고 `Started KickoffApplication in 10.089 seconds`. 헬스체크(`/api/v1/hello`)는 부팅 중 첫 시도가 `connection refused`로 실패한 뒤 성공했습니다(정상). 지역은 Southeast Asia(Singapore)이고 세 서비스를 같은 지역으로 맞췄습니다.

Railway 주소로 직접 호출한 결과입니다.

| 호출 | 결과 |
|---|---|
| `GET /api/v1/hello` | 200, `Cache-Control: no-cache, no-store, max-age=0, must-revalidate` |
| `/swagger-ui/index.html`, `/v3/api-docs` | 404 (운영에서 닫힘) |
| 가입 → 로그인 → 쿠키로 재발급 | 201 → 200 → 200 |
| 로그인 응답의 쿠키 | `Secure; HttpOnly; SameSite=Lax; Path=/api/v1/auth` |
| 토큰 없이 `GET /api/v1/members/me` | 401 |

확인에 만든 계정은 `verify-03-…@example.com`이 Railway DB에 남아 있습니다.

## 확인 방법 (PR을 올리고 Vercel 미리보기 또는 머지 후 배포 주소에서)
계획서의 5~7번이 여기서 풀립니다.

| 확인 | 기대 결과 |
|---|---|
| `https://kickoff-bay.vercel.app/api/v1/hello` | 200 `{"message":"hello"}` (HTML이 아님) |
| 같은 주소를 두 번 호출 | 두 번째 응답의 `x-vercel-cache`가 `HIT`가 아님 |
| 브라우저에서 가입 → 로그인 | 개발자 도구 쿠키에 `refresh_token`이 Vercel 주소로 `HttpOnly`·`Secure`·`Path=/api/v1/auth` 저장 (5번) |
| `/me`에서 새로고침 | 로그인 유지 |
| 로그아웃 후 새로고침 | `/login`으로 이동, 다시 로그인되지 않음 |
| `/teams/new`로 팀 만들기, `/teams/{id}` 새로고침 | 정상. SPA 대체 규칙이 동작 (6번) |
| 로그인 응답의 `Cache-Control` | `no-store` 포함 (7번) |

## 미리보기에서 확인한 결과 (2026-12-02, 종원이 브라우저로 확인)
미리보기 주소(`kickoff-git-feat-03-2-vercel-api-rewrites-….vercel.app`)에서 확인했습니다. 이 미리보기는 Vercel 로그인으로 보호되어 있어 `curl`로는 호출하지 못했습니다.

| 확인 | 결과 |
|---|---|
| 가입 → 로그인 | 성공 |
| `refresh_token` 쿠키 | 미리보기 주소에 저장됨. `HttpOnly`, `Secure`, `SameSite=Lax`, 경로 `/api/v1/auth` (계획서 5번 해결: Vercel이 `Set-Cookie`를 전달함) |
| `/me`에서 새로고침 | 로그인 유지, `reissue` 200 |
| 로그아웃 후 새로고침 | 정상 동작 |
| 팀 만들기, `/teams/{id}` 새로고침 | 정상 (계획서 6번 해결: `/api`는 백엔드로, 나머지 주소는 `index.html`로) |

## 아직 확인하지 않은 것
- (해결) **7번(캐시)**: 머지 후 `kickoff-bay.vercel.app`에서 확인했습니다(2026-12-02). `/api/v1/hello`를 두 번 호출해도 `X-Vercel-Cache: MISS`이고, `Cache-Control: no-cache, no-store, max-age=0, must-revalidate`가 Vercel을 거쳐도 유지됩니다. 잘못된 로그인(401)도 같습니다. `/teams/1`, `/me`는 HTML(200)입니다. `/swagger-ui/index.html`이 200인 것은 `/api`로 시작하지 않아 SPA 규칙이 `index.html`을 돌려주기 때문이며 Swagger가 아닙니다(백엔드의 Swagger는 404).
- Vercel 외부 rewrites의 시간 제한과 본문 크기 제한은 문서에 없어 확인하지 않았습니다(현재 API에 큰 요청은 없음).
- **CI와 연동한 배포**: Railway kickoff 서비스의 `Wait for CI`를 켰습니다(2026-12-02). 켜면 새 커밋의 GitHub Actions가 끝날 때까지 `WAITING`이고, 워크플로가 실패하면 배포를 건너뜁니다(Railway 문서). 우리 `backend-ci.yml`은 `backend/**`가 바뀐 push에서만 돌기 때문에, **문서만 바뀐 커밋에서 Railway가 기다리는지 바로 배포하는지는 문서에 없어** 이 커밋으로 확인합니다. 결과는 아래에 적습니다.
- 서버 시간대, MySQL 정기 백업, Redis 비밀번호가 필수인지는 남겼습니다.

### Wait for CI 확인 결과
- **문서만 바뀐 커밋**(`docs: Wait for CI 설정 기록`)을 `main`에 올리자 Railway가 기다리지 않고 약 1분 안에 `ACTIVE`로 배포했습니다(2026-12-02). 백엔드 CI가 돌지 않는 커밋은 막지 않습니다.
- **아직 확인하지 않은 것**: 백엔드 코드가 바뀌고 CI가 실패하는 커밋에서 배포가 건너뛰어지는지는 문서의 설명만 믿고 직접 시험하지 않았습니다(일부러 깨진 커밋을 `main`에 올릴 수는 없어서). 다음 백엔드 PR을 머지할 때 배포가 `WAITING` → `ACTIVE`로 가는지 보면 켜져 있는지 알 수 있습니다.
- Railway 요금: 지금은 체험 크레딧($5, 30일)입니다. 끝나기 전에 Hobby 플랜 여부를 정해야 서비스가 계속 켜져 있습니다.
