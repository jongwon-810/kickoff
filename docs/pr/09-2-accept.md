# PR 09-2 수락과 동시성 (3단계)

- 브랜치: `feat/09-2-accept`
- 설계서: [신청·수락과 동시성 설계](../superpowers/specs/2026-12-05-request-design.md), 계획: [구현 계획](../superpowers/plans/2026-12-06-pr09-2-accept.md)
- 백엔드만 있습니다. 화면은 09-3입니다.
- 커밋과 푸시는 종원이 직접 합니다. 이 PR은 **단계 1·2·3마다 멈추고 단계별로 커밋**합니다(squash 머지 안 함). 아래 "단계별 커밋 제안"을 따라 주세요.

## 무엇이 생기나

- **수락 API** `POST /api/v1/requests/{id}/accept` — 주최 팀장이 대기 신청을 수락합니다. 한 트랜잭션에서 신청 `ACCEPTED`, 글 `CLOSED`, 같은 글의 나머지 대기 신청 `REJECTED`, 경기(`game`) 생성이 일어납니다. 응답은 `{gameId, matchAt, endAt}`입니다.
- **`game` 테이블**(V8): 홈 = 주최 팀, 원정 = 신청 팀, `[match_at, end_at)`, 상태 `SCHEDULED`. 스코어·취소 컬럼은 PR 10이 추가합니다.
- **겹침 검사**: 주최 팀과 신청 팀 모두 시간이 겹치는 `SCHEDULED` 경기가 없어야 합니다. 맞닿는 경기(앞 경기의 종료 = 뒤 경기의 시작)는 겹치지 않습니다. 새 에러 코드(409) `HOST_TIME_CONFLICT`, `APPLICANT_TIME_CONFLICT`.
- **팀 삭제 규칙**(V9, 설계서 4.3): 예정 경기가 있으면 409 `TEAM_HAS_SCHEDULED_GAME`. 경기를 한 적이 있는 팀은 행을 남기고 가립니다(이름 "알 수 없음", 팀원·초대 코드 제거, `deleted_at`). 경기가 없던 팀은 지금처럼 모두 지웁니다.

## 단계 1 — 락 없는 수락 (이 문서의 현재 상태)

수락을 잠금 없이 만들었습니다. 읽고(신청·글·겹침 검사) 쓰는(수락·마감·경기 생성) 사이에 다른 요청이 끼어들 수 있습니다.

### 실패한 동시성 테스트 (락 없음, `@Disabled` 없이 실행한 결과)

`RequestAcceptRaceTest`는 같은 요청을 장벽(`CyclicBarrier`)으로 동시에 쏟고 20라운드를 반복합니다. 위반은 데이터가 깨진 건수와 규칙에 따른 거절이 아닌 실패(교착 등)의 수입니다.

| 시나리오 | 라운드 | 위반 | 시간 |
|---|---|---|---|
| 같은 글의 신청 5개를 동시에 수락 | 20 | **80** (라운드마다 경기가 5개) | 1551ms |
| 같은 팀이 신청한 겹치는 두 글을 동시에 수락 | 20 | **20** (라운드마다 겹치는 쌍 1) | 935ms |
| 같은 팀이 주최한 겹치는 두 글을 동시에 수락 | 20 | **20** | 794ms |
| 서로 상대 팀의 글을 동시에 수락 | 20 | **20** | 720ms |

`RequestAcceptConcurrencyTest`(`whileHolding`, 한 요청이 잠금을 쥔 채 다른 요청을 겹침)는 8개 중 3개가 실패합니다.

| 테스트 | 실패 내용 |
|---|---|
| 취소가 먼저면 수락은 `REQUEST_NOT_PENDING` | 교착: `Deadlock found when trying to get lock` (`update match_request`) |
| 글 삭제가 먼저면 수락은 `REQUEST_NOT_PENDING` | 수락이 기다리지 않고 통과함(`Expecting code to raise a throwable`) |
| 주최 팀 삭제가 먼저면 수락은 404 | `ObjectOptimisticLockingFailureException`(`update match_request … expected row count 1 but was 0`), 즉 500 |

나머지 5개(수락이 먼저인 경우)는 락 없이도 통과합니다. 수락이 쓰는 행(글·신청·경기)의 행 잠금을 커밋까지 쥐고 있어서 뒤따르는 요청이 우연히 기다리기 때문입니다. 읽는 쪽은 아무것도 잠그지 않으므로 이 보호는 수락이 쓰기 시작한 뒤에만 있습니다.

CI를 초록으로 유지하려고 실패하는 7개에만 `@Disabled("3단계에서 켠다")`를 붙였습니다.

## 단계별 커밋 제안

1. 단계 1 — `feat: 락 없는 수락과 동시성 테스트 추가` (`game`·팀 삭제 규칙은 같은 커밋에 두거나, 나누려면 `feat: 경기 테이블과 팀 삭제 규칙 추가`를 먼저)
