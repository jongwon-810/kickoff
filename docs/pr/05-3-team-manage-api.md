# PR 05-3 팀원 관리 API

- 브랜치: `feat/05-3-team-manage-api`
- 커밋 메시지: `feat: 팀원 관리 API 추가`

## 무엇이 생기나

| API | 설명 | 권한 |
|---|---|---|
| `PATCH /api/v1/teams/{id}` | 이름, 지역, 실력 수정. 보낸 항목만 바뀜 (200) | 팀장 |
| `PATCH /api/v1/teams/{id}/members/{memberId}/role` | 다른 팀원을 `MANAGER`↔`MEMBER`로 변경 (200) | 팀장 |
| `POST /api/v1/teams/{id}/leader` | 팀장 위임. 이전 팀장은 `MANAGER` (204) | 팀장 |
| `DELETE /api/v1/teams/{id}/members/{memberId}` | 본인이면 탈퇴, 팀장이 다른 팀원이면 추방 (204) | 본인 또는 팀장 |
| `POST /api/v1/teams/{id}/invite-code` | 초대 코드 재발급 (200) | 팀장 |
| `DELETE /api/v1/teams/{id}` | 팀과 모든 팀원 행 삭제 (204) | 팀장 |

새 에러 코드는 `TARGET_PHONE_REQUIRED`(번호 없는 팀원에게 위임)와 `LEADER_CANNOT_LEAVE`(팀장의 탈퇴), 둘 다 409입니다.
테이블은 바뀌지 않습니다. 화면은 PR 05-4에서 만듭니다.

05-1의 한계였던 "혼자인 팀장은 그만둘 수 없다"가 풀렸습니다. 혼자여도 팀을 지우면 되고, 팀이 없어지면 전화번호도 지울 수 있습니다.

## 읽는 순서
경로는 `backend/src/main/java/com/kickoff/` 기준이고, 테스트는 `backend/src/test/java/com/kickoff/team/`에 있습니다.

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `team/service/TeamService.java`의 `lockAsLeader` | 모든 팀장 전용 요청의 출발점 |
| 2 | `update`, `reissueInviteCode`, `delete` + `TeamLeaderCommandTest`, `TeamDeleteConcurrencyTest` | 수정, 재발급, 삭제 |
| 3 | `changeRole`, `delegate` + `TeamLeaderCommandTest`, `TeamDelegateConcurrencyTest` | 역할과 위임 |
| 4 | `removeMember` + `TeamLeaveKickTest`, `TeamKickConcurrencyTest` | 탈퇴와 추방 |
| 5 | `team/repository/TeamMemberRepository.java` | `join fetch`, 팀원 일괄 삭제 |
| 6 | `team/controller/TeamController.java`, `team/dto/` | HTTP 연결과 입력 검증 |

## 문제 → 선택지 → 결정

### 겹치는 요청
- 결정: 05-1과 같습니다. 모든 변경이 **팀 행을 먼저 잠그고**, 그 뒤에 읽은 값으로 권한을 판단합니다. 팀장 여부도 잠근 뒤에 읽기 때문에, 위임이 겹치면 두 번째 요청은 "이미 팀장이 아님"으로 403이 됩니다.
- 잠금 순서는 팀 행 → 회원 행입니다.

### 위임은 이전 팀장부터 내린다
- 문제: `V2`의 생성 컬럼 unique가 팀마다 `LEADER` 1행을 강제합니다. 대상을 먼저 올리면 순간적으로 2명이 되어 제약에 걸립니다.
- 결정: 이전 팀장을 `MANAGER`로 `saveAndFlush`한 뒤 대상을 `LEADER`로 올립니다. 팀장이 0명인 순간은 트랜잭션 안에서만 있고 밖에서는 보이지 않습니다.

### 위임에서 대상 회원을 잠그는 자리
- 문제: 대상의 전화번호 삭제와 겹치면 번호 없는 팀장이 생길 수 있습니다.
- 결정: 대상 회원 행을 잠근 뒤 번호를 확인합니다. 회원을 `join fetch`로 읽는 `TeamMember` 조회가 잠금보다 먼저 실행되면 회원 엔티티가 옛 값으로 올라와 번호 삭제를 못 보므로, 팀원 여부는 `exists`로 먼저 확인하고 잠근 뒤에 `TeamMember`를 읽습니다. `위임과_대상의_번호_삭제가_겹치면_위임은_실패`가 이 순서를 고정합니다.

### 추방할 때만 코드를 바꾼다
- 추방된 사람이 옛 코드로 돌아오지 못하게 코드를 교체합니다(설계 4.2의 A). 스스로 탈퇴하는 경우는 코드를 바꾸지 않아, 나갔다가 같은 코드로 다시 들어올 수 있습니다.
- 가입도 팀 행을 잠그기 때문에, 추방과 옛 코드 가입이 겹치면 가입은 바뀐 코드를 보고 404가 됩니다.

### 팀 삭제
- 팀원 행을 먼저 지우고 팀을 지웁니다(FK). 팀장 확인에 읽어 둔 팀원 엔티티가 지워진 행을 가리킨 채 남으면 flush에서 실패하므로, 일괄 삭제 뒤에 영속성 컨텍스트를 비우고 팀은 id로 지웁니다.
- 지금은 팀을 참조하는 다른 기록이 없어 실제로 지웁니다. 모집글·경기가 생기면(PR 08 이후) 규칙을 다시 정합니다.

### 탈퇴·추방 한 요청
- `DELETE .../members/{memberId}` 하나로 두었습니다. 본인이면 탈퇴, 아니면 추방입니다. 팀장이 본인이면 `LEADER_CANNOT_LEAVE`입니다.

## 알고 두는 한계
- 경기·모집글이 생기면 팀 삭제와 탈퇴 규칙을 다시 정해야 합니다(PR 08 이후).
- 수정 요청의 입력 검증(이름 길이, 지역, 실력)이 권한 확인보다 먼저 실행됩니다. 팀원이 아닌 사람이 잘못된 값을 보내면 403이 아니라 400을 받습니다. 정보가 새지는 않습니다.
- 위임·탈퇴·추방·삭제의 204 응답은 설계 문서에 정해진 값이 없어 제가 정했습니다.

## 확인 방법
`backend` 폴더에서 실행합니다. Docker Desktop이 켜져 있어야 합니다.

```powershell
.\gradlew.bat test
```

## 확인 결과 (2026-12-02)

| 확인 | 결과 |
|---|---|
| `gradlew test` | 167개 통과, 실패 0 (이 PR에서 팀 테스트 57개 추가) |
| 로컬 서버 (`bootRun`) | 가입 → 역할 변경 → 위임 → 이전 팀장 탈퇴 → 새 팀장의 탈퇴 거부(409) → 추방 → 옛 코드 가입 404 → 팀 삭제 204 → 삭제한 팀 404 → 토큰 없이 삭제 401이 기대와 같음 |
| 제품 코드 | `src/main`에 약 230줄 추가. 기준 약 500줄 |
| 코드 검토 | 아직 하지 않음 |
