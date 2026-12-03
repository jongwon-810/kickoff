# PR 07-1 반경 검색과 성능 측정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 중심 좌표와 반경(최대 20km)으로 구장을 찾고 가까운 순으로 돌려주는 API를 만든다. 사각형으로 공간 인덱스를 먼저 쓰고 실제 거리로 다시 거른다. 더미 데이터 1만·5만 건에서 인덱스 전후를 재서 수치로 남긴다.

**Architecture:** `GET /api/v1/stadiums`에 `lat`, `lng`, `radius`(미터) 조건을 더한다. 서비스가 반경을 덮는 사각형(WKT)을 계산하고, 저장소의 네이티브 쿼리가 `MBRContains`(공간 인덱스)로 후보를 줄인 뒤 `ST_Distance_Sphere`로 반경 안인지 다시 거르고 거리 순으로 정렬한다. 인터페이스 프로젝션이 구장 필드와 거리를 한 번에 받는다. 새 의존성과 새 마이그레이션은 없다.

**Tech Stack:** Spring Boot 4, JPA 네이티브 쿼리, MySQL 8.4 공간 함수, JUnit 5, Testcontainers.

**Spec:** `docs/superpowers/specs/2026-12-03-stadium-design.md` (4.2의 07-1, 6.2, 6.5), `docs/pr/06-1-stadium-api.md`

## Global Constraints

- **`git add`·commit·push를 하지 않는다.** 브랜치는 `feat/07-1-stadium-radius`(종원이 만들라고 함, 이미 만들어 둠).
- 반경 단위는 **미터**, 정수 `1~20000`(20km). `lat`는 -90~90, `lng`는 -180~180. 경계값을 포함한다(`<=`).
- 응답은 06-1의 `PagedResponse`(`items, page, size, totalElements`)를 쓰고, 구장 필드 뒤에 `distanceMeters`(반올림한 정수 미터)를 더한다. 공공 데이터의 `external_key`는 내보내지 않는다. 정렬은 거리 오름차순, 같으면 id 순. `page`는 0 이상, `size`는 1~50(기본 20).
- 조건 조합은 정확히 둘 중 하나만 받는다: `keyword`(기존 검색) **또는** `lat`+`lng`+`radius`. 아무것도 없거나, 일부만 있거나, 섞이면 400 `INVALID_INPUT`이다.
- 좌표 순서: 사각형 WKT는 **(위도 경도)**, `POINT(x, y)`는 **(경도, 위도)** 순서다(06-1과 같다). 틀리면 거리가 완전히 달라지므로 거리 테스트가 고정한다.
- 사각형은 반경을 **완전히 덮어야** 한다(덮지 못하면 반경 안 구장이 빠진다). 지구 둘레 근사 오차를 흡수하도록 1도를 111,000m로 잡아 약간 크게 만든다. 경도 폭은 `위도 폭 / cos(위도)`이고 ±180(위도는 ±90)으로 자른다. WKT 숫자는 지수 표기가 나오지 않게 `Locale.ROOT` `%.8f`로 쓴다.
- `NaN`과 `Infinity`는 `Double` 파싱을 통과하므로 범위 검사는 `!(lat >= -90 && lat <= 90)`처럼 쓴다.
- 직접 작성한 제품 코드는 약 150줄(상한 500줄). 테스트와 문서는 별도.

## Review Focus

1. 사각형이 반경을 못 덮어 동서남북 끝의 구장이 빠진다 → 동·서·남·북 19.9km 지점 구장 테스트 (Task 1)
2. 위도·경도 순서가 뒤바뀐다 → 서울시청↔강남역 거리 테스트 (Task 1)
3. `NaN`·극점·날짜변경선 같은 입력이 500이 된다 → 검증과 극단값 테스트 (Task 1)
4. 인덱스를 못 타서 전체를 훑는다 → 같은 SQL의 `EXPLAIN` 확인 (Task 2)
5. 사각형을 거른 결과가 전체 거리 계산의 결과와 다르다 → 5만 건에서 두 결과가 같은지 비교 (Task 2)

---

### Task 1: 반경 검색 API

**Files:**
- Modify: `backend/.../stadium/repository/StadiumRepository.java`, `stadium/service/StadiumService.java`, `stadium/controller/StadiumController.java`
- Create: `stadium/repository/StadiumDistance.java`, `stadium/dto/NearbyStadiumResponse.java`
- Test: `backend/src/test/java/com/kickoff/stadium/StadiumRadiusTest.java`

**Interfaces:**
- `StadiumRepository`: 상수 `NEARBY_FROM_WHERE`(SQL 조각, 측정 테스트가 같은 조각으로 `EXPLAIN`), `List<StadiumDistance> findWithinRadius(String box, double lat, double lng, int radius, int limit, long offset)`, `long countWithinRadius(String box, double lat, double lng, int radius)`
- `StadiumDistance`(프로젝션): `id, name, address, region, latitude, longitude, surface(String), source(String), distanceMeters`
- `StadiumService.searchNearby(double lat, double lng, int radius, int page, int size): Page<StadiumDistance>` — 올바르지 않으면 `INVALID_INPUT`
- 컨트롤러: `keyword` 매핑과 `lat,lng,radius` 매핑을 `params`로 가른다(서로의 파라미터가 있으면 매핑되지 않아 400).

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `StadiumRadiusTest`(`StadiumQueryTest`와 같은 구성). 서울시청(37.5663, 126.9779) 기준으로 시청 앞 구장(0.41km, 37.5700 126.9779), 은평(약 8.6km), 강남(약 8.8km), 잠실(약 11.4km), 부산을 준비한다.
  - 반경 안의 구장만 거리 순으로 돌려주고 `distanceMeters`가 실제와 맞다(강남 8,778±50).
  - 반경이 8,700이면 강남이 빠지고 8,800이면 들어온다. 중심과 같은 좌표의 구장은 거리 0으로 들어오고, 같은 좌표의 두 구장은 id 순이다.
  - 반경 20,000에서 북·남·동·서와 대각선 19.9km 지점의 구장이 모두 나온다(지점은 테스트가 계산한다). 반경 19,000이면 모두 빠진다.
  - 페이지 나누기(`size=1&page=1`)와 `totalElements`는 반경 안 전체 수다. 반경 안에 없으면 200과 빈 목록이다.
  - 응답 전체 모양(`externalKey` 없음, `distanceMeters` 포함)을 한 건으로 고정한다.
  - 극단 좌표: `lat=90&lng=180&radius=20000`, `lat=-90&lng=-180`, `lat=0&lng=0` 모두 200(500이 아니다).
  - 400 `INVALID_INPUT`: `lat=91`, `lat=-91`, `lng=181`, `lat=NaN`, `lng=Infinity`, `radius=0`, `radius=-1`, `radius=20001`, `radius=abc`, `radius`·`lat`·`lng` 중 하나가 빠짐, `keyword`와 좌표를 함께 줌, `page=-1`, `size=0`, `size=51`. `radius=20000`은 200.
  - 토큰 없이 조회된다.
- [ ] **Step 2: 실패 확인** — `cd backend; .\gradlew.bat test --tests "com.kickoff.stadium.StadiumRadiusTest"` → 반경 검색 요청이 400(`keyword` 없음)이라 실패.
- [ ] **Step 3: 구현한다.** 저장소에 네이티브 쿼리 두 개(위 인터페이스, `order by distanceMeters, id limit :limit offset :offset`), 서비스에 검증과 사각형 계산, 컨트롤러에 매핑, DTO를 만든다. 기존 `keyword` 매핑에는 `!lat`, `!lng`, `!radius`를 더해 섞이면 400이 되게 한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 통과. 이어서 `StadiumQueryTest`와 `OpenApiDocsTest`가 그대로 통과하는지 확인한다.

---

### Task 2: 인덱스 전후 성능 측정

**Files:**
- Test: `backend/src/test/java/com/kickoff/stadium/StadiumRadiusPerformanceTest.java`

**측정 방법:** 서울 범위(위도 37.4~37.72, 경도 126.75~127.2)에 균일하게 흩어진 더미 구장을 `Random(7)`로 만들어 한 문장씩 5,000건 단위로 넣고 `ANALYZE TABLE`한다. 1만 건과 5만 건에서 반경 1km·3km·20km로 잰다. 서울시청 중심이다.
- 전(前): 사각형 없이 모든 행에 `ST_Distance_Sphere`를 계산한다.
- 후(後): 서비스가 쓰는 SQL(`NEARBY_FROM_WHERE`)로 `MBRContains` + 거리 재확인.
- 각 조건을 한 번 데운 뒤 10번 재서 중앙값을 낸다. 시간은 단언하지 않고(기계마다 다르다) 출력해 문서에 옮긴다.

- [ ] **Step 1: 테스트를 쓴다.** 단언은 시간이 아니라 정확성이다: ① 후의 결과 id 집합이 전과 같다(반경 3개 × 규모 2개) ② 1km 조건의 후 `EXPLAIN`이 `sp_stadium_location`을 쓴다 ③ 1km 조건에서 `EXPLAIN`의 예상 행 수가 전체의 1/10 미만이다. 중앙값과 `EXPLAIN`의 `key`·`rows`·결과 건수를 `System.out`에 표로 출력한다.
- [ ] **Step 2: 실행해 수치를 얻는다** — `.\gradlew.bat test --tests "com.kickoff.stadium.StadiumRadiusPerformanceTest" -i`에서 출력 표를 읽는다. 단언이 실패하면(인덱스를 안 탐 등) 숫자를 맞추려고 단언을 고치지 않고 원인을 찾는다.

---

### Task 3: PR 문서와 전체 확인

**Files:**
- Create: `docs/pr/07-1-stadium-radius.md`

- [ ] **Step 1: `docs/pr/07-1-stadium-radius.md`를 쓴다.** `docs/pr/06-2-stadium-seed.md`와 같은 구성: 브랜치, 커밋 메시지 `feat: 구장 반경 검색 API 추가`, 무엇이 생기나, 읽는 순서, 문제 → 선택지 → 결정(사각형 후 거리 재확인, 거리 계산을 DB에서 하는 이유, 미터 단위, 한 엔드포인트의 두 조건, 프로젝션), 확인 방법, 확인 결과(실제 출력), 남은 항목. 성능 표는 Task 2의 출력 그대로다.
- [ ] **Step 2: 전체 테스트** — `cd backend; .\gradlew.bat test` → 실패 0. 개수를 문서에 적는다.
- [ ] **Step 3: 로컬 서버에서 확인한다** — `.\gradlew.bat bootRun` 후 `GET /api/v1/stadiums?lat=37.5663&lng=126.9779&radius=5000`이 시드 구장을 가까운 순으로 돌려주는지 보고(시드 39곳이 들어 있다), 서버와 컨테이너를 끈다(`docker compose -f infra/compose.local.yaml down`).
