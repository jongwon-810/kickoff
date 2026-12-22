# PR N-2 앱 안 알림

- 브랜치: `feat/n2-notifications`
- 설계서: [알림 기능 설계](../superpowers/specs/2026-12-22-notification-design.md) 5장·6.2·7.1·7.3·8장, 계획서: [N-2 구현 계획](../superpowers/plans/2026-12-22-n2-in-app-notifications.md)
- 신청·경기에 일이 생기면 **받을 사람에게 알림을 저장**하고, 모집 탭 머리의 **종 버튼과 `/notifications` 목록**으로 보여 줍니다. 폰으로 보내는 푸시는 N-3에서 이 알림을 그대로 보내도록 붙입니다.
- 마이그레이션 `V14__create_notification.sql`(테이블), `V15__index_notification_dedupe_key.sql`(인덱스)가 추가됩니다. 새 라이브러리는 없습니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 바뀌나

- **알림 테이블(`notification`)**: 받는 회원, 종류, 완성된 문구(최대 200자), 앱 안 링크, 읽은 시각, 만든 시각. 주기 작업 알림이 두 번 생기지 않도록 `(member_id, dedupe_key)` 유일 키를 둡니다. 회원 FK는 두지 않았습니다(탈퇴 처리와 엮이지 않게, 30일 뒤 지워짐).
- **알림 만들기(`Notifier`)**: 원래 동작(신청, 수락, 취소, 스코어 입력…)과 **같은 트랜잭션**에서 만듭니다. 원래 동작이 실패하면 알림도 남지 않습니다. 받는 사람은 회원 기준으로 한 번만, **행동한 본인은 빼고** 넣습니다.
- **받는 사람(설계서 5장 표대로)**
  - 신청 받음: 글 팀의 팀장·운영진
  - 신청 거절, 다른 팀과 잡혀 마감, 글 내림으로 마감: 신청한 팀의 팀장·운영진
  - 경기 확정·취소·결과 확정, 전날 알림: 두 팀 모든 팀원
  - 스코어 입력·이의, 노쇼 신고: 상대 팀의 팀장·운영진
  - 평가 마감: 아직 평가도 노쇼 신고도 안 한 팀의 팀장·운영진
  - 취소는 취소한 팀의 다른 팀원도 받고, 문구가 다릅니다("우리 팀이 … 취소했어요").
- **시각이 되어 만드는 알림(`NotificationJobs`)**: 기존 5분 주기 작업(`MaintenanceScheduler`)에 붙였습니다.
  - 전날 알림: 경기 전날 **20:00(한국 시간)** 이후, 경기 시작 전. 20:00 뒤에 잡힌 경기는 방금 "경기 확정"을 받았으므로 보내지 않습니다. 취소된 경기도 보내지 않습니다.
  - 평가 마감: 경기 종료 **2일 뒤**부터 평가 기간(3일)이 끝나기 전까지, 한 번.
  - 30일 지난 알림은 지웁니다.
  - 건마다 경기 행을 잠그고 다시 확인한 뒤 dedupe 키로 만들므로, 두 번 돌거나 서버가 둘이어도 한 번만 생깁니다.
  - 후보를 고를 때 이미 보낸 경기는 뺍니다. 한 번에 100개씩 보므로, 빼지 않으면 보낸 경기가 자리를 채워 뒤 경기가 못 받습니다.
- **API**
  - `GET /api/v1/notifications?page&size`: 내 알림 최신순(size 1~50, 벗어나면 400)
  - `GET /api/v1/notifications/unread-count` → `{ count }`
  - `POST /api/v1/notifications/{id}/read` → 204. 남의 알림이거나 없으면 404
  - `POST /api/v1/notifications/read-all` → 204
- **화면**
  - 모집 탭 머리, 글쓰기 버튼 왼쪽에 **종 버튼**. 로그인했을 때만 보이고, 안읽은 개수를 배지로 보입니다(10개 이상은 `9+`). 화면을 보고 있으면 1분마다, 앱으로 돌아오면 바로 다시 셉니다.
  - **`/notifications`**: 최신 20건. 안읽은 것은 굵게, 빨간 점. 누르면 읽음으로 바꾸고 그 화면(경기·신청·글)으로 갑니다. "모두 읽음"은 안읽은 게 없으면 눌리지 않습니다(20건 밖에 남은 안읽은 알림도 셉니다). 없으면 "아직 알림이 없어요".

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `db/migration/V14__create_notification.sql`, `notification/domain/*`, `notification/repository/*` | 테이블과 조회 |
| 2 | `notification/service/NotificationText.java`, `Notifier.java` | 문구(조사 이/가·와/과·을/를·으로/로), 받는 사람 고르기 |
| 3 | `request/service/RequestService.java`, `post/service/PostService.java`, `game/service/GameService.java` | 원래 동작에서 부르는 자리 |
| 4 | `notification/service/NotificationJobs.java`, `global/schedule/MaintenanceScheduler.java`, `game/repository/GameRepository.java` | 전날·평가 마감·정리 |
| 5 | `notification/service/NotificationService.java`, `notification/controller/*`, `notification/dto/*` | API |
| 6 | `frontend/src/api/notification.ts`, `components/NotificationBell.tsx`, `components/PostsHeader.tsx`, `pages/NotificationsPage.tsx`, `router.tsx`, `index.css` 끝부분 | 화면 |
| 7 | 테스트: `NotifierTest`, `NotificationTextTest`, `NotificationRepositoryTest`, `RequestNotificationTest`, `GameNotificationTest`, `NotificationJobsTest`, `NotificationApiTest`, 프론트 `*.test.ts(x)` | |

## 문제 → 선택지 → 결정

| 문제 | 선택지 | 결정 |
|---|---|---|
| 알림을 언제 만들까 | 같은 트랜잭션 / 이벤트로 커밋 뒤 | **같은 트랜잭션**. 동작은 됐는데 알림이 빠지거나, 실패했는데 알림이 남는 일이 없습니다. 알림 저장은 몇 행 insert라 느려지지 않습니다 |
| 문구를 언제 만들까 | 만들 때 완성 / 볼 때 조립 | **만들 때 완성**. N-3 푸시가 같은 문구를 그대로 보내고, 팀 이름이 나중에 바뀌어도 받았을 때 문구가 남습니다 |
| 주기 알림이 두 번 생기지 않게 | 경기에 "보냄" 칸 추가 / 알림에 dedupe 키 | **dedupe 키 + 경기 행 잠금**. 경기 테이블을 안 건드리고, 팀별 평가 마감도 같은 방식으로 됩니다 |
| 평가 마감 후보의 끝 경계 | 미만(`<`) / 이하(`<=`) | **이하**. 처음엔 "2일 + 1ns 미만"으로 했는데 DB 시각이 마이크로초까지라 1ns가 잘려, 정확히 2일 된 경기가 빠졌습니다(테스트로 잡음) |
| dedupe 키 인덱스 | V14를 고치기 / V15 추가 | **V15 추가**. 로컬 DB에 이미 V14가 들어가서, V14를 고치면 체크섬이 달라 로컬 서버가 뜨지 않습니다 |
| 화면 캐시 키 | 알림 키만 / 회원 id 포함 | **회원 id 포함**. 로그아웃 후 다른 계정으로 들어와도 앞 사람 알림이 잠깐 보이지 않게(경기 목록과 같은 방식) |

## 확인한 것

- 백엔드 `./gradlew test` 전체 700개 통과.
- 프론트 `npx vitest run` 47개 파일 600개 통과, `npm run lint` 경고 0, `npm run build` 통과.
- 로컬에서 데모 계정 두 개로 직접 확인했습니다(로컬 DB의 모집글 91을 실제로 수락해 경기 74가 생겼습니다).
  - 천둥FC(seed-4)가 새벽FC 글에 신청 → 새벽FC 팀장(seed-1)·운영진(seed-2)만 받고, 일반 팀원(seed-3)과 신청한 본인은 받지 않음.
  - 새벽FC 팀장이 수락 → 수락한 본인은 빼고 새벽FC 운영진·팀원과 천둥FC가 "경기 확정"을 받음. 같은 글에 신청했던 다른 세 팀은 "다른 팀과 경기가 잡혀 … 마감됐어요"를 받음.
  - seed-2로 로그인 → 종 배지 2 → 목록 → 경기 확정 알림을 누르면 `/games/74`로 가고 배지가 1로 줄어듦 → "모두 읽음" 뒤 안읽은 것 0, 버튼 비활성.
- 마지막에 리뷰어 한 명이 전체를 읽었고, 지적된 것 중 두 가지(목록 20건 밖에 안읽은 알림이 남으면 "모두 읽음"이 꺼진 채 배지가 남는 문제, 경기가 많으면 뒤 경기가 전날 알림을 못 받는 문제)를 테스트를 먼저 쓰고 고쳤습니다.
- 전날·평가 마감 알림은 시각을 바꿔 가며 `NotificationJobsTest`로만 확인했습니다(로컬에서 하루를 기다리지 않음).

## 배포 뒤 종원이 확인할 것

1. 배포 뒤 EC2 백엔드 로그에 Flyway `V14`, `V15` 적용이 보이는지 봅니다.
2. 계정 두 개로 하나는 신청, 하나는 수락해 봅니다. 모집 탭 종에 배지가 뜨고, 눌러서 경기 화면으로 가는지 봅니다.
3. (다음 날) 잡힌 경기가 있으면 전날 20시가 지나 종에 "내일 … 경기해요"가 뜨는지 봅니다.

## 확인해 주세요

- 문구 전체는 `Notifier.java`에 모여 있습니다. 바꾸고 싶은 문구가 있으면 말해 주세요.
- 종은 모집 탭에만 있습니다(다른 탭 머리에는 없음).
- 목록은 최신 20건까지만 보입니다(더 보기 없음). 30일이 지나면 지워집니다.

## 제안 커밋 메시지

```
feat: 앱 안 알림(신청·경기 알림 저장, 종 버튼과 알림 목록)

- notification 테이블(V14), 원래 동작과 같은 트랜잭션에서 받는 사람에게 저장
- 전날 20시·평가 마감 알림과 30일 정리를 주기 작업에 추가
- 내 알림 API(목록, 안읽은 개수, 읽음, 모두 읽음)
- 모집 탭 종 버튼(안읽은 배지)과 /notifications 화면
```
