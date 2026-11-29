# PR 02 프론트 뼈대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 라우팅, 공통 API 클라이언트, 서버 연결 확인 화면을 갖춘 React 프론트 뼈대를 만든다.

**Architecture:** `frontend/`에 Vite 단일 앱을 둔다. 화면은 `pages`, 서버 통신은 `api`(Axios + React Query)에만 둔다. 개발 중에는 Vite 프록시가 `/api`를 `localhost:8080`으로 넘겨, 배포의 Vercel rewrites와 같은 "같은 출처" 구조를 만든다.

**Tech Stack:** React 19.3.1, TypeScript 7.0, Vite 8.4, React Router 8.5, TanStack Query 5, Axios 1.21, Vitest 5 + Testing Library + MSW 3, Oxlint

**Spec:** `docs/superpowers/specs/2026-11-27-match-service-design.md`

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 시작 전에 현재 브랜치가 `feat/02-frontend-skeleton`이고 PR 01 머지가 포함돼 있는지 확인만 한다.
- 서버 데이터는 `src/api`를 통해서만 가져온다. API 주소는 상대 경로 `/api/v1`.
- 서버 에러 형식은 `{ "code": "...", "message": "..." }`.
- 모바일 폭 우선(본문 최대 480px). 화면 문구, 주석, 문서는 한국어.
- 스타일은 일반 CSS 파일. UI 라이브러리를 추가하지 않는다.
- Node 24 (`engines.node`: `>=24.14`). `tsconfig`는 `strict`와 `erasableSyntaxOnly`를 켠다(생성자 매개변수 속성 사용 불가).
- 의존성: `react`·`react-dom` ^19.3.1, `react-router` ^8.5.3, `@tanstack/react-query` ^5.108.4, `axios` ^1.21.1.
- 개발 의존성: `vite` ^8.4.0, `@vitejs/plugin-react` ^6.3.0, `typescript` ~7.0.2, `oxlint` ^1.95.0, `vitest` ^5.1.2, `jsdom` ^29.1.1(30 이상은 Node 24.15 필요), `@testing-library/react` ^16.3.3, `@testing-library/dom` ^10.4.2, `@testing-library/jest-dom` ^8.0.0, `@testing-library/user-event` ^14.6.13, `msw` ^3.0.8, `@types/node` ^24, `@types/react`·`@types/react-dom` ^19.3.0.
- 인증, JWT 헤더, 지도는 넣지 않는다(PR 04, 07).
- 직접 작성한 코드는 약 500줄 이내(`package-lock.json` 제외).

## Review Focus

1. 서버가 꺼진 상태로 홈 진입 → 빈 화면이 아니라 에러 문구와 "다시 시도" (Task 3)
2. 프록시 오류나 HTML 응답(본문 없는 502, 200 `index.html`) → `UNKNOWN_ERROR`, `undefined`를 데이터로 쓰지 않음 (Task 2)
3. 취소된 요청은 네트워크 오류로 바뀌지 않음 (Task 2)
4. 4xx 응답은 재시도하지 않음 (Task 3)
5. 없는 주소는 안내와 홈 링크, 화면 렌더 오류는 스택 대신 안내 문구 (Task 1)

---

### Task 1: 프로젝트 골격, 레이아웃, 라우팅

**Files:**
- Create: `frontend/{package.json,tsconfig.json,tsconfig.app.json,tsconfig.node.json,vite.config.ts,index.html,.oxlintrc.json}`
- Create: `frontend/src/{main.tsx,router.tsx,index.css,vite-env.d.ts}`
- Create: `frontend/src/components/AppLayout.tsx`
- Create: `frontend/src/pages/{HomePage,PlaceholderPage,NotFoundPage,ErrorPage}.tsx`
- Create: `frontend/src/test/{setup.ts,renderRoute.tsx}`
- Modify: `.gitignore` (`dist/`, `.claude/` 추가)
- Test: `frontend/src/router.test.tsx`

**Interfaces:**
- Produces:
  - `export const routes: RouteObject[]` (`router.tsx`). 최상위는 `AppLayout` + `errorElement: <ErrorPage />`
  - `export function renderRoute(path: string, routeList?: RouteObject[]): RenderResult` — `createMemoryRouter`로 렌더. `routeList` 기본값은 `routes`
  - `export function PlaceholderPage({ title }: { title: string })`

| 경로 | 화면 | 제목(`h1`) |
|---|---|---|
| `/` | HomePage | 모집글 |
| `/requests` | PlaceholderPage | 보낸 신청 |
| `/games` | PlaceholderPage | 경기 |
| `/me` | PlaceholderPage | 내 정보 |
| `/login` | PlaceholderPage | 로그인 |
| `*` | NotFoundPage | 페이지를 찾을 수 없습니다 |

`AppLayout`은 본문과 하단 메뉴(`nav`, `aria-label="주 메뉴"`: 모집 `/`, 신청 `/requests`, 경기 `/games`, 내 정보 `/me`)를 가진다. `PlaceholderPage` 본문은 "준비 중입니다."

- [ ] **Step 1: 설정 파일을 만들고 설치한다**

스크립트: `dev`=`vite`, `build`=`tsc -b && vite build`, `lint`=`oxlint`, `test`=`vitest run`, `preview`=`vite preview`. `vite.config.ts`는 `vitest/config`의 `defineConfig`를 쓰고 `server.port: 5173`, `server.proxy['/api'] = 'http://localhost:8080'`, `test.environment: 'jsdom'`, `test.setupFiles: './src/test/setup.ts'`. `index.html`은 `lang="ko"`, 제목 "조기축구 매칭". `setup.ts`는 `@testing-library/jest-dom/vitest`를 불러오고 각 테스트 뒤 `cleanup`.

Run (`frontend/`): `npm install`
Expected: 오류 없이 `package-lock.json` 생성. peer dependency 충돌이 나면 `--force`를 쓰지 말고 원인을 보고한다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```tsx
it.each([
  ['/', '모집글'], ['/requests', '보낸 신청'], ['/games', '경기'],
  ['/me', '내 정보'], ['/login', '로그인'],
])('%s 화면을 보여준다', async (path, title) => {
  renderRoute(path)
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
})

it('하단 메뉴로 화면을 이동한다', async () => {
  renderRoute('/')
  await userEvent.click(screen.getByRole('link', { name: '경기' }))
  expect(await screen.findByRole('heading', { level: 1, name: '경기' })).toBeInTheDocument()
})

it('없는 주소는 안내와 홈 링크를 보여준다', async () => {
  renderRoute('/nope')
  expect(await screen.findByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/')
})

it('화면 오류가 나면 내부 메시지 대신 안내를 보여준다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => { throw new Error('secret detail') }
  renderRoute('/', [{ path: '/', element: <Broken />, errorElement: <ErrorPage /> }])
  expect(await screen.findByRole('heading', { name: '화면을 표시할 수 없습니다' })).toBeInTheDocument()
  expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument()
})
```

- [ ] **Step 3: 실패 확인** — Run: `npm test` / Expected: FAIL (`router` 없음)
- [ ] **Step 4: 라우터, 레이아웃, 화면을 구현한다.** `createBrowserRouter`와 타입은 `react-router`, `RouterProvider`는 `react-router/dom`에서 가져온다. 이 단계의 `HomePage`는 제목만 둔다.
- [ ] **Step 5: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 모두 성공, 경고 0

### Task 2: API 클라이언트

**Files:**
- Create: `frontend/src/api/{error.ts,client.ts}`
- Create: `frontend/src/test/server.ts`
- Modify: `frontend/src/test/setup.ts`
- Test: `frontend/src/api/client.test.ts`

**Interfaces:**
- Produces:
  - `export class ApiError extends Error { readonly code: string; readonly status: number | null }`, 생성자 `(code: string, message: string, status: number | null)`
  - `export const apiClient: AxiosInstance` — `baseURL: '/api/v1'`, `timeout: 10_000`. 실패는 `ApiError`로 거절, 취소는 axios의 취소 오류 그대로
  - `export const server` (`msw/node`의 `setupServer()`). `setup.ts`에서 `listen({ onUnhandledRequest: 'error' })`, `resetHandlers`, `close`

| 상황 | `code` | `message` | `status` |
|---|---|---|---|
| 4xx·5xx + 공통 본문 | 서버 값 | 서버 값 | 응답 상태 |
| 응답 없음(연결 실패, 시간 초과) | `NETWORK_ERROR` | 서버에 연결할 수 없습니다. | `null` |
| 공통 형식이 아닌 에러 본문, 또는 2xx인데 `text/html` | `UNKNOWN_ERROR` | 서버 응답을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요. | 응답 상태 |

- [ ] **Step 1: 실패하는 테스트를 쓴다** (핸들러 경로 `*/api/v1/test`)

| 테스트 | 핸들러 | 기대 |
|---|---|---|
| `성공 응답을 돌려준다` | 200 `{ ok: true }` | `data`가 `{ ok: true }` |
| `공통 에러 본문을 ApiError로 바꾼다` | 404 `{ code: 'NOT_FOUND', message: '없음' }` | `code`·`message`·`status 404` |
| `연결 실패는 NETWORK_ERROR` | `HttpResponse.error()` | `NETWORK_ERROR`, `status null` |
| `본문 없는 502는 UNKNOWN_ERROR` | 502 빈 본문 | `UNKNOWN_ERROR`, `status 502` |
| `200 HTML은 UNKNOWN_ERROR` | 200 `text/html` | `UNKNOWN_ERROR`, `status 200` |
| `취소는 ApiError가 아니다` | 응답 지연, `AbortController.abort()` | `axios.isCancel(error)`가 `true` |

각 거절은 `await expect(...).rejects.toMatchObject(...)` 형태로 위 값을 확인한다.

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL (`client` 없음)
- [ ] **Step 3: 응답 인터셉터로 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run build` / Expected: 성공

### Task 3: React Query와 서버 연결 화면

**Files:**
- Create: `frontend/src/api/{queryClient.ts,hello.ts}`
- Modify: `frontend/src/main.tsx`, `frontend/src/pages/HomePage.tsx`, `frontend/src/test/renderRoute.tsx`, `frontend/src/router.test.tsx`
- Test: `frontend/src/api/queryClient.test.ts`, `frontend/src/pages/HomePage.test.tsx`

**Interfaces:**
- Consumes: `apiClient`, `ApiError`, `server`, `renderRoute`
- Produces:
  - `export function shouldRetry(failureCount: number, error: unknown): boolean` — `ApiError`의 `status`가 400~499면 `false`, 그 외 `failureCount < 2`
  - `export function createQueryClient(): QueryClient` — 위 함수를 query 재시도에 사용
  - `export function useHello()` — query key `['hello']`, `GET /hello`, `signal` 전달, 데이터 `{ message: string }`
  - `renderRoute`는 매번 재시도를 끈 새 `QueryClient`로 감싼다

홈 화면: 대기 "서버 확인 중…", 성공 "서버에 연결됐습니다.", 실패는 `role="alert"`로 `ApiError.message`와 "다시 시도" 버튼.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```ts
it('4xx는 재시도하지 않는다', () => {
  expect(shouldRetry(0, new ApiError('NOT_FOUND', '없음', 404))).toBe(false)
})
it('연결 실패와 5xx는 두 번까지 재시도한다', () => {
  const network = new ApiError('NETWORK_ERROR', '연결 실패', null)
  expect(shouldRetry(1, network)).toBe(true)
  expect(shouldRetry(2, network)).toBe(false)
  expect(shouldRetry(0, new ApiError('INTERNAL_ERROR', '오류', 500))).toBe(true)
})
```

```tsx
it('서버에 연결되면 알려준다', async () => {
  server.use(http.get('*/api/v1/hello', () => HttpResponse.json({ message: 'hello' })))
  renderRoute('/')
  expect(screen.getByText('서버 확인 중…')).toBeInTheDocument()
  expect(await screen.findByText('서버에 연결됐습니다.')).toBeInTheDocument()
})

it('연결에 실패하면 안내하고 다시 시도할 수 있다', async () => {
  server.use(http.get('*/api/v1/hello', () => HttpResponse.error(), { once: true }),
             http.get('*/api/v1/hello', () => HttpResponse.json({ message: 'hello' })))
  renderRoute('/')
  expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
  await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
  expect(await screen.findByText('서버에 연결됐습니다.')).toBeInTheDocument()
})
```

`router.test.tsx`에는 `/`를 여는 테스트를 위해 `beforeEach`로 hello 성공 핸들러를 추가한다.

- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL (`queryClient` 없음, 홈에 문구 없음)
- [ ] **Step 3: 구현한다.** `main.tsx`는 `QueryClientProvider` 안에 `RouterProvider`를 둔다.
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공, 경고 0

### Task 4: CI, 문서, 실제 화면 확인

**Files:**
- Create: `.github/workflows/frontend-ci.yml`, `docs/pr/02-frontend-skeleton.md`, `.claude/launch.json`(커밋 제외)
- Modify: `README.md`

- [ ] **Step 1: CI를 작성한다.** 이름 `frontend-ci`. `pull_request`와 `main` push, 경로 필터 `frontend/**`와 워크플로 파일. `permissions: contents: read`. `actions/checkout@v7`, `actions/setup-node@v7`(node 24, npm 캐시, `cache-dependency-path: frontend/package-lock.json`), `npm ci`, `npm run lint`, `npm test`, `npm run build`.
- [ ] **Step 2: 깨끗한 설치로 CI 명령을 로컬에서 확인한다** — Run: `npm ci && npm run lint && npm test && npm run build` / Expected: 모두 성공
- [ ] **Step 3: 브라우저에서 확인한다.** Compose와 백엔드를 띄우고 `.claude/launch.json`의 프론트 서버를 `preview_start`로 연다. 확인: ① 모바일 폭에서 "서버에 연결됐습니다." ② 하단 메뉴 이동 ③ `/nope` 안내 ④ 백엔드를 끄면 에러 문구, 다시 켜고 "다시 시도"로 복구. ④에서 개발 프록시가 돌려주는 상태에 따라 문구가 `UNKNOWN_ERROR`일 수 있으니 실제 문구를 기록한다. 확인 후 서버와 컨테이너를 내린다.
- [ ] **Step 4: README에 프론트 실행·테스트를 추가하고 PR 설명을 쓴다.** 읽는 순서, 문제 → 선택지 → 결정(상대 경로와 프록시, 에러를 한곳에서 변환, 재시도 규칙, Oxlint, jsdom 29), 확인 결과, 브랜치 `feat/02-frontend-skeleton`, 커밋 메시지 `feat: 프론트 뼈대와 API 클라이언트 추가`. 배포에서 새로고침 404를 막는 설정은 PR 03에 남긴다고 적는다.
- [ ] **Step 5: 멈추고 보고한다** — Run: `git status --short -uall` / Expected: 커밋되지 않은 변경, `node_modules`·`dist`·`.claude` 없음
