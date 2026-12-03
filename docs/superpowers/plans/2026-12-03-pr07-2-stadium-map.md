# PR 07-2 카카오맵 구장 찾기 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/stadiums` 화면에서 카카오맵에 구장을 찍고, 내 주변(반경)과 이름·주소로 구장을 찾는다. 지도를 못 불러와도 목록은 쓸 수 있다.

**Architecture:** 백엔드 변경 없이 07-1의 `GET /stadiums?lat&lng&radius`와 06-1의 `GET /stadiums?keyword`를 쓴다. 카카오맵 JS SDK는 npm 패키지 없이 스크립트를 한 번만 불러오는 로더(`map/kakaoLoader.ts`)로 쓰고, 지도 컴포넌트(`StadiumMap`)는 로더가 실패하면 안내 문구만 보인다. 화면(`StadiumsPage`)은 목록이 본체이고 지도는 보조다(지도는 `aria-hidden`, 모든 정보와 동작은 목록에 있다). 키는 `VITE_KAKAO_MAP_KEY`.

**Tech Stack:** React 19, React Query, React Router, Vitest + Testing Library + msw. **새 npm 의존성 없음.**

**Spec:** `docs/superpowers/specs/2026-12-03-stadium-design.md` (4.2의 07-2, 6.5, 7), `docs/superpowers/specs/2026-11-30-design-basics-design.md` (색·글자·버튼)

## Global Constraints

- **`git add`·commit·push를 하지 않는다.** 브랜치는 `feat/07-2-stadium-map`(origin/main에서 만들어 둠).
- 백엔드를 고치지 않는다. 구장 사설 등록과 상세 화면은 07-3 이후다.
- 키는 `import.meta.env.VITE_KAKAO_MAP_KEY`에서만 읽는다. 키가 없거나 SDK를 못 불러오면 지도 자리에 안내만 보이고 목록은 동작한다. 키 값을 코드·문서·테스트·로그에 쓰지 않는다. `frontend/.env.local`은 `.gitignore`에 넣는다.
- SDK 주소: `https://dapi.kakao.com/v2/maps/sdk.js?appkey=<키>&autoload=false`. 스크립트는 페이지당 한 번만 넣고, 로드에 실패하면 다음 호출에서 다시 시도한다(캐시된 실패를 남기지 않는다).
- 화면 주소 `/stadiums`는 로그인 없이 열린다(하단 메뉴 표시). 진입점은 홈의 "구장 찾기" 링크다.
- 위치 권한은 **사용자가 "내 위치" 버튼을 눌렀을 때만** 묻는다. 처음에는 서울시청(37.5663, 126.9779)이 기준이고 화면에 "서울시청 기준"이라고 쓴다. 권한 거부·시간 초과·미지원이면 이유를 보여 주고 기준은 그대로다.
- 반경 선택지는 1·3·5·10·20km, 기본 10km. 한 번에 최대 50건(서버 `size=50`)을 받고, 전체가 50건을 넘으면 "가까운 50곳만 보여 드려요"를 보인다. 키워드는 앞뒤 공백을 지운 1~30자만 요청한다(서버와 같다).
- 색·글자·버튼은 `index.css`의 기존 변수와 클래스를 쓴다. 옐로는 바탕으로만, 선택 표시는 색에만 기대지 않는다(`aria-pressed`/`aria-current`와 굵은 글자 함께).
- 직접 작성한 제품 코드는 약 350줄(상한 500줄). **실제로는 CSS를 더하면 상한을 넘었다**(구현 결과는 PR 문서 참조).
- 구현 중 바뀐 것: 지도의 `origin`은 `null`을 받는다(이름·주소 검색에는 기준 위치가 없다). 50곳 초과 문구는 "N곳 중 가까운 50곳만 보여 드려요"다.

## Review Focus

1. 키가 없거나 SDK 로드가 실패하면 화면이 깨지는가 → 안내만 보이고 목록은 동작 (Task 1, 3)
2. 스크립트가 중복으로 들어가거나 실패가 캐시에 남는다 → 로더 테스트 (Task 1)
3. 요청이 늦게 도착한 이전 결과가 새 조건의 화면을 덮는다 → React Query 키가 조건을 포함, 조건 바뀔 때 이전 목록을 새 조건의 것처럼 보이지 않게 (Task 3)
4. 위치 권한을 화면에 들어오자마자 묻는다 → 버튼으로만 묻는지 (Task 3)
5. 지도에 의존한 정보·동작이 있다 → 목록만으로 모든 것이 되는지 (Task 3)

---

### Task 1: API 훅, 규칙, 지도 로더

**Files:**
- Create: `frontend/src/api/stadium.ts`, `frontend/src/pages/stadiumRules.ts`, `frontend/src/map/kakao.d.ts`, `frontend/src/map/kakaoLoader.ts`
- Modify: `frontend/src/vite-env.d.ts`(`VITE_KAKAO_MAP_KEY` 타입), `.gitignore`(`.env.local`)
- Test: `frontend/src/pages/stadiumRules.test.ts`, `frontend/src/map/kakaoLoader.test.ts`, `frontend/src/api/stadium.test.ts`

**Interfaces:**
- `api/stadium.ts`: 타입 `Stadium`, `NearbyStadium`(+`distanceMeters`), `Paged<T>`. `useNearbyStadiums({lat,lng,radius})`, `useStadiumSearch(keyword: string | null)`(null이면 요청하지 않음). 둘 다 `size=50`. 키는 `['stadiums','nearby',lat,lng,radius]`, `['stadiums','search',keyword]`.
- `stadiumRules.ts`: `SEOUL_CITY_HALL`, `RADIUS_OPTIONS_KM`, `DEFAULT_RADIUS_KM`, `parseKeyword(input) → string | null`(앞뒤 공백 제거, 비었거나 코드포인트 30자 초과면 null), `formatDistance(meters) → '850m' | '1.2km'`(1000m 미만은 m, 이상은 소수 1자리 km, 소수 .0은 `3km`).
- `kakaoLoader.ts`: `loadKakaoMaps(): Promise<KakaoMaps>`, 실패는 `MapUnavailableError`(`reason: 'no-key' | 'load-failed'`).

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `stadiumRules.test.ts`: `formatDistance`(0→`0m`, 850→`850m`, 999→`999m`, 1000→`1km`, 1234→`1.2km`, 19950→`20km`처럼 반올림 경계), `parseKeyword`(공백 제거, `''`·`'  '`→null, 30자 통과, 31자 null, 이모지 같은 서로게이트 쌍은 한 글자로 센다).
  - `stadium.test.ts`(msw): `useNearbyStadiums`가 `lat,lng,radius(미터),size=50`으로 요청하고 응답을 돌려준다, `useStadiumSearch(null)`은 요청하지 않는다, `useStadiumSearch('잠실')`은 `keyword=잠실&size=50`으로 요청한다. 서버 오류는 `ApiError`로 나온다.
  - `kakaoLoader.test.ts`(`vi.resetModules()` 후 동적 import, `import.meta.env`는 `vi.stubEnv`): 키가 없으면 `reason: 'no-key'`로 거부하고 스크립트를 넣지 않는다 / 키가 있으면 `appkey=<키>&autoload=false`인 스크립트를 한 번만 넣고, 스크립트 `load` 후 `window.kakao.maps.load(cb)`가 부르는 콜백을 기다려 `window.kakao.maps`를 돌려준다 / 동시에 두 번 호출해도 스크립트는 하나 / 스크립트 `error`면 `load-failed`로 거부하고 넣은 스크립트를 지운 뒤 다시 호출하면 새로 시도한다 / 이미 로드됐으면 스크립트를 다시 넣지 않는다.
- [ ] **Step 2: 실패 확인** — `cd frontend; npm test -- stadium kakaoLoader` → 모듈이 없어 실패.
- [ ] **Step 3: 구현한다.** `kakao.d.ts`에는 쓰는 것만 선언한다: `window.kakao.maps.{load, Map, LatLng, LatLngBounds, CustomOverlay, event.addListener}`와 쓰는 메서드(`setCenter, setBounds, setLevel, panTo, relayout, setMap, getPosition`).
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 통과.

---

### Task 2: 지도 컴포넌트

**Files:**
- Create: `frontend/src/components/StadiumMap.tsx`
- Test: `frontend/src/components/StadiumMap.test.tsx`

**Interfaces:**
- `StadiumMap({ origin, stadiums, selectedId, onSelect })` — `origin: {lat,lng,label}`(기준 위치 핀), `stadiums: {id,name,latitude,longitude}[]`, `selectedId: number | null`, `onSelect(id)`. 지도 박스는 `aria-hidden`. 로더가 실패하면 박스 대신 `role="status"` 안내(키 없음: "지도 키가 설정되지 않았어요. 목록으로 확인해 주세요." / 로드 실패: "지도를 불러오지 못했어요. 목록으로 확인해 주세요.")를 보인다.
- 핀은 `CustomOverlay`의 DOM(`div.map-pin`, 선택은 `.selected`, 기준 위치는 `.map-origin`)이다. 이미지 파일을 쓰지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 로더를 가짜(`vi.mock('../map/kakaoLoader')`)로 바꿔 호출을 기록하는 가짜 `maps`를 돌려준다. ① 구장 수만큼 핀과 기준 핀이 만들어진다 ② `selectedId`인 핀에만 `selected` 클래스 ③ 핀을 누르면 `onSelect(id)` ④ 구장이 바뀌면 이전 핀을 지우고(`setMap(null)`) 새로 만든다 ⑤ 구장이 있으면 `setBounds`로 기준과 모든 구장이 보이게, 없으면 기준 중심 ⑥ 선택이 바뀌면 그 구장으로 `panTo` ⑦ 로더 실패 두 가지의 안내 문구 ⑧ 언마운트하면 핀을 지운다.
- [ ] **Step 2: 실패 확인** — `npm test -- StadiumMap` → 실패.
- [ ] **Step 3: 구현한다.** 지도 객체는 한 번만 만들고(`useRef`), 핀 갱신은 구장 목록이 바뀔 때만 한다. 로더가 끝나기 전에 언마운트되면 아무것도 만들지 않는다(취소 플래그).
- [ ] **Step 4: 통과 확인.**

---

### Task 3: 구장 찾기 화면과 연결

**Files:**
- Create: `frontend/src/pages/StadiumsPage.tsx`
- Modify: `frontend/src/router.tsx`(`stadiums` 경로), `frontend/src/pages/HomePage.tsx`(링크), `frontend/src/index.css`
- Test: `frontend/src/pages/StadiumsPage.test.tsx`(지도 컴포넌트는 `vi.mock('../components/StadiumMap')`로 `data-testid`가 있는 가짜로 바꾼다), `HomePage.test.tsx`에 링크 한 줄

**화면 구성(위에서 아래):** 제목 "구장 찾기" → 보기 전환 버튼 둘("내 주변" / "이름·주소", `aria-pressed`) → (내 주변) 기준 문구("서울시청 기준" / "내 위치 기준") + "내 위치로 보기" 버튼 + 반경 선택(`select`, "반경") / (이름·주소) 검색 입력과 "검색" 버튼 → 지도 → 결과 목록. 목록 한 줄은 이름, 주소, (내 주변이면) 거리를 가진 **버튼**이고, 누르면 선택(`aria-pressed`)되어 지도가 그 구장으로 이동한다. 목록 위에 "N곳"을 보인다. 비면 "찾은 구장이 없어요", 실패하면 `LoadError`(다시 시도), 불러오는 중에는 "불러오는 중…".

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - 처음에 위치를 묻지 않고(`navigator.geolocation` 호출 0) 서울시청 기준 반경 10km로 요청한다. 목록에 이름·주소·거리(`411m`)가 보이고 "서울시청 기준", "2곳"이 보인다. 지도 가짜에 `origin`과 구장이 전달된다.
  - 반경을 3km로 바꾸면 `radius=3000`으로 다시 요청한다.
  - "내 위치로 보기"를 누르면 `getCurrentPosition`을 부르고, 성공하면 그 좌표로 요청하고 "내 위치 기준"이 된다. 거부하면 "위치 권한이 없어…" 문구(`role="alert"`)를 보이고 서울시청 기준을 유지한다. 시간 초과·미지원도 각각 문구.
  - "이름·주소"로 바꾸면 요청하지 않고 안내만 보인다. 검색어를 넣고 검색하면 `keyword`로 요청하고 거리 없이 목록이 나온다. 공백만 있거나 31자면 요청하지 않고 `role="alert"` 오류 문구. 결과가 없으면 "찾은 구장이 없어요".
  - 목록 항목을 누르면 `aria-pressed=true`이고 지도 가짜의 `selectedId`가 바뀐다. 지도 가짜가 `onSelect`를 부르면 해당 항목이 선택된다. 선택은 목록이 바뀌면 풀린다.
  - 전체가 50건을 넘으면 "가까운 50곳만 보여 드려요"(내 주변) / "50곳만 보여 드려요"(검색).
  - 서버 오류면 오류 문구와 "다시 시도"가 있고 누르면 다시 요청한다.
  - 보기를 바꿔도 이전 조건의 목록이 새 조건의 결과처럼 남지 않는다.
  - 홈에 "구장 찾기" 링크가 있고 누르면 `/stadiums`로 간다. 비로그인으로도 열린다.
- [ ] **Step 2: 실패 확인** — `npm test -- StadiumsPage HomePage` → 실패.
- [ ] **Step 3: 구현한다.** 위치는 `navigator.geolocation.getCurrentPosition(…, { timeout: 10_000 })`, 오류 코드(1 거부, 2 알 수 없음, 3 시간 초과)별 문구. 선택 상태는 조건이 바뀔 때 `key`로 초기화한다. CSS는 `.map-box`(높이 `16rem`, 모서리 `1rem`), `.map-pin`(slate 바탕 + 흰 글자, 선택은 yellow 바탕 + yellow-ink + 두꺼운 테두리), `.map-origin`, `.view-switch`, `.stadium-list`(목록 버튼은 큰 터치 영역, 이름은 굵게)로 `index.css`에 더한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 통과. 이어서 `npm test` 전체.

---

### Task 4: 점검, 브라우저 확인, 문서

**Files:**
- Modify: `README.md`
- Create: `docs/pr/07-2-stadium-map.md`

- [ ] **Step 1: 점검** — `cd frontend; npm run lint; npm run build; npm test` 전부 통과.
- [ ] **Step 2: 브라우저 확인** — 백엔드(`bootRun`)와 프론트(`npm run dev`)를 켜고 375px 폭으로 `/stadiums`를 확인한다. 키가 없는 상태: 안내 문구와 목록이 동작하고 콘솔에 키·SDK 외 오류가 없다. 키가 `frontend/.env.local`에 있으면 지도에 핀이 찍히고 목록 선택이 핀과 연동되는지 본다(키가 없으면 지도 렌더링은 종원이 확인하는 항목으로 문서에 남긴다). 가로 넘침 없음, 키보드 초점이 보임. 확인 뒤 서버와 컨테이너를 내린다.
- [ ] **Step 3: README** — 프론트 환경 변수 절을 더한다: `VITE_KAKAO_MAP_KEY`(JavaScript 키, 로컬은 `frontend/.env.local`, 배포는 Vercel 환경 변수, 빌드 때 들어가므로 바꾸면 다시 배포), 카카오 개발자 앱에 도메인 등록(로컬 `http://localhost:5173`, Vercel 주소)과 카카오맵 사용 설정.
- [ ] **Step 4: `docs/pr/07-2-stadium-map.md`** — `docs/pr/07-1-stadium-radius.md`와 같은 구성: 브랜치, 커밋 메시지 `feat: 카카오맵 구장 찾기 화면 추가`, 무엇이 생기나, 읽는 순서, 문제 → 선택지 → 결정(지도 SDK를 npm 없이 로더로, 목록이 본체이고 지도는 보조, 위치 권한은 버튼으로만, 핀을 `CustomOverlay`로, 최대 50건), 확인 방법, 확인 결과(실제 출력), 남은 항목. 종원이 할 일(키 넣기, Vercel 환경 변수와 재배포, 지도 직접 확인)을 눈에 띄게 적는다.
