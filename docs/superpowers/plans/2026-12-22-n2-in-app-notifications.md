# 앱 안 알림 (N-2) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (인라인 실행). 단계는 체크박스(`- [ ]`)로 추적한다. **커밋·푸시는 하지 않는다(종원이 직접 한다).** 이 계획 전체가 PR 하나다.

**Goal:** 신청·경기·평가에서 일이 생기면 받을 사람마다 알림 행을 만들고, 홈의 종 버튼과 `/notifications` 화면에서 보고 읽게 한다. 경기 전날과 평가 마감 하루 전 알림은 주기 작업이 만든다.

**Architecture:** 알림을 만드는 일은 `notification` 패키지의 `Notifier` 한 곳에 모은다. 각 서비스(`RequestService`, `PostService`, `GameService`)는 상태를 바꾼 직후 같은 트랜잭션에서 `Notifier`의 사건별 메서드를 부르기만 하고, 받는 사람 계산·문구·링크는 `Notifier`가 정한다. 주기 알림은 `NotificationJobs`가 경기 행을 잠근 뒤 확인하고 만든다. 프론트는 React Query로 개수·목록을 가져온다. 푸시는 N-3.

**Tech Stack:** Spring Boot 4, JPA, Flyway, Testcontainers(MySQL), MockMvcTester / React, TypeScript, React Query, Vitest, msw.

**Spec:** [2026-12-22-notification-design.md](../specs/2026-12-22-notification-design.md) 2장, 5장(표), 6.2, 7.1, 7.3, 8장 N-2

## Global Constraints
- 받는 역할: "팀장·운영진" = `LEADER`, `MANAGER`. "팀원" = `MEMBER`까지 모두. **행동한 회원은 받지 않는다.** 받는 사람은 알림을 만드는 그 순간의 팀원이다.
- 알림 행은 원래 동작과 **같은 트랜잭션**에서 만든다. 원래 동작이 실패하면 알림도 없다.
- 문구는 만들 때 완성해 저장한다. 시각은 **한국 시간(Asia/Seoul)**, 날짜 표기 `M/d(E) HH:mm`(예: `3/14(토) 19:00`).
- 경기 전날 알림: 경기 시작 전날 **20:00 한국 시간**. 그 시각 이후에 확정된 경기, 취소된 경기는 보내지 않는다.
- 평가 마감 하루 전: 경기 종료 후 **2일**이 지났고 평가 기간(종료 후 3일) 안이며 그 팀이 평가도 노쇼 신고도 안 했을 때.
- 30일 지난 알림은 주기 작업이 지운다.
- 새 라이브러리 없음. 마이그레이션은 `V14__create_notification.sql` 하나. 기존 에러 형식을 쓴다.
- 색은 `index.css`의 `:root` 값만, 누를 수 있는 것 44px 이상, 글씨 12px 이상.
- 커밋하지 않는다. PR 문서는 `docs/pr/n-2-in-app-notifications.md`.

## Review Focus
- 한 회원이 두 팀에 다 속해 있을 때(예: 홈 운영진이면서 원정 팀원) 같은 사건 알림을 두 번 받지 않는다 → Task 2.
- 주기 작업이 같은 경기를 두 번 처리하거나 서버가 둘이어도 전날·평가 마감 알림이 한 번만 생긴다 → Task 5.
- 남의 알림을 읽음 처리하거나 볼 수 없다(없는 알림과 남의 알림 모두 404) → Task 6.
- 팀 이름이 바뀌어도 이미 받은 알림 문구는 그대로다(만들 때 완성) → Task 2.
- 로그인하지 않은 사람에게는 종 버튼이 없고 개수 요청도 보내지 않는다 → Task 7.

---

## File Structure

| 파일 | 하는 일 |
|---|---|
| `backend/src/main/resources/db/migration/V14__create_notification.sql` (새) | 알림 테이블 |
| `backend/.../notification/domain/Notification.java`, `NotificationType.java` (새) | 엔티티, 종류 |
| `backend/.../notification/repository/NotificationRepository.java` (새) | 조회·개수·읽음·삭제 |
| `backend/.../notification/service/Notifier.java` (새) | 사건별 받는 사람·문구·링크 계산과 저장 |
| `backend/.../notification/service/NotificationText.java` (새) | 한국 시간 날짜 표기 |
| `backend/.../notification/service/NotificationJobs.java` (새) | 전날·평가 마감 알림(건별 트랜잭션), 30일 정리 |
| `backend/.../notification/service/NotificationService.java`, `controller/NotificationController.java`, `dto/NotificationResponse.java` (새) | 내 알림 API |
| `backend/.../team/repository/TeamMemberRepository.java` (수정) | 역할별 팀원 id 조회 |
| `backend/.../request/repository/MatchRequestRepository.java` (수정) | 대기 신청 팀 id 조회 |
| `backend/.../game/repository/GameRepository.java` (수정) | 주기 알림 후보 조회 |
| `RequestService`, `PostService`, `GameService`, `MaintenanceScheduler` (수정) | `Notifier`·`NotificationJobs` 호출 |
| `backend/src/test/.../notification/*` (새), `request/RequestTestSupport.java`, `post/PostTestSupport.java`, `global/schedule/SchedulingConfigTest.java` (수정) | 테스트 |
| `frontend/src/api/notification.ts` (새) | 훅 |
| `frontend/src/components/NotificationBell.tsx` (새), `components/PostsHeader.tsx` (수정) | 종 버튼 |
| `frontend/src/pages/NotificationsPage.tsx` (새), `router.tsx`, `index.css` (수정) | 알림 화면 |
| `docs/pr/n-2-in-app-notifications.md` (새) | PR 기록 |

---

### Task 1: 알림 테이블과 엔티티

**Files:**
- Create: `V14__create_notification.sql`, `notification/domain/Notification.java`, `notification/domain/NotificationType.java`, `notification/repository/NotificationRepository.java`
- Modify: `request/RequestTestSupport.java`, `post/PostTestSupport.java` (정리 순서 맨 앞에 `notifications.deleteAll()`)
- Test: `backend/src/test/java/com/kickoff/notification/NotificationRepositoryTest.java`

**Interfaces:**
- Produces:
  - `enum NotificationType { REQUEST_RECEIVED, REQUEST_REJECTED, GAME_CONFIRMED, GAME_CANCELED, RESULT_PROPOSED, RESULT_DISPUTED, RESULT_CONFIRMED, NO_SHOW_REPORTED, REVIEW_DUE, GAME_EVE }`
  - `new Notification(long memberId, NotificationType type, String message, String link, String dedupeKey /*nullable*/, Instant createdAt)`; getter `getId, getMemberId, getType, getMessage, getLink, getReadAt, getCreatedAt`; `void markRead(Instant now)`(이미 읽었으면 그대로).
  - `NotificationRepository extends JpaRepository<Notification, Long>`:
    - `Page<Notification> findByMemberIdOrderByCreatedAtDescIdDesc(long memberId, Pageable pageable)`
    - `long countByMemberIdAndReadAtIsNull(long memberId)`
    - `Optional<Notification> findByIdAndMemberId(long id, long memberId)`
    - `@Modifying int markAllRead(long memberId, Instant now)` — `read_at is null`인 것만
    - `boolean existsByDedupeKey(String dedupeKey)`
    - `@Modifying int deleteCreatedBefore(Instant cutoff)`

테이블:
```sql
CREATE TABLE notification (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    member_id  BIGINT       NOT NULL,
    type       VARCHAR(30)  NOT NULL,
    message    VARCHAR(200) NOT NULL,
    link       VARCHAR(100) NOT NULL,
    dedupe_key VARCHAR(60)  NULL,
    read_at    DATETIME(6)  NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_notification_member_dedupe (member_id, dedupe_key),
    INDEX idx_notification_member_created (member_id, created_at),
    INDEX idx_notification_created (created_at)
);
```
`member_id`에는 FK를 걸지 않는다(주석으로 이유: 알림 insert가 회원 행에 공유 잠금을 걸지 않게 하고, 회원 쪽 테스트 정리 순서에 묶이지 않게. `review`의 팀 컬럼과 같은 판단).

- [ ] **Step 1: 실패하는 테스트 작성** — `NotificationRepositoryTest`(`@SpringBootTest` + `TestcontainersConfig`, 각 테스트 앞뒤로 `deleteAll`).

```java
@Test void 최신순으로_내_알림만_본다()        // 회원 1의 알림 3건(created_at 1,2,3분) + 회원 2의 1건 → 회원 1 조회는 3,2,1 순 3건
@Test void 안읽은_개수는_읽지_않은_것만_센다() // 3건 중 1건 markRead → 2
@Test void 모두_읽음은_내_것만_바꾼다()       // 회원 1 markAllRead → 회원 1 개수 0, 회원 2 개수 1, 반환값 = 바뀐 건수
@Test void 같은_회원의_같은_dedupe_key는_한_번만_들어간다() // 두 번째 save(flush)에서 DataIntegrityViolationException; dedupe_key가 null이면 여러 번 들어간다
@Test void 기준_시각보다_오래된_알림을_지운다()  // 31일 전, 29일 전 → deleteCreatedBefore(now-30d) == 1
```

- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*NotificationRepositoryTest'` → 컴파일 실패(클래스 없음).
- [ ] **Step 3: 마이그레이션, 엔티티, 리포지토리 작성.** `type`은 `@Enumerated(STRING)` + `columnDefinition`을 기존 `Team`처럼 VARCHAR로 맞춘다(Hibernate 스키마 확인 주석 참고).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.

---

### Task 2: `Notifier` — 받는 사람과 문구

**Files:**
- Create: `notification/service/Notifier.java`, `notification/service/NotificationText.java`
- Modify: `team/repository/TeamMemberRepository.java`
- Test: `backend/src/test/java/com/kickoff/request/NotifierTest.java`(`GameTestBase`가 패키지 전용이라 `request` 패키지에 둔다), `backend/src/test/java/com/kickoff/notification/NotificationTextTest.java`

**Interfaces:**
- Consumes: Task 1의 `Notification`, `NotificationRepository`, `NotificationType`.
- Produces:
  - `TeamMemberRepository.findMemberIdsByTeamIdAndRoleIn(long teamId, Collection<TeamRole> roles): List<Long>`
  - `NotificationText.when(Instant at): String` → `"3/14(토) 19:00"` (Asia/Seoul, `Locale.KOREAN`의 요일 한 글자)
  - `Notifier`(`@Component`, 메서드마다 `@Transactional(propagation = MANDATORY)`):
    - `void requestReceived(MatchRequest request, long actorId)`
    - `void requestRejected(MatchRequest request, long actorId)`
    - `void requestsClosedByAccept(MatchPost post, Collection<Long> applicantTeamIds, long actorId)`
    - `void requestsClosedByPostDeleted(MatchPost post, Collection<Long> applicantTeamIds, long actorId)`
    - `void gameConfirmed(Game game, long actorId)`
    - `void gameCanceled(Game game, Team by, long actorId)`
    - `void resultProposed(Game game, Team by, long actorId)`
    - `void resultDisputed(Game game, Team by, long actorId)`
    - `void resultConfirmed(Game game, Long actorId /* 자동 확정이면 null */)`
    - `void noShowReported(Game game, Team target, long actorId)`
    - `void gameEve(Game game)` — dedupe `game:{id}:eve`
    - `void reviewDue(Game game, Team team)` — dedupe `game:{id}:review-due:{teamId}`

받는 사람·문구·링크(스펙 5장 표, 문구는 `[제안]`대로). `{상대}`는 받는 팀에서 본 상대 팀 이름, `{일시}`는 `NotificationText.when(matchAt)`, `{구장}`은 구장 이름.

| 메서드 | 받는 팀 → 역할 | 문구 | 링크 |
|---|---|---|---|
| requestReceived | 글 팀 → 팀장·운영진 | `{신청팀}이 {일시} 경기에 신청했어요` | `/requests?post={postId}` |
| requestRejected | 신청 팀 → 팀장·운영진 | `{글팀}이 신청을 거절했어요` | `/posts/{postId}` |
| requestsClosedByAccept | 각 신청 팀 → 팀장·운영진 | `다른 팀과 경기가 잡혀 {일시} 신청이 마감됐어요` | `/posts/{postId}` |
| requestsClosedByPostDeleted | 각 신청 팀 → 팀장·운영진 | `{글팀}이 {일시} 모집글을 내렸어요` | `/posts/{postId}` |
| gameConfirmed | 두 팀 → 모두 | `{일시} {구장}, {상대}와 경기가 잡혔어요` | `/games/{id}` |
| gameCanceled | 두 팀 → 모두 | 상대 팀: `{취소팀}이 {일시} 경기를 취소했어요` / 취소한 팀: `우리 팀이 {일시} {상대}전을 취소했어요` | `/games/{id}` |
| resultProposed | 상대 팀 → 팀장·운영진 | `{제안팀}이 스코어 {홈}:{원정}을 입력했어요. 확인해 주세요` | `/games/{id}` |
| resultDisputed | 상대 팀 → 팀장·운영진 | `{이의팀}이 스코어에 이의를 냈어요` | `/games/{id}` |
| resultConfirmed | 두 팀 → 모두 | `{상대}전 결과가 {우리}:{상대점수}로 확정됐어요` | `/games/{id}` |
| noShowReported | 신고받은 팀 → 팀장·운영진 | `{신고팀}이 노쇼를 신고했어요. 72시간 안에 반박할 수 있어요` | `/games/{id}` |
| reviewDue | 그 팀 → 팀장·운영진 | `{상대}전 평가가 내일 마감돼요` | `/games/{id}` |
| gameEve | 두 팀 → 모두 | `내일 {HH:mm} {구장}에서 {상대}와 경기해요` | `/games/{id}` |

- 한 사건에서 받는 사람은 **회원 id로 중복을 없앤다**(두 팀에 다 속한 회원은 한 건, 먼저 계산한 팀의 문구). 그다음 `actorId`를 뺀다.
- 조사 `이/가`, `와/과`는 기존 프론트 `josa.ts`와 같은 규칙(받침 유무)을 자바로 한 함수에 둔다(`NotificationText.subject(name)` → `이`/`가`, `NotificationText.with(name)` → `와`/`과`). `josa.ts`의 `hasFinalConsonant`를 그대로 옮긴다: 한글은 받침, 숫자는 `013678`, 영문은 `L M N R`이면 받침 있음, 그 외(기호 등)는 없음. 위 표의 `이`·`와`는 이 함수로 고른다.

- [ ] **Step 1: 실패하는 테스트 작성** — `request/NotifierTest.java`는 `GameTestBase`를 상속하고 `@Autowired Notifier`, `NotificationRepository`. 트랜잭션 안에서 부르기 위해 `TransactionTemplate`을 쓴다. 회원별 알림은 `notifications.findAll()`을 `memberId`로 묶어 확인한다.

```java
@Test void 경기_확정은_두_팀_모두에게_가고_행동한_사람은_빠진다()
  // game(inHours(48)); gameConfirmed(game, homeLeaderId)
  // 받는 사람 = {homeManagerId, homeMemberId, awayLeaderId, awayManagerId}, homeLeaderId 없음, outsiderId 없음
  // awayLeader의 문구 = "12/24(목) 19:00 {구장}, FC 홈과 경기가 잡혔어요"(시각은 테스트에서 고정한 matchAt로 계산), 링크 "/games/{id}"
@Test void 스코어_제안은_상대_팀_팀장·운영진만_받는다()   // resultProposed(game, home, homeLeaderId) → {awayLeaderId, awayManagerId}
@Test void 취소는_취소한_팀_문구가_다르다()            // gameCanceled(game, home, homeLeaderId) → homeManager 문구는 "우리 팀이 … FC 원정전을 취소했어요", awayLeader는 "FC 홈이 … 경기를 취소했어요"
@Test void 두_팀에_다_속한_회원은_한_번만_받는다()       // addMember(away, homeManagerId, MEMBER); gameConfirmed → homeManagerId 알림 1건
@Test void 자동_확정은_모두가_받는다()                 // resultConfirmed(game, null) → 5명(양 팀 전원)
@Test void 신청이_들어오면_글_팀_팀장·운영진만_받는다()  // requestReceived(request(away→home 글), awayLeaderId) → {homeLeaderId, homeManagerId}, 링크 "/requests?post={postId}"
@Test void 받은_뒤_팀_이름이_바뀌어도_문구는_그대로다()   // gameConfirmed 뒤 jdbc로 away 이름 변경 → 저장된 message 그대로
@Test void 트랜잭션_밖에서_부르면_실패한다()             // TransactionTemplate 없이 gameConfirmed → IllegalTransactionStateException
```
`NotificationTextTest`(DB 없는 단위 테스트):
```java
@Test void 한국_시간으로_표기한다()   // when(Instant.parse("2026-03-14T10:00:00Z")) == "3/14(토) 19:00"
@Test void 자정_넘는_시각()          // when(Instant.parse("2026-03-14T15:30:00Z")) == "3/15(일) 00:30"
@Test void 받침에_따라_조사를_고른다() // subject("FC 홈")=="이", subject("올빼미")=="가", subject("새벽FC")=="가", subject("FC 7")=="이", subject("Team M")=="이", with("FC 원정")=="과", with("새벽FC")=="와"
```

- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*NotifierTest' --tests '*NotificationTextTest'` → 컴파일 실패.
- [ ] **Step 3: 구현** — `Notifier`는 `NotificationRepository.saveAll`로 한 번에 저장한다. `Clock`을 주입받아 `createdAt`을 정한다. dedupe 키가 있는 메서드는 `existsByDedupeKey`가 참이면 아무것도 하지 않는다(경기 행 잠금은 부르는 쪽이 쥔다).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS.

---

### Task 3: 신청·모집글에서 알림 만들기

**Files:**
- Modify: `request/service/RequestService.java`(`apply`, `reject`, `accept`), `post/service/PostService.java`(`cancel`), `request/repository/MatchRequestRepository.java`
- Test: `backend/src/test/java/com/kickoff/request/RequestNotificationTest.java`

**Interfaces:**
- Consumes: Task 2의 `Notifier` 메서드.
- Produces: `MatchRequestRepository.findPendingApplicantTeamIds(long postId): List<Long>`.

- `accept`: `rejectPendingByPostId` **전에** 대기 신청 팀 id를 읽고(수락한 팀 제외), 경기 저장 뒤 `gameConfirmed(game, memberId)`와 `requestsClosedByAccept(post, ids, memberId)`.
- `PostService.cancel`: `rejectPendingByPostId` 전에 읽고 `requestsClosedByPostDeleted`.
- `PostExpiryService`(만료)는 알림을 만들지 않는다(스펙 5장).
- `apply`(재신청 포함)는 `requestReceived`, `reject`는 `requestRejected`. 실패하는 요청(409 등)은 알림을 만들지 않는다.

- [ ] **Step 1: 실패하는 테스트 작성** — `GameTestBase` 상속, HTTP로 호출(`post(...)`).
```java
@Test void 신청하면_글_팀_팀장·운영진이_받는다()
@Test void 이미_신청한_글에_다시_신청해_409이면_알림이_없다()
@Test void 거절하면_신청_팀이_받는다()
@Test void 수락하면_두_팀이_경기_확정을_받고_다른_대기_팀은_마감을_받는다()
  // 세 번째 팀 third(팀장 thirdLeaderId)도 같은 글에 신청 → 수락 후 thirdLeader 알림 문구 "다른 팀과 경기가 잡혀 … 신청이 마감됐어요"
  // 수락한 away 팀은 마감 알림을 받지 않는다
@Test void 모집글을_지우면_대기_팀이_받는다()
@Test void 글이_만료되면_알림이_없다()      // PostExpiryService.expire 직접 호출
```
- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*RequestNotificationTest'` → FAIL(알림 0건).
- [ ] **Step 3: 서비스 수정.**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. 그리고 `./gradlew test --tests 'com.kickoff.request.*' --tests 'com.kickoff.post.*'` → 기존 테스트 모두 PASS.

---

### Task 4: 경기에서 알림 만들기

**Files:**
- Modify: `game/service/GameService.java`(`cancel`, `propose`, `confirm`, `dispute`, `reportNoShow`, `autoConfirm`)
- Test: `backend/src/test/java/com/kickoff/request/GameNotificationTest.java`

**Interfaces:**
- Consumes: Task 2의 `Notifier`.

- `cancel` → `gameCanceled(game, actor, memberId)`, `propose` → `resultProposed`, `dispute` → `resultDisputed`, `confirm` → `resultConfirmed(game, memberId)`, `autoConfirm`이 true로 끝날 때 → `resultConfirmed(game, null)`, `reportNoShow` → `noShowReported(game, target, memberId)`.
- `disputeNoShow`, `autoNoShow`, `review`는 만들지 않는다.

- [ ] **Step 1: 실패하는 테스트 작성** — `clock.set(...)`으로 시각을 옮긴다.
```java
@Test void 취소하면_두_팀이_받는다()
@Test void 스코어를_제안하면_상대_팀장·운영진이_받는다()
@Test void 확인하면_두_팀이_결과_확정을_받는다()
@Test void 이의를_내면_제안한_팀이_받는다()
@Test void 자동_확정되면_두_팀_모두_받는다()   // MaintenanceScheduler.runOnce 경유
@Test void 노쇼를_신고하면_신고받은_팀이_받는다()
@Test void 반박은_알림이_없다()
```
- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*GameNotificationTest'` → FAIL.
- [ ] **Step 3: 서비스 수정.**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS, `./gradlew test --tests 'com.kickoff.request.*'` → PASS.

---

### Task 5: 주기 알림(전날·평가 마감)과 30일 정리

**Files:**
- Create: `notification/service/NotificationJobs.java`
- Modify: `game/repository/GameRepository.java`, `global/schedule/MaintenanceScheduler.java`, `global/schedule/SchedulingConfigTest.java`(새 의존성 mock 추가)
- Test: `backend/src/test/java/com/kickoff/request/NotificationJobsTest.java`

**Interfaces:**
- Consumes: Task 2의 `Notifier.gameEve`, `Notifier.reviewDue`; Task 1의 `deleteCreatedBefore`.
- Produces:
  - `GameRepository.findEveCandidateIds(Instant from, Instant to, Pageable page): List<Long>` — `SCHEDULED`이고 `matchAt`이 `[from, to)`
  - `GameRepository.findReviewDueCandidateIds(Instant endFrom, Instant endTo, Pageable page): List<Long>` — 상태가 `CANCELED`·`NO_SHOW`가 아니고 `endAt`이 `[endFrom, endTo)`
  - `NotificationJobs`:
    - `static Instant eveAt(Instant matchAt)` — 한국 시간으로 경기 날짜 하루 전 20:00
    - `@Transactional boolean sendEve(long gameId)` — 경기 행 잠금(`findByIdForUpdate`) 뒤: `SCHEDULED`이고 `now >= eveAt`, `now < matchAt`, `createdAt < eveAt`이면 `gameEve`; 만들었으면 true
    - `@Transactional int sendReviewDue(long gameId)` — 잠금 뒤 `CANCELED`·`NO_SHOW`가 아니고 `now >= endAt + 2일`, `now < endAt + Game.REVIEW_PERIOD`이면, 평가·신고 행이 없는 팀마다 `reviewDue`; 알림을 만든 팀 수
    - `int deleteOld()` — `now - 30일`보다 오래된 것 삭제
  - `MaintenanceScheduler.Result`에 `eves`, `reviewDues`, `deletedNotifications`를 더한다. 후보 범위: 전날은 `[now, now + 28시간)`(전날 20:00은 시작 28시간 전보다 이르지 않다), 평가 마감은 `endAt`이 `[now - 3일, now - 2일]`.
- 건마다 따로 처리하고 한 건이 실패해도 다음으로 넘어간다(기존 방식). 중복은 `existsByDedupeKey` + 유일 제약이 막는다.

- [ ] **Step 1: 실패하는 테스트 작성**
```java
@Test void 전날_20시는_eveAt()    // eveAt(2026-03-14T10:00Z = 3/14 19:00 KST) == 2026-03-13T11:00Z(3/13 20:00 KST); 자정 직후 경기 3/15 00:30 KST → 3/14 20:00 KST
@Test void 전날_20시가_되면_두_팀_모두_받는다()          // clock = eveAt, runOnce → 5명, 문구 "내일 19:00 …에서 FC 원정과 경기해요"
@Test void 전날_20시_전에는_보내지_않는다()              // clock = eveAt - 1분 → 0
@Test void 두_번_돌려도_한_번만_만든다()                // runOnce 두 번 → 5건
@Test void 전날_20시_뒤에_확정된_경기는_보내지_않는다()   // jdbc로 created_at = eveAt + 1시간 → 0
@Test void 취소된_경기는_보내지_않는다()
@Test void 평가_마감_하루_전에_평가_안_한_팀만_받는다()   // 종료+2일, 홈만 평가함 → 원정 팀장·운영진 2명
@Test void 평가_기간이_지나면_보내지_않는다()             // 종료+3일
@Test void 노쇼를_신고한_팀은_평가_마감을_받지_않는다()
@Test void 30일_지난_알림을_지운다()
```
- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*NotificationJobsTest'` → 컴파일 실패.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `./gradlew test --tests '*NotificationJobsTest' --tests '*SchedulingConfigTest'` → PASS.

---

### Task 6: 내 알림 API

**Files:**
- Create: `notification/service/NotificationService.java`, `notification/controller/NotificationController.java`, `notification/dto/NotificationResponse.java`
- Test: `backend/src/test/java/com/kickoff/request/NotificationApiTest.java`

**Interfaces:**
- Produces (모두 로그인 필요, 본인 알림만):
  - `GET /api/v1/notifications?page=0&size=20` → `PagedResponse<NotificationResponse>`; `NotificationResponse(long id, String type, String message, String link, boolean read, Instant createdAt)`. `size`는 1~50, 벗어나면 `400 INVALID_INPUT`(기존 목록과 같음).
  - `GET /api/v1/notifications/unread-count` → `{ "count": number }`
  - `POST /api/v1/notifications/{id}/read` → `204`. 없거나 남의 알림 `404 NOT_FOUND`.
  - `POST /api/v1/notifications/read-all` → `204`.

- [ ] **Step 1: 실패하는 테스트 작성**
```java
@Test void 내_알림을_최신순으로_본다()
@Test void 로그인하지_않으면_401()
@Test void 안읽은_개수()
@Test void 하나_읽음()
@Test void 남의_알림은_읽음_처리할_수_없다()   // 404, 그 알림은 여전히 안읽음
@Test void 없는_알림은_404()
@Test void 모두_읽음()
@Test void size가_범위를_벗어나면_400()
```
- [ ] **Step 2: 실패 확인** — `./gradlew test --tests '*NotificationApiTest'` → FAIL(404).
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. 이어서 `./gradlew test` 전체 → PASS.

---

### Task 7: 프론트 — 종 버튼과 알림 화면

**Files:**
- Create: `frontend/src/api/notification.ts`, `frontend/src/components/NotificationBell.tsx`, `frontend/src/pages/NotificationsPage.tsx`
- Modify: `frontend/src/components/PostsHeader.tsx`, `frontend/src/router.tsx`, `frontend/src/index.css`
- Test: `frontend/src/components/NotificationBell.test.tsx`, `frontend/src/pages/NotificationsPage.test.tsx`

**Interfaces:**
- Consumes: Task 6의 API.
- Produces:
  - `type Notification = { id: number; type: string; message: string; link: string; read: boolean; createdAt: string }`
  - `notificationKeys = { all: ['notifications'], list: ['notifications', 'list'], unread: ['notifications', 'unread'] }`
  - `useUnreadCount(options?: { enabled: boolean })` — `refetchInterval: 60_000`, `refetchOnWindowFocus: true`
  - `useNotifications()` — 첫 페이지 20건
  - `useMarkRead()`, `useMarkAllRead()` — 성공하면 `notificationKeys.all` 무효화
  - `formatNotificationTime(createdAt: string, now: Date): string` — 1분 미만 `방금`, 1시간 미만 `N분 전`, 24시간 미만 `N시간 전`, 그 외 한국 시간 날짜 `M/d`
- 종 버튼(`NotificationBell`)은 `PostsHeader`의 글쓰기 버튼 왼쪽. 로그인했을 때만 그리고 개수를 요청한다(`useSession() === 'authenticated'`). 링크 `/notifications`, 이름 `알림` 또는 `알림 3개 안읽음`, 배지는 9 넘으면 `9+`, 0이면 배지 없음.
- `/notifications`는 `RequireAuth` 안, `handle: { hideNav: true }`, 뒤로 가기 머리(`BackHeader`) 제목 `알림`, 오른쪽 `모두 읽음`(안읽은 것이 없으면 비활성). 항목은 링크로, 안읽은 것은 굵게 + 점. 누르면 읽음 처리(기다리지 않고) 후 `link`로 이동. 비었으면 `아직 알림이 없어요`.

- [ ] **Step 1: 실패하는 테스트 작성**
```ts
// NotificationBell.test.tsx (renderRoute('/')로 홈을 그린다)
test('로그인하면 안읽은 개수가 종 버튼에 보인다')        // unread-count {count:3} → link name '알림 3개 안읽음'
test('10개 이상이면 9+로 보인다')                       // {count:12} → 배지 텍스트 '9+'
test('안읽은 알림이 없으면 배지가 없다')                  // {count:0} → link name '알림'
test('로그인하지 않으면 종 버튼이 없고 요청도 없다')       // unread-count 핸들러가 불리지 않는다(msw onUnhandledRequest error로도 보장)
// NotificationsPage.test.tsx
test('알림을 최신순으로 보이고 안읽은 것을 구분한다')
test('누르면 읽음 처리하고 링크로 이동한다')             // POST /notifications/5/read 호출, 경로가 /games/3
test('모두 읽음을 누르면 목록이 다시 읽힌다')
test('알림이 없으면 안내를 보인다')                      // '아직 알림이 없어요'
// notification.ts의 formatNotificationTime 단위 테스트
// now = 2026-12-22T03:00:00Z 기준, createdAt이 30초 전 → '방금', 5분 전 → '5분 전', 3시간 전 → '3시간 전', 2일 전 → '12/20'
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/components/NotificationBell.test.tsx src/pages/NotificationsPage.test.tsx src/api/notification.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 종 아이콘은 `NavIcon`처럼 인라인 SVG. 배지는 `--danger` 바탕 흰 글씨(대비 확인).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS. `npx vitest run` 전체, `npm run lint`, `npm run build` → 모두 통과.

---

### Task 8: 확인과 PR 기록

**Files:**
- Create: `docs/pr/n-2-in-app-notifications.md`

- [ ] **Step 1: 로컬에서 두 계정으로 흐름 확인** — 로컬 백엔드(Compose MySQL)와 프론트 개발 서버를 띄우고, 두 계정·두 팀으로 신청 → 종 배지 → 알림 화면 → 눌러서 이동 → 수락 → 상대 계정에 경기 확정 알림을 확인한다. 화면 캡처를 남긴다.
- [ ] **Step 2: PR 기록 작성** — 다른 `docs/pr/*.md` 형식: 무엇이 바뀌나(API 표, 알림 종류 표), 읽는 순서, 문제 → 선택지 → 결정(같은 트랜잭션 vs 이벤트, FK 없음, dedupe 키, 문구 저장), 확인한 것, 확인해 주세요, 커밋 메시지·브랜치(`feat/n2-notifications`). EC2 배포 때 Flyway V14가 돌아간다고 적는다.
- [ ] **Step 3: 멈추고 보고** — 커밋하지 않는다.
