# PR D-3-4 우리 팀 글 목록

- 브랜치: `feat/d3-posts-redesign`
- 설계서: [모집글 화면 개편 설계](../superpowers/specs/2026-12-08-post-redesign-design.md) 3.3·4, 계획서: [D-3 구현 계획](../superpowers/plans/2026-12-08-d3-posts-redesign.md) 묶음 D
- 모집 탭 위쪽에 `전체 / 우리 팀 글` 탭을 두고, **우리 팀이 올린 글과 받은 신청 수를 한 화면에 모았습니다**(`/posts/mine`). 이를 위해 **새 엔드포인트 하나**(`GET /api/v1/teams/{teamId}/posts`)를 더했고, 신청 탭은 `?post={id}`로 열면 그 글의 카드로 스크롤합니다.
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 바뀌나

### API (`/api/v1`)

| 경로 | 변경 |
|---|---|
| `GET /teams/{teamId}/posts?page=&size=` | **신규.** 그 팀의 팀장·운영진만(로그인 필요). 이 팀이 주최한 글 중 **모집 중(OPEN)** 과 **경기 시작이 30일 안인 마감(CLOSED)** 글을 시작이 이른 순으로 돌려줍니다. 삭제·만료 글은 안 나옵니다 |

응답 항목은 `PostResponse`와 같은 필드(`id`, `status`, `matchAt`, `durationMin`, `format`, `feePolicy`, `note`, `host`, `stadium`)에 `requestCount`(취소를 뺀 받은 신청 수), `pendingCount`(그중 대기 중)를 더한 모양입니다. `canManage`와 `distanceMeters`는 없습니다. 감싸는 모양은 다른 목록과 같은 `PagedResponse`(`items`, `page`, `size`, `totalElements`).

- 권한: 신청 목록 조회(`/teams/{id}/requests/received`)와 같습니다 — 일반 멤버·다른 팀·없는 팀은 `403 FORBIDDEN`, 비로그인은 `401`. 페이지 값이 올바르지 않으면(`page<0`, `size`가 1~50 밖) `400 INVALID_INPUT`.
- 신청 수는 글 id 묶음으로 **한 번에** 세어서(`group by 글, 상태`) 글이 늘어도 조회 횟수가 늘지 않습니다(테스트로 고정).
- 마이그레이션, 새 에러 코드는 없습니다.

### 프론트

- **탭(`PostTabs`)**: 모집 탭 위에 `전체` / `우리 팀 글`. 로그인했고 팀장·운영진인 팀이 있을 때만 보입니다. `우리 팀 글` 옆 숫자는 **답하지 않은 신청의 총 건수**(0이면 없음).
- **우리 팀 글(`MyPostsPage`, `/posts/mine`)**: 내가 팀장·운영진인 모든 팀의 글을 `모집 중`/`마감` 묶음으로 보여 줍니다. 글 카드(`MyPostCard`)의 윗부분은 `/posts/{id}`, 아래 `받은 신청 N건` 줄은 `/requests?post={id}`로 갑니다. 줄 오른쪽은 답하지 않은 신청이 있으면 `답하지 않은 M건`, 없으면 `기다리는 중`(모집 중) / `경기 확정`(마감).
  - 팀마다 요청을 따로 보내서 한 팀이 실패해도 나머지 팀의 글은 보이고, 실패한 팀만 `다시 시도`합니다. 글이 없으면 `올린 글이 없어요` + 글쓰기, 팀이 없거나 팀원뿐이면 각각 안내.
- **신청 탭**: `/requests?post=7`로 열면 받은 신청 탭에서 그 글의 카드(`id="req-post-7"`)로 한 번만 스크롤합니다(모션 줄이기면 부드럽게 가지 않음). 그 글에 답할 신청이 없으면 아무 일도 없습니다. 모집글 상세의 `받은 신청` 요약(D-3-2)도 이 주소로 연결됩니다.
- **헤더**: 제목과 글쓰기 버튼을 `PostsHeader`로 빼서 두 화면이 같이 씁니다.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `backend/.../post/repository/MatchPostRepository.java` `findPageByHostTeamId` | 모집 중 + 30일 안 마감 조건(본 쿼리와 `countQuery` 둘 다) |
| 2 | `backend/.../request/repository/MatchRequestRepository.java` `countByPostIds` | 글·상태별 묶음 집계, 취소 제외 |
| 3 | `backend/.../post/service/PostService.java` `listForTeam`, `TeamPostView` | 권한 확인, 페이지 검사, 건수 합치기 |
| 4 | `backend/.../post/controller/TeamPostController.java`, `dto/TeamPostResponse.java` | 경로와 응답 모양 |
| 5 | `backend/src/test/.../post/TeamPostListTest.java` | 권한, 30일 경계, 건수, 다른 팀 안 섞임, 조회 횟수 |
| 6 | `frontend/src/api/post.ts` `useTeamsPosts`, `pages/postRules.ts` `groupMyPosts`·`receivedSummary` | 팀별 조회, 묶음·문구 규칙 |
| 7 | `frontend/src/pages/MyPostsPage.tsx`, `components/MyPostCard.tsx`, `PostTabs.tsx`, `pages/useManagedTeamPosts.ts` | 화면 |
| 8 | `frontend/src/pages/HomePage.tsx`, `router.tsx` | 탭 연결, `/posts/mine` 라우트 |
| 9 | `frontend/src/pages/RequestsPage.tsx`, `components/RequestGameCard.tsx` | `?post=` 스크롤 |
| 10 | `MyPostsPage.test.tsx`, `HomePage.test.tsx`(`우리 팀 글 탭`), `RequestsPage.test.tsx`(`우리 팀 글에서 바로 오기`) | 테스트 |

## 확인한 것

- `npx vitest run` 전체 통과, `npm run build` 통과.
- 백엔드: `TeamPostListTest` 7개 통과. 전체 테스트 결과는 아래 "남은 일" 참고.
- `/posts/mine`은 로그인한 팀장·운영진만 볼 수 있어서 브라우저로 직접 보지는 못했습니다.

## 확인해 주세요

- **마감 글을 30일**까지 보여 주는 기준(경기 시작 시각부터)과 삭제·만료 글을 빼는 것.
- 탭 옆 숫자가 `글 수`가 아니라 **답하지 않은 신청 총 건수**인 것(시안은 글 수였습니다).
- 팀마다 첫 50건만 불러오는 것(넘으면 `최근 50건만 보여요.`).
- 팀장이 아니라 **운영진도** 이 목록을 볼 수 있습니다(수락·거절은 여전히 팀장만).

## 제안 커밋 메시지

```
feat: 우리 팀 글 목록과 신청 탭 바로가기

- GET /teams/{teamId}/posts: 팀장·운영진이 우리 팀 글과 받은 신청 수를 모아 봄(모집 중 + 30일 안 마감)
- 모집 탭에 전체/우리 팀 글 탭과 /posts/mine 화면 추가
- 신청 탭을 ?post=ID로 열면 그 글의 카드로 스크롤
```
