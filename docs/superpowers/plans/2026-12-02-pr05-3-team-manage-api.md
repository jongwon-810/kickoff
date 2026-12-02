# PR 05-3 팀원 관리 API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀장이 팀 정보 수정, 초대 코드 재발급, 팀 삭제, 역할 변경, 위임, 추방을 하고 팀원이 탈퇴하는 API를 만든다. 화면은 PR 05-4.

**Architecture:** 모든 변경은 `TeamService`의 `@Transactional(isolation = READ_COMMITTED)` 메서드에서 **팀 행을 먼저 잠근 뒤** 권한과 상태를 확인한다. 위임처럼 회원을 팀장으로 만드는 요청은 팀 행 다음에 대상 회원 행을 잠근다. 새 테이블과 마이그레이션은 없다(`V2`가 팀 안의 `LEADER` 1행 제약을 이미 가진다).

**Tech Stack:** 기존 그대로 (Spring Boot 4, Spring Data JPA, MySQL 8.4, JUnit 5, Testcontainers). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-01-team-design.md` (5.2, 5.3, 6.2의 05-3 행과 에러 표, 6.3). 앞 PR 설명은 `docs/pr/05-1-team-api.md`.

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 시작 전에 현재 브랜치가 `feat/05-3-team-manage-api`인지 확인만 한다(없으면 종원이 만든다).
- API는 `/api/v1` 아래, 에러 본문은 `{ "code", "message" }`, 메시지·주석·문서는 한국어. 회원 id는 요청이 아니라 토큰에서 꺼낸다. 권한 검사는 서비스 계층에서 한다.
- 팀장·팀원 판단과 역할 확인에 쓰는 값은 **팀 행을 잠근 뒤에 읽은 것**이어야 한다. 잠그기 전에 같은 엔티티를 먼저 읽지 않는다(JPA가 옛 값을 돌려준다). 잠금 순서는 팀 행 → 회원 행.
- 팀 이름 앞뒤 공백 제거 후 2~20자, 지역은 `Regions.isSupported`, 실력은 `SkillLevel`. 수정은 보낸 필드만 바꾸고 `null`은 보내지 않은 것으로 본다.
- 역할은 `LEADER`·`MANAGER`·`MEMBER`. 역할 변경은 다른 팀원을 `MANAGER`↔`MEMBER`로만 바꾸고, `LEADER`는 위임으로만 바뀐다. 위임하면 이전 팀장은 `MANAGER`가 된다.
- 초대 코드는 재발급과 **추방** 때만 바뀐다. 스스로 탈퇴할 때는 바뀌지 않는다. 새 코드는 기존 `newInviteCode()`로 만든다.
- 팀 삭제는 팀과 모든 팀원 행을 지운다(다른 기록이 아직 없다). 되돌릴 수 없다.
- 전화번호와 이메일은 어느 팀 응답에도 넣지 않는다.
- 새 에러 코드: `TARGET_PHONE_REQUIRED(409, "전화번호가 없는 팀원에게는 위임할 수 없습니다.")`, `LEADER_CANNOT_LEAVE(409, "팀장은 위임한 뒤에 나갈 수 있습니다.")`.
- 응답: 수정 200 `TeamResponse`, 역할 변경 200 `TeamMemberResponse`, 재발급 200 `InviteCodeResponse`, 위임·탈퇴·추방·삭제 204 `[제안]`.
- 직접 작성한 제품 코드는 약 500줄 이내. 새 의존성·추상화(권한 프레임워크 등)를 만들지 않는다.
- Docker Desktop이 실행 중이어야 한다. 명령은 `backend/`에서 실행한다.

## Review Focus

1. 운영진·멤버가 수정·역할 변경·위임·추방·재발급·삭제를 호출 → 403, 아무것도 바뀌지 않는다 (Task 1~3)
2. 위임 대상이 자기 자신·번호 없는 팀원·팀원이 아닌 회원 → 각각 400·409 `TARGET_PHONE_REQUIRED`·404, 팀장은 그대로 (Task 2)
3. 위임 직후 팀장은 정확히 1명, 이전 팀장은 `MANAGER`이고 번호를 지울 수 있다 (Task 2)
4. 추방된 회원이 옛 코드로 재가입 → 404. 스스로 탈퇴하면 코드는 그대로다 (Task 3)
5. 팀 삭제 뒤 팀·팀원 행이 없고 다른 팀은 그대로. 토큰 없이 `PATCH`·`DELETE`·`POST`는 401 (Task 1~3)

---

### Task 1: 팀 정보 수정, 초대 코드 재발급, 팀 삭제

**Files:**
- Create: `src/main/java/com/kickoff/team/dto/UpdateTeamRequest.java`
- Modify: `team/domain/Team.java`, `team/repository/{TeamMemberRepository}.java`, `team/service/TeamService.java`, `team/controller/TeamController.java`
- Test: `src/test/java/com/kickoff/team/{TeamLeaderCommandTest,TeamDeleteConcurrencyTest}.java`, `team/TeamTestSupport.java`

**Interfaces:**
- Consumes: 05-1의 `TeamRepository.findByIdForUpdate(long)`, `TeamService.newInviteCode()`, `TeamResponse.from(Team)`, `InviteCodeResponse(String)`
- Produces:
  - `record UpdateTeamRequest(String name, String region, SkillLevel skillLevel)` — `name`은 생성자에서 `strip()`, `@Size(min = 2, max = 20)`, `region`은 `@AssertTrue`로 `region == null || Regions.isSupported(region)`. 모든 필드 생략 가능
  - `Team.changeInfo(String name, String region, SkillLevel skillLevel)` — `null`인 인자는 바꾸지 않는다. `Team.changeInviteCode(String code)`
  - `Optional<TeamMember> TeamMemberRepository.findByTeamIdAndMemberId(long teamId, long memberId)`, `void deleteAllByTeamId(long teamId)` (`@Modifying`, JPQL `delete`, `flushAutomatically = true`)
  - `private Team TeamService.lockAsLeader(long memberId, long teamId)` — 팀을 `findByIdForUpdate`로 잠그고(없으면 `NOT_FOUND`), 요청자가 이 팀의 `LEADER`가 아니면 `FORBIDDEN`. 이후 Task 2·3이 같은 메서드를 쓴다
  - `Team TeamService.update(long memberId, long teamId, UpdateTeamRequest request)`, `String TeamService.reissueInviteCode(long memberId, long teamId)`, `void TeamService.delete(long memberId, long teamId)`
  - 테스트 도우미(`TeamTestSupport`): `Team newTeam(long leaderId, String inviteCode)` — 팀과 `LEADER` 행 저장. `void addMember(Team team, long memberId, TeamRole role)`
- API: `PATCH /api/v1/teams/{id}`, `POST /api/v1/teams/{id}/invite-code`, `DELETE /api/v1/teams/{id}`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`TeamLeaderCommandTest` (이 클래스는 Task 2·3의 팀장 전용 API 거부 테스트도 받는다)

| 테스트 | 요청 | 기대 |
|---|---|---|
| `팀장은_보낸_항목만_수정한다` | `PATCH` `{"name":" 새 이름 "}` | 200, 이름 `새 이름`, 지역·실력 그대로 |
| `세_항목을_함께_수정한다` | `{"name":"FC 천둥","region":"서울 강남구","skillLevel":"ADVANCED"}` | 200, 응답과 DB 모두 반영 |
| `빈_본문은_아무것도_바꾸지_않는다` | `{}` | 200, 그대로 |
| `잘못된_수정값은_400` | 이름 `"가"`·21자·`"  "`, 지역 `"부산 해운대구"`·`"마포구"`, 실력 `"PRO"` | 400 `INVALID_INPUT`, DB 그대로 |
| `팀장이_아니면_수정_재발급_삭제_모두_403` | `MANAGER`·`MEMBER` 각각, 팀원이 아닌 회원도 | 403 `FORBIDDEN`, 팀·코드·팀원 수 그대로 |
| `없는_팀은_404` | 세 요청 모두 `999999` | 404 `NOT_FOUND` |
| `토큰_없이는_401` | 세 요청 | 401 |
| `재발급하면_새_코드가_나오고_옛_코드는_실패` | `POST .../invite-code` 뒤 옛 코드로 `join` | 200, 새 코드 `[A-HJKMNP-Z2-9]{8}`·DB와 같음·옛 코드와 다름, 옛 코드는 404 `INVITE_CODE_NOT_FOUND`, 새 코드는 가입됨 |
| `팀을_지우면_팀원_행도_사라진다` | 팀원 3명인 팀과 다른 팀 하나, `DELETE` | 204, 그 팀의 `team`·`team_member` 행 0, 다른 팀과 그 팀원은 그대로, `GET /teams/{id}` 404 |
| `팀장이_아니면_팀을_지울_수_없다` | 위 표의 403 사례 | 팀 행 그대로 |
| `팀을_지우면_번호를_지울_수_있다` | 유일한 팀의 팀장이 팀 삭제 뒤 `PATCH /members/me` `{"phone":""}` | 200 |

`TeamDeleteConcurrencyTest` (`TeamTestSupport.whileHolding` 사용. first는 `teamService.delete(...)`를 호출한다 — 같은 트랜잭션에 참여하므로 커밋될 때까지 잠금을 쥔다)

| 테스트 | first | second | 기대 |
|---|---|---|---|
| `팀_삭제와_가입이_겹치면_가입은_404` | 팀장이 팀 삭제 | 옛 코드로 `join` | 원인 `BusinessException` `INVITE_CODE_NOT_FOUND`, `teams.count()` 0, `teamMembers.count()` 0 |

- [ ] **Step 2: 실패 확인** — Run: `./gradlew test` / Expected: FAIL (컴파일 실패 또는 404·405)
- [ ] **Step 3: 구현한다.** 세 메서드 모두 `@Transactional(isolation = Isolation.READ_COMMITTED)`로 `lockAsLeader`를 가장 먼저 호출한다. `delete`는 `deleteAllByTeamId` 뒤에 팀을 지운다(팀원 행이 FK로 팀을 막으므로 순서가 바뀌면 안 됨). `deleteAllByTeamId`는 영속성 컨텍스트를 비우지 않는 대신 `flushAutomatically`만 쓰고, 팀 삭제는 잠금 조회로 읽어 둔 `Team` 엔티티를 `teams.delete`로 지운다. 컨트롤러 세 메서드는 기존 `TeamController`의 `memberId(jwt)`를 쓴다.
- [ ] **Step 4: 통과 확인** — Run: `./gradlew test` / Expected: `BUILD SUCCESSFUL`, 기존 테스트 포함

### Task 2: 역할 변경과 위임

**Files:**
- Create: `team/dto/{ChangeRoleRequest,DelegateLeaderRequest}.java`
- Modify: `team/domain/TeamMember.java`, `team/service/TeamService.java`, `team/controller/TeamController.java`, `global/error/ErrorCode.java`
- Test: `team/{TeamLeaderCommandTest,TeamDelegateConcurrencyTest}.java`

**Interfaces:**
- Consumes: Task 1의 `lockAsLeader`, `findByTeamIdAndMemberId`, 테스트 도우미. 05-1의 `MemberRepository.findByIdForUpdate(long)`
- Produces:
  - `record ChangeRoleRequest(TeamRole role)` — `@NotNull`, `@AssertTrue`로 `role != TeamRole.LEADER`(null이면 통과해 `@NotNull`이 처리)
  - `record DelegateLeaderRequest(Long memberId)` — `@NotNull`
  - `TeamMember.changeRole(TeamRole role)`
  - `TeamMember TeamService.changeRole(long memberId, long teamId, long targetId, ChangeRoleRequest request)`, `void TeamService.delegate(long memberId, long teamId, DelegateLeaderRequest request)`
  - `ErrorCode.TARGET_PHONE_REQUIRED`
- API: `PATCH /api/v1/teams/{id}/members/{memberId}/role`, `POST /api/v1/teams/{id}/leader`

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`TeamLeaderCommandTest`에 추가

| 테스트 | 요청 | 기대 |
|---|---|---|
| `팀장은_다른_팀원의_역할을_바꾼다` | `MEMBER`→`MANAGER`, 다시 `MEMBER` | 200, `$.memberId`·`$.role`, DB 반영 |
| `역할_변경의_잘못된_요청은_400` | `LEADER` 지정, 역할 없음·`"BOSS"`, 자기 자신 | 400 `INVALID_INPUT`, 역할 그대로 |
| `역할_변경_대상이_팀원이_아니면_404` | 다른 팀의 팀원 id | 404 `NOT_FOUND` |
| `위임하면_이전_팀장은_운영진이_된다` | 번호 있는 `MEMBER`에게 `POST .../leader` `{"memberId":..}` | 204, 대상 `LEADER`·이전 팀장 `MANAGER`, 그 팀의 `LEADER` 행 정확히 1개 |
| `위임_뒤_이전_팀장은_번호를_지울_수_있다` | 유일한 팀을 위임한 팀장이 `{"phone":""}` | 200 |
| `위임_뒤_새_팀장은_번호를_지울_수_없다` | 새 팀장이 번호 삭제 | 409 `LEADER_PHONE_REQUIRED` |
| `번호_없는_팀원에게는_위임할_수_없다` | 번호 없는 팀원 | 409 `TARGET_PHONE_REQUIRED`, 팀장 그대로 |
| `자신에게_위임하면_400` | 자기 id | 400 `INVALID_INPUT` |
| `팀원이_아닌_회원에게_위임하면_404` | 존재하지만 팀원이 아닌 회원, 없는 회원 id | 404 `NOT_FOUND` |
| `위임_본문이_없으면_400` | `{}` | 400 `INVALID_INPUT` |
| `역할_변경과_위임도_팀장이_아니면_403` | `MANAGER`·`MEMBER`·비팀원이 두 요청 | 403, 팀장·역할 그대로 |
| `역할_변경과_위임도_토큰_없이는_401` | 두 요청 | 401 |

`TeamDelegateConcurrencyTest` (`whileHolding`. 각 테스트는 팀장 A, 번호 있는 B·C가 있는 팀)

| 테스트 | first | second | 기대 |
|---|---|---|---|
| `서로_다른_대상에게_위임이_겹쳐도_팀장은_한_명` | `teamService.delegate(A, B)` | `delegate(A, C)` | 원인 `FORBIDDEN`(A는 이미 팀장이 아님), `LEADER` 행 1개이고 B |
| `위임과_대상의_탈퇴가_겹치면_위임은_404` | B가 `teamService.removeMember(B, team, B)` (Task 3과 함께 구현되므로, 이 테스트는 Task 3 Step 1에서 쓴다) | A가 B에게 위임 | 원인 `NOT_FOUND`, `LEADER` 행 1개이고 A |
| `위임과_대상의_번호_삭제가_겹치면_위임은_실패` | B의 회원 행을 `findByIdForUpdate`로 잠그고 `changePhone(null)`·`saveAndFlush` | A가 B에게 위임 | 원인 `TARGET_PHONE_REQUIRED`, 팀장은 A |

- [ ] **Step 2: 실패 확인** — Run: `./gradlew test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** `changeRole`은 `lockAsLeader` → 대상이 자기 자신이면 `INVALID_INPUT` → 대상의 팀원 행이 없으면 `NOT_FOUND` → 역할 변경. `delegate`는 `lockAsLeader` → 자기 자신이면 `INVALID_INPUT` → 팀원 행이 없으면 `NOT_FOUND` → **그 뒤에** 대상 회원 행을 `findByIdForUpdate`로 잠가 번호를 확인(`TARGET_PHONE_REQUIRED`). 역할 교체 순서가 중요하다: **이전 팀장을 `MANAGER`로 `saveAndFlush`한 뒤** 대상을 `LEADER`로 바꾼다. 거꾸로 하면 `LEADER` 1행 unique 제약에 걸린다.
- [ ] **Step 4: 통과 확인** — Run: `./gradlew test` / Expected: `BUILD SUCCESSFUL` (위임+탈퇴 테스트는 Task 3 뒤에 통과)

### Task 3: 탈퇴·추방, 실제 서버 확인, PR 설명

**Files:**
- Modify: `team/service/TeamService.java`, `team/controller/TeamController.java`, `global/error/ErrorCode.java`
- Create: `docs/pr/05-3-team-manage-api.md`
- Test: `team/{TeamLeaveKickTest,TeamKickConcurrencyTest,TeamDelegateConcurrencyTest}.java`

**Interfaces:**
- Consumes: Task 1의 `findByTeamIdAndMemberId`, `newInviteCode()`, `Team.changeInviteCode`, 테스트 도우미. Task 2의 `delegate`
- Produces:
  - `void TeamService.removeMember(long memberId, long teamId, long targetId)` — 본인이면 탈퇴, 팀장이 다른 팀원이면 추방(코드 교체)
  - `ErrorCode.LEADER_CANNOT_LEAVE`
- API: `DELETE /api/v1/teams/{id}/members/{memberId}`

판단 순서: 팀 행 잠금(없으면 `NOT_FOUND`) → 요청자의 팀원 행 조회(없으면 `FORBIDDEN`) → `targetId == memberId`이면 탈퇴(요청자가 `LEADER`면 `LEADER_CANNOT_LEAVE`, 아니면 행 삭제, 코드는 그대로) → 아니면 요청자가 `LEADER`가 아니면 `FORBIDDEN` → 대상 행이 없으면 `NOT_FOUND` → 대상 행 삭제와 코드 교체.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`TeamLeaveKickTest`

| 테스트 | 요청 | 기대 |
|---|---|---|
| `멤버와_운영진은_스스로_탈퇴한다` | 각자 `DELETE .../members/{자기 id}` | 204, 그 행만 사라짐, 코드 그대로 |
| `탈퇴한_회원은_같은_코드로_다시_가입할_수_있다` | 탈퇴 뒤 `join` | 200 |
| `팀장은_탈퇴할_수_없다` | 팀장이 자기 id (팀원이 있을 때, 혼자일 때 모두) | 409 `LEADER_CANNOT_LEAVE`, 팀장 행 그대로 |
| `위임한_팀장은_탈퇴할_수_있다` | 위임 뒤 이전 팀장이 탈퇴 | 204 |
| `팀장은_팀원을_추방하고_코드가_바뀐다` | 팀장이 멤버 id로 `DELETE` | 204, 그 행만 사라짐, DB 코드가 옛 코드와 다르고 형식은 `[A-HJKMNP-Z2-9]{8}` |
| `추방된_회원은_옛_코드로_들어오지_못한다` | 추방 뒤 옛 코드 `join` | 404 `INVITE_CODE_NOT_FOUND` |
| `운영진이나_멤버는_다른_팀원을_추방할_수_없다` | `MANAGER`·`MEMBER`가 다른 팀원 id | 403 `FORBIDDEN`, 행·코드 그대로 |
| `팀원이_아닌_회원은_403` | 비팀원이 자기 id나 팀원 id | 403, 그대로 |
| `팀에_없는_대상은_404` | 팀장이 다른 팀 팀원 id·없는 id | 404 `NOT_FOUND`, 코드 그대로 |
| `없는_팀은_404` | `999999` | 404 `NOT_FOUND` |
| `토큰_없이는_401` | | 401 |

`TeamKickConcurrencyTest`

| 테스트 | first | second | 기대 |
|---|---|---|---|
| `추방과_옛_코드_가입이_겹치면_가입은_404` | 팀장이 `teamService.removeMember(leader, team, kicked)` | 추방될 회원이 옛 코드로 `join` | 원인 `INVITE_CODE_NOT_FOUND`, 그 회원의 팀원 행 0 |

`TeamDelegateConcurrencyTest`에 Task 2에서 미룬 `위임과_대상의_탈퇴가_겹치면_위임은_404`를 쓴다.

- [ ] **Step 2: 실패 확인** — Run: `./gradlew test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** `removeMember`는 `@Transactional(isolation = Isolation.READ_COMMITTED)`. 위 판단 순서를 따른다. 추방일 때만 `team.changeInviteCode(newInviteCode())`를 호출한다. 컨트롤러는 `@ResponseStatus(NO_CONTENT)`.
- [ ] **Step 4: 통과 확인** — Run: `./gradlew test` / Expected: `BUILD SUCCESSFUL`, 위임+탈퇴를 포함한 모든 테스트 통과
- [ ] **Step 5: 실제 서버로 확인한다.** `bootRun` 후 `http://localhost:8080`에 가입 → 팀 만들기 → 두 회원 참여 → 역할 변경 → 위임 → 이전 팀장 탈퇴 → 새 팀장이 추방(코드 변경)과 재발급 → 옛 코드 가입 404 → 팀 삭제 204 → 삭제한 팀 조회 404를 호출한다. 상태 코드가 위 표와 같아야 한다. 확인에 만든 계정은 `verify-` 접두사를 쓴다.
- [ ] **Step 6: PR 설명을 쓴다.** 읽는 순서, 문제 → 선택지 → 결정(모든 변경이 팀 행 잠금으로 시작, 위임에서 이전 팀장을 먼저 강등해야 하는 이유, 추방 때만 코드 교체, 위임 대상 회원 행 잠금, 팀 삭제는 팀원 행을 먼저 지움), 알고 두는 한계(경기·모집글이 생기면 삭제 규칙을 다시 정함, 마지막 팀원의 탈퇴로 빈 팀이 되는 경우는 팀장이 있으므로 발생하지 않음), 확인 방법과 결과(테스트 수, 제품 코드 줄 수), 브랜치 `feat/05-3-team-manage-api`, 커밋 메시지 `feat: 팀원 관리 API 추가`.

---

## Self-Review

- **Spec 범위:** 6.2의 05-3 행 6개(수정, 역할, 위임, 탈퇴·추방, 재발급, 삭제)는 Task 1~3, 에러 표의 `TARGET_PHONE_REQUIRED`·`LEADER_CANNOT_LEAVE`와 `INVALID_INPUT` 3종은 Task 2·3, 동시 요청 5건은 Task 1(삭제+가입), 2(위임 2건, 위임+탈퇴, 위임+번호 삭제), 3(추방+가입).
- **일관성:** `lockAsLeader`, `findByTeamIdAndMemberId`, `removeMember`, `newInviteCode`는 Interfaces에서 한 번 정의하고 뒤 Task가 같은 이름으로 쓴다. 위임+탈퇴 테스트는 `removeMember`가 필요해 Task 3으로 옮겼다.
- **위험:** 위임의 강등→승격 순서와 `deleteAllByTeamId`→팀 삭제 순서는 테스트(`위임하면_이전_팀장은_운영진이_된다`, `팀을_지우면_팀원_행도_사라진다`)가 틀리면 바로 실패한다.
