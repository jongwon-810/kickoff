# PR 11-2 노쇼 신고·반박·자동 확정

- 브랜치: `feat/11-2-noshow` (11-1이 아직 머지되지 않아 `feat/11-1-reviews` 위에서 땄습니다)
- 계획서: [PR 11-2 구현 계획](../superpowers/plans/2026-12-06-pr11-2-noshow.md). 서비스 설계 [5.5](../superpowers/specs/2026-11-27-match-service-design.md)를 구체화한 결정이 계획서 맨 위 표에 있습니다. 11-2만의 설계서는 따로 없습니다.
- 시작한 경기에서 한 팀장이 **상대 팀의 노쇼를 신고**하고, 상대 팀장이 **72시간 안에 반박**하며, 반박이 없으면 경기가 **`NO_SHOW`로 확정**되고 상대 팀의 노쇼 횟수가 올라갑니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 생기나

- **`/games/:id`**: 팀장이고 시작한 경기이면 "노쇼 신고" 버튼과 확인 패널("상대 팀이 72시간 안에 반박하지 않으면 노쇼로 확정돼요. …")이 나옵니다. 신고받은 팀의 팀장에게는 "노쇼 반박" 버튼이 나옵니다. 진행 안내(신고한 팀과 신고받은 팀의 문구가 다릅니다, 반박됨, 노쇼로 확정됨)와 상태 "노쇼 신고 대기"가 보입니다.
- **신고 대기 중**에는 스코어를 입력할 수 없고, 신고받은 팀은 반박해야 평가를 쓸 수 있습니다. 신고한 팀은 신고로 평가를 이미 쓴 것입니다.
- **72시간 자동 처리**: 기존 주기 작업(`MaintenanceScheduler`, 5분 간격)이 반박 없이 72시간이 지난 신고를 찾아 경기를 `NO_SHOW`로 바꾸고 신고받은 팀의 `no_show_count`를 1 올립니다. 팀 상세·모집글의 "노쇼 N"이 이 값입니다.
- 마이그레이션은 없습니다. 11-1의 V12가 `review`에 `no_show`, `disputed_at`을 이미 만들어 두었습니다.

### API (`/api/v1`)

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/games/{id}/no-show` | 본문 없음. 두 팀 중 한 팀의 팀장이 신고. 200과 갱신된 경기 상세 |
| POST | `/games/{id}/no-show/dispute` | 본문 없음. 신고받은 팀의 팀장이 반박. 200과 갱신된 경기 상세 |
| GET | `/games/{id}` | `viewer`에 `canReportNoShow`, `canDisputeNoShow`, 응답에 `noShowReport`가 늘었고 `canPropose`·`canReview`가 신고 대기를 반영합니다 |

새 409 코드: `NO_SHOW_NOT_STARTED`, `NO_SHOW_PERIOD_OVER`, `NO_SHOW_RESULT_PROPOSED`, `NO_SHOW_ALREADY_REPORTED`, `NO_SHOW_PENDING`, `NO_SHOW_NOT_REPORTED`, `NO_SHOW_DISPUTE_PERIOD_OVER`, `REVIEW_GAME_NO_SHOW`. 검사 순서는 계획서에 있습니다(본문 400 → 잠금 → 404 → 403 → 409).

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/.../review/domain/Review.java` | 신고 팩토리 `noShowReport`, `dispute`, `isPending`, 반박 기간 `DISPUTE_PERIOD` |
| 2 | `backend/.../game/domain/Game.java` | `hasStarted`, `isNoShowReportPeriodOver`(7일), `markNoShow` |
| 3 | `backend/.../game/service/GameService.java`의 `reportNoShow`, `disputeNoShow`, `autoNoShow`, `pendingReport` | 검사 순서, 락 순서, 신고 대기의 정의 |
| 4 | 같은 파일의 `propose`, `review`, `toDetail` | 신고 대기가 스코어·평가를 막는 곳, `canReportNoShow`·`canDisputeNoShow` 계산 |
| 5 | `backend/.../review/repository/ReviewRepository.java`(`findAutoNoShowGameIds`), `team/repository/TeamRepository.java`(`incrementNoShowCount`) | 자동 확정 대상 조회, 원자적 갱신 |
| 6 | `backend/.../global/schedule/MaintenanceScheduler.java` | 자동 확정 단계가 늘어난 곳 |
| 7 | `backend/src/test/.../request/NoShow*Test.java` | 규칙·경계, 차단, 상세, 동시성, 자동 처리 |
| 8 | `frontend/src/api/game.ts`, `components/GameActions.tsx`(`ReportNoShow`, `DisputeNoShow`), `pages/GameDetailPage.tsx`(`NoShowNote`), `pages/gameRules.ts`(`isNoShowPending`) | 훅과 패널, 진행 안내 |

## 문제 → 선택지 → 결정

서비스 설계 5.5가 정한 것은 큰 줄기(신고 7일, 반박 72시간, 반박 없으면 `NO_SHOW`)뿐이라 아래는 이 PR에서 정한 `[제안]`입니다. 다르게 하고 싶으면 알려 주세요.

### 신고는 평가 한 건을 쓴다
- 서비스 설계가 "신고는 평가의 한 종류"라고 했고 `review`는 `(game_id, writer_team_id)`가 unique입니다. 그래서 **신고한 팀은 그 경기에서 평가를 이미 쓴 것**이 되어, 신고 뒤에 점수 평가를 쓸 수 없고 이미 평가한 팀은 신고할 수 없습니다(`ALREADY_REVIEWED`). 따로 규칙을 만들지 않고 기존 제약을 그대로 씁니다.
- 신고는 점수가 없어서 상대 팀의 `manner_score_sum`·`review_count`를 바꾸지 않습니다.

### 경기당 신고는 한 건
- 양 팀이 서로를 신고하면 누가 노쇼인지 판정할 수 없어 어느 한쪽도 확정하지 못합니다. 이미 신고가 있으면(반박됐어도) 다른 신고를 받지 않습니다(`NO_SHOW_ALREADY_REPORTED`). 동시 신고도 경기 행 잠금에서 차례로 처리되어 한 건만 접수됩니다.

### 신고 대기의 정의
- "신고가 있고, 반박이 없고, 경기가 `SCHEDULED`". `NO_SHOW`로 확정되면 대기가 아니라 경기 상태 자체가 막습니다. 대기 중에는 `propose`가 `NO_SHOW_PENDING`, 신고받은 팀의 `review`가 `NO_SHOW_PENDING`입니다. 서비스 설계 5.5의 "신고 대기 중에는 스코어를 입력할 수 없고, 신고받은 팀은 반박해야 평가를 쓸 수 있다"를 그대로 옮긴 것입니다.

### 72시간의 경계
- 반박은 신고 시각 + 72시간 **직전까지**, 자동 확정은 **정각부터**입니다. 주기 작업이 최대 5분 늦어도 그 사이에 반박은 이미 거절되고(`NO_SHOW_DISPUTE_PERIOD_OVER`), 상세의 `canDisputeNoShow`도 false가 됩니다. 평가 기간·취소 경계와 같은 "미만/이상" 규칙입니다.
- 신고 기간은 시작 정각부터 시작 후 7일 직전까지입니다. 스코어가 제안된 경기(이의 중 포함)는 신고할 수 없습니다.

### 쓰기와 락
- 신고·반박·자동 확정 모두 **경기 행을 `PESSIMISTIC_WRITE`로 잠근 뒤** 신고를 읽고 확인합니다. 신고와 스코어 제안, 양 팀의 동시 신고, 반박과 자동 확정이 같은 경기 행에서 차례로 처리되어 둘 다 적용되는 일이 없습니다.
- 자동 확정은 경기 행 → 팀 갱신(`update team set no_show_count = no_show_count + 1`) 순으로, 취소·평가와 같은 락 순서입니다. 팀 행을 먼저 잠그는 코드가 없어 순환이 없습니다.
- 반박과 자동 확정의 "동시" 테스트는 만들지 않았습니다. 두 호출의 성공 조건이 시각으로 갈려(반박은 마감 직전까지, 자동 확정은 마감 정각부터) 고정된 시계로는 진짜 경쟁을 만들 수 없기 때문입니다. 대신 두 순서(반박 먼저 → 자동 확정이 건너뜀, 자동 확정 먼저 → 반박이 `GAME_NOT_SCHEDULED`)를 순차 테스트로 확인했고, 상호 배제 자체는 잠금과 재확인(`pendingReport`)이 맡습니다.

### 쓰기를 `GameService`에 둔 이유
- 11-1과 같습니다. 경기 행 잠금, 팀장 판정(`requireLeaderSide`), 상세 응답(`toDetail`)을 그대로 쓰려고 별도 서비스를 만들지 않았습니다.

### `MaintenanceScheduler.Result`
- `Result(confirmed, expired, noShows)`로 필드가 늘었습니다. 기존 테스트는 접근자(`confirmed()`, `expired()`)만 써서 영향이 없고, `SchedulingConfigTest`는 새로 받는 `ReviewRepository`의 목 빈을 추가했습니다.

## 만들지 않은 것

- 신고 사유·메모, 신고·반박 취소, 증거 첨부, 운영자의 분쟁 중재(서비스 설계 2장 범위 밖).
- 목록 카드의 "노쇼 신고 대기" 표시. 목록 응답에는 신고 정보가 없어 신고 대기 경기도 목록에서는 "스코어 입력 대기"로 보입니다. 상세에서는 "노쇼 신고 대기"입니다.
- 노쇼가 확정된 경기의 전적 반영(전적은 `FINISHED`만 세므로 세지 않습니다).

## 실행·확인 방법

```powershell
cd backend
.\gradlew.bat test
```

```powershell
cd frontend
npm test
npm run lint
npm run build
```

화면은 `bootRun`과 `npm run dev`로 봅니다. 시작한 경기로 만들려면 글과 경기의 시각을 과거로 돌립니다(2시간 경기라면 시작을 30분 전으로).

```sql
UPDATE match_post SET match_at = UTC_TIMESTAMP(6) - INTERVAL 30 MINUTE WHERE id = :postId;
UPDATE game SET match_at = UTC_TIMESTAMP(6) - INTERVAL 30 MINUTE,
                end_at   = UTC_TIMESTAMP(6) + INTERVAL 90 MINUTE WHERE post_id = :postId;
```

한 팀 팀장으로 `/games/:id`에서 "노쇼 신고"를 하고, 상대 팀장으로 "노쇼 반박"이 보이는지, 스코어 입력이 막히는지 봅니다. 72시간 자동 확정은 신고 행의 시각을 3일 이상 전으로 돌린 뒤 주기 작업(5분)을 기다리면 됩니다.

```sql
UPDATE review SET created_at = UTC_TIMESTAMP(6) - INTERVAL 73 HOUR WHERE game_id = :gameId AND no_show = TRUE;
```

그러면 경기가 `NO_SHOW`가 되고 신고받은 팀의 "노쇼" 횟수가 1 오릅니다.

## 확인 결과

- 백엔드 전체 테스트 604건 통과(실패 0, 건너뜀 0). 새 테스트 53건: 노쇼 테스트 51(신고, 반박, 차단, 상세, 동시성(반복 포함), 자동 처리, 저장소)과 `GameTest`의 기간·확정 규칙 2. 11-1 때의 551건에서 늘었습니다. 기존 `SchedulingConfigTest`는 새로 받는 저장소의 목 빈만 추가했습니다.
- 프론트 `npm test` 33개 파일 411건 통과, `lint`(`--deny-warnings`)·`build` 통과.
- 브라우저로 실제 서버와 붙여 보는 확인은 하지 않았습니다. 위 방법으로 한 번 눌러 봐 주세요.

## 추천 커밋

한 번에 커밋하기로 했다면 이렇게 한 줄로 충분합니다.

```
feat: 노쇼 신고·반박과 72시간 자동 확정 추가
```
