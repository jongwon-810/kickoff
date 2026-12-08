# 모집 탭 개편 (D-3) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (인라인 실행). 단계는 체크박스(`- [ ]`)로 추적한다. **커밋·푸시는 하지 않는다(종원이 직접 한다).** 아래 네 묶음(A~D)은 각각 하나의 PR 단위다. 한 묶음이 끝나면 멈추고, 종원이 읽고 커밋한 뒤 다음 묶음을 시작한다.

**Goal:** 모집 목록·상세·글쓰기를 새 시안대로 바꾸고, 글을 관리하는 길(우리 팀 글 목록, 받은 신청 요약, `⋯` 메뉴)을 신청하는 길과 나눈다.

**Architecture:** 화면 규칙(상대일, 이니셜, 날짜 묶음, 기록 칩, 신청 상태 판단, 스테퍼)은 `postRules.ts`/`applyRules.ts`의 순수 함수로 두고 단위 테스트한다. 컴포넌트는 그 결과만 그린다. 백엔드는 `GET /teams/{teamId}/posts` 하나만 더한다(신청 건수는 글 id 묶음으로 한 번에 센다).

**Tech Stack:** Spring Boot 4, JPA, Testcontainers(MySQL) / React, TypeScript, React Query, Vitest, msw.

**Spec:** [2026-12-08-post-redesign-design.md](../specs/2026-12-08-post-redesign-design.md)

## Global Constraints
- 색은 `index.css`의 `:root` 값만 쓴다. 노란색(`--yellow`, `--yellow-soft`)은 바탕으로만 쓰고, 글씨는 `--sub`(#5a6672)보다 연하게 쓰지 않는다. 한 카드에서 노란색은 비용 칩 하나만 쓴다.
- 누를 수 있는 것은 높이 44px 이상. 글씨는 12px 이상. `prefers-reduced-motion`을 지킨다.
- 날짜·시각 계산은 한국 시간(UTC+9)이고, "지금"은 인자로 받는다(`now: Date`).
- 기존 에러 형식·문구를 쓴다. 새 라이브러리·마이그레이션·에러 코드 없음.
- 기존 화면 문구와 버튼 이름(`신청하기`, `신청 취소`, `수락`, `거절`, `삭제`, `수정`, `올리기`, `저장` 등)은 유지한다. 카드의 링크 이름에는 팀 이름이 그대로 들어 있어야 한다.
- 커밋하지 않는다. PR 문서는 묶음마다 `docs/pr/d3-N-*.md`.

## Review Focus
- 자정 직전·직후의 한국 시간 경계에서 상대일이 어긋나지 않는다 → Task 1.
- 거리순·매너순에서는 날짜로 묶지 않아 정렬이 깨지지 않고, 카드에 날짜가 보인다 → Task 3.
- 이름이 `FC`뿐이거나 영문뿐인 팀도 이니셜이 비지 않는다 → Task 1.
- 로그인 전·마감·팀 없음·일반 멤버·거절됨 상태에서 신청 버튼이 잘못 눌리지 않는다 → Task 4.
- 우리 팀 글 상세에서 받은 신청 수가 취소한 신청을 세지 않는다 → Task 6, 9.
- 다른 팀의 글 목록을 일반 멤버나 외부인이 못 본다 → Task 9.
- 글이 많아져도 우리 팀 글 목록의 조회 횟수가 늘지 않는다 → Task 9.

## File Structure
| 파일 | 역할 |
|---|---|
| `frontend/src/pages/postRules.ts` | 상대일, 이니셜, 날짜 묶음, 기록·매너 칩, 스테퍼 규칙 |
| `frontend/src/pages/applyRules.ts` (신규) | 신청 영역의 상태 판단 `deriveApplyState` |
| `frontend/src/components/PostCard.tsx` | 목록 카드 |
| `frontend/src/components/PostHero.tsx`, `PostHostCard.tsx` (신규) | 상세의 경기 정보 카드, 주최 팀 카드 |
| `frontend/src/components/ApplyBar.tsx`, `ApplySheet.tsx` (신규) | 하단 고정 신청 영역, 신청 시트 (`PostApply.tsx`를 대체) |
| `frontend/src/components/PostManageMenu.tsx`, `ReceivedSummary.tsx` (신규) | `⋯` 메뉴, 받은 신청 요약 (`PostRequests.tsx` 대체) |
| `frontend/src/components/PostPreview.tsx`, `DurationStepper.tsx` (신규) | 글쓰기 미리보기, 진행 시간 스테퍼 |
| `frontend/src/pages/MyPostsPage.tsx`, `frontend/src/api/post.ts` | 우리 팀 글 목록, `useTeamPosts` |
| `backend/.../post/controller/PostController.java` 외 | `GET /teams/{teamId}/posts` |
| `frontend/src/index.css`, `router.tsx`, 각 `*.test.tsx` | 새 모양, 라우트, 테스트 |

---

# 묶음 A: 목록과 카드 (PR D-3-1, 프론트만)

### Task 1: 화면 규칙 함수

**Files:**
- Modify: `frontend/src/pages/postRules.ts`
- Test: `frontend/src/pages/postRules.test.ts` (없으면 신규)

**Interfaces:**
- Produces:
  - `teamInitial(name: string): string`
  - `relativeDayLabel(matchIso: string, now: Date): string` — `'오늘' | '내일' | '모레' | 'D-n'`(n≥3), 지난 날짜는 `''`
  - `formatMatchDate(iso: string): string` — `12월 9일 수요일`
  - `groupPostsByDay(posts: Post[]): { date: string; label: string; posts: Post[] }[]` — 입력 순서를 지키고, 이어진 같은 한국 시간 날짜끼리 묶는다
  - `mannerChip(score: number | null): string` — `매너 4.6` / `매너 평가 전`
  - `recordChip(host: Pick<PostHost, 'noShowCount' | 'lateCancelCount'>): { text: string; warn: boolean }`

- [ ] **Step 1: 실패하는 테스트**
  - `teamInitial`: `'FC 번개'→'번'`, `'번개FC'→'번'`, `'새벽FC'→'새'`, `'  fc 번개'→'번'`, `'Alpha FC'→'A'`, `'FC'→'F'`, `''→''`.
  - `relativeDayLabel`(now = `2026-12-08T03:00:00Z`, 한국 12/8 12:00): 같은 날 `2026-12-08T14:59:00Z`(한국 23:59) → `오늘`; `2026-12-08T15:00:00Z`(한국 12/9 00:00) → `내일`; 12/10 → `모레`; 12/13 → `D-5`; 12/7 → `''`. now를 `2026-12-08T14:59:00Z`로 바꾸면 한국 12/8 23:59이므로 `2026-12-08T15:00:00Z` 글은 `내일`.
  - `formatMatchDate('2026-12-09T05:08:00Z') === '12월 9일 수요일'`.
  - `groupPostsByDay`: 12/9 두 글, 12/13 한 글 → 묶음 둘, 첫 묶음 `label '12월 9일 수요일'`, 두 글. 12/9, 12/13, 12/9 순서면 묶음이 셋(순서 유지). 빈 배열 → `[]`.
  - `mannerChip(4.6)==='매너 4.6'`, `mannerChip(null)==='매너 평가 전'`. `recordChip({0,0})` → `{ text:'노쇼·당일 취소 없음', warn:false }`, `{1,0}` → `{ text:'노쇼 1 · 당일 취소 0', warn:true }`, `{0,2}` → `{ text:'노쇼 0 · 당일 취소 2', warn:true }`.
- [ ] **Step 2:** `cd frontend && npx vitest run src/pages/postRules.test.ts` → FAIL
- [ ] **Step 3:** 기존 `kst()`와 `WEEKDAYS`를 쓴다. 상대일은 두 시각의 한국 시간 **날짜**(자정 기준)를 `Date.UTC(y,m,d)`로 바꿔 일 수 차이를 센다. `teamInitial`은 `/fc/gi`를 지우고 trim한 뒤 첫 글자(`Array.from`으로 자르고), 비면 원래 이름(trim)의 첫 글자.
- [ ] **Step 4:** 같은 명령 → PASS

### Task 2: 목록 카드

**Files:**
- Modify: `frontend/src/components/PostCard.tsx`, `frontend/src/index.css`(`.post-card*` 규칙 교체)
- Test: `frontend/src/components/PostCard.test.tsx`

**Interfaces:**
- Consumes: Task 1의 `teamInitial`, `mannerChip`, `recordChip`, `durationLabel`(기존), `formatDuration`(기존), `FEE_LABELS`, `formatDistance`.
- Produces: `PostCard({ post, mine?: boolean, showDate?: boolean })`. 카드는 하나의 `<a>`이고 `href="/posts/{id}"`.

- [ ] **Step 1: 테스트 고치기·추가**
  - 기존 `팀과 경기 정보를 한눈에 …`: 링크 텍스트에 `번개FC`, `06:00`, `– 08:00`, `2시간`, `손기정체육공원`, `1.5km`, `반반`, `매너 4.6`, `노쇼 1 · 당일 취소 2`가 있다(기존 `12/6 일 06:00 – 08:00` 단언은 지운다).
  - `평가가 없는 팀은 점수 대신 안내를 보여 준다`: `매너 평가 전`. 기준 위치가 없으면 `km` 없음(유지).
  - 새: 노쇼·당일 취소가 모두 0이면 `노쇼·당일 취소 없음`, 하나라도 있으면 그 칩에 붉은 표시(`data-warn="true"`).
  - 새: `mine`이면 `우리 팀`이 보이고 아니면 없다. `showDate`이면 `12/6 일`이 보이고 아니면 없다.
  - 새: 이니셜 원은 스크린 리더에 읽히지 않는다(`aria-hidden`), 링크 이름은 `번개FC`를 포함한다.
- [ ] **Step 2:** `npx vitest run src/components/PostCard.test.tsx` → FAIL
- [ ] **Step 3:** 시안의 카드 구조(시각 줄 / 이니셜+팀 / 구장 판 / 기록 칩 둘)로 다시 쓴다. 클래스는 `post-card`, `post-card-time`, `post-card-end`, `post-card-fee`, `post-card-team`, `post-card-initial`, `post-card-mine`, `post-card-place`, `post-card-chips`, `record-chip[data-warn]`. 이니셜 원은 진한 바탕(`--ink`)+흰 글씨, 매너 칩은 회색(`--line`), 비용 칩만 `--yellow-soft`.
- [ ] **Step 4:** 같은 명령 PASS

### Task 3: 홈 목록의 묶음과 우리 팀 표시

**Files:**
- Modify: `frontend/src/pages/HomePage.tsx`, `frontend/src/index.css`
- Test: `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `groupPostsByDay`, `relativeDayLabel`, `PostCard`, `useMyTeams`, `useSession`.
- Produces: `PostList`가 시간순이면 묶음(머리 `<h2>`: 날짜, 상대일 칩, `N개`)으로, 아니면 평평한 목록(`showDate`)으로 그린다.

- [ ] **Step 1: 실패하는 테스트**(기존 파일에 추가, 기존 로그인 도우미 방식 사용)
  - `시간순이면 날짜별로 묶어 머리를 보여 준다`: 서로 다른 두 날짜 글 → 제목(h2) 둘, 각각 `N개`. 상대일 칩 글자는 `relativeDayLabel(…, new Date())`의 결과와 같다.
  - `거리순이면 묶지 않고 카드에 날짜를 보여 준다`: 필터에서 `거리순`을 고르면 h2가 없고 카드에 `12/6 일`이 있다.
  - `내 팀이 올린 글에는 우리 팀 칩이 붙는다`: 로그인 + 내 팀 목록에 `host.id`가 있으면 `우리 팀`, 로그아웃이면 없고 `/members/me/teams`를 부르지 않는다.
  - 기존 테스트는 링크 이름 정규식 `/번개FC/`로 계속 통과해야 한다.
- [ ] **Step 2:** `npx vitest run src/pages/HomePage.test.tsx` → FAIL
- [ ] **Step 3:** `HomePage`에서 `useSession() === 'authenticated'`일 때만 `useMyTeams({ enabled: true })`로 내 팀 id 집합을 만들어 `PostList`에 내려 준다. 한 번 만든 `now`는 `useState(() => new Date())`로 고정한다. 날짜 묶음 머리 문구와 `PageHeader`는 그대로 둔다.
- [ ] **Step 4:** `npx vitest run` 전체 PASS, `npm run build` 통과, 브라우저로 목록·카드를 직접 확인한다(스크린샷).

### Task 4(A 마무리): PR 문서
- [ ] `docs/pr/d3-1-post-list.md`를 쓴다(무엇이 바뀌나, 읽는 순서, 제안 커밋 메시지).

---

# 묶음 B: 상세와 신청 (PR D-3-2, 프론트만)

### Task 5: 신청 상태 판단

**Files:**
- Create: `frontend/src/pages/applyRules.ts`
- Test: `frontend/src/pages/applyRules.test.ts`

**Interfaces:**
- Produces:
```ts
export type ApplyState =
  | { kind: 'login' } | { kind: 'closed' }
  | { kind: 'no-team' } | { kind: 'members-only' }
  | { kind: 'can-apply'; teams: MyTeam[] }
  | { kind: 'sent'; request: MatchRequest }          // 대기 중
  | { kind: 'accepted'; request: MatchRequest }
  | { kind: 'rejected'; request: MatchRequest }
  | { kind: 'hidden' }                                 // 주최 팀만 속함, 마감인데 낸 신청 없음
export function deriveApplyState(input: {
  post: Post; authenticated: boolean; myTeams: MyTeam[]; mine: MatchRequest[]
}): ApplyState
```
- 우선순위: 로그인 전 → (로그인 후) 수락된 신청 `accepted` → 대기 중 `sent` → 거절 `rejected`(취소한 신청은 없는 것으로) → 마감 `closed`(낸 신청 없음; 주최 팀 쪽이면 `hidden`) → 신청 가능한 팀이 있으면 `can-apply`(주최 팀이 아니고 팀장·운영진인 팀 중 아직 신청 안 한 팀) → 팀이 하나도 없으면 `no-team` → 그 외 주최 팀 쪽이면 `hidden`, 아니면 `members-only`.

- [ ] **Step 1: 실패하는 테스트** — 위 표의 여덟 상태를 각각 한 케이스로, 그리고: 취소한 신청만 있으면 다시 `can-apply`; 주최 팀의 운영진이 다른 팀의 팀장이면 `can-apply`(teams는 그 팀만); 거절된 팀 하나와 아직 안 낸 다른 팀이 있으면 `can-apply`(`teams`에 거절된 팀 제외).
- [ ] **Step 2:** `npx vitest run src/pages/applyRules.test.ts` → FAIL
- [ ] **Step 3:** 기존 `PostApply.tsx`의 `candidates`/`sent`/`available` 계산을 그대로 옮긴다(`isManager`는 `requestRules.ts`).
- [ ] **Step 4:** PASS

### Task 6: 상세 화면 조립

**Files:**
- Create: `PostHero.tsx`, `PostHostCard.tsx`, `ApplyBar.tsx`, `ApplySheet.tsx`, `ReceivedSummary.tsx`, `PostManageMenu.tsx`
- Modify: `PostDetailPage.tsx`, `router.tsx`(`posts/:postId`에 `handle: { hideNav: true }`), `index.css`
- Delete: `PostApply.tsx`, `PostRequests.tsx`(`ApplicantRow`, `AcceptedNote`는 신청 탭에서 쓰므로 남긴다)
- Test: `PostDetailPage.test.tsx`(고침), `ReceivedSummary`/`ApplyBar` 단위 테스트는 같은 파일의 describe로

**Interfaces:**
- Consumes: Task 1, 5의 함수, `useMyPostRequests`, `usePostRequests`, `useApply`, `useCancelRequest`, `useDeletePost`, `ConfirmPanel`.
- Produces: `ApplyBar({ post })`(하단 고정, 상태별 모양은 설계 3.2의 표), `ApplySheet({ post, teams, onClose })`(`role="dialog"`, Esc로 닫힘, 신청하면 닫힘), `ReceivedSummary({ post })`(`받은 신청 N건` + `답하지 않은 M건`, 링크 `/requests?post={id}`), `PostManageMenu({ post })`(`⋯` 버튼 `aria-label="글 관리 메뉴"`, 메뉴 항목 `글 수정`(링크), `글 삭제`(확인 패널 `모집글을 삭제할까요?`)).

- [ ] **Step 1: 테스트 고치기·추가**
  - 유지(동작 같음): 평판·경기 정보, 평가 없음 안내, 메모 없으면 안 그림, 없는 글/잘못된 번호, 불러오기 실패·재시도, 삭제된 글, 마감 안내, 신청 폼의 검증·서버 오류·취소·거절 문구. 신청 폼은 `신청하기` 버튼을 눌러 연 시트 안에서 한다(`within(screen.getByRole('dialog'))`).
  - 새: 상태별 하단 영역 — 로그인 전 `로그인하고 신청하기`(로그인으로 가고 돌아올 `state.from`), 대기 중 `신청 취소`(확인 뒤 취소), 수락됨 `경기 보기`(`/games/{gameId}`), 거절됨 `이 글에는 다시 신청할 수 없어요.`, 마감 `신청할 수 없어요`(비활성), 팀 없음 `팀 만들기`, 일반 멤버 안내.
  - 새: 우리 팀 글이면 `받은 신청` 목록은 없고 요약 줄만 있다(`받은 신청 2건`, `답하지 않은 1건`, 취소한 신청은 세지 않음, 링크 `/requests?post=ID`). 관리 못 하는 사람에게는 `글 관리 메뉴`가 없다.
  - 새: `글 관리 메뉴`에서 `글 수정`(수정 화면 링크), `글 삭제`(확인 → 삭제 → 홈; 취소하면 그대로; 실패하면 이유 표시). 기존 삭제 테스트를 이 흐름으로 옮긴다.
  - 지우기: `모집글 상세 - 받은 신청` describe의 수락·거절 흐름 테스트는 신청 탭 테스트(`RequestsPage.test.tsx`)에 이미 있는지 확인하고, 없는 케이스만 거기로 옮긴다.
  - 하단 메뉴가 없다(`screen.queryByRole('navigation', { name: '주 메뉴' })`).
- [ ] **Step 2:** `npx vitest run src/pages/PostDetailPage.test.tsx` → FAIL
- [ ] **Step 3:** 시안 3·4·5·8번대로 구현. `PostHero`는 `relativeDayLabel`, `formatMatchDate`, `formatDuration`을 쓰고 구장 판의 거리는 `distanceMeters`가 있을 때만(상세 응답에는 없으므로 지금은 주소만; 거리는 보여 주지 않는다 `[제안]`). 시안의 지도 자리표시는 쓰지 않고 기존 `StadiumMap`을 그대로 둔다. 시트는 포커스를 첫 입력에 두고 닫으면 `신청하기` 버튼으로 돌려준다.
- [ ] **Step 4:** `npx vitest run` 전체 PASS, `npm run build`, 브라우저로 상태별 화면 확인(스크린샷).
- [ ] **Step 5:** PR 문서 `docs/pr/d3-2-post-detail.md`.

---

# 묶음 C: 글쓰기·수정 (PR D-3-3, 프론트만)

### Task 7: 폼 규칙과 스테퍼

**Files:**
- Modify: `postRules.ts`
- Test: `postRules.test.ts`

**Interfaces:**
- Produces: `stepDuration(minutes: number, delta: 1 | -1): number`(30분씩, 60~180으로 자름), `FEE_HINTS: Record<FeePolicy, string>`(설계 3.4의 문구), `previewSummary(values: Pick<PostFormValues,'date'|'time'|'durationMin'>): { dateLabel: string; start: string; end: string } | null`(날짜·시간이 비면 `null`; 자정을 넘기면 `end`는 다음 날 시각 그대로).

- [ ] **Step 1: 실패하는 테스트** — `stepDuration(120,1)===150`, `(60,-1)===60`, `(180,1)===180`, `(150,-1)===120`; `FEE_HINTS`는 네 정책 모두 비어 있지 않다; `previewSummary({date:'2026-12-13',time:'06:00',durationMin:120})`는 `{ dateLabel:'12월 13일 일요일', start:'06:00', end:'08:00' }`, 날짜가 비면 `null`, `23:00`+120분은 `end '01:00'`.
- [ ] **Step 2~4:** 실행 → FAIL → 구현 → PASS (`kst`/`clock` 재사용)

### Task 8: 폼 화면

**Files:**
- Create: `PostPreview.tsx`, `DurationStepper.tsx`
- Modify: `PostFormPage.tsx`, `index.css`
- Test: `PostFormPage.test.tsx`

**Interfaces:**
- Consumes: Task 7, `StadiumSelect`(기존).
- Produces: `PostPreview({ hostName, date, time, durationMin, feePolicy, stadiumName })`, `DurationStepper({ value, onChange })`(`−`: `aria-label="30분 줄이기"`, `+`: `30분 늘리기`, 값은 `<output>`).

- [ ] **Step 1: 테스트 고치기·추가**
  - 기존 테스트의 진행 시간 선택(`selectOptions`)을 `+` 클릭으로 바꾼다(기본 2시간에서 `+` 한 번 → `2시간 30분`, 보내는 `durationMin` 150).
  - 새: 미리보기 카드가 입력에 따라 바뀐다(구장을 고르면 이름, 날짜·시간을 넣으면 `06:00 – 08:00`; 비어 있으면 `날짜와 시간을 정해 주세요`). 비용 칩을 누르면 그 설명이 보인다. 스테퍼는 60분·180분에서 더 못 간다(버튼 비활성).
  - 유지: 검증 문구(`팀을 골라 주세요.`, `날짜와 시간을 정해 주세요.`, `지난 시간은 고를 수 없어요.`, `구장을 골라 주세요.`, 메모 200자), 서버 오류 표시, 수정 화면(주최 팀 고정, `저장`).
- [ ] **Step 2~4:** FAIL → 시안 6번대로 구현(행 목록: 주최 팀·날짜·시작 시간·진행 시간, 구장 카드는 기존 `StadiumSelect`를 감싼다) → `npx vitest run`, `npm run build`, 브라우저로 확인.
- [ ] **Step 5:** PR 문서 `docs/pr/d3-3-post-form.md`.

---

# 묶음 D: 우리 팀 글 목록 (PR D-3-4, 백엔드 + 프론트)

### Task 9: `GET /teams/{teamId}/posts`

**Files:**
- Modify: `backend/.../post/repository/MatchPostRepository.java`(또는 쿼리 저장소), `post/service/PostService.java`, `post/controller/PostController.java`(또는 팀 컨트롤러 옆의 새 경로), `post/dto/`
- Create: `post/dto/TeamPostResponse.java`
- Test: `backend/src/test/java/com/kickoff/post/TeamPostListTest.java`

**Interfaces:**
- Produces: `record TeamPostResponse(PostResponse post, long requestCount, long pendingCount)`를 JSON으로 펼친 응답(`PostResponse` 필드 + `requestCount`, `pendingCount`), `PagedResponse`. 쿼리: 이 팀이 주최한 글 중 `status = OPEN`, 또는 `status = CLOSED`이면서 `matchAt >= now - 30일`. 정렬은 `matchAt` 오름차순. 신청 건수는 글 id 묶음으로 한 번에 센다(`select r.post.id, r.status, count(r) … group by`), 취소(`CANCELED`) 신청은 `requestCount`에 넣지 않는다.

- [ ] **Step 1: 실패하는 테스트**(`PostTestSupport`, 기존 팀·글·신청 도우미 사용)
  - `팀장과_운영진은_팀의_모집_중_글을_본다`, `마감된_글은_30일_안만_나오고_삭제_만료_글은_나오지_않는다`
  - `글마다_신청_수와_답하지_않은_신청_수가_붙고_취소한_신청은_세지_않는다`
  - `일반_멤버와_다른_팀과_로그인하지_않은_사용자는_볼_수_없다`(신청 목록 조회와 같은 상태 코드·에러)
  - `글이_늘어도_조회_횟수는_늘지_않는다`(`getPrepareStatementCount`, 1건 vs 5건)
  - `다른_팀의_글은_섞이지_않는다`
- [ ] **Step 2:** `cd backend && ./gradlew test --tests "com.kickoff.post.TeamPostListTest"` → FAIL
- [ ] **Step 3:** 권한 확인은 `RequestService.listReceivedForTeam`이 쓰는 방법과 같게 한다(같은 서비스 메서드가 있으면 재사용). 응답 변환에서 글마다 신청을 따로 세지 않는다.
- [ ] **Step 4:** PASS, `./gradlew test` 전체 PASS.

### Task 10: 우리 팀 글 화면

**Files:**
- Modify: `frontend/src/api/post.ts`(`useTeamPosts`, `TeamPost` 타입), `router.tsx`(`posts/mine`, RequireAuth, 하단 메뉴 유지), `HomePage.tsx`(탭), `index.css`
- Create: `frontend/src/pages/MyPostsPage.tsx`
- Test: `MyPostsPage.test.tsx`(신규), `HomePage.test.tsx`

**Interfaces:**
- Consumes: Task 9의 API, `useMyTeams`.
- Produces: `useTeamPosts(teamId: number)` → `Paged<TeamPost>`, `TeamPost = Post & { requestCount: number; pendingCount: number }`. `/posts/mine`는 내가 팀장·운영진인 모든 팀의 글을 `useQueries`로 합쳐 `matchAt` 순으로, `모집 중`/`마감` 묶음으로 보인다(`useTeamsRequests`와 같은 방식, 한 팀이 실패해도 나머지는 보임).

- [ ] **Step 1: 실패하는 테스트**
  - 홈 위쪽에 `전체`(눌림) / `우리 팀 글` 탭이 있고(로그인했을 때만 `우리 팀 글`이 보임), `우리 팀 글`은 `/posts/mine`으로 간다. 탭 옆 숫자는 답하지 않은 신청 총 건수이고 0이면 없다.
  - `/posts/mine`: 묶음 `모집 중`/`마감`, 카드 윗부분은 `/posts/{id}`, 버튼 줄 `받은 신청 3건`(답하지 않은 2건이 있으면 `답하지 않은 2건` 칩, 없으면 `기다리는 중`/마감이면 `경기 확정`)은 `/requests?post={id}`. 글이 없으면 `올린 글이 없어요` + 글쓰기 링크. 팀이 없거나 일반 멤버뿐이면 각각 안내. 한 팀 조회 실패 시 그 팀만 오류 카드와 `다시 시도`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS, `npm run build`, 브라우저 확인.

### Task 11: 신청 탭이 글로 바로 간다

**Files:**
- Modify: `frontend/src/pages/RequestsPage.tsx`, `RequestGameCard.tsx`(섹션에 `id={`req-post-${post.id}`}`)
- Test: `RequestsPage.test.tsx`

- [ ] **Step 1: 실패하는 테스트** — `/requests?post=7`로 열면 `받은 신청` 탭이 선택돼 있고 글 7의 카드가 화면에 들어온다(`scrollIntoView` 호출을 `vi.fn`으로 확인). `post`가 없는 글이면 아무 일도 없다. 보낸 신청 탭은 건드리지 않는다.
- [ ] **Step 2~4:** FAIL → `useSearchParams`로 읽고, 데이터가 다 온 뒤 한 번만 스크롤(`useEffect`, `prefers-reduced-motion`이면 `behavior: 'auto'`) → PASS.
- [ ] **Step 5:** `npm run build`, 전체 테스트, PR 문서 `docs/pr/d3-4-my-posts.md`.
