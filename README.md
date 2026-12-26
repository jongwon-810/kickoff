# 킥오프

조기축구 팀끼리 친선경기 상대를 찾고, 경기 결과와 상대 팀 평가까지 남기는 서비스입니다.

**[배포 사이트 바로가기](https://kickoff-bay.vercel.app)**

| 데모 계정 | |
|---|---|
| 이메일 | `demo@example.com` |
| 비밀번호 | `kickoff-demo` |

로그인하면 신청 수락, 경기, 스코어 확인을 바로 해 볼 수 있습니다. 여러 사람이 함께 쓰는 계정이라 개인 정보는 넣지 마세요. 팀과 경기는 가짜 데이터이고 주기적으로 처음 상태로 되돌립니다.

## 화면

| 모집글 목록 | 모집글 상세 | 받은 신청 |
|:---:|:---:|:---:|
| <img src="docs/images/post-list.jpg" width="220" alt="날짜별로 정리한 모집글 목록"> | <img src="docs/images/post-detail.jpg" width="220" alt="경기 날짜와 시간, 주최 팀 평판이 보이는 모집글 상세"> | <img src="docs/images/requests.jpg" width="220" alt="경기마다 신청한 팀을 보고 수락하거나 거절하는 화면"> |
| **경기 상세** | **팀 상세** | **구장 찾기** |
| <img src="docs/images/game-detail.jpg" width="220" alt="상대가 제안한 스코어를 확인하고 매너를 평가하는 경기 상세"> | <img src="docs/images/team-detail.jpg" width="220" alt="팀의 매너 점수와 전적, 최근 경기가 보이는 팀 상세"> | <img src="docs/images/stadium-map.jpg" width="220" alt="지도에 표시된 반경 안의 구장"> |

## 주요 기능

- **팀**: 초대 코드로 팀원을 모으고 포메이션, 전적, 매너 점수를 보여 줍니다.
- **매칭**: 모집글을 올리고, 신청한 팀 중 하나를 수락하면 경기가 만들어집니다.
- **경기**: 두 팀이 스코어를 확인하고 서로 매너를 평가합니다. 노쇼는 신고할 수 있습니다.
- **구장 찾기**: 지도에서 반경 안의 서울 공공 구장을 찾습니다.
- **알림**: 신청, 경기 확정, 취소를 앱 안 목록과 휴대폰 푸시로 알려 줍니다.

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| 백엔드 | Java 21, Spring Boot 4.1, Spring Security(JWT), JPA, QueryDSL, Flyway |
| 데이터 | MySQL 8.4, Redis 8(로그인 유지용 Refresh 토큰) |
| 프론트 | React 19, TypeScript, TanStack Query, Vite, PWA |
| 인프라 | AWS EC2(ARM), Docker Compose, Nginx, GitHub Actions, Vercel |
| 테스트 | JUnit 5, Testcontainers, Vitest, MSW |

## 구조

```mermaid
flowchart LR
    user([사용자]) --> vercel["Vercel<br/>React 화면"]
    vercel -->|/api| nginx
    subgraph ec2["AWS EC2"]
        nginx["Nginx<br/>HTTPS"] --> app["Spring Boot"]
        app --> mysql[("MySQL")]
        app --> redis[("Redis")]
    end
    app -.->|푸시| push["브라우저 푸시 서버"]
    push -.-> user
    actions["GitHub Actions<br/>테스트, 이미지 빌드"] --> ghcr["GHCR<br/>이미지 저장소"]
    ghcr -->|직접 배포| app
```

백엔드 테스트에 걸리는 CI 시간은 테스트 설정과 병렬 실행을 손봐 **6분 21초에서 2분 58초**로 줄였습니다. [자세히](docs/pr/15-ci-time.md)

## 문제 해결

수치는 모두 개발 PC에서 더미 데이터로 잰 값입니다.

### 1. 동시에 수락하면 경기가 여러 개 생기는 문제

같은 요청을 동시에 보내는 실험을 20번씩 반복했습니다.

| 문제 건수 | 고치기 전 | 고친 후 |
|---|:---:|:---:|
| 같은 글의 신청 5개를 동시에 수락 → 중복 경기 | 80 | **0** |
| 한 팀의 시간이 겹치는 두 경기를 동시에 수락 → 겹친 경기 | 20 | **0** |

- **원인**: 글이 모집 중인지 확인하고 경기를 만드는 사이에 다른 요청이 끼어들었습니다.
- **해결**: 두 팀과 글을 DB에서 잠근 뒤 상태를 다시 확인합니다. 팀은 항상 번호가 작은 쪽부터 잠가 서로 기다리다 멈추는 일(교착)을 막습니다.
- **선택 이유**: DB가 하나라서 Redis 분산 락 없이 DB 잠금으로 충분했습니다.

[측정 과정과 코드 설명](docs/pr/09-2-accept.md)

### 2. 데이터가 많을 때 느린 목록

글 15만 건에서 홈 목록 조회가 **183ms에서 50ms**로 줄었습니다. 전체 개수를 셀 때 필요 없는 팀과 구장까지 조인하던 것을 뺐습니다. [자세히](docs/pr/14-query-performance.md)

### 3. 반경 안의 구장 찾기

구장 5만 건에서 반경 1km 검색이 **289ms에서 6.2ms**로 줄었습니다. 모든 거리를 계산하는 대신, 공간 인덱스로 가까운 후보를 먼저 추린 뒤 남은 구장만 계산합니다. [자세히](docs/pr/07-1-stadium-radius.md)

### 4. 푸시 서버가 느려도 수락은 느려지지 않게

수락이 DB에 저장된 뒤 별도 스레드에서 푸시를 보냅니다. 푸시가 늦거나 실패해도 수락에는 영향이 없고, 알림은 앱 안 목록에 남습니다. [자세히](docs/pr/n-3-push.md)

## 실행 방법

JDK 21, Node.js 24.14 이상, Docker Desktop이 필요합니다. 저장소 루트에서 실행합니다.

```powershell
# 백엔드 (MySQL과 Redis 컨테이너도 함께 켜집니다)
cd backend; .\gradlew.bat bootRun
```

```powershell
# 프론트 (새 터미널)
npm ci --prefix frontend
npm run dev --prefix frontend
```

http://localhost:5173 에 접속합니다. 환경 변수, 지도 키, 테스트 방법은 [개발 가이드](docs/development.md)에 있습니다.

## 문서

- [서비스 설계](docs/superpowers/specs/2026-11-27-match-service-design.md)
- [PR별 설명](docs/pr/): 기능마다 문제, 선택지, 결정 이유를 적었습니다.
- [개발 가이드](docs/development.md)
