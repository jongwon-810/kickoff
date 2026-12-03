# 조기축구 팀 친선경기 매칭 서비스 설계

작성일 2026-11-27 · 상태: **승인됨 (2026-11-27)** · 바탕: 「조기축구 팀 친선경기 매칭 서비스 기획서」(2026-11-26)

`[제안]` 표시는 기획서에 없거나 기획서와 다르게 정한 내용입니다. 확인 후 승인해 주세요.

## 1. 의도

조기축구 팀끼리 친선경기 상대를 찾고, 일정·구장을 확정하고, 경기 후 서로 평가하는 웹 서비스입니다.
카톡방·밴드로 조율할 때 생기는 연락 엇갈림과 노쇼를 줄이는 것이 목적이고, 면접에서 설명할 수 있는 포트폴리오이기도 합니다.

- 사용자: 조기축구·동호회 팀의 팀장, 운영진, 팀원
- 축구만 다룹니다. 종목 확장을 위해 `team.sport_type`만 둡니다.

## 2. 목표와 범위

### 성공 기준
- 배포 주소에서 두 팀이 가입 → 팀 생성 → 모집 → 신청 → 수락 → 스코어 → 평가까지 끝낼 수 있다.
- 동시 요청 테스트가 통과한다 (경기 중복 생성, 시간 겹침, 마감 글에 남는 신청이 없음).
- 반경 검색의 인덱스 전후 성능을 수치로 남긴다.
- 작성자(종원)가 각 PR의 선택 이유를 설명할 수 있다.

### MVP (P0)
회원, 팀, 구장, 모집글, 신청·수락, 경기, 평가.

### 이번 범위 아님
- P1: 알림, 채팅, 팀원 참석 투표, 카카오 로그인. P2: 경기 기록, 추천.
- MVP에는 알림이 없으므로 신청·수락 결과는 목록 화면에서 직접 확인합니다.
- 비밀번호 찾기, 관리자 화면, 신고·분쟁 중재 `[제안]`. (팀 삭제는 2026-12-01에 [팀 설계](2026-12-01-team-design.md)로 범위에 넣음)

### 피해야 할 결과
- 읽을 수 없을 만큼 큰 PR, 설명하기 어려운 과한 추상화.
- 측정 없이 "성능을 개선했다"고 적는 기록.

## 3. 제약과 작업 방식

- 구현은 모두 Claude가 하고, 종원은 코드를 읽습니다.
- **커밋, 푸시, PR 생성, 머지, 브랜치 생성은 종원이 합니다.** Claude는 파일을 고치고 테스트를 실행한 뒤 멈춥니다. `[제안: PR 생성·브랜치 생성 포함]`
- 기능 하나가 PR 하나입니다. 앞 PR이 커밋되기 전에는 다음 기능을 시작하지 않습니다.
- PR마다 `docs/pr/NN-이름.md`에 읽는 순서, 문제 → 선택지 → 결정 → 측정, 실행·확인 방법, 커밋 메시지와 브랜치 이름 제안을 적습니다.
- 한 PR이 직접 작성한 코드 기준 약 500줄을 크게 넘으면 나눕니다 `[제안]`.
- 일정 목표: 혼자 주 15~20시간 읽고 확인하는 기준 8주 안에 MVP.

### 기술 스택 (기획서 유지)
- 백엔드: Java 21, Spring Boot 4, Gradle, Spring Data JPA, QueryDSL, Flyway, Spring Security + JWT, springdoc-openapi
- 저장소: MySQL 8, Redis
- 프론트: React + TypeScript, React Query, Axios, 카카오맵 JS SDK, Vercel
- 인프라: Railway(Spring Boot 컨테이너, MySQL, Redis), Vercel(프론트), GitHub Actions(CI) `[변경 2026-12-02]`. 처음에는 EC2 1대 + Docker Compose(Nginx, Spring Boot, MySQL, Redis), Let's Encrypt, DuckDNS로 계획했습니다. 백엔드를 `Dockerfile` 이미지로 만들어 두므로 나중에 EC2로 옮길 수 있습니다.
- 테스트: JUnit 5 + Testcontainers(MySQL, Redis)
- 라이브러리 버전 조합(특히 Boot 4와 QueryDSL, springdoc)은 첫 PR에서 빌드로 확인합니다. QueryDSL은 OpenFeign 포크를 우선 검토합니다.

## 4. 접근 방식

| 방식 | 장점 | 단점 |
|---|---|---|
| **A. 기능 단위 PR (선택)** | 흐름을 이해하기 쉽고 문제가 일찍 드러남 | 리뷰 대기 시간 |
| B. 주차 단위 PR | 멈추는 횟수가 적음 | 한 번에 읽기에 많음 |
| C. 전부 구현 후 리뷰 | 가장 빠른 완성 | 읽기 어렵고 변경 비용이 큼 |

종원이 A를 골랐습니다. 면접에서 설명하려면 코드를 따라가며 이해해야 하기 때문입니다.

## 5. 도메인 규칙

### 5.1 역할과 권한 `[제안: 기획서의 표현을 통일]`

팀에는 팀장이 정확히 1명입니다. 한 회원은 여러 팀에 속할 수 있습니다.

| 행동 | 팀장 | 운영진 | 멤버 |
|---|---|---|---|
| 팀 정보 수정, 역할 변경, 팀장 위임, 추방, 초대 코드 재발급, 팀 삭제 | O | | |
| 모집글 등록·수정·삭제, 신청·신청 취소, 신청 목록 조회 | O | O | |
| 신청 수락·거절 | O | | |
| 경기 취소, 스코어 입력·확인, 평가, 노쇼 신고·반박 | O | | |
| 팀 경기 목록·상세 조회 | O | O | O |

- 팀장은 위임하기 전에는 탈퇴할 수 없습니다.
- 초대 코드는 팀원에게만 보입니다. 공개 팀 상세에는 초대 코드와 전화번호를 넣지 않습니다.

### 5.2 연락처 `[제안]`
- 채팅이 P1이므로, 경기가 확정되면 두 팀의 팀장·운영진에게 **상대 팀장의 닉네임과 전화번호**를 경기 상세에 보여 줍니다.
- 경기 종료 7일 후, 또는 경기가 취소되면 숨깁니다.
- 전화번호는 가입 때 선택 항목이지만, 팀을 만들거나 팀장을 위임받으려면 필요합니다. 팀장인 동안에는 지울 수 없습니다.

### 5.3 모집글과 신청
- 모집글: `OPEN → CLOSED`(수락) 또는 `OPEN → CANCELED`(삭제, 대기 신청은 거절 처리).
- 구장은 **필수**입니다 `[제안]`. 기획서의 "구장(또는 지역)" 중 지역만 입력하는 방식은 거리 검색이 안 되므로, 원하는 구장이 없으면 사설 구장을 등록합니다.
- 대기 중인 신청이 있으면 날짜·시간·구장은 수정할 수 없습니다 `[제안]`. `CLOSED`·`CANCELED` 글은 수정·삭제할 수 없습니다.
- 경기 시작 시각이 지난 `OPEN` 글은 검색에서 빠지고 신청·수락할 수 없습니다.
- 신청: `PENDING → ACCEPTED / REJECTED / CANCELED`. 취소한 신청은 다시 `PENDING`으로 재신청할 수 있고, 거절된 신청은 다시 할 수 없습니다 `[제안]`.
- 자기 팀의 글에는 신청할 수 없습니다.
- 수락하면 같은 글의 나머지 대기 신청은 거절됩니다. 신청 팀이 다른 글에 낸 대기 신청은 그대로 두고, 시간이 겹치면 수락 시점에 실패합니다 `[제안]`.
- 한 팀은 시간이 겹치는 확정 경기를 2개 가질 수 없습니다. 겹침은 `[시작, 종료)` 구간 기준입니다.

### 5.4 경기 `[제안]`
상태는 `SCHEDULED → FINISHED / CANCELED / NO_SHOW`입니다.

- **취소:** 양 팀 팀장이 시작 전에만 할 수 있습니다. 시작 24시간 이내 취소는 취소한 팀의 `late_cancel_count`를 1 올립니다. 매너 점수는 바꾸지 않고 팀 상세에 횟수를 따로 보여 줍니다. 모집글은 다시 열지 않으며, 재모집은 새 글을 씁니다.
- **스코어:** 경기 종료 시각 이후에 한 팀장이 입력하고 상대 팀장이 확인하거나 이의를 냅니다. 확인하면 `FINISHED`입니다. 72시간 동안 응답이 없으면 자동 확정합니다. 이의가 있으면 자동 확정하지 않고, 어느 쪽이든 새 스코어를 다시 제안할 수 있습니다.

### 5.5 평가와 노쇼 `[제안]`
- 평가는 종료 시각부터 7일 동안, 취소되지 않은 경기에 팀당 1건입니다. 매너 점수는 1~5점이고 스코어 확정을 기다리지 않습니다. 작성 즉시 반영됩니다.
- 매너 점수는 합계와 건수로 저장해 평균을 계산합니다. 평가가 없으면 "평가 없음"으로 표시합니다. 갱신은 DB에서 원자적으로 더합니다.
- **노쇼 신고**는 평가의 한 종류입니다(점수 없음). 시작 시각부터 7일 동안, 스코어가 제안되기 전에만 가능합니다.
- 신고받은 팀장은 72시간 안에 반박할 수 있습니다. 신고 대기 중에는 스코어를 입력할 수 없고, 신고받은 팀은 반박해야 평가를 쓸 수 있습니다. `NO_SHOW`가 확정된 경기에는 새 평가를 쓸 수 없습니다.
- 반박이 없으면 경기는 `NO_SHOW`, 신고받은 팀의 `no_show_count`를 1 올립니다.
- 반박하면 아무것도 집계하지 않고 경기는 `SCHEDULED`로 남아 스코어를 입력할 수 있습니다. 반박한 팀은 일반 평가를 쓸 수 있고, 신고한 팀은 평가를 이미 사용한 것으로 봅니다.
- 72시간 자동 처리는 주기 작업(`@Scheduled`)으로 합니다.

## 6. 기술 설계

### 6.1 동시성 `[제안: 기획서의 추천을 보완]`

모집글 낙관적 락과 `post_id` unique는 같은 글의 중복 수락만 막습니다. 서로 다른 글에서 같은 팀의 시간이 겹치는 경우는 서로 다른 행을 고치므로 막지 못합니다.

| 선택지 | 막는 것 | 판단 |
|---|---|---|
| unique + `@Version` | 같은 글 중복 수락 | 팀 시간 겹침에 부족 |
| **unique + 비관적 락(팀 행, 모집글 행)** | 모두 | **최종안** |
| Redis 분산 락 | 모두 | DB가 하나라 불필요한 구성 |

- 잠금 순서: **팀 행(id 오름차순) → 모집글 행.**
  - 수락: 주최 팀·신청 팀 → 모집글.
  - 신청·재신청: 신청 팀 → 모집글. (신청 insert가 팀 행에 FK 공유 잠금을 걸기 때문에 순서를 맞추지 않으면 교착이 생깁니다.)
  - 거절, 신청 취소, 모집글 수정·삭제: 모집글만.
- 상태 확인은 반드시 잠금을 얻은 뒤에 합니다.
- 수락 트랜잭션은 `READ COMMITTED`로 실행합니다. MySQL 기본 격리 수준에서는 잠금 전에 읽은 스냅샷 때문에 방금 확정된 경기를 겹침 검사가 놓칠 수 있습니다.
- `game.post_id` unique는 마지막 방어선으로 둡니다(아래 2단계의 마이그레이션에서 추가).

이 PR은 세 단계로 나누어 단계마다 멈추고, 종원이 커밋합니다. 이력이 남도록 squash 머지는 쓰지 않습니다.
1. 락 없는 구현 + 실패하는 동시 요청 테스트(같은 글 중복 수락, 다른 글 시간 겹침, 수락과 신청·취소 경합)
2. unique + `@Version` 적용: 같은 글은 해결, 팀 시간 겹침은 여전히 실패
3. 비관적 락으로 전환: 전부 통과, 처리 시간 비교 기록

### 6.2 위치 검색
- `stadium.location`은 `POINT NOT NULL SRID 4326`에 공간 인덱스를 겁니다. SRID를 지정하지 않으면 인덱스가 쓰이지 않습니다.
- `ST_Distance_Sphere`만으로는 인덱스를 타지 않으므로, 반경을 감싸는 사각형을 `MBRContains`로 먼저 거른 뒤 실제 거리로 다시 거릅니다.
- SRID 4326의 좌표 순서(위도·경도)를 테스트로 고정합니다.
- `EXPLAIN`으로 인덱스 사용을 확인하고, 더미 데이터 수만 건으로 전후를 측정합니다.
- 모집글 검색 조건: 날짜(KST 하루), 지역(시군구), 실력, 중심 좌표와 반경(최대 20km), 페이지. 모집 중인 미래 글만, 경기 시각 오름차순 `[제안]`.

### 6.3 인증
- Access 토큰(30분)은 프론트 메모리에, Refresh 토큰(14일)은 `HttpOnly; Secure; SameSite=Lax` 쿠키에 둡니다 `[제안]`.
- Vercel `rewrites`로 `/api`를 Railway 백엔드 주소에 넘겨 브라우저에는 같은 출처로 보이게 합니다. 서로 다른 도메인의 쿠키는 브라우저가 차단할 수 있기 때문입니다. P1의 SSE는 프록시 제한을 그때 확인합니다.
- Refresh 토큰은 Redis에 기기별로 저장하고, 재발급 때 교체합니다. 로그아웃하면 삭제합니다.
- 비밀번호는 BCrypt로 해시합니다.
- 팀 권한은 서비스 계층 검사로 시작하고, 반복이 보이면 어노테이션 + AOP를 검토합니다.

### 6.4 데이터 모델

| 테이블 | 컬럼 | 제약·비고 |
|---|---|---|
| member | id, email, password, nickname, phone(nullable), created_at | email unique |
| team | id, name, region, skill_level, sport_type, invite_code, manner_score_sum, review_count, late_cancel_count, no_show_count | invite_code unique |
| team_member | id, team_id, member_id, role, joined_at | (team_id, member_id) unique |
| stadium | id, name, address, region, location, surface(NATURAL·ARTIFICIAL·UNKNOWN), source(PUBLIC·USER), external_key(nullable) | external_key unique: 배치 재실행 시 중복 방지 |
| match_post | id, host_team_id, stadium_id, match_at, duration_min, format, skill_level, fee_policy, status | |
| match_request | id, post_id, applicant_team_id, message, status | (post_id, applicant_team_id) unique |
| game | id, post_id, home_team_id, away_team_id, match_at, end_at, status, result_status(NONE·PROPOSED·DISPUTED·CONFIRMED), home_score, away_score, result_proposed_by, result_proposed_at, canceled_by_team_id, canceled_at | post_id unique |
| review | id, game_id, writer_team_id, target_team_id, manner_score(nullable), no_show, disputed_at(nullable), comment, created_at | (game_id, writer_team_id) unique |

- 기획서의 `match` 테이블은 MySQL 예약어라 `game`으로 바꿉니다.
- 홈 팀은 모집한 팀입니다. 시각은 UTC로 저장하고 화면은 KST로 보여 줍니다.
- 상태 전이는 엔티티 메서드에 둡니다.
- 지역 값은 "시도 시군구" 문자열로 통일합니다.

### 6.5 API (`/api/v1`)

| 영역 | 경로 |
|---|---|
| 인증 | `POST /auth/signup`, `/auth/login`, `/auth/reissue`, `/auth/logout` |
| 내 정보 | `GET·PATCH /members/me`, `GET /members/me/teams` |
| 팀 | `POST /teams`, `GET·PATCH /teams/{id}`, `POST /teams/join`, `GET /teams/{id}/members`, `PATCH /teams/{id}/members/{memberId}/role`, `DELETE /teams/{id}/members/{memberId}`(탈퇴·추방), `POST /teams/{id}/leader`, `GET·POST /teams/{id}/invite-code`(조회·재발급) |
| 구장 | `GET /stadiums?lat&lng&radius` 또는 `?keyword`, `GET /stadiums/{id}`, `POST /stadiums` |
| 모집글 | `POST /posts`(hostTeamId), `GET /posts`, `GET·PATCH·DELETE /posts/{id}` |
| 신청 | `POST·GET /posts/{id}/requests`(applicantTeamId), `GET /teams/{id}/requests`(보낸 신청), `POST /requests/{id}/accept`, `/reject`, `DELETE /requests/{id}` |
| 경기 | `GET /teams/{id}/games`, `GET /games/{id}`, `POST /games/{id}/cancel`, `/result`, `/result/confirm`, `/result/dispute` |
| 평가 | `GET·POST /games/{id}/reviews`, `POST /games/{id}/reviews/{reviewId}/dispute` |

- 권한은 5.1을 따릅니다. 팀 상세, 구장 조회, 모집글 검색·상세는 로그인 없이 볼 수 있습니다.
- 에러 형식은 `{ "code": "...", "message": "..." }`, `@RestControllerAdvice` 한 곳에서 처리합니다.

### 6.6 구장 데이터
- 시작 범위는 **서울** `[제안]`.
- 공공데이터포털의 공공체육시설 데이터에서 축구장만 배치로 적재합니다. 좌표가 없으면 공공 주소 API로 변환하고, 좌표계가 위경도가 아니면 변환합니다. 실제 파일의 항목은 구장 PR에서 확인합니다.
- 카카오 로컬 API 응답은 저장하지 않습니다. 사설 구장은 사용자가 이름·주소를 입력하고 지도에서 위치를 찍습니다.

### 6.7 화면 `[제안]` (모바일 폭 우선)

| 경로 | 보이는 것 |
|---|---|
| `/signup`, `/login` | 가입, 로그인 |
| `/` | 모집글 목록과 지도, 날짜·지역·실력·거리 필터 |
| `/posts/new`, `/posts/:id/edit` | 팀 선택, 일시, 구장 검색·선택, 방식, 실력, 비용 분담 |
| `/posts/:id` | 상세, 구장 지도, 주최 팀 평판, 신청 버튼. 주최 팀장·운영진에게는 신청 목록과 수락·거절 |
| `/stadiums/new` | 사설 구장 등록 (지도에서 위치 선택) |
| `/teams/new`, `/teams/join` | 팀 만들기, 초대 코드 가입 |
| `/teams/:id` | 지역·실력·매너 점수·당일 취소·노쇼 횟수·전적. 팀원에게는 명단, 초대 코드, 역할 관리 |
| `/requests` | 우리 팀이 보낸 신청과 상태, 취소 |
| `/games` | 우리 팀의 예정·지난 경기 |
| `/games/:id` | 일시·구장·상대 연락처, 취소, 스코어, 평가, 노쇼 |
| `/me` | 내 정보 수정, 내 팀, 로그아웃 |

### 6.8 배포와 운영
- 테스트는 GitHub Actions(기존 CI)가 하고, 백엔드는 Railway가 `backend/Dockerfile`로 빌드해 실행합니다. 프론트는 Vercel이 배포합니다 `[변경 2026-12-02]`. 배포 시점(GitHub 연결 자동 배포 여부)은 배포 PR에서 정합니다.
- Railway 서비스는 백엔드, MySQL, Redis 세 개입니다. Free 플랜은 월 $1 사용량 한도이고 서비스가 5~10분 동안 외부로 나가는 트래픽이 없으면 잠들며 서비스당 메모리가 0.5GB로 제한됩니다(Railway 문서, 2026-12-02 확인). 스프링 부트에는 빠듯해서 Hobby 플랜(월 $5, 사용량 $5 포함)을 전제로 합니다 `[제안]`. 요금은 서비스를 만들기 전에 다시 확인합니다.
- MySQL 정기 백업(`mysqldump`)은 유지합니다. 방법은 배포 PR에서 정합니다. 첫날 Railway 사용량 알림과 한도를 확인합니다.
- DB와 Redis는 공개 접근(TCP Proxy)을 켜지 않고, 백엔드만 공개 주소를 만듭니다. 작업용 접속이 필요하면 그때 잠깐 켭니다.
- Swagger UI는 운영에서 닫습니다(환경 변수로 `springdoc` 끄기) `[제안]`.
- EC2 이전은 선택입니다. 같은 이미지를 쓰고 환경 변수와 Vercel rewrites 주소만 바꿉니다.

## 7. PR 순서

| PR | 내용 (API와 화면 함께) | 목표 주차 |
|---|---|---|
| 01 | 백엔드 뼈대, 로컬 Compose, 공통 에러, Hello API, 테스트 기반, CI | 1 |
| 02 | 프론트 뼈대, 라우팅, API 클라이언트 | 1 |
| 03 | 백엔드 Dockerfile·Railway 배포(백엔드, MySQL, Redis), Vercel `/api` rewrites 연결 (Vercel 프론트 배포는 완료) `[변경 2026-12-02]` | 05 직후 |
| 04 | 회원·인증 | 2 |
| 05 | 팀 | 3 |
| 06-1 | 구장 테이블, 이름·주소 검색, 상세 조회 `[변경 2026-12-03]` | 4 |
| 06-2 | 공공 구장 수집 스크립트와 시드 마이그레이션 `[변경 2026-12-03]` | 4 |
| 07-1 | 반경 검색과 성능 측정 `[변경 2026-12-03]` | 4 |
| 07-2 | 카카오맵 화면 `[변경 2026-12-03]` | 4 |
| 07-3 | 사설 구장 등록 `[변경 2026-12-03]` | 4 |
| 08 | 모집글 | 5 |
| 09 | 신청·수락과 동시성 (3단계) | 6 |
| 10 | 경기: 목록, 취소, 스코어 | 6~7 |
| 11 | 평가, 노쇼, 평판 | 7 |
| 12 | 성능 측정, N+1 점검, README | 8 |

여유가 있으면 blue/green 배포, 그다음 P1(알림부터)을 진행합니다.

**순서 변경 (2026-11-29):** PR 03 중 Vercel 프론트 배포만 먼저 했고, EC2 배포는 뒤로 미룹니다. PR 04는 `04-1`(API)과 `04-2`(화면)로 나눕니다.

**순서 변경 (2026-12-02):** 배포 주소에는 백엔드가 없어 로그인과 팀 화면이 동작하지 않았습니다. 백엔드 배포는 EC2 대신 Railway로 하고, PR 03의 남은 부분을 PR 05 직후에 `03-1`(컨테이너와 설정)과 `03-2`(Vercel 연결)로 나누어 진행합니다. 이유는 설정 비용입니다. EC2 + Nginx + HTTPS + DuckDNS는 며칠이 걸리지만 Railway는 대시보드 설정으로 끝납니다. AWS 이전은 MVP 이후 선택 사항입니다.

**순서 변경 (2026-12-03):** 구장을 PR 5개로 나눕니다([구장 설계](2026-12-03-stadium-design.md) 4.2). 공공 구장은 서울 축구장 68건 중 쓸 수 있는 40곳 안팎이라 앱 안의 적재 배치 대신 로컬에서 수집해 시드 마이그레이션으로 넣고(6.6의 "배치 적재"를 대체), 운영 서버에는 공공데이터 키를 두지 않습니다. 사설 구장 등록은 지도에서 위치를 찍는 화면과 함께 07-3으로 분리했습니다. 6.2의 `location` 컬럼은 위도·경도 컬럼에서 DB가 만드는 `POINT SRID 4326` 저장 생성 컬럼으로 구현해 공간 타입 라이브러리를 추가하지 않습니다.

## 8. 종원이 준비할 것
계정 생성과 비밀 값 입력은 직접 해야 합니다.

| 시점 | 준비물 |
|---|---|
| PR 01 전 | 로컬 Docker Desktop 실행 |
| PR 03-1 후 | Railway 계정과 결제 수단, GitHub 저장소 연결, 사용량 알림, `JWT_SECRET` 입력 (Vercel은 완료. AWS·EC2·DuckDNS는 이전할 때 준비) |
| PR 06 전 | 공공데이터포털·주소 API 키 |
| PR 07 전 | 카카오 개발자 앱의 JavaScript 키와 도메인 등록 |

## 9. 구현자에게 맡기는 것
라이브러리 세부 버전, 폴더 안의 클래스 구성(기능 단위 패키지 `global, member, team, stadium, post, request, game, review`와 프론트 `pages, api, components, hooks, components/map`은 유지), UI 스타일 도구, DTO와 에러 코드 이름, 경기 방식·비용 분담·실력의 선택 값, 입력 길이 제한, 주기 작업 간격, 테스트 세부 구성.
