# PR 04-3 화면 디자인 기초 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 이미 있는 화면에 슬레이트 + 옐로 디자인(색, 글꼴, 버튼, 입력 칸, 머리말, 하단 메뉴)을 적용한다. 동작은 바꾸지 않는다.

**Architecture:** 색과 크기는 `index.css`의 CSS 변수 한 곳에 둔다. 하단 메뉴를 숨길지는 라우트의 `handle`로 정하고 `AppLayout`이 읽는다. 로그인·가입은 닫기와 큰 제목이 있는 전용 머리말을 쓴다.

**Tech Stack:** 기존 그대로. 새 npm 의존성 없음. 글꼴만 Google Fonts에서 불러온다.

**Spec:** `docs/superpowers/specs/2026-11-30-design-basics-design.md`

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 현재 브랜치가 `feat/04-3-design-basics`인지 확인만 한다.
- 로그인, 저장, 로그아웃, 이동의 동작과 `src/api`의 코드는 바꾸지 않는다.
- 색 값은 `index.css`의 `:root`에만 쓴다.
- 색: ink `#1B232C`, slate `#37424E`, sub `#5A6672`, yellow `#FFD84D`, yellow-soft `#FFF3C4`, yellow-ink `#27303A`, panel `#F4F5F7`, line `#E3E7EB`, field-border `#84909C`, danger `#A3261E`, 흰색 `#FFFFFF`.
- 옐로는 바탕색으로만 쓴다. 흰 바탕 위의 옐로 글자는 금지.
- 글꼴: `'Noto Sans KR'`(400·500·700·900, `display=swap`), 다음은 지금의 시스템 글꼴 목록.
- 크기: 화면 제목 24px/900, 큰 문구 28px/900/줄 높이 1.35, 본문·입력 16px, 보조 12~14px, 입력 이름표 13px 굵게, 버튼·입력 높이 52px·모서리 14px, 카드 모서리 16px, 하단 메뉴 높이 72px.
- 화면 문구·주석·문서는 한국어. 모바일 폭 우선, 일반 CSS.
- 범위 밖: 팀·모집글·지도 화면, 백엔드, 다크 모드, 로고.
- 직접 작성한 코드 약 500줄 이내.

## Review Focus

1. 320px 폭: 큰 문구, 하단 메뉴, 입력 칸이 가로로 넘치지 않는다 (Task 4)
2. 낮은 화면(375×667): 하단 메뉴가 저장·로그아웃 버튼을 가리지 않고, 끝까지 스크롤된다 (Task 4)
3. 키보드로 이동할 때 흰 바탕과 슬레이트 버튼에서 초점 테두리가 보인다 (Task 4)
4. Google Fonts를 불러오지 못해도 시스템 글꼴로 모든 글자가 보인다 (Task 4)
5. 서버에 연결하지 못해 로그인 확인에 실패해도, 메뉴가 없는 로그인 화면에서 홈으로 나갈 수 있다 (Task 3)

---

### Task 1: 색, 글꼴, 공통 모양

**Files:**
- Modify: `frontend/src/index.css`, `frontend/index.html`, `frontend/src/components/PageHeader.tsx`(주석), `frontend/src/pages/MePage.tsx`

**Interfaces:**
- Produces: CSS 변수 `--ink`, `--slate`, `--sub`, `--yellow`, `--yellow-soft`, `--yellow-ink`, `--panel`, `--line`, `--field-border`, `--danger`, `--paper`(흰색), `--nav-height: 4.5rem`

모양만 바뀌어 단위 테스트를 새로 쓰지 않는다. 기존 테스트와 아래 검색으로 확인하고, 눈으로 보는 확인은 Task 4에서 한다.

- [ ] **Step 1: 바꾼다**
  - `--pitch`, `--chalk`, `--mist`, `--bib`를 없애고 위 변수로 바꾼다. `.app` 바깥 바탕은 `--panel`.
  - 머리말: `--paper` 바탕에 `--ink` 제목. 초록 바탕, 아래 줄, 센터 서클(`::after`)을 없앤다. `PageHeader`의 센터 서클 주석도 고친다.
  - 버튼: `--slate` 바탕 + `--paper` 글자. `.secondary`는 흰 바탕 + slate 테두리.
  - 로그아웃: `MePage`의 `className="secondary"`를 `text-button`으로 바꾼다. `text-button`은 배경·테두리 없이 `--sub` 색 밑줄 글자, 최소 높이 44px. 요소는 `button`이고 가운데 정렬.
  - 입력 칸: 테두리 `--field-border`, 오류는 `--danger`, 읽기 전용은 `--panel` 바탕.
  - `:focus-visible`: `3px solid var(--slate)`, `outline-offset: 2px`.
  - 하단 메뉴의 색은 변수로 바꾸되 모양은 Task 2에서 바꾼다.
  - `index.html`: `fonts.googleapis.com`·`fonts.gstatic.com` preconnect와 글꼴 `<link>`, `theme-color`는 `#FFFFFF`.
- [ ] **Step 2: 색 값 위치 확인** — Run (`frontend/`): `git grep --untracked -nE "#[0-9a-fA-F]{3,8}\b|rgb\(" -- src` / Expected: `src/index.css`의 `:root` 안 줄만 나온다
- [ ] **Step 3: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 테스트 87개 통과, 성공

### Task 2: 하단 메뉴

**Files:**
- Create: `frontend/src/components/NavIcon.tsx`
- Modify: `frontend/src/components/AppLayout.tsx`, `frontend/src/index.css`
- Test: `frontend/src/router.test.tsx`

**Interfaces:**
- Consumes: `--yellow`, `--ink`, `--sub`, `--nav-height`
- Produces: `type NavIconName = 'home' | 'requests' | 'games' | 'me'`, `NavIcon({ name }: { name: NavIconName })` — `aria-hidden="true"`인 24×24 SVG(`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, 끝·모서리 `round`)

아이콘 도형(시안):

| name | 도형 |
|---|---|
| home | `<path d="M4 11l8-7 8 7v9H4z" />` |
| requests | `<path d="M21 4L3 11l7 3 3 7z" />`, `<path d="M10 14l11-10" />` |
| games | `<rect x="4" y="5" width="16" height="15" rx="2" />`, `<path d="M4 10h16M8 3v4M16 3v4" />` |
| me | `<circle cx="12" cy="8" r="4" />`, `<path d="M5 20c1-4 4-5 7-5s6 1 7 5" />` |

모양: 메뉴 높이 `--nav-height`, 아이콘 아래 12px 글자. 선택하지 않은 항목은 `--sub`, 선 두께 1.8. 선택한 항목은 `--ink` 굵은 글자, 선 두께 2.2, 아이콘 뒤에 52×30px `--yellow` 알약. 지금의 위쪽 선 표시는 없앤다.

- [ ] **Step 1: 실패하는 테스트를 `router.test.tsx`에 쓴다**
  ```tsx
  it('하단 메뉴는 장식 아이콘과 글자로 보이고, 지금 화면을 표시한다', async () => {
    renderRoute('/games')
    const menu = await screen.findByRole('navigation', { name: '주 메뉴' })

    for (const name of ['모집', '신청', '경기', '내 정보']) {
      const link = within(menu).getByRole('link', { name })
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
    expect(within(menu).getByRole('link', { name: '경기' })).toHaveAttribute('aria-current', 'page')
    expect(within(menu).getByRole('link', { name: '모집' })).not.toHaveAttribute('aria-current')
  })
  ```
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: 새 테스트만 FAIL (`svg`가 없음)
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공

### Task 3: 로그인·가입 화면

**Files:**
- Create: `frontend/src/components/AuthHeader.tsx`, `frontend/src/test/headings.ts`
- Modify: `frontend/src/router.tsx`, `frontend/src/components/AppLayout.tsx`, `frontend/src/pages/{LoginPage,SignupPage}.tsx`, `frontend/src/index.css`
- Test: `frontend/src/router.test.tsx`, `frontend/src/components/RequireAuth.test.tsx`, `frontend/src/pages/{LoginPage,SignupPage,MePage}.test.tsx`

**Interfaces:**
- Consumes: `NavIcon`을 쓰는 `AppLayout`
- Produces:
  - `AuthHeader({ children }: { children: ReactNode })` — 왼쪽 위 `/`로 가는 링크(`aria-label="닫기"`, 44×44px, X 모양 SVG `<path d="M6 6l12 12M18 6L6 18" />`), 그 아래 `children`을 담은 `h1`
  - `login`, `signup` 라우트의 `handle: { hideNav: true }`. `AppLayout`은 `useMatches()`로 읽어 메뉴를 그리지 않고, 그때는 `.app`의 아래 여백도 없앤다
  - `test/headings.ts`: `LOGIN_HEADING = /^로그인하고\s*상대 팀\s*을 찾아보세요$/`, `SIGNUP_HEADING = /^가입하고\s*상대 팀\s*을 만나보세요$/`

제목 모양: `로그인하고` / 줄바꿈 / `상대 팀`(옐로 밑줄, `box-shadow: inset 0 -12px 0 var(--yellow)`) `을 찾아보세요`. 가입은 `가입하고` / 줄바꿈 / `상대 팀`(같은 밑줄) `을 만나보세요`. 줄바꿈 앞에 공백을 둔다. 버튼과 링크 문구("로그인", "가입하기", "회원가입")는 그대로다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 기존 테스트에서 level 1 제목 `'로그인'`은 `LOGIN_HEADING`, `'회원가입'`은 `SIGNUP_HEADING`으로 바꾼다. 각 파일의 `heading` 도우미는 `string | RegExp`를 받는다. 버튼·링크 이름은 바꾸지 않는다.
  - `router.test.tsx`에 추가한다.
  ```tsx
  it.each([
    ['/login', LOGIN_HEADING],
    ['/signup', SIGNUP_HEADING],
  ])('%s에는 하단 메뉴가 없고, 닫으면 홈으로 간다', async (path, title) => {
    renderRoute(path)
    await screen.findByRole('heading', { level: 1, name: title })
    expect(screen.queryByRole('navigation', { name: '주 메뉴' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: '닫기' }))

    expect(await screen.findByRole('heading', { level: 1, name: '모집글' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: '주 메뉴' })).toBeInTheDocument()
  })

  it('로그인 상태를 확인하지 못해도 로그인 화면을 닫을 수 있다', async () => {
    server.use(http.post('*/api/v1/auth/reissue', () => HttpResponse.error()))

    renderRoute('/login')

    expect(await screen.findByRole('link', { name: '닫기' })).toHaveAttribute('href', '/')
  })
  ```
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: 제목과 닫기를 확인하는 테스트가 FAIL
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — Run: `npm test && npm run lint && npm run build` / Expected: 성공. 이어서 Task 1 Step 2의 검색도 다시 확인한다

### Task 4: 브라우저 확인과 문서

**Files:**
- Create: `docs/pr/04-3-design-basics.md`

- [ ] **Step 1: 브라우저에서 확인한다.** 임시 MySQL·Redis 컨테이너와 18080의 백엔드를 띄우고 `API_PROXY_TARGET`으로 15173의 프론트를 연결한다(사용자의 DB, 8080, 5173은 건드리지 않는다). `example.com` 테스트 계정을 쓴다.
  - 375px: 홈, 가입, 로그인, 내 정보, 신청, 없는 주소, 백엔드를 끈 상태의 `/me`
  - 320px: 가로 넘침 없음 (`document.documentElement.scrollWidth <= innerWidth`)
  - 375×667: 내 정보를 끝까지 스크롤하면 로그아웃이 메뉴에 가리지 않음
  - Tab 키로 닫기, 입력 칸, 버튼, 메뉴의 초점이 보임
  - `getComputedStyle(document.body).fontFamily`와 `document.fonts.check('900 24px "Noto Sans KR"')`로 글꼴 확인. 대체 글꼴은 글꼴 `<link>`를 DOM에서 지운 뒤 화면으로 확인
  - 가입 → 수정 → 로그아웃 → 로그인의 동작이 그대로임
  - 끝나면 컨테이너와 서버를 내리고, **확인에 쓴 브라우저 탭을 닫고**, `.claude/launch.json`을 되돌린다
- [ ] **Step 2: PR 설명을 쓴다.** 읽는 순서, 바뀐 모습, 문제 → 선택지 → 결정(색, 글꼴, 입력 테두리, 로그인 화면의 메뉴 숨김), 확인 결과, 남긴 것, 시안 링크, 브랜치 `feat/04-3-design-basics`, 커밋 메시지 `feat: 화면 디자인 기초 적용`.
- [ ] **Step 3: 멈추고 보고한다** — Run: `git status --short -uall`
