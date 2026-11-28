# kickoff
조기축구 팀 친선경기 매칭 서비스

## 준비물
- JDK 21
- Docker Desktop (로컬 DB와 테스트에 필요)

## 로컬 실행 (PowerShell, 저장소 루트에서)

MySQL(3307)과 Redis(6380)를 띄웁니다.

```powershell
docker compose -f infra/compose.local.yaml up -d --wait
```

서버를 실행합니다.

```powershell
cd backend; .\gradlew.bat bootRun
```

- 확인: http://localhost:8080/api/v1/hello
- API 문서: http://localhost:8080/swagger-ui/index.html

종료할 때는 다음 명령을 씁니다. DB 데이터는 볼륨에 남습니다.

```powershell
docker compose -f infra/compose.local.yaml down
```

## 테스트 (`backend/`에서)

Docker가 실행 중이면 테스트용 컨테이너를 알아서 띄웁니다. Compose는 필요 없습니다.

```powershell
.\gradlew.bat test
```

## 문서
- [설계](docs/superpowers/specs/2026-11-27-match-service-design.md)
- [PR별 설명](docs/pr/)
