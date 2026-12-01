# PR 05-2 팀 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 화면에서 팀을 만들고, 초대 코드로 가입하고, 팀 상세와 내 정보의 내 팀을 볼 수 있게 한다.

**Architecture:** 팀 API 호출과 조회 키는 `src/api/team.ts` 한 곳에 둔다. 팀이 바뀌는 요청(만들기, 가입)이 성공하면 `['teams']`로 시작하는 조회를 모두 다시 불러온다. 팀 상세는 누구나 열 수 있고, 로그인한 회원의 내 팀 목록에 그 팀이 있을 때만 명단과 초대 코드를 요청한다. 계정이 바뀔 때의 캐시 초기화는 기존 `SessionSync`가 맡는다.

**Tech Stack:** 기존 그대로(React, React Router, React Query, axios, msw). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-01-team-design.md` (5.1~5.4, 6.2, 7, 9). API 응답은 `docs/pr/05-1-team-api.md`와 `backend/src/main/java/com/kickoff/team/dto/`. 모양은 `docs/superpowers/specs/2026-11-30-design-basics-design.md`와 시안의 `TeamStart`, `Me` 화면.

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 현재 브랜치가 `feat/05-2-team-screens`인지 확인만 한다.
- 서버 통신은 `src/api`에만 둔다. 백엔드는 바꾸지 않는다.
- 색은 `index.css`의 CSS 변수만 쓴다. 옐로는 바탕색으로만 쓴다.
- 화면 문구·주석·문서는 한국어. 모바일 폭 우선, 일반 CSS.
- 입력 규칙은 서버와 같다: 팀 이름은 앞뒤 공백 제거 후 2~20자, 지역은 서울 25개 구 중 하나를 `"서울 마포구"` 형식으로, 실력은 `BEGINNER`·`INTERMEDIATE`·`ADVANCED`.
- 표시 이름: 실력 초급·중급·상급, 역할 `LEADER` 팀장·`MANAGER` 운영진·`MEMBER` 멤버.
- 가입 직후 팀 화면으로 보내지 않는다. 첫 화면은 계속 모집글이다.
- 범위 밖: 팀 정보 수정, 역할 변경, 위임, 탈퇴, 추방, 코드 재발급(05-3·05-4), 매너 점수·전적.
- 직접 작성한 제품 코드(테스트 제외) 약 500줄 이내.

## Review Focus

1. 틀린 초대 코드, 이미 가입한 팀의 코드: 서버 문구를 보여 주고 화면과 입력 값을 그대로 둔다 (Task 3)
2. 전화번호 저장은 됐는데 팀 만들기가 실패: 문구를 보여 주고, 다시 누르면 번호를 다시 저장하지 않고 팀만 만든다 (Task 4)
3. 로그아웃하거나 다른 계정으로 바뀐 뒤 이전 회원의 팀, 명단, 초대 코드가 보이지 않는다 (Task 1, 2)
4. 비로그인이거나 팀원이 아닌 사람이 팀 상세를 열면 명단·코드 요청 자체를 보내지 않는다 (Task 2)
5. 버튼을 빠르게 두 번 눌러도 가입·만들기 요청은 한 번 (Task 3, 4)

---

### Task 1: 팀 API와 내 정보의 내 팀

**Files:**
- Create: `frontend/src/api/team.ts`, `frontend/src/pages/teamRules.ts`, `frontend/src/components/MyTeams.tsx`
- Modify: `frontend/src/pages/MePage.tsx`, `frontend/src/index.css`, `frontend/src/router.test.tsx`(`/me` 테스트에 내 팀 응답 추가)
- Test: `frontend/src/pages/MePage.test.tsx`, `frontend/src/pages/teamRules.test.ts`

**Interfaces:**
- Produces (`api/team.ts`):
  - `type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'`, `type TeamRole = 'LEADER' | 'MANAGER' | 'MEMBER'`
  - `type Team = { id: number; name: string; region: string; skillLevel: SkillLevel }`
  - `type MyTeam = Team & { role: TeamRole }`, `type TeamMember = { memberId: number; nickname: string; role: TeamRole }`
  - `teamKeys = { all: ['teams'], mine: ['teams', 'mine'], detail: (id) => ['teams', id], members: (id) => ['teams', id, 'members'], inviteCode: (id) => ['teams', id, 'invite-code'] }`
  - `useMyTeams(options?: { enabled?: boolean })` — `GET /members/me/teams` → `MyTeam[]`
- Produces (`pages/teamRules.ts`):
  - `SEOUL_DISTRICTS: readonly string[]` — `backend/.../team/domain/Regions.java`와 같은 25개 구, 같은 순서(`'종로구'`…`'강동구'`)
  - `SKILL_LABELS: Record<SkillLevel, string>`, `ROLE_LABELS: Record<TeamRole, string>`
  - `teamNameError(value: string): string | undefined` — 범위 밖이면 `'팀 이름은 2~20자로 입력해 주세요.'`

`MyTeams`는 `MePage`의 프로필 위에 둔다.

| 상태 | 보이는 것 |
|---|---|
| 팀 있음 | 제목(h2) "내 팀"과 `/teams/join`으로 가는 "팀 추가" 링크. 팀마다 `/teams/{id}`로 가는 카드: 이름, "팀장 · 서울 마포구". 참여한 순서(응답 순서) |
| 팀 없음 | 옐로 소프트 카드 "아직 팀이 없어요."와 `/teams/join`으로 가는 "팀 시작하기" 링크 |
| 실패 | `role="alert"` 서버 문구와 "다시 시도" |

팀장인 팀이 하나라도 있으면 전화번호 칸 아래에 "팀장인 동안에는 지울 수 없어요"를 보조 글자로 보여 준다(시안). 서버가 409로 막으므로 입력은 막지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 기존 `MePage.test.tsx`의 `beforeEach`에 `GET */api/v1/members/me/teams` 핸들러(기본 `[]`)를 넣는다. 설정이 `onUnhandledFrame: 'error'`라 없으면 기존 테스트가 실패한다.
  - `teamRules.test.ts`: `teamNameError(' 가 ')` → 문구, `teamNameError('FC 번개')` → `undefined`, `'가'.repeat(21)` → 문구. `SEOUL_DISTRICTS.length === 25`, `'마포구'` 포함
  - `내_팀을_보여준다`: `[{id:7,name:'FC 번개',region:'서울 마포구',skillLevel:'INTERMEDIATE',role:'LEADER'}]` → 링크 "FC 번개"의 `href`가 `/teams/7`, "팀장 · 서울 마포구", "팀 추가" `href`가 `/teams/join`
  - `팀이_없으면_팀_시작하기`: `[]` → "아직 팀이 없어요.", "팀 시작하기" `href`가 `/teams/join`
  - `팀장이면_전화번호_안내`: 위 응답 → "팀장인 동안에는 지울 수 없어요". `role:'MEMBER'`면 없음
  - `내_팀_조회_실패는_다시_시도`: 첫 응답 500, 다음 `[]` → "다시 시도" 후 "아직 팀이 없어요."
  - `다른_계정의_토큰으로_바뀌면_이전_팀이_없다`: A의 팀 표시 → `session.start(fakeToken('2'))`(B의 팀 응답은 `gate`로 지연) → "FC 번개"가 사라지고, 연 뒤 B의 팀이 보인다
- [ ] **Step 2: 실패 확인** — Run (`frontend/`): `npm test` / Expected: FAIL (`team.ts`, `teamRules` 없음)
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 2: 팀 상세

**Files:**
- Create: `frontend/src/pages/TeamDetailPage.tsx`
- Modify: `frontend/src/api/team.ts`, `frontend/src/router.tsx`, `frontend/src/index.css`
- Test: `frontend/src/pages/TeamDetailPage.test.tsx`

**Interfaces:**
- Consumes: `teamKeys`, `useMyTeams`, `SKILL_LABELS`, `ROLE_LABELS`, `useSession`
- Produces:
  - `useTeam(id: number)` — `GET /teams/{id}` → `Team`
  - `useTeamMembers(id: number, enabled: boolean)` — `GET /teams/{id}/members` → `TeamMember[]`
  - `useInviteCode(id: number, enabled: boolean)` — `GET /teams/{id}/invite-code` → `{ inviteCode: string }`
  - 라우트 `/teams/:teamId` (로그인 불필요, 하단 메뉴 보임)

팀원 판단: 로그인 상태가 `authenticated`일 때만 `useMyTeams`를 켜고, 그 목록에 이 팀 id가 있으면 팀원이다. 팀원일 때만 명단과 코드를 요청한다(403을 받아서 판단하지 않는다).

| 상태 | 보이는 것 |
|---|---|
| 공개 | 제목(h1) 팀 이름, "서울 마포구 · 중급" |
| 팀원 | 위에 더해 "초대 코드"(h2) 아래 코드와 "복사" 버튼, "팀원 N명"(h2) 아래 가입 순서대로 "닉네임 역할" |
| 복사 | 성공 `role="status"` "복사했어요.", 실패 `role="alert"` "복사하지 못했어요. 코드를 직접 입력해 주세요." |
| `teamId`가 양의 정수가 아님, 404 | 제목 "팀을 찾을 수 없어요". 정수가 아니면 요청하지 않는다 |
| 그 밖의 실패 | 서버 문구와 "다시 시도" |

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `비로그인은_공개_정보만_보고_명단을_요청하지_않는다`: 재발급 401 → "FC 번개", "서울 마포구 · 중급". 명단·코드 핸들러 호출 0
  - `팀원이_아니면_명단을_요청하지_않는다`: 로그인, 내 팀 `[]` → 호출 0
  - `팀원은_초대_코드와_명단을_본다`: 내 팀에 7 → "ABCD2345", "골키퍼 팀장", "수비수 멤버", "팀원 2명"
  - `초대_코드를_복사한다`: `userEvent.setup()`으로 클릭 → `navigator.clipboard.readText()`가 `'ABCD2345'`, "복사했어요."
  - `복사에_실패하면_알린다`: `vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error())` → 실패 문구
  - `없는_팀`: 404 `NOT_FOUND` → "팀을 찾을 수 없어요". `/teams/abc` → 같은 제목, 팀 요청 0
  - `로그아웃하면_코드와_명단이_사라진다`: 팀원으로 코드 표시 → `session.end()` → "ABCD2345"가 없고 공개 정보는 남는다
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** 복사는 `navigator.clipboard.writeText`. `navigator.clipboard`가 없으면 실패로 처리한다.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 3: 팀 시작과 초대 코드 가입

**Files:**
- Create: `frontend/src/pages/TeamStartPage.tsx`, `frontend/src/components/BackHeader.tsx`
- Modify: `frontend/src/api/team.ts`, `frontend/src/router.tsx`, `frontend/src/index.css`, `frontend/src/test/headings.ts`
- Test: `frontend/src/pages/TeamStartPage.test.tsx`

**Interfaces:**
- Consumes: `teamKeys`, `Team`, `TextField`, `RequireAuth`
- Produces:
  - `useJoinTeam()` — `{ inviteCode: string }` → `POST /teams/join` → `Team`. 성공하면 `teamKeys.all`을 무효화
  - `BackHeader({ to, label })` — 왼쪽 위 44px 뒤로 링크(`aria-label`=`label`, 장식 SVG `aria-hidden`). Task 4도 쓴다
  - `TEAM_START_HEADING` (`test/headings.ts`) — `/^경기를 잡으려면\s*팀\s*이 필요해요$/`
  - 라우트 `/teams/join` (`RequireAuth` 안, `handle: { hideNav: true }`)

시안 `TeamStart` 그대로:

| 요소 | 내용 |
|---|---|
| 머리말 | `BackHeader` → `/me`, 라벨 "뒤로" |
| 제목(h1) | "경기를 잡으려면 **팀**이 필요해요"(팀에 `.highlight`), 보조 "팀장과 운영진이 경기를 신청할 수 있어요." |
| 카드 1 (옐로 소프트) | h2 "새 팀 만들기", "내가 팀장이 돼요. 전화번호 등록이 필요해요.", `/teams/new`로 가는 버튼 모양 링크 "팀 만들기" |
| 카드 2 (테두리) | h2 "초대 코드로 들어가기", "팀원에게 받은 코드를 입력하세요.", 입력 "초대 코드", 보조 버튼 "팀 참여하기" |
| 아래 | `/`로 가는 글자 링크 "나중에 하고 경기 둘러보기" |

가입: 모든 공백을 지우고 대문자로 바꿔 보낸다. 비면 보내지 않고 "초대 코드를 입력해 주세요." 성공하면 `/teams/{id}`로 `replace` 이동. 실패하면 서버 문구(`INVITE_CODE_NOT_FOUND`, `ALREADY_TEAM_MEMBER` 등)를 `role="alert"`로 보여 주고 입력 값을 둔다. 제출 중 버튼 비활성.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `비로그인이면_로그인_화면으로`: 재발급 401 → `LOGIN_HEADING`
  - `팀_시작_화면을_보여준다`: `TEAM_START_HEADING`, "팀 만들기" `href` `/teams/new`, "나중에 하고 경기 둘러보기" `href` `/`, 하단 메뉴(`navigation` "주 메뉴") 없음
  - `코드로_가입하면_팀_상세로`: `' abcd 2345 '` 입력 → 요청 본문 `{ inviteCode: 'ABCD2345' }`, 응답 `{id:7,…}` → `router.state.location.pathname === '/teams/7'`, 상세 제목 "FC 번개"
  - `가입하면_내_팀을_다시_불러온다`: 가입 전 내 팀 `[]` 조회 후 가입 → 내 팀 요청이 다시 나가고, 상세에서 코드가 보인다
  - `틀린_코드는_서버_문구`: 404 `INVITE_CODE_NOT_FOUND` "초대 코드를 확인해 주세요." → 문구, 경로 `/teams/join`, 입력 값 유지
  - `이미_가입한_팀은_서버_문구`: 409 `ALREADY_TEAM_MEMBER` → "이미 가입한 팀입니다."
  - `빈_코드는_보내지_않는다`: 공백만 → 요청 0, "초대 코드를 입력해 주세요."
  - `제출_중에는_다시_보낼_수_없다`: `gate`로 지연, 두 번 클릭 → 요청 1
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** 폼은 `noValidate`.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 4: 팀 만들기

**Files:**
- Create: `frontend/src/pages/TeamCreatePage.tsx`
- Modify: `frontend/src/api/team.ts`, `frontend/src/router.tsx`, `frontend/src/index.css`(선택 칸, 실력 선택)
- Test: `frontend/src/pages/TeamCreatePage.test.tsx`

**Interfaces:**
- Consumes: `teamKeys`, `Team`, `SkillLevel`, `SEOUL_DISTRICTS`, `SKILL_LABELS`, `teamNameError`, `phoneError`, `useMe`, `useUpdateMe`, `TextField`, `BackHeader`
- Produces:
  - `useCreateTeam()` — `{ name: string; region: string; skillLevel: SkillLevel }` → `POST /teams` → `Team`. 성공하면 `teamKeys.all` 무효화
  - 라우트 `/teams/new` (`RequireAuth` 안, `handle: { hideNav: true }`)

| 요소 | 내용 |
|---|---|
| 머리말 | `BackHeader` → `/teams/join`, 라벨 "뒤로". 제목(h1) "새 팀 만들기" |
| 팀 이름 | `TextField` "팀 이름" |
| 지역 | `<select>` 이름표 "지역", 첫 항목 "선택해 주세요"(값 `''`), 항목 글자는 구 이름, 값은 `"서울 " + 구` |
| 실력 | `fieldset` + `legend` "실력", 라디오 초급·중급·상급 |
| 전화번호 | 내 정보의 `phone`이 `null`일 때만. `TextField` "전화번호", 보조 "팀장은 전화번호가 필요해요. 내 정보에 저장돼요." |
| 버튼 | "팀 만들기", 진행 중 비활성 |

검사 문구: 이름 `teamNameError`, 지역 "지역을 골라 주세요.", 실력 "실력을 골라 주세요.", 전화번호 칸이 보일 때 비었으면 "전화번호를 입력해 주세요.", 형식은 `phoneError`.

제출 순서: 검사 통과 → 전화번호 칸이 보이면 `useUpdateMe`로 `{ nickname: me.nickname, phone }`을 먼저 저장 → 팀 만들기 → 성공하면 `/teams/{id}`로 `replace`. 번호 저장이 실패하면 팀을 만들지 않는다. 번호 저장 뒤 팀 만들기가 실패하면 `['me']`가 이미 갱신돼 전화번호 칸이 사라지므로, 다시 누르면 팀만 만든다. 409 `PHONE_REQUIRED`(다른 곳에서 번호를 지운 경우)면 서버 문구를 보여 주고 `['me']`를 무효화해 전화번호 칸을 다시 띄운다. 내 정보 조회 중에는 "불러오는 중…", 실패는 문구와 "다시 시도".

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `번호가_있으면_바로_만든다`: `phone: '01011112222'` → 전화번호 칸 없음. 이름 "FC 번개", 마포구, 중급 → 요청 본문 `{ name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }`, `/teams/7`로 이동, 회원 수정 요청 0
  - `번호가_없으면_먼저_저장하고_만든다`: `phone: null` → 칸 보임. `010-1234-5678` 입력 → `PATCH /members/me` 본문 `{ nickname: '에이', phone: '010-1234-5678' }`가 `POST /teams`보다 먼저, 이동
  - `번호_저장이_실패하면_팀을_만들지_않는다`: PATCH 400 → 서버 문구, `POST /teams` 0
  - `번호_저장_뒤_만들기가_실패하면_다시_누를_때_팀만_만든다`: PATCH 200, POST 첫 번째 500 → 문구, 전화번호 칸 없음 → 다시 누르기, POST 201 → PATCH 1회, POST 2회, 이동
  - `PHONE_REQUIRED면_전화번호_칸을_다시_띄운다`: `phone` 있음, POST 409 `PHONE_REQUIRED`, 이후 내 정보 응답 `phone: null` → 문구와 전화번호 칸
  - `규칙에_맞지_않으면_보내지_않는다`: 이름 `' 가 '`, 지역·실력 미선택, 번호 `'02-123-4567'` → 문구 4개, 요청 0
  - `제출_중에는_다시_보낼_수_없다`: POST를 `gate`로 지연, 두 번 클릭 → POST 1
  - `비로그인이면_로그인_화면으로`
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** 폼은 `noValidate`. 두 요청을 묶는 진행 상태는 화면 하나로 관리한다(어느 요청이든 진행 중이면 비활성).
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 5: 실제 서버 확인과 문서

**Files:**
- Create: `docs/pr/05-2-team-screens.md`
- Modify: `README.md` (바뀐 것이 있을 때만)

- [ ] **Step 1: 브라우저에서 확인한다.** 04-2처럼 임시 MySQL·Redis 컨테이너와 18080의 백엔드를 띄우고 `API_PROXY_TARGET`으로 프론트를 연결한다(사용자의 DB와 8080은 건드리지 않는다). `example.com` 테스트 계정 두 개로:
  - A(번호 없이 가입) → 내 정보 "팀 시작하기" → 팀 만들기(전화번호 칸에 입력) → 상세에 코드와 "팀원 1명" → 복사 → 내 정보에 팀 카드와 번호 안내
  - A 로그아웃 → 상세 주소에서 공개 정보만, 콘솔과 네트워크에 명단·코드 요청 없음
  - B 가입 → `/teams/join`에 코드 입력 → 상세에 "팀원 2명" → 같은 코드 다시 → "이미 가입한 팀입니다."
  - 375px과 320px에서 각 화면(20자 팀 이름 포함)의 가로 넘침, 하단 메뉴가 버튼을 가리지 않는지, 키보드 초점. 확인 뒤 모두 내린다
- [ ] **Step 2: PR 설명을 쓴다.** 읽는 순서, 문제 → 선택지 → 결정(팀원 판단을 403이 아닌 내 팀 목록으로, 전화번호 먼저 저장, 조회 키와 무효화 범위, 계정 변경 시 캐시), 확인 결과, 알고 두는 한계, 브랜치 `feat/05-2-team-screens`, 커밋 메시지 `feat: 팀 생성과 가입 화면 추가`.
- [ ] **Step 3: 멈추고 보고한다** — Run: `git status --short -uall`
