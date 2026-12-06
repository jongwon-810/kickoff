# PR 10 경기: 목록·상세, 취소, 스코어, 자동 처리

- 브랜치: `feat/10-games`
- 설계서: [경기 설계](../superpowers/specs/2026-12-06-game-design.md), 계획서: [PR 10 구현 계획](../superpowers/plans/2026-12-06-pr10-games.md)
- 수락으로 만들어진 `game`을 **보고(조회), 취소하고, 스코어를 정하고, 시간이 지나면 저절로 처리**하는 데까지입니다.
- 한 PR 안에 단계가 셋입니다(종원 결정). 한 번에 읽는 양이 많으니 아래 "읽는 순서"를 따라 주세요.
- 커밋과 푸시는 종원이 직접 합니다. 아래 "추천 커밋 분리"를 따라 주세요.

## 무엇이 생기나

- **`/games`** (로그인 필요): 우리 팀의 경기 목록. 팀이 둘 이상이면 팀 칩, 탭은 **예정**과 **지난 경기**. 예정 탭은 끝났지만 스코어가 확정되지 않은 경기를 "결과 대기"로 위에 따로 묶습니다.
- **`/games/:id`** (두 팀의 팀원만): 일시·구장·지도, 두 팀의 평판, 상태, **상대 팀장 연락처**(연락처 규칙은 아래), 내가 할 수 있는 동작.
  - **경기 취소**: 시작 전에만, 두 팀의 팀장만. 시작 24시간 이내(정각 포함)면 확인 패널이 "당일 취소 횟수가 올라가요"를 먼저 알립니다. 취소한 팀과 시각이 남습니다.
  - **스코어 제안**: 끝난 경기(종료 시각 정각부터)에서 팀장이 두 팀 점수(0~99)를 냅니다.
  - **확인 / 이의 제기**: 제안하지 않은 쪽 팀장이 확인하면 확정(`FINISHED`)되고, 이의를 내면 `DISPUTED`가 됩니다. 이의 중에는 어느 쪽이든 새 스코어를 다시 제안할 수 있습니다.
  - 내가 제안했으면 "상대 팀 확인을 기다려요. 72시간 안에 응답이 없으면 자동으로 확정돼요."만 보입니다.
- **수락하면 `/games/:id`로 이동합니다.** 글 상세·`/requests`의 "경기가 확정됐어요" 문구에서 `/games`로 가는 링크도 생겼습니다. 비어 있던 `PlaceholderPage`는 없앴습니다.
- **주기 작업**(`MaintenanceScheduler`, 기본 5분마다)
  - 스코어가 제안된 지 72시간이 지난 경기는 자동 확정합니다(`DISPUTED`는 자동 확정하지 않음).
  - 시작 시각이 지났는데 아직 `OPEN`인 모집글은 `EXPIRED`("모집 기간 지남")로 바꾸고 대기 신청은 `REJECTED`로 바꿉니다(글 삭제 때와 같은 처리).
- **마이그레이션 V11**: `game`에 `result_status`, `home_score`, `away_score`, `result_proposed_by/at`, `canceled_by_team_id`, `canceled_at`과 인덱스 `idx_game_result_proposed`.

### API (`/api/v1`)

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/teams/{teamId}/games?scope=ACTIVE\|PAST` | 팀원만. 예정/지난 경기 페이지 |
| GET | `/games/{id}` | 두 팀의 팀원만. `viewer`(내 팀·역할·`canCancel/Propose/Confirm/Dispute`)와 `opponentContact` 포함 |
| POST | `/games/{id}/cancel` | 두 팀 중 한 팀의 팀장. 204 |
| POST | `/games/{id}/result` | 스코어 제안 `{homeScore, awayScore}` |
| POST | `/games/{id}/result/confirm`, `/result/dispute` | 제안하지 않은 쪽 팀장 |

검사 순서는 **잠금 → 404 → 403 → 409**이고, 본문 검증(400)은 서비스에 들어가기 전에 끝납니다. 새 409 코드: `GAME_NOT_SCHEDULED`, `GAME_ALREADY_STARTED`, `GAME_NOT_ENDED`, `RESULT_NOT_PROPOSABLE`, `RESULT_NOT_PROPOSED`.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/.../db/migration/V11__game_result_and_cancel.sql` | 새 컬럼과 인덱스 |
| 2 | `backend/.../game/domain/Game.java`, `ResultStatus.java` | 상태 둘(`status` + `resultStatus`), 판정(`isCancelable`, `isResultProposable`, `isResultConfirmable`), 전이(`cancel`, `propose`, `confirm`, `dispute`). 시각은 인자로 받는 순수한 규칙 |
| 3 | `backend/.../game/service/GameService.java` | 조회(`listForTeam`, `detail`, 보는 사람의 `viewer`와 연락처 판정), 쓰기(`cancel`, `propose`, `confirm`, `dispute`), 주기 작업이 부르는 `autoConfirm` |
| 4 | `backend/.../game/repository/GameRepository.java`, `team/repository/TeamRepository.java` | `findByIdForUpdate`, `findPageByTeamId`(N+1 없음), `findAutoConfirmIds`, `incrementLateCancelCount`(DB에서 +1) |
| 5 | `backend/.../game/controller/GameController.java`, `global/time/ClockConfig.java` | API 모양, 주입되는 `Clock`(24h·72h·7일 규칙을 테스트에서 시계로 움직임) |
| 6 | `backend/.../global/schedule/*`, `post/service/PostExpiryService.java` | 주기 작업, 건별 트랜잭션, 모집글 만료 |
| 7 | `backend/src/test/.../request/Game*Test.java`, `game/GameTest.java`, `support/MutableClock*.java` | 규칙, 동시성(`race`)과 자동 처리 테스트 |
| 8 | `frontend/src/api/game.ts`, `pages/gameRules.ts` | 조회·변경 훅, 상태 문구, `scoreError` |
| 9 | `frontend/src/pages/GamesPage.tsx`, `GameDetailPage.tsx`, `components/GameCard.tsx`, `GameActions.tsx`, `AcceptedNote.tsx` | 목록과 상세, 취소·스코어 동작, 수락 후 이동 |

## 문제 → 선택지 → 결정

### 한 PR로 하나, 셋으로 나누나
- 선택지: (가) PR 셋(조회 / 취소 / 스코어·자동 처리), (나) 한 PR에 단계 셋.
- 결정: **(나)**(종원). 리뷰와 머지를 한 번에 끝내는 대신 한 번에 읽는 양이 늡니다. 그래서 이 문서의 읽는 순서와 아래 추천 커밋 셋으로 보완합니다. 설계의 "약 500줄"을 넘긴 것도 이 결정 때문입니다(아래).

### 스코어를 아무도 입력하지 않은 경기 — A안 (종원 결정)
- 종료 시각이 지났는데 아무도 입력하지 않으면 `SCHEDULED` + `NONE`으로 둡니다. 목록에는 "결과 대기", 상세에는 "스코어를 입력해 주세요"로 보입니다.
- **부작용:** 이런 경기가 있는 팀은 팀 삭제가 계속 막힙니다(`TEAM_HAS_SCHEDULED_GAME`). 자동 종료 규칙은 필요해지면 나중에 정합니다.

### 자동 확정: 주기 작업 vs 읽을 때 계산
- 읽을 때마다 "72시간이 지났으면 확정으로 본다"로 계산하면 DB 상태가 실제와 어긋납니다. 팀 삭제를 막는 `existsScheduledByTeamId`, 시간 겹침 검사, 목록 조회가 모두 이 계산을 알아야 합니다.
- 결정: **주기 작업**(`@Scheduled`, 간격 `app.maintenance.interval`, 기본 `PT5M`). 처리할 id만 모아 **한 건씩 별도 트랜잭션**으로 처리하고, 건마다 **경기 행을 잠근 뒤 상태와 72시간을 다시 확인**합니다. 그래서 서버가 둘 떠 있어도 같은 경기를 두 번 확정하지 않고, 그 사이 이의가 났으면 건너뜁니다. 한 건이 실패하면 로그만 남기고 다음 건으로 갑니다. 한 번에 종류별 100건까지만 처리하고 나머지는 다음 실행이 맡습니다.
- 테스트에서는 `app.maintenance.enabled=false`로 주기 실행을 끄고(스케줄러 후처리기 빈 자체가 없음) `MaintenanceScheduler.runOnce()`나 `GameService.autoConfirm`을 직접 부릅니다.

### 락 순서 검토 결과
- 기존 규칙은 팀 행 → 글 행입니다. 경기 행은 마지막에 두었습니다.
- 취소는 **경기 행만 잠그고** 팀의 `late_cancel_count`는 `update … set late_cancel_count = late_cancel_count + 1` 한 줄(행 락은 그 문장 안에서 잡힘)로 올립니다. 팀 행을 먼저 잠그지 않습니다.
- 교착 검토: 수락과 팀 삭제는 팀 행·글 행을 잠그지만 **이미 있는 경기 행은 잠그지 않습니다**(수락은 새 행을 만들 뿐). 취소는 경기 행 → 팀 행 갱신 순이라 반대 방향으로 기다리는 쪽이 없어 순환이 생기지 않습니다. 취소 두 건이 겹쳐도 경기 행에서 차례로 처리돼 한 건만 적용됩니다.
- 동시성 테스트로 확인했습니다: 취소×취소, 확인×이의, 자동 확정×이의, 만료×수락(각각 하나만 적용되고 나머지는 409 또는 건너뜀).

### 지난 글 마감에 `EXPIRED`를 둔 이유
- 시작 시각이 지난 `OPEN` 글은 목록에서는 빠지지만 `OPEN`으로 남아, 대기 신청이 "답하지 않은 신청" 수에 계속 잡힙니다.
- 선택지: (가) 읽을 때 계산해서 가리기, (나) 주기 작업이 상태를 바꾸기. (가)는 글 삭제·수정 규칙과 신청 목록마다 같은 계산을 넣어야 합니다.
- 결정: **(나)**. `PostStatus.EXPIRED`가 늘고 글 상세는 기존 "모집이 마감됐어요."로 보입니다(`!OPEN`). **새 신청 상태는 만들지 않고** 대기 신청은 `REJECTED`로 바꿔 글 삭제 때와 같게 맞췄습니다. 조회는 기존 인덱스 `idx_match_post_status_match_at(status, match_at)`를 타서 새 인덱스는 만들지 않았습니다.

### 상대 연락처를 누구에게, 언제까지
- 상대 팀장의 닉네임과 전화번호는 **두 팀의 팀장·운영진에게만**, 경기가 취소되지 않았고 **종료 후 7일이 지나지 않았을 때만** 보여 줍니다. 상대 팀장이 없거나(탈퇴 등) 기간이 지나면 `null`입니다. 목록 응답에는 전화번호가 아예 없습니다.

### 당일 취소의 기준
- 시작까지 24시간 이내(정각 포함)에 취소하면 취소한 팀의 `late_cancel_count`가 1 오릅니다. 시작 시각 정각부터는 취소할 수 없습니다(`GAME_ALREADY_STARTED`). 판정은 서버의 `Clock`으로 하고, 화면의 경고 문구는 패널을 연 시각 기준의 안내일 뿐입니다.

## 만들지 않은 것

- 평가·노쇼·평판 반영(스코어 확정 후의 후속)은 PR 11입니다. 전적도 PR 11로 옮겼습니다.
- 결과 없는 경기의 자동 종료, 스코어 수정, 경기 알림.
- 지난 경기 목록의 페이지 이동(한 번에 50건).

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

화면은 `bootRun`과 `npm run dev`로 봅니다. 팀장 두 명(주최, 신청)으로 글 올리기 → 신청 → 수락(→ `/games/:id`로 이동) → 취소를 한 번, 새 경기로 스코어 제안 → 상대 계정에서 확인을 한 번 돌려 보면 됩니다.

시각이 지나야 하는 단계는 DB에서 글의 `match_at`을 과거로 바꿔 만듭니다(경기는 글의 시각을 복사해 쓰므로 `game`도 같이 바꿉니다). 2시간짜리 경기라면 시작을 3시간 전으로 돌리면 "끝난 경기"가 됩니다.

```sql
UPDATE match_post SET match_at = UTC_TIMESTAMP(6) - INTERVAL 3 HOUR WHERE id = :postId;
UPDATE game SET match_at = UTC_TIMESTAMP(6) - INTERVAL 3 HOUR,
                end_at   = UTC_TIMESTAMP(6) - INTERVAL 1 HOUR WHERE post_id = :postId;
```

자동 확정을 보려면 스코어를 제안한 뒤 제안 시각을 3일 이상 전으로 돌리고 주기 작업을 기다립니다(간격은 `APP_MAINTENANCE_INTERVAL=PT30S`처럼 줄일 수 있습니다).

```sql
UPDATE game SET result_proposed_at = UTC_TIMESTAMP(6) - INTERVAL 73 HOUR WHERE id = :gameId;
```

모집글 만료는 `OPEN` 글의 `match_at`만 과거로 돌리면 됩니다.

## 확인 결과

- 백엔드 전체 테스트 508건 통과(실패 0, 건너뜀 0).
- 프론트 `npm test` 33개 파일 393건 통과, `lint`(`--deny-warnings`)·`build` 통과.
- 브라우저로 실제 서버와 붙여 보는 확인은 하지 않았습니다. 위 "실행·확인 방법"의 흐름으로 한 번 눌러 봐 주세요.

## 이 PR이 설계의 "약 500줄"을 넘긴 이유

설계는 경기 PR을 약 500줄로 봤지만, 이번에는 종원이 **조회·취소·스코어·자동 처리를 한 PR로** 묶기로 했습니다. 테스트(동시성 포함)와 화면 테스트가 코드만큼 차지해 변경이 크게 늘었습니다. 대신 위 읽는 순서와 아래 커밋 분리로 한 번에 읽는 양을 나눴습니다.

## 추천 커밋 분리

한 브랜치(`feat/10-games`)에서 셋으로 나눠 커밋하는 것을 추천합니다. 각 커밋이 단독으로 테스트를 통과하도록 아래 순서를 지켜 주세요.

1. `feat: 경기 목록·상세 조회와 연락처 공개 규칙 추가` — V11(컬럼 전부), `Game` 도메인(판정·전이), `ResultStatus`, `GameService`의 조회, `GameController`의 GET 둘, `Clock`, 조회 테스트, `/games`·`/games/:id` 화면과 라우터(RequireAuth), 수락 후 이동·`AcceptedNote`, `PlaceholderPage` 삭제
2. `feat: 경기 취소와 당일 취소 횟수 추가` — `cancel`, `incrementLateCancelCount`, `findByIdForUpdate`, 취소 API·테스트(동시성 포함), 화면의 취소 패널
3. `feat: 스코어 제안·확인·이의와 자동 처리 추가` — 스코어 API·화면, `autoConfirm`, `PostExpiryService`·`PostStatus.EXPIRED`, `MaintenanceScheduler`·`SchedulingConfig`, 동시성 테스트, 이 문서와 설계 문서 갱신

설계·계획 문서(`docs/superpowers/specs/2026-12-06-game-design.md`, `docs/superpowers/plans/2026-12-06-pr10-games.md`)는 첫 커밋이나 따로 `docs:` 커밋으로 넣어 주세요. `.superpowers/` 폴더는 커밋하지 않습니다(작업 기록용).
