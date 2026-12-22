# 최소 PWA (N-1) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (인라인 실행). 단계는 체크박스(`- [ ]`)로 추적한다. **커밋·푸시는 하지 않는다(종원이 직접 한다).** 이 계획 전체가 PR 하나다.

**Goal:** 킥오프를 홈 화면에 추가할 수 있게 하고(매니페스트·아이콘), 푸시를 받아 띄우는 서비스 워커를 두고, 아이폰에서 홈 화면 추가 방법을 안내한다.

**Architecture:** 서비스 워커는 라이브러리 없이 `frontend/public/sw.js` 하나로 쓴다. 캐시(`fetch` 처리)는 넣지 않는다. 등록은 배포 빌드에서만 한다. "안내가 필요한가"는 `src/pwa/installGuide.ts`의 순수 함수로 판단하고, 홈의 띠와 내 정보의 "알림" 칸은 그 결과만 그린다. 백엔드 변경 없음.

**Tech Stack:** React, TypeScript, Vite, Vitest(jsdom), Testing Library / 아이콘 생성은 Python + Pillow.

**Spec:** [2026-12-22-notification-design.md](../specs/2026-12-22-notification-design.md) 3장, 6.1, 7.2(서비스 워커 동작), 8장 N-1

## Global Constraints
- 새 npm 라이브러리 없음. 백엔드·마이그레이션 변경 없음.
- 오프라인 캐시 없음: `sw.js`에 `fetch` 이벤트 처리기를 두지 않는다.
- 매니페스트: `name`·`short_name` "킥오프", `start_url` `/`, `display` `standalone`, 아이콘 192·512 PNG, 애플 아이콘 180 PNG.
- 설치 안내는 **iOS(아이폰·아이패드)이면서 홈 화면에서 연 상태가 아닐 때만** 보인다. 안드로이드·PC에는 보이지 않는다.
- 안내 문구: "홈 화면에 추가하면 경기·신청 알림을 받을 수 있어요" / "[공유] → [홈 화면에 추가]".
- 색은 `index.css`의 `:root` 값만 쓴다. 누를 수 있는 것은 44px 이상, 글씨 12px 이상.
- 커밋하지 않는다. PR 문서는 `docs/pr/n-1-pwa.md`.

## Review Focus
- 푸시 데이터가 없거나 JSON이 아니어도 서비스 워커가 기본 알림("새 알림이 있어요", `/`)을 띄운다 → Task 2.
- 푸시의 `url`이 다른 사이트 주소(`https://…`, `//evil.com`)이면 열지 않고 `/`로 간다 → Task 2.
- 킥오프 창이 이미 열려 있으면 새 창을 띄우지 않고 그 창을 앞으로 가져와 이동한다 → Task 2.
- 아이패드(iPadOS는 맥 사파리로 자신을 소개한다)에도 안내가 보이고, 맥 PC에는 안 보인다 → Task 3.
- 사파리 개인정보 보호 모드처럼 `localStorage`가 막혀도 홈이 깨지지 않는다(띠는 닫히고, 다음에 다시 보일 수 있음) → Task 4.

---

## File Structure

| 파일 | 하는 일 |
|---|---|
| `tools/pwa-icons/make_icons.py` (새) | 임시 아이콘 3장을 만든다. 종원이 그림을 바꾸고 싶으면 이걸 고치거나 PNG를 덮어쓴다 |
| `frontend/public/manifest.webmanifest` (새) | 앱 이름·아이콘·시작 주소 |
| `frontend/public/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (새) | 아이콘 |
| `frontend/index.html` (수정) | 매니페스트·애플 아이콘·애플 앱 제목 연결 |
| `frontend/public/sw.js` (새) | `push`를 받아 알림을 띄우고, `notificationclick`에서 창을 연다 |
| `frontend/src/pwa/registerServiceWorker.ts` (새) | 배포 빌드에서만 `/sw.js` 등록 |
| `frontend/src/main.tsx` (수정) | 등록 함수 호출 |
| `frontend/src/pwa/installGuide.ts` (새) | iOS·홈 화면 판단, 띠 닫힘 기억 |
| `frontend/src/components/InstallGuide.tsx` (새) | 안내 내용, 홈 띠(`InstallBanner`), 내 정보 칸(`NotificationSection`) |
| `frontend/src/pages/HomePage.tsx`, `MePage.tsx` (수정) | 띠와 칸 배치 |
| `frontend/src/index.css` (수정) | 띠·칸 스타일 |
| `docs/pr/n-1-pwa.md` (새) | PR 기록 |

---

### Task 1: 매니페스트와 아이콘

**Files:**
- Create: `tools/pwa-icons/make_icons.py`, `frontend/public/manifest.webmanifest`, `frontend/public/icons/*.png`
- Modify: `frontend/index.html`
- Test: `frontend/src/pwa/manifest.test.ts`

**Interfaces:**
- Produces: 정적 경로 `/manifest.webmanifest`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/apple-touch-icon.png`.

- [ ] **Step 1: 실패하는 테스트 작성** — `manifest.test.ts`는 `node:fs`로 `public/` 파일을 읽는다(경로는 `new URL('../../public/…', import.meta.url)`).

```ts
test('매니페스트가 홈 화면 앱으로 열리게 한다', () => {
  const manifest = JSON.parse(readPublic('manifest.webmanifest'))
  expect(manifest).toMatchObject({ name: '킥오프', short_name: '킥오프', start_url: '/', display: 'standalone' })
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }),
    expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }),
  ]))
})

test.each([['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]])(
  '%s는 %i px 정사각형 PNG다', (file, size) => {
    expect(pngSize(readPublicBytes(`icons/${file}`))).toEqual({ width: size, height: size })
  })

test('index.html이 매니페스트와 애플 아이콘을 연결한다', () => {
  const html = readFrontend('index.html')
  expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"')
  expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"')
  expect(html).toContain('<meta name="apple-mobile-web-app-title" content="킥오프"')
})
```

`pngSize`는 테스트 파일 안의 작은 함수다: PNG 시그니처(8바이트)를 확인하고 16~23바이트의 너비·높이(빅엔디언 32비트)를 읽는다.

- [ ] **Step 2: 실패 확인** — `npx vitest run src/pwa/manifest.test.ts` → 파일이 없어 FAIL.

- [ ] **Step 3: `tools/pwa-icons/make_icons.py` 작성 후 실행** — Pillow로 `--yellow`(#ffd84d) 바탕 위에 `--ink`(#1b232c) 공 모양(원 + 가운데 흰 오각형)을 그린다. 512·192는 안쪽 80% 안에 그려 안드로이드가 모서리를 잘라도 남게 하고(`purpose`는 `any`), 180(애플)은 투명 없이 꽉 채운다. 출력 경로는 인자로 받는다: `python tools/pwa-icons/make_icons.py frontend/public/icons`.

- [ ] **Step 4: `manifest.webmanifest` 작성** — 위 값에 `background_color` `#f4f5f7`(`--panel`), `theme_color` `#ffffff`(index.html의 기존 값), `lang` `ko`.

- [ ] **Step 5: `index.html`에 세 줄 추가** — 테스트의 `<link rel="manifest">`, `<link rel="apple-touch-icon">`, `<meta name="apple-mobile-web-app-title">`. 기존 `<title>`은 그대로 둔다.

- [ ] **Step 6: 통과 확인** — `npx vitest run src/pwa/manifest.test.ts` → PASS.

---

### Task 2: 서비스 워커

**Files:**
- Create: `frontend/public/sw.js`, `frontend/src/pwa/registerServiceWorker.ts`
- Modify: `frontend/src/main.tsx`
- Test: `frontend/src/pwa/sw.test.ts`, `frontend/src/pwa/registerServiceWorker.test.ts`

**Interfaces:**
- Produces (N-3이 보낼 푸시 형식): 푸시 데이터는 JSON `{ "title"?: string, "body": string, "url": string }`. 알림의 `data.url`에 앱 안 경로가 담긴다.
- Produces: `registerServiceWorker(env?: { prod: boolean; navigator: Navigator }): void`.

- [ ] **Step 1: 실패하는 테스트 작성** — `sw.test.ts`는 `public/sw.js` 글을 읽어 `new Function('self', source)(fakeSelf)`로 실행한다. `fakeSelf`는 `addEventListener`로 처리기를 모으고, `registration.showNotification`, `clients.matchAll`, `clients.openWindow`, `location.origin`(`https://kickoff-bay.vercel.app`)을 가짜로 둔다. 이벤트는 `{ data, waitUntil(p) }` 객체로 넘기고 `waitUntil`에 받은 약속을 기다린다.

```ts
test('푸시 데이터로 알림을 띄운다', async () => {
  await push({ json: () => ({ title: '킥오프', body: 'FC한강이 신청했어요', url: '/requests' }) })
  expect(showNotification).toHaveBeenCalledWith('킥오프',
    expect.objectContaining({ body: 'FC한강이 신청했어요', data: { url: '/requests' }, icon: '/icons/icon-192.png' }))
})

test.each([['데이터 없음', null], ['JSON 아님', { json: () => { throw new SyntaxError() } }]])(
  '%s이면 기본 알림을 띄운다', async (_, data) => {
    await push(data)
    expect(showNotification).toHaveBeenCalledWith('킥오프',
      expect.objectContaining({ body: '새 알림이 있어요', data: { url: '/' } }))
  })

test.each(['https://evil.com/x', '//evil.com/x', 'javascript:alert(1)', ''])(
  '앱 밖 주소 %s는 /로 바꾼다', async (url) => {
    await push({ json: () => ({ body: '알림', url }) })
    expect(showNotification).toHaveBeenCalledWith('킥오프', expect.objectContaining({ data: { url: '/' } }))
  })

test('열린 창이 있으면 그 창으로 이동해 앞으로 가져온다', async () => {
  const win = { url: 'https://kickoff-bay.vercel.app/', navigate: vi.fn(async () => win), focus: vi.fn() }
  matchAll.mockResolvedValue([win])
  await click({ url: '/games/3' })
  expect(win.navigate).toHaveBeenCalledWith('/games/3')
  expect(win.focus).toHaveBeenCalled()
  expect(openWindow).not.toHaveBeenCalled()
})

test('열린 창이 없으면 새 창을 연다', async () => {
  matchAll.mockResolvedValue([])
  await click({ url: '/games/3' })
  expect(openWindow).toHaveBeenCalledWith('/games/3')
})

test('누르면 알림을 닫는다', async () => { /* click 후 notification.close 호출 */ })

test('fetch 처리기가 없다(캐시하지 않는다)', () => {
  expect(registeredTypes()).toEqual(expect.arrayContaining(['push', 'notificationclick']))
  expect(registeredTypes()).not.toContain('fetch')
})
```

`registerServiceWorker.test.ts`:
```ts
test('배포 빌드에서 /sw.js를 등록한다', () => { /* prod: true → register('/sw.js') 한 번 */ })
test('개발 중에는 등록하지 않는다', () => { /* prod: false → register 호출 없음 */ })
test('서비스 워커를 지원하지 않는 브라우저에서는 아무 일도 하지 않는다', () => { /* navigator에 serviceWorker 없음 → 오류 없음 */ })
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/pwa/sw.test.ts src/pwa/registerServiceWorker.test.ts` → FAIL.

- [ ] **Step 3: `public/sw.js` 작성** — 모듈이 아닌 일반 스크립트. `self.addEventListener('install', () => self.skipWaiting())`, `activate`에서 `self.clients.claim()`(가짜 `self`에도 두 함수를 둔다). `push`는 위 형식을 읽고, `url`이 `/`로 시작하고 `//`로 시작하지 않을 때만 쓴다(아니면 `/`). `notificationclick`은 `notification.close()` 후 `clients.matchAll({ type: 'window', includeUncontrolled: true })`에서 `self.location.origin`으로 시작하는 첫 창을 `navigate` + `focus`, 없으면 `openWindow`. 맨 위 주석에 "캐시하지 않는다(설계 2장)"를 적는다. 테스트가 가짜 `self`를 넘기므로 전역 `clients`·`registration` 대신 항상 `self.clients`·`self.registration`으로 쓴다.

- [ ] **Step 4: `registerServiceWorker` 작성, `main.tsx`에서 호출** — 기본값은 `{ prod: import.meta.env.PROD, navigator }`. 등록 실패는 `console.warn`만 하고 앱은 계속 뜬다. `window`의 `load` 뒤에 등록해 첫 화면을 늦추지 않는다.

- [ ] **Step 5: 통과 확인** — Step 2 명령 → PASS.

---

### Task 3: 안내가 필요한지 판단

**Files:**
- Create: `frontend/src/pwa/installGuide.ts`
- Test: `frontend/src/pwa/installGuide.test.ts`

**Interfaces:**
- Produces:
  - `type DeviceInfo = { userAgent: string; maxTouchPoints: number; standalone: boolean }`
  - `needsInstallGuide(device: DeviceInfo): boolean`
  - `currentDevice(): DeviceInfo` — `navigator.userAgent`, `navigator.maxTouchPoints`, `window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true`. jsdom에는 `matchMedia`가 없으므로 없으면 `false`로 본다(기존 홈·내 정보 테스트가 깨지지 않게).
  - `isBannerDismissed(): boolean`, `dismissBanner(): void` — 키 `kickoff.installBannerDismissed`. `localStorage`가 막혀 예외가 나면 `false`를 돌려주고 / 아무 일도 안 한다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

test.each([
  ['아이폰 사파리', IPHONE, 5, false, true],
  ['아이폰 크롬', IPHONE_CHROME, 5, false, true],
  ['아이패드(맥으로 소개)', IPAD, 5, false, true],
  ['홈 화면에서 연 아이폰', IPHONE, 5, true, false],
  ['맥 사파리', IPAD, 0, false, false],
  ['안드로이드', ANDROID, 5, false, false],
  ['윈도우 PC', WINDOWS, 0, false, false],
])('%s → %s', (_, userAgent, maxTouchPoints, standalone, expected) => {
  expect(needsInstallGuide({ userAgent, maxTouchPoints, standalone })).toBe(expected)
})

test('띠를 닫으면 기억한다', () => { /* dismissBanner() 후 isBannerDismissed() === true */ })
test('localStorage가 막혀도 예외가 나지 않는다', () => {
  /* vi.spyOn(Storage.prototype, 'getItem'/'setItem').mockImplementation(() => { throw new DOMException('', 'SecurityError') }) */
  expect(isBannerDismissed()).toBe(false)
  expect(() => dismissBanner()).not.toThrow()
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/pwa/installGuide.test.ts` → FAIL.

- [ ] **Step 3: 구현** — iOS 판단: 사용자 에이전트에 `iPhone|iPad|iPod`가 있거나, `Macintosh`이면서 `maxTouchPoints > 1`. iOS이고 `standalone`이 아니면 `true`.

- [ ] **Step 4: 통과 확인** — Step 2 명령 → PASS.

---

### Task 4: 홈 띠와 내 정보 "알림" 칸

**Files:**
- Create: `frontend/src/components/InstallGuide.tsx`
- Modify: `frontend/src/pages/HomePage.tsx`, `frontend/src/pages/MePage.tsx`, `frontend/src/index.css`
- Test: `frontend/src/components/InstallGuide.test.tsx`, `frontend/src/pages/HomePage.test.tsx`, `frontend/src/pages/MePage.test.tsx`

**Interfaces:**
- Consumes: Task 3의 `needsInstallGuide`, `currentDevice`, `isBannerDismissed`, `dismissBanner`.
- Produces:
  - `InstallBanner({ device?: DeviceInfo })` — 필요하고 닫지 않았을 때만 `role="region"`·`aria-label="홈 화면에 추가 안내"`, 닫기 버튼 `aria-label="안내 닫기"`.
  - `NotificationSection({ device?: DeviceInfo })` — 제목 "알림"(`h2`). 안내가 필요하면 안내 내용, 아니면 아무것도 그리지 않는다(`null`). N-3에서 이 자리에 "알림 받기"가 들어간다.
  - `device`의 기본값은 `currentDevice()`. 테스트는 값을 넘긴다.

- [ ] **Step 1: 실패하는 테스트 작성** — `InstallGuide.test.tsx`

```ts
test('아이폰 사파리에서 띠가 보이고 닫으면 사라진 채로 남는다', async () => {
  const { unmount } = render(<InstallBanner device={IPHONE_SAFARI} />)
  const banner = screen.getByRole('region', { name: '홈 화면에 추가 안내' })
  expect(banner).toHaveTextContent('홈 화면에 추가하면 경기·신청 알림을 받을 수 있어요')
  expect(banner).toHaveTextContent('[공유] → [홈 화면에 추가]')
  await userEvent.click(screen.getByRole('button', { name: '안내 닫기' }))
  expect(screen.queryByRole('region', { name: '홈 화면에 추가 안내' })).not.toBeInTheDocument()
  unmount(); render(<InstallBanner device={IPHONE_SAFARI} />)
  expect(screen.queryByRole('region', { name: '홈 화면에 추가 안내' })).not.toBeInTheDocument()
})

test.each([['안드로이드', ANDROID_DEVICE], ['홈 화면에서 연 아이폰', IPHONE_STANDALONE]])(
  '%s에서는 띠가 없다', (_, device) => {
    render(<InstallBanner device={device} />)
    expect(screen.queryByRole('region', { name: '홈 화면에 추가 안내' })).not.toBeInTheDocument()
  })

test('내 정보의 안내는 띠를 닫아도 보인다', () => {
  dismissBanner()
  render(<NotificationSection device={IPHONE_SAFARI} />)
  expect(screen.getByRole('heading', { name: '알림' })).toBeInTheDocument()
  expect(screen.getByText(/\[공유\] → \[홈 화면에 추가\]/)).toBeInTheDocument()
})

test('안내가 필요 없으면 알림 칸을 그리지 않는다', () => {
  render(<NotificationSection device={ANDROID_DEVICE} />)
  expect(screen.queryByRole('heading', { name: '알림' })).not.toBeInTheDocument()
})
```

`afterEach`에서 `localStorage.clear()`. `HomePage.test.tsx`와 `MePage.test.tsx`에는 jsdom 기본 사용자 에이전트(iOS 아님)에서 띠·칸이 없어 기존 테스트가 그대로 통과하는지만 확인한다(새 테스트 없음).

- [ ] **Step 2: 실패 확인** — `npx vitest run src/components/InstallGuide.test.tsx` → FAIL.

- [ ] **Step 3: `InstallGuide.tsx` 작성** — 띠는 닫기 상태를 `useState(() => isBannerDismissed())`로 시작하고 닫기 누르면 `dismissBanner()` 후 상태를 바꾼다. 안내 내용(문구 두 줄과 📲)은 두 컴포넌트가 같은 내부 컴포넌트를 쓴다. 📲는 `aria-hidden`.

- [ ] **Step 4: 배치** — `HomePage`: `.page-body` 맨 앞, `PostTabs` 위에 `<InstallBanner />`. `MePage`: `MyTeams`와 `LogoutButton` 사이에 `<NotificationSection />`.

- [ ] **Step 5: 스타일** — `.install-banner`: `--yellow-soft` 바탕, `--yellow-ink` 글씨, `--radius-card`, 닫기 버튼 2.75rem(44px) 정사각형. 내 정보 칸은 `.profile-card`와 같은 카드 모양. 색은 `:root` 값만.

- [ ] **Step 6: 통과 확인** — `npx vitest run` (전체) → PASS. `npm run lint` → 경고 0. `npm run build` → 성공, `dist/`에 `sw.js`, `manifest.webmanifest`, `icons/` 세 장이 있다.

---

### Task 5: 실제 기기 확인과 PR 기록

**Files:**
- Create: `docs/pr/n-1-pwa.md`

- [ ] **Step 1: 로컬 배포 빌드 확인** — `npm run build && npm run preview` 후 브라우저 창에서 `http://localhost:4173` 열기. 개발자 도구 Application 탭에서 매니페스트(이름 "킥오프", 아이콘 2장)와 서비스 워커 `sw.js`가 `activated`인지 확인한다. 같은 탭의 Push 버튼에 `{"body":"시험","url":"/games"}`를 넣어 알림이 뜨고 누르면 `/games`로 가는지 확인한다(알림 허용 필요). 모바일 아이폰 크기 + 아이폰 사용자 에이전트로 띠가 보이는지 본다.

- [ ] **Step 2: PR 기록 작성** — 다른 `docs/pr/*.md`처럼: 읽는 순서, 문제 → 선택지(직접 쓴 서비스 워커 vs Vite 플러그인, 캐시 넣기 vs 빼기) → 결정 → 확인 방법, 커밋 메시지·브랜치 이름 제안(`feat/n1-pwa`). 배포 뒤 **종원이 아이폰에서 할 확인**을 목록으로 적는다: PC 브라우저로 `https://kickoff-bay.vercel.app/sw.js`와 `/manifest.webmanifest`가 화면(index.html)이 아니라 파일 내용으로 열리는지(Vercel rewrites보다 정적 파일이 먼저인지) → 사파리로 kickoff-bay.vercel.app 열기 → 띠가 보임 → 공유 → 홈 화면에 추가 → 아이콘·이름 "킥오프" → 홈 화면에서 열면 주소창 없음, 띠 없음 → 내 정보에 "알림" 칸 없음. 실제 푸시는 N-3에서 확인한다고 적는다.

- [ ] **Step 3: 멈추고 보고** — 커밋하지 않는다. 종원에게 바뀐 파일과 확인 결과를 알린다.
