# 신청 화면 개편 (D-1) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (인라인 실행). 단계는 체크박스(`- [ ]`)로 추적한다. **커밋·푸시는 하지 않는다(종원이 직접 한다).**

**Goal:** `/requests`를 경기별 카드 목록으로 바꾸고, 시작 전 경기의 신청만 서버에서 거르며, 수락된 신청의 `이 경기 보기`가 그 경기 상세로 가게 한다.

**Architecture:** 백엔드는 두 목록 조회에 `matchAt > now`를 넣고 `RequestResponse`에 `gameId`를 더한다(글 id 묶음으로 경기 id를 한 번에 읽음). 프론트는 내 팀들의 요청을 `useQueries`로 합쳐 `groupByPost` 묶음마다 카드 하나를 그린다. 팀 칩과 팀 선택 상태는 없앤다.

**Tech Stack:** Spring Boot 4, JPA, Testcontainers(MySQL) / React, TypeScript, React Query, Vitest, msw.

**Spec:** [2026-12-07-request-redesign-design.md](../specs/2026-12-07-request-redesign-design.md)

## Global Constraints
- 색은 `index.css`의 `:root` 값만 쓴다. 글씨는 `--sub`(#5a6672)보다 연하게 쓰지 않는다. `--field-border`는 테두리·아이콘에만 쓴다.
- 누를 수 있는 것은 높이 44px 이상. `prefers-reduced-motion`을 지킨다.
- 시각 판단은 주입한 `Clock`으로 한다. 기존 에러 형식을 쓴다. 새 라이브러리·마이그레이션·에러 코드·엔드포인트 없음.
- 기존 화면 문구와 버튼 이름(`수락`, `거절`, `취소`, `신청 취소`, `받은 신청 N건`, `경기 보기` 등)은 유지한다.
- `/posts/{id}/requests*`는 시간 조건 없이 그대로 둔다.
- 커밋하지 않는다. PR 문서는 `docs/pr/d1-request-redesign.md`.

## Review Focus
- 정각에 시작하는 글의 신청은 빠지고 1초 전은 나온다 → Task 1.
- 수락된 신청이 아닌 신청, 다른 팀의 신청에는 `gameId`가 null → Task 2.
- 한 팀의 목록 조회만 실패해도 다른 팀 카드는 보인다 → Task 4.
- 일반 팀원뿐인 사용자와 팀 없는 사용자는 서로 다른 안내를 본다 → Task 4.
- 확정된 경기 카드에는 거절된 다른 팀 줄이 나오지 않는다 → Task 4.

## File Structure
| 파일 | 역할 |
|---|---|
| `backend/.../request/repository/MatchRequestRepository.java` | 두 페이지 조회에 `p.matchAt > :now` 조건 |
| `backend/.../game/repository/GameRepository.java` | `findIdsByPostIds` 묶음 조회 |
| `backend/.../request/dto/RequestResponse.java` | `gameId` 필드 |
| `backend/.../request/service/RequestService.java` | `Clock` 주입, `gameIdsByPost` |
| `backend/.../request/controller/RequestController.java` | 목록 응답에 `gameId` 채움 |
| `frontend/src/api/request.ts` | `gameId`, `useRequestsOfTeams` |
| `frontend/src/pages/requestRules.ts` | 카드 묶음 정렬·합산 함수 |
| `frontend/src/components/MatchDateBlock.tsx` (신규) | 날짜 블록 |
| `frontend/src/components/RequestGameCard.tsx` (신규) | 받은·보낸 신청 공통 카드 |
| `ApplicantRow`, `AcceptedNote`, `ConfirmPanel`, `PostApply`, `PostRequests`, `RequestsPage`, `index.css` | 새 모양 |

---

### Task 1: 시작 전 경기의 신청만 조회

**Files:**
- Modify: `backend/src/main/java/com/kickoff/request/repository/MatchRequestRepository.java` (`findPageByApplicantTeamId`, `findPageReceivedByHostTeamId`)
- Modify: `backend/src/main/java/com/kickoff/request/service/RequestService.java` (`Clock` 주입, `listForTeam`, `listReceivedForTeam`)
- Test: `backend/src/test/java/com/kickoff/request/RequestListTest.java`

**Interfaces:**
- Produces: `Page<MatchRequest> findPageByApplicantTeamId(long teamId, Instant now, Pageable)`, `Page<MatchRequest> findPageReceivedByHostTeamId(long teamId, Instant now, Pageable)`. 호출은 서비스에서 `Instant.now(clock)`.

- [ ] **Step 1: 실패하는 테스트** (`RequestListTest`, 기존 도우미 `newPost`, `newRequest`, `clock` 사용)
  - `보낸_신청에는_시작한_글의_신청이_나오지_않는다`: 시각 기준 `clock.instant()`보다 1시간 뒤 글과 1시간 앞 글에 각각 신청 → 응답 `items`는 앞 글 제외, `totalElements`도 1.
  - `정각에_시작하는_글의_신청은_빠지고_1초_전은_나온다`: `matchAt == clock.instant()` 글은 빠지고 `clock.instant().plusSeconds(1)` 글은 나옴(받은·보낸 둘 다).
  - `받은_신청도_시작_전_글만_나오고_건수와_쪽_나누기가_같다`: 지난 글 신청 3건 + 앞 글 신청 2건, `size=1&page=1` → `items` 1건, `totalElements` 2.
  - 기존 테스트가 과거 `matchAt`을 쓰면 시작 전으로 고친다(`inHours(48)` 등).
- [ ] **Step 2:** `cd backend && ./gradlew test --tests "com.kickoff.request.RequestListTest"` → 새 테스트 FAIL
- [ ] **Step 3:** 두 쿼리의 `where`와 `countQuery`에 `and p.matchAt > :now`(countQuery는 `r.post.matchAt > :now`)를 더하고 파라미터 `Instant now` 추가. 서비스에 `Clock` 생성자 주입(`GameService`와 같은 방식), 두 목록 메서드에서 `Instant.now(clock)` 전달.
- [ ] **Step 4:** 같은 명령 → 전부 PASS
- [ ] **Step 5:** 백엔드 전체 `./gradlew test` PASS 확인(다른 테스트가 `Clock`/과거 글에 의존하면 고친다)

### Task 2: 응답에 `gameId`

**Files:**
- Modify: `GameRepository.java`, `RequestResponse.java`, `RequestService.java`, `RequestController.java`
- Test: `RequestListTest.java`

**Interfaces:**
- Produces: `record RequestResponse(..., Long gameId)`; `RequestResponse.from(MatchRequest)`는 `gameId=null`, `from(MatchRequest, Long gameId)` 추가.
- `GameRepository`: `interface PostGame { Long getPostId(); Long getGameId(); }`, `List<PostGame> findIdsByPostIds(Collection<Long> postIds)` (`select g.post.id as postId, g.id as gameId from Game g where g.post.id in :postIds`).
- `RequestService`: `Map<Long, Long> gameIdsByPostId(Collection<MatchRequest> requests)` — 수락된 신청이 하나도 없으면 쿼리를 내지 않고 빈 맵, 있으면 글 id 묶음으로 한 번 조회.

- [ ] **Step 1: 실패하는 테스트**
  - `수락된_신청에는_경기_id가_있고_나머지는_null이다`: 글A(수락, 경기 있음)·글B(대기)·글C(거절) 목록 응답의 `gameId`가 각각 경기 id / null / null.
  - `다른_팀의_수락된_신청에는_그_팀_경기_id가_붙는다`(받은 신청 목록에서 두 글의 경기 id가 서로 바뀌지 않음).
  - `수락된_신청이_늘어도_목록_조회_횟수는_늘지_않는다` (`getPrepareStatementCount`, 기존 4개 조회 테스트와 같은 방식, 1건 vs 5건).
  - `신청과_거절_응답의_gameId는_null이다`.
- [ ] **Step 2:** `./gradlew test --tests "com.kickoff.request.RequestListTest"` → FAIL
- [ ] **Step 3:** 서비스의 네 목록 메서드(`listForPost`, `listMineForPost`, `listForTeam`, `listReceivedForTeam`)가 `MatchRequest` 대신 `gameIdsByPostId` 결과를 컨트롤러에 넘길 수 있게 한다. 구현 선택: 서비스가 `Map<Long,Long>`를 함께 돌려주는 작은 record `RequestView(MatchRequest request, Long gameId)` 목록을 반환하고 컨트롤러는 `RequestResponse.from(view.request(), view.gameId())`로 변환한다(`apply`/`reject`는 기존 `from` 유지).
- [ ] **Step 4:** 같은 명령 PASS, `./gradlew test` 전체 PASS

### Task 3: 프론트 데이터·규칙

**Files:**
- Modify: `frontend/src/api/request.ts`, `frontend/src/pages/requestRules.ts`, `frontend/src/test/requestFixtures.ts`
- Test: `frontend/src/pages/requestRules.test.ts` (신규)

**Interfaces:**
- `MatchRequest.gameId: number | null`; `makeRequest` 기본값 `gameId: null`.
- `useRequestsOfTeams(teamIds: number[])`: `{ received: TeamResult[]; sent: TeamResult[] }`가 아니라, 팀마다 `{ team, received: UseQueryResult<Paged<MatchRequest>>, sent: UseQueryResult<Paged<MatchRequest>> }` 배열(`useQueries`, 키는 기존 `requestKeys.receivedByTeam/forTeam`).
- `requestRules.ts`:
  - `sortReceivedGroups(groups: PostGroup[]): PostGroup[]` — 답할 신청(PENDING 있음) → 확정(ACCEPTED 있음) → 나머지(모두 거절), 각 묶음 `matchAt` 오름차순.
  - `sortSent(requests: MatchRequest[]): MatchRequest[]` — PENDING → ACCEPTED → REJECTED, 각 묶음 `matchAt` 오름차순(취소함 제외).
  - `pendingCount(requests: MatchRequest[]): number`.

- [ ] **Step 1: 실패하는 테스트** `requestRules.test.ts`: 위 세 함수의 정렬 순서와 건수, 같은 글에 PENDING+ACCEPTED가 섞이지 않는다는 가정 없이 ACCEPTED가 있으면 확정으로 분류.
- [ ] **Step 2:** `cd frontend && npx vitest run src/pages/requestRules.test.ts` → FAIL
- [ ] **Step 3:** 타입·훅·함수 구현. 훅은 `useQueries`로 팀 배열을 순회.
- [ ] **Step 4:** 같은 명령 PASS

### Task 4: 신청 탭 화면

**Files:**
- Create: `components/MatchDateBlock.tsx`, `components/RequestGameCard.tsx`
- Modify: `pages/RequestsPage.tsx`, `components/ApplicantRow.tsx`, `components/AcceptedNote.tsx`, `components/ConfirmPanel.tsx`, `index.css`
- Test: `pages/RequestsPage.test.tsx`, `components/ConfirmPanel.test.tsx`

**Interfaces:**
- `MatchDateBlock({ matchAt: string; muted?: boolean })` — 일 숫자와 `12월 토`(KST, `postRules` 재사용).
- `RequestGameCard({ post, requests, mode: 'received' | 'sent', myTeam, canDecide })` — 5.1의 머리·안내 줄·신청 팀 줄·확정 줄.
- `AcceptedNote({ gameId }: { gameId: number | null })` — 있으면 `/games/{gameId}`, 없으면 `/games`.
- `ConfirmPanel` `tone`: `'danger' | 'primary' | 'neutral'`(neutral = 진한 확인 버튼 `secondary`가 아닌 `--ink` 버튼). 기본 `danger` 유지.
- `ApplicantRow`: 신청 시각 줄 제거, 매너·노쇼를 오른쪽 숫자로, 노쇼≥1이면 `--danger`.

- [ ] **Step 1: 실패하는 테스트** (`RequestsPage.test.tsx`를 새 구조로 고침; msw 응답에 `gameId` 포함)
  - `팀이_둘이어도_칩_없이_한_목록에_합쳐진다`(`queryByRole('group', {name:'팀 선택'})` 없음, 두 팀 카드 모두 보임).
  - `한_팀만_실패해도_다른_팀_카드는_보인다`(실패 팀은 `신청을 불러오지 못했어요` + `다시 시도`).
  - `운영진은_안내_줄만_보고_수락_거절_버튼이_없다`.
  - `확정된_경기_카드에는_이_경기_보기가_그_경기로_가고_거절된_팀_줄이_없다`(`href="/games/700"`).
  - `일반_팀원뿐이면_경기_보러_가기를_팀이_없으면_팀_만들기를_보인다`.
  - `불러오는_중에는_status_뼈대를_보이고_빈_목록은_안내와_버튼을_보인다`.
  - 수락·거절·신청 취소 확인 패널 세 가지(이름·버튼 `수락`/`거절`/`신청 취소`, 취소 버튼 `취소`).
  - `받은 신청` 탭의 숫자는 모든 팀 답할 신청 합계.
- [ ] **Step 2:** `npx vitest run src/pages/RequestsPage.test.tsx src/components/ConfirmPanel.test.tsx` → FAIL
- [ ] **Step 3:** 컴포넌트·페이지·CSS 구현. `.team-chips`/`.chip` 중 이 화면만 쓰던 규칙을 지운다(다른 곳 사용 여부는 `grep`으로 확인 후). `REQUEST_PAGE_SIZE` 초과 팀이 있으면 `최근 50건만 보여요`.
- [ ] **Step 4:** 같은 명령 PASS

### Task 5: 모집글 상세의 신청 영역

**Files:**
- Modify: `components/PostApply.tsx`, `components/PostRequests.tsx`, `index.css`
- Test: `pages/PostDetailPage.test.tsx` (기존 테스트가 계속 통과, 필요한 곳만 새 클래스/문구에 맞춤)

**Interfaces:** Consumes `ApplicantRow`, `AcceptedNote`(Task 4). 폼 동작·검증·상태 분기는 그대로이고 카드 모양과 `이미 보낸 신청` 카드 구성만 바꾼다.

- [ ] **Step 1:** `PostDetailPage.test.tsx`를 실행해 현재 통과를 확인하고, 새 모양에서 유지돼야 할 접근 가능한 이름(`이 경기에 신청하기`, `신청하기`, `받은 신청 N건`)을 그대로 단언한다.
- [ ] **Step 2:** 카드 마크업과 CSS 반영(`PostApply`: 신청 폼 카드 + 보낸 신청 카드, `PostRequests`: 카드 하나 안에 `ApplicantRow` 목록).
- [ ] **Step 3:** `npx vitest run src/pages/PostDetailPage.test.tsx` PASS

### Task 6: 전체 검증과 PR 문서

- [ ] `cd backend && ./gradlew test` 전체 PASS
- [ ] `cd frontend && npx vitest run && npm run lint && npm run build` 모두 통과
- [ ] 개발 서버로 `/requests`를 열어 받은·보낸·빈·로딩 상태, 360/390/430px에서 대진 줄 말줄임과 44px 영역을 눈으로 확인
- [ ] `docs/pr/d1-request-redesign.md` 작성(변경 요약, 리뷰 포인트, 테스트 결과). 커밋·푸시는 종원이 한다.

## Self-Review
- 스펙 6.1 → Task 2, 6.2 → Task 1, 5.1~5.3 → Task 4, 5.4 → Task 5, 7(훅·규칙) → Task 3, 8 → 각 Task 테스트. 빠진 항목 없음.
- 시그니처 일치: `gameId`는 `RequestResponse`·`MatchRequest`·`AcceptedNote`에서 모두 `Long`/`number | null`.
- 크기: Task 1·2(백엔드 약 150줄) / Task 3·4(약 450줄) / Task 5 — PR은 하나이되 약 500줄을 크게 넘으면 종원과 나누는 것을 상의한다.
