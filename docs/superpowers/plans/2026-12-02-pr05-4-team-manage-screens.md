# PR 05-4 팀원 관리 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 상세 화면에서 팀장이 역할 변경·위임·추방·코드 재발급·팀 삭제를 하고 팀원이 탈퇴하며, `/teams/:id/edit`에서 팀 정보를 수정한다. 서버 API는 PR 05-3에서 끝났다.

**Architecture:** 새 라우트는 `/teams/:teamId/edit` 하나뿐이다. 관리 기능은 별도 화면 없이 `TeamDetailPage` 안에 둔다. 서버 호출은 `api/team.ts`의 mutation 훅으로, 모양은 작은 컴포넌트(`ConfirmPanel`, `TeamMembers`, `TeamFooter`, `TeamFields`)로 나눈다. 팀이 바뀌는 동작은 `teamKeys.all`을 다시 불러온다.

**Tech Stack:** 기존 그대로 (React 19, React Router, TanStack Query, Vitest + Testing Library + MSW). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-01-team-design.md` (5.3, 7장, 9장). 서버 응답은 `docs/pr/05-3-team-manage-api.md`. 모양은 `docs/superpowers/specs/2026-11-30-design-basics-design.md`.

## Global Constraints

- **`git add`·commit·push·브랜치 전환을 하지 않는다.** 현재 브랜치가 `feat/05-4-team-manage-screens`인지 확인만 한다.
- 문구·주석·문서는 한국어. 색은 `index.css`의 변수만 쓴다. 버튼·링크는 높이 44px 이상, 글자는 11px 이상.
- 서버 호출은 `api/` 아래 훅으로만 한다. 팀이 바뀌면 `teamKeys.all`을 무효화한다. 로그아웃·계정 변경 때의 캐시 정리는 기존 `SessionSync`가 한다.
- 위임, 추방, 탈퇴, 재발급, 팀 삭제는 확인을 한 번 거친다. 추방 확인에는 "초대 코드가 바뀌어요"를, 팀 삭제 확인에는 "팀원 N명도 팀에서 빠져요. 되돌릴 수 없어요."를 보여 준다. 역할 변경은 확인 없이 바로 한다.
- 팀원이 아니거나 로그인하지 않았으면 관리 요소를 그리지 않고, 명단·코드 요청도 보내지 않는다(05-2의 규칙). 팀장 여부는 내 팀 목록의 `role`로, 내 회원 id는 `useSessionUserId()`로 안다.
- 팀장에게는 탈퇴 버튼 대신 "위임해야 나갈 수 있어요"를 보여 준다. 혼자면 "팀원이 들어오면 위임할 수 있어요"와 함께 팀 삭제로 그만둘 수 있음을 알린다.
- 탈퇴·팀 삭제가 끝나면 `/me`로 간다(`replace`). 수정이 끝나면 `/teams/:id`로 간다.
- 서버 에러 문구(`ApiError.message`)는 그대로 보여 준다(예: 번호 없는 팀원에게 위임하면 409 `TARGET_PHONE_REQUIRED`의 문구).
- 직접 작성한 코드(테스트 제외) 약 500줄 이내. 완료 기준: `npm test`, `npm run lint`, `npm run build` 성공과 375px 브라우저 확인.
- 명령은 저장소 루트에서 `--prefix frontend`로 실행한다.

## Review Focus

1. 멤버·운영진이 팀 상세를 열면 관리·재발급·삭제·수정 요소가 없고 "팀 나가기"만 보인다 (Task 2)
2. 확인에서 취소하면 어떤 요청도 나가지 않는다. 확인 중 서버 에러(409·403)는 문구로 보이고 화면이 남는다 (Task 2)
3. 위임에 성공하면 내 역할이 운영진이 되어 관리 요소가 사라진다. 혼자인 팀장은 위임 안내와 삭제만 보인다 (Task 2)
4. 팀장이 아닌 회원이 `/teams/:id/edit`를 열면 폼 대신 안내가 나오고, 입력 규칙(이름 2~20자)은 만들기와 같다 (Task 3)
5. 이전 회원의 관리 화면이 로그아웃 뒤에 남지 않는다. 비로그인으로 `/teams/:id/edit`는 로그인으로 보낸다 (Task 3)

---

### Task 1: API 훅과 공용 조각

**Files:**
- Modify: `frontend/src/api/team.ts`, `pages/teamRules.ts`, `pages/TeamCreatePage.tsx`, `pages/TeamDetailPage.tsx`, `index.css`
- Create: `components/{ConfirmPanel,LoadError,TeamFields}.tsx`
- Test: `components/ConfirmPanel.test.tsx`, `pages/teamRules.test.ts`

**Interfaces:**
- Produces:
  - `api/team.ts`: `useUpdateTeam(id)` (`PATCH /teams/{id}`, 입력 `{ name; region; skillLevel }`, 성공하면 `teamKeys.all` 무효화), `useReissueInviteCode(id)` (`POST /teams/{id}/invite-code`, 응답의 코드를 `teamKeys.inviteCode(id)`에 저장), `useChangeRole(id)` (`PATCH .../members/{memberId}/role`, 입력 `{ memberId; role: 'MANAGER' | 'MEMBER' }`), `useDelegateLeader(id)` (`POST .../leader`, 입력 `{ memberId }`), `useRemoveMember(id)` (`DELETE .../members/{memberId}`, 입력 `{ memberId }`), `useDeleteTeam(id)` (`DELETE /teams/{id}`). 앞 셋과 추방은 성공하면 `teamKeys.all` 무효화. **탈퇴·팀 삭제는 호출한 화면이 곧 떠나므로** `teamKeys.all`을 `refetchType: 'none'`으로 표시만 한다(사라질 팀 조회가 404로 깜빡이지 않게)
  - `pages/teamRules.ts`: `readTeamForm(form: FormData): { values: { name: string; region: string; skillLevel: SkillLevel | '' }; errors: { name?: string; region?: string; skillLevel?: string } }` — 이름은 `teamNameError`, 지역·실력은 비었으면 각각 "지역을 골라 주세요."·"실력을 골라 주세요."
  - `ConfirmPanel({ title: string; confirmLabel: string; busy: boolean; error?: Error | null; onConfirm: () => void; onCancel: () => void; children?: ReactNode })` — `role="alertdialog"`, `aria-labelledby`(제목), `aria-describedby`(children). 처음에 **취소 버튼에 초점**을 둔다. `Escape`는 취소. 확인 버튼은 `busy`일 때 비활성. `error`가 있으면 `role="alert"`로 문구 표시
  - `LoadError({ error: Error; onRetry: () => void })` — 기존 `TeamDetailPage`의 것을 옮긴다
  - `TeamFields({ errors; defaults? })` — 이름, 지역 선택, 실력 라디오. `defaults: { name: string; region: string; skillLevel: SkillLevel }`가 있으면 채워 둔다. `TeamCreatePage`가 이것을 쓰도록 바꾼다(동작 그대로)

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`teamRules.test.ts`에 `readTeamForm` — 정상 값(이름 앞뒤 공백 제거), 이름 1자·21자, 지역·실력 비움을 각각 오류로. `ConfirmPanel.test.tsx` — 제목과 설명이 접근 가능한 이름으로 연결, 처음 초점이 취소 버튼, `Escape`가 `onCancel`, 확인 클릭이 `onConfirm`, `busy`이면 확인 비활성, `error`가 `alert`로 보임.

- [ ] **Step 2: 실패 확인** — Run: `npm test --prefix frontend` / Expected: FAIL (모듈·함수 없음)
- [ ] **Step 3: 구현한다.** 훅은 기존 `useCreateTeam`의 모양을 따른다. `TeamFields`는 `TeamCreatePage`의 이름·지역·실력 JSX를 옮기고 `readTeamForm`으로 값을 읽게 한다. CSS는 `.confirm-panel`(패널 배경, 버튼 두 개 가로 배치), `button.danger`(`--danger` 글자와 테두리)를 추가한다.
- [ ] **Step 4: 통과 확인** — Run: `npm test --prefix frontend` / Expected: 기존 128개를 포함해 모두 통과

### Task 2: 팀 상세의 관리 기능

**Files:**
- Create: `components/{TeamMembers,TeamFooter}.tsx`
- Modify: `pages/TeamDetailPage.tsx`, `index.css`
- Test: `pages/TeamManage.test.tsx`

**Interfaces:**
- Consumes: Task 1의 훅과 `ConfirmPanel`, `LoadError`
- Produces:
  - `TeamMembers({ teamId: number; members: UseQueryResult<TeamMember[]>; myId: string | null; isLeader: boolean })` — 명단(05-2의 모양 그대로). `isLeader`이면 **내가 아닌** 팀원마다 `관리` 버튼(접근 가능한 이름 `{닉네임} 관리`, `aria-expanded`)을 둔다. 열면 한 번에 한 명의 패널: 멤버면 "운영진으로 올리기", 운영진이면 "멤버로 내리기"(확인 없음), 모두에게 "팀장 위임"과 "내보내기"(확인). 확인 문구: 위임 "{닉네임}님에게 팀장을 넘길까요?" + "나는 운영진이 돼요.", 추방 "{닉네임}님을 내보낼까요?" + "초대 코드가 바뀌어요."
  - `TeamFooter({ teamId: number; role: TeamRole; memberCount: number | undefined })` — 팀장: "팀 정보 수정" 링크(`/teams/{teamId}/edit`), `memberCount === 1`이면 "팀원이 들어오면 위임할 수 있어요. 그만두려면 팀을 삭제하세요.", 아니면 "팀장은 위임해야 나갈 수 있어요.", "팀 삭제" 버튼(`danger`) → 확인 "팀을 삭제할까요?" + "팀원 {N}명도 팀에서 빠져요. 되돌릴 수 없어요."(N을 모르면 "팀원도 팀에서 빠져요. 되돌릴 수 없어요."). 팀장이 아니면 "팀 나가기"(확인 "팀에서 나갈까요?")
  - `InviteCode`(`TeamDetailPage` 안)에 팀장일 때 "코드 재발급" 버튼과 확인("초대 코드를 새로 만들까요?" + "이전 코드로는 들어올 수 없어요.")을 더한다. 성공하면 새 코드가 보인다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`TeamManage.test.tsx`는 `TeamDetailPage.test.tsx`와 같은 도우미(로그인, 내 팀, 명단·코드 응답)와 MSW로 요청 본문과 횟수를 기록한다. 팀원은 팀장(id 1, 닉네임 골키퍼), 운영진(2, 수비수), 멤버(3, 공격수). 로그인 토큰의 회원 id는 1.

| 테스트 | 기대 |
|---|---|
| `멤버는_관리_요소_없이_나가기만_본다` | 내 팀 role `MEMBER`: `관리`·재발급·삭제·수정이 없고 "팀 나가기"가 있음 |
| `운영진도_나가기만_본다` | role `MANAGER`: 위와 같음 |
| `비로그인은_관리_요소가_없다` | 버튼 없음, 명단·코드 요청 0건 |
| `팀장은_다른_팀원에게만_관리_버튼이_있다` | 수비수·공격수에 `관리`, 골키퍼(나)에는 없음 |
| `멤버를_운영진으로_올린다` | `공격수 관리` → "운영진으로 올리기": `PATCH /teams/7/members/3/role` 본문 `{role:'MANAGER'}`, 확인창 없음, 명단 다시 불러옴 |
| `운영진을_멤버로_내린다` | 본문 `{role:'MEMBER'}` |
| `위임은_확인하고_보낸다` | "팀장 위임" → 확인창에 "나는 운영진이 돼요." → 확인: `POST /teams/7/leader` 본문 `{memberId:2}`. 내 팀을 `MANAGER`로 바꿔 두면 이후 관리 버튼이 사라짐 |
| `위임_확인에서_취소하면_요청하지_않는다` | 취소 → 요청 0건, 확인창 닫힘 |
| `번호_없는_팀원에게_위임하면_서버_문구를_보여_준다` | 409 `TARGET_PHONE_REQUIRED` → 확인창 안에 문구(`alert`), 창이 남음 |
| `추방은_코드가_바뀐다고_알리고_보낸다` | 확인창에 "초대 코드가 바뀌어요." → `DELETE /teams/7/members/3` |
| `재발급은_확인하고_새_코드를_보여_준다` | 확인 → `POST /teams/7/invite-code`, 화면의 `ABCD2345`가 응답의 새 코드로 바뀜 |
| `팀장은_팀을_삭제하고_내_정보로_간다` | 확인창에 "팀원 3명도 팀에서 빠져요. 되돌릴 수 없어요." → `DELETE /teams/7` → `/me` |
| `혼자인_팀장은_위임_안내와_삭제만_본다` | 명단이 1명: 안내 문구, "팀 나가기" 없음, "팀 삭제" 있음 |
| `팀장은_나가기_대신_안내를_본다` | 팀원이 있을 때 "팀장은 위임해야 나갈 수 있어요.", "팀 나가기" 없음 |
| `멤버는_탈퇴하고_내_정보로_간다` | 확인 → `DELETE /teams/7/members/{내 id}` → `/me` |
| `탈퇴_확인에서_취소하면_요청하지_않는다` | 요청 0건 |

- [ ] **Step 2: 실패 확인** — Run: `npm test --prefix frontend -- TeamManage` / Expected: FAIL
- [ ] **Step 3: 구현한다.** `TeamDetailPage`는 `useTeamMembers`를 한 번만 구독해 `TeamMembers`와 `TeamFooter`에 내려 준다(둘이 따로 구독하면 실패한 조회가 다시 요청돼 오류 안내가 사라진다). 내 역할은 내 팀 목록에서 찾고, 팀원이 아니면 아무것도 그리지 않는다. 요청 중에는 확인 버튼이 비활성이고, 한 화면에서 열린 패널·확인은 하나뿐이다. 탈퇴·삭제는 `mutate`의 `onSuccess`에서 `navigate('/me', { replace: true })`.
- [ ] **Step 4: 통과 확인** — Run: `npm test --prefix frontend` / Expected: 모두 통과

### Task 3: 팀 정보 수정 화면, 확인, PR 설명

**Files:**
- Create: `pages/TeamEditPage.tsx`, `pages/TeamEditPage.test.tsx`, `docs/pr/05-4-team-manage-screens.md`
- Modify: `router.tsx`, `router.test.tsx`

**Interfaces:**
- Consumes: Task 1의 `useUpdateTeam`, `TeamFields`, `readTeamForm`. 05-2의 `useTeam`, `useMyTeams`, `BackHeader`
- Produces: `TeamEditPage` — 경로 `teams/:teamId/edit`(`RequireAuth` 안, `handle: { hideNav: true }`)

- [ ] **Step 1: 실패하는 테스트를 쓴다**

| 테스트 | 기대 |
|---|---|
| `현재_값이_채워진_폼을_보여_준다` | 팀장: 이름 `FC 번개`, 지역 `서울 마포구`, 실력 `중급`이 선택돼 있음 |
| `수정하면_보내고_상세로_간다` | 이름·지역·실력을 바꿔 제출: `PATCH /teams/7` 본문 `{name, region, skillLevel}`, `/teams/7`로 이동 |
| `잘못된_입력은_보내지_않는다` | 이름 1자 → "팀 이름은 2~20자로 입력해 주세요.", 요청 0건 |
| `팀장이_아니면_폼_대신_안내를_본다` | 내 팀 role `MEMBER`: "팀장만 수정할 수 있어요." 안내와 상세로 가는 링크, 폼 없음 |
| `서버_에러를_보여_준다` | 403 → 문구가 `alert`로 보이고 폼이 남음 |
| `없는_팀은_안내한다` | `GET /teams/7`이 404 → "팀을 찾을 수 없어요" |
| `비로그인은_로그인으로_보낸다` | `/teams/7/edit` → 로그인 화면 |
| `숫자가_아닌_주소는_요청하지_않는다` | `/teams/abc/edit` → 팀 조회 요청 0건 |

`router.test.tsx`에 `/teams/7/edit`가 하단 메뉴 없이 열리는 확인을 더한다.

- [ ] **Step 2: 실패 확인** — Run: `npm test --prefix frontend -- TeamEdit router` / Expected: FAIL
- [ ] **Step 3: 구현한다.** 팀 조회와 내 팀 조회가 끝나기 전에는 "불러오는 중…". 팀장 판단은 내 팀 목록의 `role`. 폼은 `TeamFields`에 `defaults`를 넘기고 `readTeamForm`으로 검증한다. `TeamDetail`처럼 숫자가 아닌 주소는 서버에 묻지 않는다.
- [ ] **Step 4: 통과 확인** — Run: `npm test --prefix frontend` / Expected: 모두 통과. 이어서 `npm run lint --prefix frontend`, `npm run build --prefix frontend` / Expected: 오류·경고 없음
- [ ] **Step 5: 브라우저로 확인한다.** 임시 백엔드와 `npm run dev`로 팀 만들기 → 멤버 가입 → 역할 변경 → 위임 → 추방 → 재발급 → 수정 → 탈퇴 → 삭제를 375px와 320px에서 확인한다(가로 넘침, 초점, 확인창). 확인에 만든 계정은 `verify-` 접두사를 쓰고 끝나면 지운다.
- [ ] **Step 6: PR 설명을 쓴다.** 읽는 순서, 문제 → 선택지 → 결정(확인 방식, 초기 초점이 취소 버튼, 팀원 구독을 한 번만, 탈퇴·삭제 때의 무효화), 확인 결과, 알고 두는 한계, 브랜치 `feat/05-4-team-manage-screens`, 커밋 메시지 `feat: 팀원 관리 화면 추가`.

---

## Self-Review

- **Spec 범위:** 7장의 05-4 항목(상세 안의 관리·삭제·탈퇴, 수정 화면, 확인 문구, 팀장 안내, 삭제 뒤 `/me`)은 Task 2·3에, 캐시 규칙은 Task 1의 훅에 있다.
- **일관성:** 훅 이름과 입력은 Task 1의 Interfaces에서 한 번 정하고 Task 2·3이 같은 이름으로 쓴다. `TeamFields`·`readTeamForm`은 Task 1에서 만들어 Task 3이 쓴다.
- **위험:** 탈퇴·삭제 때의 `refetchType: 'none'`은 사라질 팀의 조회가 404로 깜빡이는 것을 막는 대신, 다시 방문하면 옛 캐시가 잠깐 보인다.
