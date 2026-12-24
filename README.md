# kickoff
조기축구 팀 친선경기 매칭 서비스

## 데모 계정
https://kickoff-bay.vercel.app 에서 로그인하면 신청 수락, 경기, 스코어 확인을 바로 해 볼 수 있습니다.

- 이메일: `demo@example.com`
- 비밀번호: `kickoff-demo`

여러 사람이 함께 쓰는 계정이라 개인 정보는 넣지 마세요. 팀과 경기는 모두 가짜 데이터이고 주기적으로 처음 상태로 되돌립니다(`docs/pr/13-demo-data.md`).

## 준비물
- JDK 21
- Node.js 24.14 이상
- Docker Desktop (로컬 DB와 백엔드 테스트에 필요)
- Python 3.9 이상 (구장 시드를 다시 받을 때만)

## 로컬 실행 (PowerShell, 저장소 루트에서)

Docker Desktop을 켠 뒤 서버를 실행합니다.

```powershell
cd backend; .\gradlew.bat bootRun
```

MySQL(3307)과 Redis(6380) 컨테이너가 꺼져 있으면 서버가 함께 켭니다. **서버를 꺼도 컨테이너는 남습니다.** Windows에서 `Ctrl+C`로 `bootRun`을 끄면 컨테이너를 멈추는 단계까지 가지 못하므로, 개발을 마치면 아래의 `down`으로 내립니다.

자동으로 켜는 것은 `bootRun`에만 있습니다. IDE에서 직접 실행하거나 jar로 실행할 때는 먼저 컨테이너를 띄웁니다.

```powershell
docker compose -f infra/compose.local.yaml up -d --wait
```

- 확인: http://localhost:8080/api/v1/hello
- API 문서: http://localhost:8080/swagger-ui/index.html

### 환경 변수
로컬에서는 설정할 것이 없습니다. 아래는 배포 환경에서 쓰는 값입니다. 운영 서버(AWS EC2)에서는 `infra/compose.prod.yaml`이 넣어 주고, 비밀 값만 서버의 `infra/.env`에 둡니다(`docs/pr/12-aws-ec2.md`).

| 이름 | 설명 |
|---|---|
| `PORT` | 서버가 들을 포트. 없으면 8080입니다. |
| `DB_URL` | MySQL JDBC 주소. `jdbc:mysql://호스트:포트/데이터베이스` 형태입니다. |
| `DB_USERNAME`, `DB_PASSWORD` | MySQL 사용자와 비밀번호 |
| `REDIS_HOST`, `REDIS_PORT` | Redis 주소 |
| `SPRING_DATA_REDIS_USERNAME`, `SPRING_DATA_REDIS_PASSWORD` | Redis에 비밀번호가 있을 때만 설정합니다. 로컬 Redis에는 없습니다. |
| `JWT_SECRET` | Access 토큰 서명 키(32바이트 이상). 비워 두면 서버를 시작할 때 임시 키를 만들며, 다시 시작하면 발급한 Access 토큰만 무효가 됩니다. 배포 환경에서는 반드시 설정합니다. |
| `SPRINGDOC_API_DOCS_ENABLED`, `SPRINGDOC_SWAGGER_UI_ENABLED` | 운영에서는 `false`로 두어 API 문서를 닫습니다. |

### 배포용 이미지 (Docker Desktop이 켜져 있어야 합니다)

`backend/Dockerfile`이 jar를 만들어 실행합니다. 테스트는 하지 않으므로(CI가 합니다) 빌드는 빠릅니다. 이미지에는 접속 정보가 없고 실행할 때 환경 변수로 받습니다.

```powershell
docker build -t kickoff-backend backend
```

로컬 MySQL·Redis(위 Compose)를 켠 상태에서 컨테이너로 실행해 볼 수 있습니다.

```powershell
docker run --rm -p 8081:8080 -e DB_URL=jdbc:mysql://host.docker.internal:3307/kickoff -e REDIS_HOST=host.docker.internal -e REDIS_PORT=6380 kickoff-backend
```

http://localhost:8081/api/v1/hello 로 확인합니다.

개발을 마치면 다음 명령으로 컨테이너를 내립니다. DB 데이터는 볼륨에 남습니다.

```powershell
docker compose -f infra/compose.local.yaml down
```

## 프론트 실행 (새 터미널, 저장소 루트에서)

처음 한 번 패키지를 설치합니다.

```powershell
npm ci --prefix frontend
```

개발 서버를 실행합니다.

```powershell
npm run dev --prefix frontend
```

http://localhost:5173 에 접속합니다. `/api` 요청은 `localhost:8080`의 백엔드로 전달됩니다. 다른 포트의 백엔드를 쓰려면 개발 서버를 실행하기 전에 설정합니다.

```powershell
$env:API_PROXY_TARGET = 'http://localhost:18080'
```

회원가입과 로그인은 백엔드가 실행 중이어야 합니다. Refresh 쿠키가 `Secure`라서 `localhost` 대신 IP 주소(`http`)로 접속하면 새로고침할 때 로그인이 풀립니다. Vercel 배포 주소는 `frontend/vercel.json`의 rewrites로 `/api`를 운영 서버(`https://kickoff-api.duckdns.org`, AWS EC2)에 넘깁니다. 같은 출처로 보이므로 Refresh 쿠키가 그대로 동작합니다.

### 지도 키 (구장 찾기 화면)

구장 찾기(`/stadiums`)의 지도는 카카오맵을 씁니다. 키가 없어도 화면은 열리고 목록은 동작하며, 지도 자리에 안내만 보입니다.

1. [카카오 개발자](https://developers.kakao.com)에서 앱을 만들고 **카카오맵 사용 설정**을 켭니다.
2. **플랫폼 키 → JavaScript 키 → JavaScript SDK 도메인**에 `http://localhost:5173`과 Vercel 주소(`https://….vercel.app`, 끝에 `/` 없이)를 등록합니다.
3. 로컬: `frontend/.env.local`에 키를 넣고 개발 서버를 다시 켭니다. 이 파일은 저장소에 올라가지 않습니다.

```
VITE_KAKAO_MAP_KEY=여기에_JavaScript_키
```

4. 배포: Vercel 프로젝트의 Environment Variables에 같은 이름으로 넣고 **다시 배포**합니다. `VITE_` 값은 빌드할 때 코드에 들어가므로, 값을 바꾸면 다시 배포해야 반영됩니다.

JavaScript 키는 브라우저에 노출되는 값이라 비밀은 아니고, 등록한 도메인에서만 쓸 수 있게 막는 것이 보호 수단입니다.

## 프론트 테스트 (저장소 루트에서)

```powershell
npm test --prefix frontend
```

린트는 `npm run lint --prefix frontend`, 빌드는 `npm run build --prefix frontend`입니다.

## 백엔드 테스트 (`backend/`에서)

Docker가 실행 중이면 테스트용 컨테이너를 알아서 띄웁니다. Compose는 필요 없습니다.

```powershell
.\gradlew.bat test
```

## 구장 시드 다시 받기 (저장소 루트에서)

서버를 켜면 서울 공공 구장 39곳이 자동으로 들어갑니다(`backend/src/main/resources/db/seed`). 구장을 새로 받을 때만 아래를 씁니다. 루트 `.env`에 `DATA_GO_KR_KEY=공공데이터포털 인증키`가 있어야 합니다. 스크립트는 파이썬 표준 라이브러리만 씁니다.

```powershell
python tools/stadium-seed/collect.py
```

이미 적용된 `V4`는 고치지 않습니다(Flyway 체크섬). 그래서 받은 결과가 `V4`와 다르면 스크립트가 실패하며, 결과를 따로 보려면 출력 파일 경로를 인자로 줍니다. 이미 들어간 구장과 겹치지 않는 새 마이그레이션은 직접 다듬어야 합니다(`external_key`가 unique입니다). 스크립트의 거르는 규칙 테스트는 다음과 같습니다.

```powershell
python -m unittest discover -s tools/stadium-seed -v
```

## 문서
- [설계](docs/superpowers/specs/2026-11-27-match-service-design.md)
- [PR별 설명](docs/pr/)
