# PR 05-1 팀 생성·가입·조회 API

- 브랜치: `feat/05-1-team-api`
- 커밋 메시지: `feat: 팀 생성과 초대 코드 가입 API 추가`

## 무엇이 생기나

| API | 설명 | 권한 |
|---|---|---|
| `POST /api/v1/teams` | 팀 만들기 (201). 만든 사람이 팀장 | 로그인 |
| `GET /api/v1/teams/{id}` | 팀 이름, 지역, 실력 | 누구나 |
| `POST /api/v1/teams/join` | 초대 코드로 가입 | 로그인 |
| `GET /api/v1/members/me/teams` | 내 팀과 내 역할 | 로그인 |
| `GET /api/v1/teams/{id}/members` | 팀원 닉네임과 역할 | 팀원 |
| `GET /api/v1/teams/{id}/invite-code` | 초대 코드 | 팀원 |

그리고 `PATCH /api/v1/members/me`에서 **팀장은 전화번호를 지울 수 없게** 됐습니다.
Swagger UI에는 로그인 토큰을 넣는 `Authorize` 버튼이 생깁니다(`global/security/OpenApiConfig.java`).

화면은 PR 05-2, 팀원 관리는 PR 05-3에서 만듭니다.

## 읽는 순서
첫 파일 외의 경로는 `backend/src/main/java/com/kickoff/` 기준이고, 테스트는 `backend/src/test/java/com/kickoff/team/`에 있습니다.

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/src/main/resources/db/migration/V2__create_team.sql` | 두 테이블과 제약 |
| 2 | `team/domain/` | 엔티티, 지역 목록, 초대 코드 |
| 3 | `team/repository/` | 잠금 조회, fetch join |
| 4 | `team/service/TeamService.java`의 `create` + `TeamCreateTest` | 팀 만들기 |
| 5 | `team/service/TeamService.java`의 `join` + `TeamJoinTest`, `TeamJoinConcurrencyTest` | 가입과 겹치는 요청 |
| 6 | `TeamService`의 조회 + `TeamQueryTest` | 팀원만 볼 수 있는 것 |
| 7 | `member/service/MemberService.java`의 `update` + `LeaderPhoneRuleTest` | 팀장의 전화번호 |
| 8 | `team/controller/`, `team/dto/`, `global/security/SecurityConfig.java` | HTTP 연결과 공개 범위 |

## 문제 → 선택지 → 결정

### 겹치는 요청
- 문제: "확인하고 저장"하는 사이에 다른 요청이 상태를 바꿀 수 있습니다.
- 선택지: 팀 행 비관적 락 / `@Version` 낙관적 락 / unique 제약만.
- 결정: **행을 먼저 잠그고, 그 뒤에 읽은 값으로 판단**합니다. unique 제약만으로는 "옛 코드로 가입", "번호 없는 팀장"을 막지 못합니다.
  - 가입은 팀 행, 팀 만들기와 내 정보 수정은 회원 행을 잠급니다.
  - 트랜잭션은 `READ_COMMITTED`입니다. MySQL 기본 수준에서는 먼저 읽은 시점의 화면이 유지돼, 잠금을 기다린 뒤에도 방금 저장된 행을 못 볼 수 있습니다.
  - 잠그기 전에 같은 엔티티를 읽지 않습니다. JPA는 이미 읽은 객체를 그대로 돌려줍니다.

### 가입할 때 무엇을 잠그나
- 선택지: 초대 코드로 바로 잠근다 / id를 찾고 id로 잠근 뒤 코드를 다시 확인한다.
- 결정: 두 번째. 코드로 잠그면 코드 인덱스 → 팀 행 순서로 잠그는데, 코드를 바꾸는 요청은 반대 순서라 교착이 생길 수 있습니다.

### 팀장은 한 명
- 서비스의 규칙에 더해, 팀장 행에만 값이 있는 생성 컬럼 `leader_team_id`에 unique를 걸었습니다. 코드에 실수가 있어도 팀장 2명은 저장되지 않습니다.
- 팀장이 0명이 되는 것은 이 제약이 막지 못합니다. 위임(PR 05-3)에서 팀 행 잠금으로 처리합니다.

### 초대 코드
- 8자, 헷갈리는 `0 O 1 I L`을 뺀 31자, `SecureRandom`. 경우의 수는 약 8,500억입니다.
- 붙여 넣을 때 섞이는 공백(전각 공백 포함)을 없애고 대문자로 바꿔 비교합니다.

### 보이는 범위
- 팀 상세(`/teams/{id}`)만 로그인 없이 엽니다. 응답 객체를 용도별로 나눠 초대 코드와 전화번호가 섞이지 않게 했습니다.

## 알고 두는 한계
- 팀 삭제가 없어, **혼자인 팀장은 탈퇴할 수 없고 전화번호도 지울 수 없습니다** (탈퇴와 위임은 PR 05-3).
- 초대 코드 입력 횟수를 제한하지 않습니다.

## 확인 방법
`backend` 폴더에서 실행합니다. Docker Desktop이 켜져 있어야 합니다.

```powershell
.\gradlew.bat test
```

서버를 켜고 http://localhost:8080/swagger-ui/index.html 에서 호출해 볼 수 있습니다. `POST /api/v1/auth/login`의 `accessToken`을 `Authorize`에 붙여 넣으면(`Bearer`는 빼고) 로그인이 필요한 API도 호출됩니다. 토큰은 30분 동안 유효하고, 화면을 새로고침하면 다시 넣어야 합니다.

```powershell
.\gradlew.bat bootRun
```

## 확인 결과 (2026-12-01)

| 확인 | 결과 |
|---|---|
| `gradlew test` | 110개 통과, 실패 0 (팀 테스트 46개, Swagger 인증 설정 1개) |
| 겹침 테스트의 효과 | 가입의 코드 재확인을 빼면 1개, 팀 행 잠금을 빼면 2개, 팀 만들기의 회원 잠금을 빼면 1개가 실패 (확인 후 원복) |
| 로컬 서버 (`bootRun`) | 기존 DB에 `V2` 적용. 가입부터 번호 삭제 거부까지 21개 호출의 상태 코드와 에러 코드가 기대와 같음 |
| Swagger | 팀 API 6개 주소가 보임. `Authorize` 설정은 API 문서 테스트로 확인(화면에서는 확인 전) |
| 제품 코드 | `src/main`에 약 600줄 추가 (import·빈 줄·주석을 빼면 약 340줄). 기준 약 500줄 |
| 코드 검토 | 치명적 문제 없음. 아래 남은 항목 |

### 검토에서 나와 남겨 둔 작은 항목
| 항목 | 영향 |
|---|---|
| 새 초대 코드가 동시에 겹치면 재시도 없이 500 | 경우의 수가 약 8,500억이라 가능성이 매우 낮음 |
| DB에서 사라진 회원의 토큰이면 내 팀은 빈 목록, 명단·코드는 403 | 다른 API는 401. 회원 삭제 기능은 아직 없음 |
| 초대 코드에 섞인 폭 없는 문자(U+200B 등)는 지우지 않음 | 맞게 보이는 코드가 404 |
| 초대 코드 입력의 길이 제한이 없음 | 긴 값도 조회까지 감 |
| 공개 설정 `/api/v1/teams/*`가 `GET /teams/join`에도 적용 | 지금은 400일 뿐이지만, 한 단계 조회를 더 만들면 공개됨 |
| 팀 이름 앞뒤의 줄바꿈 없는 공백은 남음 | 이름 모양만 어색함 |
