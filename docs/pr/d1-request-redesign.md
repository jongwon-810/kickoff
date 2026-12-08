# PR D-1 신청 화면 개편

- 브랜치: `feat/d1-request-redesign` (`main`에서 땄습니다)
- 설계서: [신청 화면 개편 설계](../superpowers/specs/2026-12-07-request-redesign-design.md), 계획서: [D-1 구현 계획](../superpowers/plans/2026-12-07-d1-request-redesign.md)
- 신청 탭을 **경기별 카드**로 바꾸고, 수락된 신청의 `이 경기 보기`가 **그 경기 상세**로 가게 했으며, 신청 탭에는 **시작 전 경기의 신청만** 나오게 했습니다. 디자인 개편의 첫 화면이고 PWA·나머지 탭은 이후입니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 바뀌나

- **`/requests`**: 팀 칩이 없어지고, 내가 팀장·운영진인 모든 팀의 신청이 한 목록에 모입니다. 경기마다 카드 하나(날짜 블록, `우리 팀 vs 상대`, 시각, 구장)이고 머리를 누르면 `/posts/:id`로 갑니다.
  - 받은 신청: 신청 팀 줄에 매너·노쇼 숫자(노쇼 1 이상은 붉은색)를 나란히 두어 비교합니다. **답할(대기 중) 신청이 있는 경기만** 보입니다. 수락하면 경기 화면으로 넘어가고 확정된 경기는 경기 탭에 있으니, 확정·거절된 신청은 화면에서 거릅니다(서버 응답은 그대로). 없으면 `답할 신청이 없어요`와 경기 탭 링크가 나옵니다.
  - 보낸 신청: 대기 중은 카드, 수락됨·거절됨은 한 줄 행입니다(수락 → 그 경기, 거절 → 모집글로 이동). 보내는 쪽은 결과 알림이 없어서 사라지지 않고 남깁니다. 순서는 대기 중 → 수락됨 → 거절됨.
  - 불러오는 중(뼈대), 불러오기 실패(팀별로 따로), 비어 있음, 팀이 없음, 팀원뿐인 상태가 새 모양입니다.
- **모집글 상세**: 신청 영역이 카드 둘(`이 경기에 신청하기`, `이미 보낸 신청`)이고 받은 신청이 카드 하나입니다. 폼 동작·검증은 그대로입니다.
- **확인 패널**: `tone`에 `neutral`(진한 확인 버튼)을 더했습니다. 신청 취소 제목이 `{주최 팀}에 보낸 신청을 취소할까요?`로 모집글 상세에서도 같아졌습니다.

### API (`/api/v1`)

| 경로 | 변경 |
|---|---|
| `GET /teams/{id}/requests`, `GET /teams/{id}/requests/received` | **시작 전인 글(`matchAt > now`)의 신청만** 돌려줍니다. 건수(`totalElements`)와 쪽 나누기도 같은 조건. 정각에 시작하는 글부터 빠집니다 |
| 위 두 개와 `GET /posts/{id}/requests`, `/requests/mine` | 응답 항목에 `gameId`(수락돼 경기가 생겼으면 값, 아니면 null)가 늘었습니다. 신청·거절 응답은 항상 null |

마이그레이션, 새 에러 코드, 새 엔드포인트는 없습니다. `/posts/{id}/requests*`는 시간 조건 없이 그대로입니다.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/.../request/repository/MatchRequestRepository.java` | 두 페이지 조회의 `p.matchAt > :now`(본 쿼리와 `countQuery` 둘 다) |
| 2 | `backend/.../request/service/RequestService.java`의 `withGameIds`, `listForTeam`, `listReceivedForTeam` | `Clock`으로 `now`, 수락된 신청의 글 id를 모아 경기 id를 **한 번에** 읽는 곳 |
| 3 | `GameRepository.findIdsByPostIds`, `RequestView`, `RequestResponse` | 묶음 조회와 응답 모양 |
| 4 | `backend/src/test/.../request/RequestListTest.java` | 시작 전 필터 경계, `gameId`, 조회 횟수 |
| 5 | `frontend/src/api/request.ts`(`useTeamsRequests`), `pages/requestRules.ts` | 팀별 `useQueries`, 정렬 규칙 |
| 6 | `frontend/src/pages/RequestsPage.tsx`, `components/RequestGameCard.tsx`, `ApplicantRow.tsx`, `MatchDateBlock.tsx` | 카드와 상태 화면 |
| 7 | `components/PostApply.tsx`, `PostRequests.tsx`, `ConfirmPanel.tsx`, `index.css`의 `.req-*` | 모집글 상세와 스타일 |

## 문제 → 선택지 → 결정

### 시작 전 경기만 보이게 하는 곳은 서버 조회
- 서버가 최근 50건만 주므로 화면에서 거르면 지난 신청이 자리를 차지해 새 신청이 밀립니다. 그래서 조회 조건에 넣었고 `countQuery`와 쪽 나누기도 맞습니다. 두 엔드포인트의 뜻이 바뀌지만 쓰는 곳은 `/requests` 하나뿐입니다.
- 시작해 버린 글의 대기 신청은 서버가 자동 거절하므로(`PostExpiryService`) 놓친 신청을 따로 보관하는 곳은 만들지 않았습니다.

### `gameId`는 목록마다 한 번의 쿼리
- 카드마다 경기 번호를 찾으면 N+1이 됩니다. 목록의 수락된 신청의 글 id를 모아 `where g.post.id in :postIds` 한 번으로 읽습니다(`game.post_id`는 unique). 수락된 신청이 없으면 쿼리를 내지 않습니다. `수락된_신청이_늘어도_목록_조회_횟수는_늘지_않는다`가 1건과 5건의 `getPrepareStatementCount`가 같음을 확인합니다.

### 팀 칩을 없애고 팀별 요청을 화면에서 합친다
- 경기별 카드의 대진 줄에 이미 우리 팀 이름이 있어 칩이 필요 없습니다. 팀은 많아야 두세 개라 `useQueries`로 팀마다 요청 하나씩 보내고 합칩니다. **한 팀의 요청이 실패해도 나머지 카드는 보이고**, 실패한 팀만 `{팀}의 신청을 불러오지 못했어요` + `다시 시도`로 나옵니다.

### 기존 이름은 되도록 지키고, 시안과 다른 곳은 코드를 따랐습니다
- `취소`·`수락`·`거절`·`신청 취소`, 제목 `받은 신청 N건`은 그대로입니다(`ConfirmPanel`을 경기 화면도 씁니다).
- 서비스는 `Instant.now(clock)`로 시각을 읽습니다. 기존 `requireOpenAndNotStarted`는 `Instant.now()`를 그대로 쓰고 있어 이 PR에서 건드리지 않았습니다.

### 확인하실 것 (설계서 10장)
- 받은 신청에서 확정·거절된 신청을 숨깁니다.
- 시안의 `모집글 삭제`·`수정`은 자리 표시이고 이 PR에서 옮기지 않았습니다.
- 팀원뿐인 화면의 `경기 보러 가기`(→ `/games`) 문구.
- **`ConfirmPanel` `tone="primary"`가 노란 버튼이 되었습니다.** 경기 화면(`GameActions`)의 확인 버튼 세 곳도 같이 노랗게 바뀝니다. 그 화면 개편 때 다시 볼 수 있습니다.

## 테스트

- 백엔드 `RequestListTest`: 시작한 글 제외, 정각 제외·1초 전 포함(받은·보낸), 건수·쪽 나누기, 수락된 신청에만 `gameId`, 글마다 맞는 경기 id, 조회 횟수, 신청·거절 응답의 `gameId`는 null.
- 프론트: `RequestsPage.test.tsx`를 새 구조로 다시 썼고(상태 화면, 정렬, 확정 카드, 팀 둘 합치기, 한 팀만 실패, 확인 패널 셋), `requestRules.test.ts`에 정렬·건수 함수, `ConfirmPanel.test.tsx`에 tone, `PostDetailPage.test.tsx`는 새 문구에 맞췄습니다.
- 화면: 가짜 API로 `/requests`를 390px 폭에서 띄워 받은·보낸 카드를 눈으로 확인했습니다. 실제 백엔드와 붙여 본 것은 아닙니다.
