# PR 02 프론트 뼈대

- 브랜치: `feat/02-frontend-skeleton`
- 커밋 메시지: `feat: 프론트 뼈대와 API 클라이언트 추가`

## 무엇이 생기나
하단 메뉴가 있는 모바일 레이아웃, 화면 이동, 공통 API 클라이언트, 서버 연결을 확인하는 홈 화면, 프론트 CI.
로그인, 지도, 실제 기능 화면은 이후 PR에서 만듭니다.

## 읽는 순서
경로는 `frontend/` 기준입니다.

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `package.json`, `vite.config.ts` | 스크립트, 개발 프록시, 테스트 설정 |
| 2 | `src/main.tsx` → `src/router.tsx` | 앱이 시작되고 주소가 화면이 되는 흐름 |
| 3 | `src/components/AppLayout.tsx`, `PageHeader.tsx` | 공통 레이아웃. `<Outlet />` 자리에 화면이 들어감 |
| 4 | `src/pages/` | 화면. `ErrorPage`는 렌더 오류용 |
| 5 | `src/test/` | 가짜 서버(MSW)와 렌더 도우미 |
| 6 | `src/router.test.tsx` | 화면 이동 테스트 |
| 7 | `src/api/error.ts`, `client.ts`, `client.test.ts` | 실패를 한 가지 모양으로 바꾸는 곳 |
| 8 | `src/api/queryClient.ts`, `hello.ts` | 재시도 규칙과 React Query 훅 |
| 9 | `src/pages/HomePage.tsx`, `HomePage.test.tsx` | 대기·성공·실패 세 상태 |
| 10 | `src/index.css`, `.github/workflows/frontend-ci.yml` | 스타일과 CI |

`package-lock.json`, `tsconfig*.json`은 훑어보기만 해도 됩니다.

## 요청 한 번의 흐름
`HomePage` → `useHello()` → `apiClient.get('/hello')` → Vite 프록시 → Spring `HelloController`

## 문제 → 선택지 → 결정

### API 주소
- 선택지: 백엔드 전체 주소를 적고 CORS를 연다 / 상대 경로를 쓰고 프록시로 넘긴다.
- 결정: 상대 경로 `/api/v1`. 개발은 Vite 프록시, 배포는 Vercel rewrites를 씁니다. 같은 출처가 되어 이후 Refresh 토큰 쿠키가 차단되지 않습니다.

### 에러 처리
- 문제: 실패 모양이 여러 가지입니다(서버 에러 본문, 연결 실패, 프록시의 HTML이나 빈 응답).
- 결정: Axios 인터셉터에서 모두 `ApiError { code, message, status }`로 바꿉니다. 화면은 `message`만 보여주면 됩니다.
- 예외: 요청 취소는 바꾸지 않습니다. 화면을 벗어나 취소한 요청은 실패가 아닙니다.
- 2xx인데 HTML이면 실패로 봅니다. 프록시 설정이 빠지면 `index.html`이 200으로 오기 때문입니다.

### 재시도
- 결정: 4xx는 재시도하지 않고, 연결 실패와 5xx는 두 번까지 합니다. 4xx는 다시 보내도 결과가 같습니다.

### 오프라인
- 문제: React Query는 기기가 오프라인이면 요청을 보류합니다. 화면이 "확인 중"에 멈춥니다.
- 결정: `networkMode: 'always'`. 오프라인 테스트가 설정 전에는 실패하는 것을 확인했습니다.

### 가짜 서버 설정
- MSW 3에서 옵션 이름이 `onUnhandledRequest`에서 `onUnhandledFrame`으로 바뀌었습니다. 옛 이름은 실행할 때 조용히 무시되어, 준비하지 않은 요청이 실제 서버로 나갑니다. 타입 검사가 잡았고, 실제 서버를 띄운 임시 테스트로 두 이름의 차이를 확인했습니다.

### 설정이 연결됐는지 확인하는 테스트
- 문제: 처음 테스트는 `router.tsx`의 `errorElement`나 `retry: shouldRetry`를 지워도 통과했습니다. 부품만 확인하고 앱에 연결됐는지는 보지 않았기 때문입니다. `errorElement`가 없으면 내부 오류 메시지가 화면에 그대로 나옵니다.
- 결정: 오류 화면 테스트는 `router.tsx`의 최상위 설정을 가져다 쓰고, 재시도 테스트는 앱의 `createQueryClient()`로 호출 횟수를 셉니다.
- 측정: 두 설정을 지우면 2개가 실패하고, 되돌리면 21개가 통과합니다.

### 도구
- 린트는 Oxlint. `typescript-eslint`는 TypeScript 7을 지원 범위에 넣지 않았습니다.
- 테스트 환경은 `jsdom` 29. 30 이상은 Node 24.15가 필요합니다.
- UI 라이브러리 없이 일반 CSS를 씁니다.

## 확인 방법
README의 "프론트 실행"과 "프론트 테스트"를 따릅니다.

## 확인한 결과 (2026-11-28, 로컬)
- `npm ci`, 린트, 테스트 21개, 빌드 성공.
- 브라우저(375×812)에서 서버 연결 표시, 하단 메뉴 이동, 없는 주소 안내를 확인했습니다.
- 백엔드를 끄면 "서버 응답을 처리할 수 없습니다…"가 나오고, 다시 켜서 "다시 시도"를 누르면 연결됩니다. 개발 프록시가 502를 돌려주기 때문에 "서버에 연결할 수 없습니다"가 아닙니다.
- 위 브라우저 확인 때는 Docker Desktop이 시작되지 않아 백엔드 jar를 DB 설정만 끄고 실행했습니다.
- 2026-11-29 재부팅 후 MySQL·Redis를 켠 상태로 다시 실행해, 백엔드와 프론트 프록시의 `/api/v1/hello` 200과 홈 화면의 연결 표시를 확인했습니다.
- **CI는 아직 실행되지 않았습니다.** 푸시 후 확인해야 합니다.

## 남겨 둔 것
- 배포에서 `/games` 같은 주소를 새로고침하면 404가 나지 않도록 하는 설정은 PR 03에서 합니다.
- 긴 제목은 머리글의 원 장식과 겹쳐 보입니다.
- 2xx인데 본문이 비었거나 일반 텍스트이면 그대로 데이터로 넘깁니다. HTML만 걸러냅니다.
- 키보드 초점 테두리(노란색)는 흰 배경에서 대비가 낮아 잘 보이지 않습니다.
- 린트가 `node_modules`를 제외하는 것은 저장소 루트의 `.gitignore`에 의존합니다.
- 2xx HTML 응답은 `UNKNOWN_ERROR`가 되면서 두 번 재시도해, 안내가 몇 초 늦게 나옵니다.
