# PR 11-1 평가·평판·전적

- 브랜치: `feat/11-1-reviews`
- 설계서: [평가·평판·전적 설계](../superpowers/specs/2026-12-06-review-design.md), 계획서: [PR 11-1 구현 계획](../superpowers/plans/2026-12-06-pr11-1-reviews.md)
- 끝난 경기에서 두 팀의 팀장이 **상대 팀에 매너 점수(1~5)를 남기고**, 그 점수가 **팀 평판**이 되고, 팀 상세에서 **전적(승·무·패)**을 봅니다. 노쇼 신고·반박은 PR 11-2입니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 생기나

- **`/games/:id`의 평가**: 팀장이고 평가 기간이면 "상대 팀 평가"가 나옵니다. 1~5점 중 하나를 고르면 "평가 남기기"가 켜지고, 누르면 확인 패널("N점을 남기면 고칠 수 없어요.")을 거칩니다. 이미 남겼으면 "평가를 남겼어요 (N점)"만 보입니다. 받은 점수는 보이지 않습니다.
  - 기간은 **종료 정각부터 종료 후 3일 직전까지**, 취소되지 않은 경기입니다. 스코어를 아무도 입력하지 않은 경기(PR 10의 A안)도 평가할 수 있습니다.
- **`/teams/:id`의 평판·전적**(로그인 없이): 평판(매너 평균과 평가 건수, 노쇼, 당일 취소)과 전적(`N승 N무 N패`, 경기가 없으면 "아직 경기가 없어요."). 팀 상세에는 평판이 원래 없었고 모집글·신청·경기 화면에만 있었습니다.
- 평가를 남기면 상대 팀의 매너 점수가 모집글·신청·경기 화면에서도 바뀝니다(팀·경기·글 조회를 다시 불러옵니다).
- **마이그레이션 V12**: `review` 테이블.

### API (`/api/v1`)

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/games/{id}/review` | `{mannerScore}`(1~5 정수). 두 팀 중 한 팀의 팀장. 200과 갱신된 경기 상세 |
| GET | `/teams/{teamId}/reputation` | 로그인 없이. `{mannerScore, reviewCount, noShowCount, lateCancelCount, wins, draws, losses}` |
| GET | `/games/{id}` | `viewer`에 `canReview`, `myMannerScore`가 늘었습니다 |

검사 순서는 본문 400 → 잠금 → 404 → 403 → 409입니다. 새 409 코드: `REVIEW_GAME_CANCELED`, `REVIEW_NOT_ENDED`, `REVIEW_PERIOD_OVER`, `ALREADY_REVIEWED`.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/.../db/migration/V12__create_review.sql` | 테이블, **팀 컬럼에 FK가 없는 이유**(주석) |
| 2 | `backend/.../review/domain/Review.java`, `game/domain/Game.java` | 평가 엔티티, 기간 판정(`hasEnded`, `isReviewPeriodOver`, `REVIEW_PERIOD`) |
| 3 | `backend/.../game/service/GameService.java`의 `review`와 `toDetail` | 검사 순서, 잠금 순서, 합계 갱신, `canReview` 계산 |
| 4 | `backend/.../team/repository/TeamRepository.java`(`addReview`), `game/repository/GameRepository.java`(`findRecordByTeamId`) | 합계 한 문장 갱신, 전적 집계 한 쿼리 |
| 5 | `backend/.../team/service/TeamService.java`(`reputation`), `TeamController`, `SecurityConfig` | 공개 평판 API |
| 6 | `backend/src/test/.../request/Review*Test.java`, `TeamReputationTest.java` | 규칙·경계, 동시성, 평판 조회 |
| 7 | `frontend/src/api/game.ts`, `components/GameActions.tsx`(`WriteReview`), `pages/GameDetailPage.tsx` | 평가 훅과 폼 |
| 8 | `frontend/src/api/team.ts`, `components/TeamReputation.tsx`, `pages/TeamDetailPage.tsx` | 평판·전적 구역 |

## 문제 → 선택지 → 결정

### 평가 코멘트
- 점수만 남기기로 했습니다(종원). 코멘트를 받으면 공개 범위와 부적절한 글 처리 같은 운영 문제가 같이 생깁니다. 서비스 설계 4장의 `comment` 컬럼은 만들지 않았습니다.

### 평가 기간 3일
- 서비스 설계의 7일을 3일로 줄였습니다(종원). 연락처가 보이는 7일과는 별개입니다.

### 한 번만, 고칠 수 없음, 개별 점수 비공개
- 수정·삭제를 만들지 않아 합계를 되돌려 계산할 일이 없습니다. 누가 몇 점을 줬는지 상대가 모르게 해서 솔직한 점수가 나오게 합니다(`[제안]`). 팀 상세에는 평균과 건수만 나옵니다.

### 쓰기 락과 `review`의 팀 FK
- 쓰기는 **경기 행을 `PESSIMISTIC_WRITE`로 잠근 뒤** 중복·기간을 확인하고, `review`를 저장하고, 상대 팀의 `manner_score_sum`·`review_count`를 `update … = … + ?` 한 문장으로 올립니다. 락 순서는 취소와 같은 경기 행 → 팀 갱신입니다.
- **`review`의 `writer_team_id`·`target_team_id`에는 FK를 걸지 않았습니다.** FK가 있는 insert는 부모 팀 행에 공유 잠금을 걸고, 이어지는 합계 갱신은 같은 팀 행의 배타 잠금이 필요합니다. 그러면 H→A 평가와 A→H 평가가 서로의 팀 행을 기다리는 교착이 생깁니다. 팀 행은 지우지 않고 가리기만 하므로 참조가 끊길 일은 없습니다.
- 같은 팀의 연타·동시 요청은 경기 행에서 차례로 처리되어 두 번째가 409입니다. `UNIQUE (game_id, writer_team_id)`는 마지막 방어선입니다.
- 동시성 테스트로 확인했습니다: 같은 팀의 동시 요청(한 번만 반영), 서로 반대 방향의 평가(교착 없음, 10회 반복), 같은 팀을 대상으로 한 세 경기의 평가(모두 반영). 중복 확인을 빼면 첫 테스트가 실패하는 것도 확인했습니다.

### 쓰기를 `GameService`에 둔 이유
- 경기 행 잠금, 팀장 판정(`requireLeaderSide`), 상세 응답(`toDetail`)을 그대로 쓰려고 별도 `ReviewService`를 만들지 않았습니다. `review` 패키지에는 엔티티와 저장소만 있습니다.

### 전적은 읽을 때 계산
- 확정된 경기(스코어가 있는 `FINISHED`)를 한 쿼리로 세어 승·무·패를 냅니다. 새 컬럼이 없고 `confirm`·`autoConfirm`을 건드리지 않아 PR 10의 락 검토가 그대로입니다. 취소·결과 대기·제안 중·이의 중인 경기는 세지 않습니다. 경기가 아주 많아지면 카운터 컬럼을 고려합니다.

### 소수 점수 거절 설정
- `{"mannerScore":1.5}`가 Jackson에서 `1`로 깎여 받아졌습니다. `application.yml`에 `spring.jackson.deserialization.accept-float-as-int: false`를 더해 400으로 거절합니다. **이 설정은 앱 전체**에 적용되어 PR 10의 스코어 입력도 같은 보호를 받습니다(전체 테스트 통과).

## 만들지 않은 것

- 노쇼 신고·반박·자동 확정, 노쇼 대기 중 스코어 입력 차단: PR 11-2. `review`의 `no_show`, `disputed_at` 컬럼은 그때 씁니다.
- 평가 코멘트, 평가 수정·삭제, 받은 평가 목록, 목록 카드의 "평가 대기" 표시.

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

화면은 `bootRun`과 `npm run dev`로 봅니다. 경기를 끝난 상태로 만들려면 PR 10 문서의 SQL처럼 글과 경기의 시각을 과거로 돌립니다(2시간 경기라면 시작을 3시간 전으로).

```sql
UPDATE match_post SET match_at = UTC_TIMESTAMP(6) - INTERVAL 3 HOUR WHERE id = :postId;
UPDATE game SET match_at = UTC_TIMESTAMP(6) - INTERVAL 3 HOUR,
                end_at   = UTC_TIMESTAMP(6) - INTERVAL 1 HOUR WHERE post_id = :postId;
```

그 뒤 팀장 계정으로 `/games/:id`에서 평가를 남기고, 상대 팀 `/teams/:id`의 매너 점수가 바뀌는지, 같은 경기에 다시 평가가 안 되는지 봅니다. 평가 기간이 지나는 것은 종료 시각을 4일 전으로 돌려 확인합니다.

## 확인 결과

- 백엔드 전체 테스트 551건 통과(실패 0). 새 테스트: 평가 쓰기 18, 동시성 3(+반복), 평가 가능 여부 4, 저장 3, 평판·전적 5.
- 프론트 `npm test` 33개 파일 402건 통과, `lint`(`--deny-warnings`)·`build` 통과.
- 브라우저로 실제 서버와 붙여 보는 확인은 하지 않았습니다. 위 방법으로 한 번 눌러 봐 주세요.

## 추천 커밋

한 번에 커밋하기로 했다면 이렇게 한 줄로 충분합니다.

```
feat: 경기 평가와 팀 평판·전적 추가
```
