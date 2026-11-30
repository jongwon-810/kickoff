# PR 04-2 로그인 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 브라우저에서 가입, 로그인, 로그인 유지, 내 정보 수정, 로그아웃을 할 수 있게 한다.

**Architecture:** Access 토큰은 `src/api/session.ts`의 메모리에만 둔다. 새로고침하면 Refresh 쿠키로 재발급해 로그인을 되살린다. 재발급은 `apiClient`의 한 함수로 모아, 동시에 여러 번 필요해도 한 번만 보내고 401을 받은 요청은 한 번만 다시 보낸다. 쿠키를 바꾸는 요청(재발급, 로그인, 로그아웃)은 한 번에 하나씩 실행한다. 로그인한 회원이 바뀌거나 세션이 끝나면 조회 캐시를 초기화한다.

**Tech Stack:** 기존 그대로. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-11-27-match-service-design.md` (6.3, 6.7). API는 `docs/pr/04-1-auth-api.md`.

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 현재 브랜치가 `feat/04-2-auth-screens`인지 확인만 한다.
- 서버 통신과 토큰 처리는 `src/api`에만 둔다.
- Access 토큰은 메모리에만. `localStorage`·`sessionStorage`·로그에 토큰이나 비밀번호를 남기지 않는다.
- `/auth/*` 요청에는 `Authorization` 헤더를 붙이지 않고, 401이어도 재발급하지 않는다.
- 입력 규칙은 서버와 같다: 이메일 필수, 비밀번호 8자 이상·UTF-8 72바이트 이하, 닉네임(앞뒤 공백 제외) 2~20자, 전화번호는 선택이며 공백·`-` 제거 후 `^01[016789]\d{7,8}$`.
- 화면 문구·주석·문서는 한국어. 모바일 폭 우선, 일반 CSS.
- 직접 작성한 제품 코드는 약 500줄 이내.
- 범위 밖: 다른 탭의 로그인·로그아웃 즉시 반영(그 탭의 다음 재발급 때 반영되며, 그때 계정이 바뀌었으면 캐시를 초기화한다), 비밀번호 변경.

## Review Focus

1. 여러 요청이 동시에 401이거나 StrictMode에서 두 번 마운트돼도 재발급은 한 번 (Task 1, 2)
2. 서버가 꺼져 재발급에 실패하면 로그아웃으로 처리하지 않고, 보호 화면은 "다시 시도"를 보여준다 (Task 1, 2)
3. 재발급 후 다시 보낸 요청이 또 401이어도 반복하지 않는다 (Task 1)
4. 로그아웃하거나, 세션이 끝나거나, 다른 탭의 계정으로 바뀐 뒤 이전 회원 정보가 보이지 않고, 이전 회원의 요청이 새 계정으로 다시 가지 않는다 (Task 1, 4)
5. 로그아웃 요청이 실패하면 로그인 상태를 유지하고 알려준다. 제출 중에는 다시 제출되지 않는다 (Task 3, 4)
6. 진행 중인 재발급과 로그인·로그아웃이 겹쳐도 사용자의 마지막 행동이 남는다 (Task 1)
7. 비로그인 첫 방문에도 홈의 서버 확인이 끝난다 (Task 2)

---

### Task 1: 세션과 토큰 처리

**Files:**
- Create: `frontend/src/api/session.ts`, `frontend/src/test/token.ts`
- Modify: `frontend/src/api/client.ts`, `frontend/src/test/setup.ts`
- Test: `frontend/src/api/auth.test.ts`

**Interfaces:**
- Produces:
  - `type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'unreachable'`
  - `session.getStatus(): SessionStatus`, `session.getToken(): string | null`, `session.getUserId(): string | null`, `session.start(token: string)`, `session.end()`, `session.unreachable()`, `session.reset()`(`loading`으로, 테스트와 재시도용), `session.subscribe(listener): () => void`
  - `withAuthLock<T>(task: () => Promise<T>): Promise<T>` (`client.ts`) — 쿠키를 바꾸는 작업을 한 번에 하나씩 실행한다
  - `refreshSession(): Promise<void>` (`client.ts`) — `POST /auth/reissue`. 성공 `session.start`, 401이면 `session.end` 후 거절, 그 밖의 실패는 상태가 `loading`일 때만 `session.unreachable` 후 거절
  - `fakeToken(userId: string, label?: string): string` (`test/token.ts`) — `sub`가 `userId`인 JWT 모양의 문자열. `label`이 다르면 다른 토큰

`getUserId`는 토큰 본문(base64url)의 `sub`를 읽는다. 토큰이 없거나 읽을 수 없으면 `null`. 서명은 확인하지 않는다(확인은 서버가 한다).

`withAuthLock`은 `navigator.locks`가 있으면 `auth-reissue` 잠금 안에서 실행해, 여러 탭이 같은 쿠키를 동시에 쓰지 않게 한다. 없으면 모듈 안의 약속 체인으로 순서를 지킨다. 앞 작업이 실패해도 다음 작업은 실행한다.

`refreshSession`은 진행 중인 약속이 있으면 그것을 돌려준다. 요청과 상태 변경을 모두 `withAuthLock` 안에서 한다. 로그인·로그아웃(Task 3, 4)도 같은 함수를 쓰므로, 늦게 도착한 재발급 응답이 로그인·로그아웃 결과를 덮어쓰지 않는다.

요청 인터셉터: 토큰이 있고 `/auth/`가 아니면 `Authorization: Bearer`를 붙이고, 보낼 때의 토큰과 회원 id를 요청 설정에 기록한다.

응답 인터셉터: `/auth/`가 아닌 요청의 401은 **한 번만** 다시 보낸다.

| 401을 받았을 때 | 처리 |
|---|---|
| 토큰을 붙여 보냈는데 지금은 토큰이 없다 | 재발급 없이 원래 401로 거절 |
| 토큰을 붙여 보냈는데 지금 회원이 다르다 | 재발급 없이 원래 401로 거절 |
| 지금 토큰이 보낼 때와 다르고 회원은 같다 | 재발급 없이 바로 다시 보낸다 |
| 그 밖 | `refreshSession` 후 다시 보낸다. 재발급 뒤 회원이 달라졌으면 다시 보내지 않고 원래 401로 거절 |

토큰 없이 보낸 요청(`loading` 중)은 회원 비교를 하지 않는다. 재발급에 실패하면 원래 401의 `ApiError`로 거절한다(연결 실패였으면 그 `ApiError`).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `setup.ts`의 `afterEach`에 `session.reset()`을 추가한다. 토큰은 `fakeToken`으로 만든다.
  - `토큰이_있으면_헤더를_붙인다` / `auth_요청에는_붙이지_않는다`
  - `토큰에서_회원_id를_읽는다`: `fakeToken('7')` → `'7'`, 형식이 아닌 문자열 → `null`
  - `401이면_재발급하고_새_토큰으로_다시_보낸다`: 결과 성공, 두 번째 요청 헤더가 새 토큰
  - `동시에_401이_나도_재발급은_한_번`: 요청 3개 동시 → 재발급 호출 1, 모두 성공
  - `다시_보낸_요청이_또_401이면_그대로_실패`: 대상 호출 2, 재발급 1, `status 401`
  - `재발급이_401이면_세션을_끝낸다`: 상태 `anonymous`
  - `재발급_연결_실패는_로그아웃이_아니다`: `authenticated`에서 시작 → 상태 유지, 토큰 유지, `NETWORK_ERROR`로 거절
  - `재발급_결과가_다른_회원이면_다시_보내지_않는다`: 대상 호출 1, `status 401`, 상태 `authenticated`(새 회원)
  - `로그아웃된_뒤의_401은_다시_보내지_않는다`: 응답 전에 `session.end()` → 대상 호출 1, 재발급 0
  - `늦은_재발급_401은_뒤이은_로그인을_덮지_않는다`: 지연된 재발급 401을 시작하고 `withAuthLock`으로 `session.start` → 둘 다 끝난 뒤 `authenticated`
  - `늦은_재발급_성공은_뒤이은_로그아웃을_덮지_않는다`: 같은 방식, 마지막 상태 `anonymous`
  - `앞_작업이_실패해도_다음_작업은_실행한다`
  - `잠금을_지원하면_잠금_안에서_재발급한다`: `navigator.locks`를 가짜로 넣고 `request('auth-reissue', …)` 호출 확인
- [ ] **Step 2: 실패 확인** — Run (`frontend/`): `npm test` / Expected: FAIL (`session` 없음)
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 2: 로그인 유지와 보호 화면

**Files:**
- Create: `frontend/src/api/useSession.ts`, `frontend/src/components/{SessionSync,RequireAuth,GuestOnly}.tsx`
- Modify: `router.tsx`, `AppLayout.tsx`, `router.test.tsx`, `pages/HomePage.test.tsx`, `test/renderRoute.tsx`, `vite.config.ts`
- Test: `frontend/src/components/RequireAuth.test.tsx`

**Interfaces:**
- Consumes: `session`, `refreshSession`, `fakeToken`
- Produces:
  - `useSession(): SessionStatus` (`useSyncExternalStore`)
  - `SessionSync` — `AppLayout`에 두며, `loading`이면 `refreshSession`을 부른다(실패는 상태에 반영되므로 잡고 넘긴다). `session.getUserId()`가 `null`이 아닌 값에서 다른 값(`null` 포함)으로 바뀌면 `queryClient.resetQueries()`
  - `RequireAuth`(`/me`) — `loading` "로그인 확인 중…", `unreachable` `role="alert"` 안내와 "다시 시도", `anonymous` `/login`으로 이동(`state.from`에 원래 경로)
  - `GuestOnly`(`/login`, `/signup`) — `authenticated`면 `state.from`(`/`로 시작하고, `//`로 시작하지 않고, `\`가 없는 문자열만) 또는 `/`로 이동. 로그인 뒤의 이동은 여기 한 곳에서만 한다
  - `renderRoute`의 반환값에 `router`를 포함

`queryClient.clear()`는 쓰지 않는다. 진행 중인 조회를 지우면 그 화면이 결과를 받지 못해 "확인 중"에 멈춘다. `resetQueries`는 데이터를 비우고 화면에 있는 조회를 다시 보낸다.

`vite.config.ts`의 프록시 대상은 `process.env.API_PROXY_TARGET ?? 'http://localhost:8080'`.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (재발급 핸들러로 상태를 만든다)
  - `비로그인으로_내_정보에_가면_로그인_화면` (재발급 401)
  - `쿠키가_있으면_새로고침해도_내_정보` (재발급 200)
  - `서버에_연결할_수_없으면_안내하고_다시_시도` (재발급 첫 번째 `HttpResponse.error()`, 다음 200)
  - `확인_중에는_로그인으로_보내지_않는다`: 재발급 응답은 테스트가 직접 풀어 주고, 끝나기 전에 풀어 재발급을 마친다(끝나지 않는 지연은 다음 테스트에 남는다)
  - `StrictMode에서도_재발급은_한_번`
  - `로그인한_사람이_로그인_화면에_가면_홈`
  - `비로그인_첫_방문에도_홈_조회가_끝난다`: 재발급 401 뒤에 hello 응답 → "서버에 연결됐습니다."
  - `router.test.tsx`는 재발급 401 핸들러를 기본으로 두고, `/me`는 로그인 상태로 확인한다
  - `HomePage.test.tsx`에도 재발급 401 핸들러를 둔다
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** `/signup`, `/me`는 이 단계에서 제목만 있는 화면이어도 된다.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 3: 가입과 로그인 화면

**Files:**
- Create: `frontend/src/api/auth.ts`, `frontend/src/pages/{SignupPage,LoginPage}.tsx`, `frontend/src/components/TextField.tsx`, `frontend/src/pages/memberRules.ts`
- Modify: `router.tsx`, `index.css`, `queryClient.ts` (mutation도 `networkMode: 'always'`)
- Test: `frontend/src/pages/{LoginPage,SignupPage}.test.tsx`

**Interfaces:**
- Consumes: `session`, `withAuthLock`, `GuestOnly`
- Produces:
  - `useLogin()` — `{email, password}`, `withAuthLock` 안에서 요청하고 성공하면 `session.start`
  - `useSignup()` — `{email, password, nickname, phone?}` → `Member`
  - `type Member = { id: number; email: string; nickname: string; phone: string | null }`
  - `memberRules`: `emailError`, `passwordError`, `nicknameError`, `phoneError` `(value: string) => string | undefined`
  - `TextField({ label, error, ...inputProps })` — `label` 연결, 에러는 `aria-invalid`와 `aria-describedby`

| 규칙 | 문구 |
|---|---|
| 이메일 비었거나 `@` 없음 | 이메일을 입력해 주세요. |
| 비밀번호 8자 미만 | 비밀번호는 8자 이상이어야 합니다. |
| 비밀번호 72바이트 초과 | 비밀번호가 너무 깁니다. |
| 닉네임 범위 밖 | 닉네임은 2~20자로 입력해 주세요. |
| 전화번호 형식 | 휴대전화 번호를 확인해 주세요. |

`phoneError`: 비었거나 공백뿐이면 통과. `-`처럼 기호만 입력하면 오류다(서버는 내 정보 수정에서 거절하므로, 삭제로 보지 않는다).

로그인: 제목 "로그인", 버튼 "로그인", 서버 메시지는 `role="alert"`, "회원가입" 링크. 성공 뒤의 이동은 `GuestOnly`가 하므로 화면에서 직접 이동하지 않는다. 로그인 화면은 `loading`·`unreachable`에서도 입력할 수 있다. 재발급이 진행 중이면 로그인 요청은 그 뒤에 나간다.
가입: 제목 "회원가입", 버튼 "가입하기". 성공하면 같은 값으로 로그인한다(`/`로의 이동은 `GuestOnly`). 가입은 됐는데 로그인이 실패하면 `/login`으로 보내고 "가입했습니다. 로그인해 주세요." 제출 중 버튼은 비활성이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `로그인하면_원래_가려던_화면으로`: `/me` → 로그인 → 내 정보
  - `외부_주소로는_이동하지_않는다`: `state.from`이 `'//evil.example'`, `'/\\evil.example'` → `/`
  - `로그인_실패_메시지를_보여준다`: 401 `LOGIN_FAILED` → 서버 메시지, 재발급 호출은 화면을 열 때의 1회뿐
  - `빈_값은_보내지_않는다`: 요청 0, 항목별 문구
  - `제출_중에는_다시_보낼_수_없다`: 지연 응답, 버튼 두 번 클릭 → 요청 1
  - `가입하면_로그인되어_홈으로`
  - `이미_가입된_이메일`: 409 메시지, 입력 값 유지
  - `규칙에_맞지_않으면_보내지_않는다`: 7자 비밀번호, `가`×25, 1자 닉네임, `02-123-4567`, `-`
  - `가입_후_로그인_실패는_로그인_화면에서_안내`
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다.** 폼은 `noValidate`로 두고 제출할 때 위 규칙을 검사한다.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 4: 내 정보와 로그아웃

**Files:**
- Create: `frontend/src/api/member.ts`, `frontend/src/pages/MePage.tsx`
- Modify: `frontend/src/api/auth.ts`, `router.tsx`
- Test: `frontend/src/pages/MePage.test.tsx`

**Interfaces:**
- Consumes: `session`, `withAuthLock`, `Member`, `memberRules`, `TextField`, `fakeToken`
- Produces: `useMe()`(key `['me']`), `useUpdateMe()`(`{nickname, phone}`, 성공하면 `['me']` 갱신. 단, 응답의 `id`가 `session.getUserId()`와 같을 때만), `useLogout()`(`withAuthLock` 안에서 요청하고 성공하면 `session.end`)

화면: 제목 "내 정보", 이메일(수정 불가), 닉네임·전화번호 입력, "저장" → "저장했습니다.", "로그아웃". 전화번호를 비우면 삭제. 조회 실패는 안내와 "다시 시도". 로그아웃 실패는 "로그아웃하지 못했습니다. 다시 시도해 주세요." 입력 폼은 별도 컴포넌트로 두고 조회한 데이터가 있을 때만 렌더해, 회원이 바뀌면 입력 값과 저장 알림이 남지 않게 한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (토큰의 `sub`와 응답의 `id`를 맞춘다)
  - `내_정보를_보여준다`
  - `수정하면_저장하고_알려준다`: 요청 본문 `{nickname, phone: ''}`
  - `규칙에_맞지_않으면_저장하지_않는다`
  - `로그아웃하면_로그인_화면`
  - `로그아웃_실패는_로그인_상태를_유지`
  - `다른_계정으로_로그인하면_이전_정보가_없다`: A 로그인 → 로그아웃 → B 로그인(조회 지연) → 지연 중에도 A의 이메일이 보이지 않고, 이후 B가 보인다
  - `다른_계정의_토큰으로_바뀌면_이전_정보가_없다`: A의 내 정보 → `session.start(fakeToken(B))`(조회 지연) → A의 이메일과 입력 값이 사라지고, 이후 B가 보인다
  - `조회_실패는_다시_시도`
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 5: 실제 서버 확인과 문서

**Files:**
- Create: `docs/pr/04-2-auth-screens.md`
- Modify: `README.md`

- [ ] **Step 1: 브라우저에서 확인한다.** 임시 MySQL·Redis 컨테이너와 18080의 백엔드를 띄우고, `API_PROXY_TARGET`으로 프론트를 연결한다(사용자의 DB와 8080은 건드리지 않는다). `example.com` 테스트 계정으로 가입 → 홈 → 내 정보 → 새로고침해도 유지 → 수정 → 로그아웃 → `/me`가 로그인으로. 모바일 폭에서 화면을 보고 콘솔에 토큰·비밀번호가 없는지 확인한 뒤 모두 내린다.
- [ ] **Step 2: PR 설명을 쓰고 README를 갱신한다.** 읽는 순서, 로그인·새로고침·401의 흐름, 문제 → 선택지 → 결정(메모리 저장, 재발급 한 번, 탭 잠금, 인증 요청 순서, 실패 구분, 계정이 바뀔 때의 캐시 초기화와 재전송 금지, 이동 경로 검사), 확인 결과, 남긴 것, 브랜치 `feat/04-2-auth-screens`, 커밋 메시지 `feat: 회원가입과 로그인 화면 추가`. 배포 주소에서는 백엔드가 없어 로그인되지 않는다고 적는다.
- [ ] **Step 3: 멈추고 보고한다** — Run: `git status --short -uall`
