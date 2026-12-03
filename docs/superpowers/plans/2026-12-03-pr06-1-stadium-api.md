# PR 06-1 구장 테이블과 조회 API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 구장 테이블(위치 공간 인덱스 포함)과 이름·주소 검색, 상세 조회 API를 만든다. 공공 구장 적재는 PR 06-2, 반경 검색은 07-1.

**Architecture:** `com.kickoff.stadium` 패키지를 새로 만든다. 위치는 엔티티가 위도·경도(`DOUBLE`)만 다루고, DB의 저장 생성 컬럼 `location`(`POINT SRID 4326`)이 거기서 만들어지며 공간 인덱스가 걸린다. 그래서 공간 타입 매핑 라이브러리(`hibernate-spatial`, JTS)를 넣지 않는다. 조회는 로그인 없이 열린다.

**Tech Stack:** 기존 그대로 (Spring Boot 4, Spring Data JPA, Flyway, MySQL 8.4, JUnit 5, Testcontainers). 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-03-stadium-design.md` (4.2의 06-1, 5.3, 6.1, 6.2, 6.5)

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 시작 전에 현재 브랜치가 `feat/06-1-stadium-api`인지 확인만 한다.
- API는 `/api/v1` 아래, 에러 본문은 `{ "code", "message" }`(`BusinessException` + `ErrorCode`), 메시지·주석·문서는 한국어.
- 새 의존성을 넣지 않는다. 직접 작성한 제품 코드는 약 250줄(상한 500줄).
- 구장 조회는 로그인 없이 볼 수 있다. 응답에 `external_key`를 넣지 않는다.
- `location`은 `POINT NOT NULL SRID 4326`에 공간 인덱스. `external_key`는 unique이고 NULL은 여러 개 허용(사설 구장).
- `surface`는 `NATURAL`·`ARTIFICIAL`·`UNKNOWN`, `source`는 `PUBLIC`·`USER`. 지역은 "서울 송파구"처럼 "시도 시군구" 문자열.
- 이 PR에는 적재 데이터, 반경 검색, 구장 등록, 화면이 없다.
- Docker Desktop이 실행 중이어야 한다. 명령은 `backend/`에서 실행한다.

## Review Focus

1. 검색어의 `%`, `_`가 와일드카드로 먹힘 → 글자 그대로 찾는다 (Task 2)
2. 검색어가 없거나 비었거나(공백만) 31자 이상 → 400. 전체 목록을 주지 않는다 (Task 2)
3. `page`가 음수이거나 `size`가 0·51·숫자가 아님 → 400 (Task 2)
4. 위도와 경도를 바꿔 저장 → DB가 거부한다. 조용히 엉뚱한 곳에 저장되지 않는다 (Task 1)
5. 없는 id → 404, 숫자가 아닌 id → 400, 깨진 토큰으로 공개 조회 → 401(프론트가 재발급 후 다시 보냄), 토큰 없이는 200, 하위 경로는 401 (Task 2)

---

### Task 1: 구장 테이블, 엔티티, 좌표 순서

**Files:**
- Create: `src/main/resources/db/migration/V3__create_stadium.sql`
- Create: `src/main/java/com/kickoff/stadium/domain/{Stadium,Surface,StadiumSource}.java`
- Create: `src/main/java/com/kickoff/stadium/repository/StadiumRepository.java`
- Test: `src/test/java/com/kickoff/stadium/StadiumSchemaTest.java`

**Interfaces:**
- Produces:
  - `enum Surface { NATURAL, ARTIFICIAL, UNKNOWN }`, `enum StadiumSource { PUBLIC, USER }`
  - `Stadium(String name, String address, String region, double latitude, double longitude, Surface surface, StadiumSource source, String externalKey)` (`createdAt`은 생성자에서 채움). getter: `getId, getName, getAddress, getRegion, getLatitude, getLongitude, getSurface, getSource`. `location` 필드는 만들지 않는다.
  - `interface StadiumRepository extends JpaRepository<Stadium, Long>`

**테이블 `stadium` (V3):** `id BIGINT AUTO_INCREMENT`, `name VARCHAR(50)`, `address VARCHAR(100)`, `region VARCHAR(20)`, `latitude DOUBLE`, `longitude DOUBLE`, `surface VARCHAR(20)`, `source VARCHAR(20)`, `external_key VARCHAR(64) NULL`, `created_at DATETIME(6)` (모두 NOT NULL, `external_key` 제외), PK, `CONSTRAINT uk_stadium_external_key UNIQUE (external_key)`, `SPATIAL INDEX sp_stadium_location (location)`. 위치 컬럼은 실제 MySQL 8.4에서 확인한 아래 정의를 그대로 쓴다.

```sql
-- POINT(x, y)는 (경도, 위도) 순서다. 반대로 넣으면 "위도가 범위를 벗어났다"는 오류가 난다.
location POINT GENERATED ALWAYS AS (ST_SRID(POINT(longitude, latitude), 4326)) STORED NOT NULL SRID 4326,
```

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `StadiumSchemaTest` (`@SpringBootTest`, `@Import(TestcontainersConfig.class)`, `StadiumRepository`와 `JdbcTemplate` 주입, 테스트 앞뒤로 `stadiums.deleteAll()`). 서울시청(37.5663, 126.9779)과 강남역(37.4979, 127.0276)을 `UNKNOWN`·`PUBLIC`으로 저장해 쓴다.
  - `위도와_경도가_위치_컬럼에_순서대로_들어간다`: `select ST_Latitude(location), ST_Longitude(location) from stadium where id = ?`가 입력과 같다.
  - `두_점의_거리가_실제와_맞다`: `ST_Distance_Sphere`가 `isCloseTo(8778.0, within(50.0))`.
  - `반경_사각형_조회가_공간_인덱스를_쓴다`: 사각형 밖에 흩어진 구장 200건을 `JdbcTemplate` 배치로 먼저 넣고(옵티마이저가 인덱스를 고르게 한다), `EXPLAIN SELECT id FROM stadium WHERE MBRContains(ST_GeomFromText('POLYGON((37.5 126.9, 37.6 126.9, 37.6 127.0, 37.5 127.0, 37.5 126.9))', 4326), location)`의 `key`가 `sp_stadium_location`.
  - `위도와_경도를_바꿔_저장하면_거부된다`: `new Stadium(…, 126.9779, 37.5663, …)` 저장 시 예외(`assertThatThrownBy(...).isInstanceOf(RuntimeException.class)`).
  - `외부_키는_중복될_수_없고_없는_값은_여러_개_가능하다`: 키 없는 두 구장은 저장되고, 같은 키 두 건의 두 번째 저장은 `DataIntegrityViolationException`.
- [ ] **Step 2: 실패 확인** — `.\gradlew.bat test --tests "com.kickoff.stadium.StadiumSchemaTest"` → 컴파일 실패(`Stadium` 없음).
- [ ] **Step 3: V3 마이그레이션, enum 두 개, `Stadium`, `StadiumRepository`를 만든다.** `Stadium`은 `Team`처럼 `@Enumerated(STRING)` + `@JdbcTypeCode(SqlTypes.VARCHAR)`와 `IDENTITY` id를 쓰고, `location`이 매핑되지 않은 이유(DB가 만든다)를 주석으로 남긴다. `ddl-auto: validate`가 매핑 없는 컬럼은 허용한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 5개 통과.

---

### Task 2: 이름·주소 검색과 상세 조회 API

**Files:**
- Create: `src/main/java/com/kickoff/global/page/PagedResponse.java`
- Create: `src/main/java/com/kickoff/stadium/dto/StadiumResponse.java`
- Create: `src/main/java/com/kickoff/stadium/service/StadiumService.java`
- Create: `src/main/java/com/kickoff/stadium/controller/StadiumController.java`
- Modify: `stadium/repository/StadiumRepository.java`, `global/security/SecurityConfig.java`
- Test: `src/test/java/com/kickoff/stadium/StadiumQueryTest.java`

**Interfaces:**
- Consumes: Task 1의 `Stadium`, `StadiumRepository`, `Surface`, `StadiumSource`
- Produces:
  - `record PagedResponse<T>(List<T> items, int page, int size, long totalElements)`, `static <E, T> PagedResponse<T> from(Page<E> page, Function<E, T> mapper)`
  - `record StadiumResponse(Long id, String name, String address, String region, double latitude, double longitude, Surface surface, StadiumSource source)`, `static StadiumResponse from(Stadium)`
  - `Page<Stadium> StadiumService.search(String keyword, int page, int size)`, `Stadium StadiumService.get(long id)` (없으면 `ErrorCode.NOT_FOUND`)
  - `Page<Stadium> StadiumRepository.search(String pattern, Pageable pageable)` — 이름 또는 주소에 `like pattern escape '\'`, 정렬은 이름 오름차순, id 오름차순
  - `GET /api/v1/stadiums?keyword&page&size`, `GET /api/v1/stadiums/{stadiumId}`

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `StadiumQueryTest`(`@SpringBootTest`, `@AutoConfigureMockMvc`, `@Import(TestcontainersConfig.class)`, `MockMvcTester`). 구장 4곳을 저장한다: 잠실어울림축구장(서울특별시 송파구 탄천동로 211 (잠실동), 서울 송파구, 37.50293647245028, 127.07945987310832), 은평구립축구장(서울특별시 은평구 진관1로 46 (진관동), 서울 은평구, 37.6304419867, 126.923581138), `A_B 구장`, `AxB 구장`(주소·지역·좌표는 임의).
  - `이름으로_검색한다`: `?keyword=잠실` → 200, `bodyJson().isStrictlyEqualTo`로 `{"items":[{"id":…,"name":"잠실어울림축구장","address":…,"region":"서울 송파구","latitude":37.50293647245028,"longitude":127.07945987310832,"surface":"UNKNOWN","source":"PUBLIC"}],"page":0,"size":20,"totalElements":1}` (`externalKey`가 없음을 함께 고정).
  - `주소로도_검색한다`: `?keyword=진관동` → 은평구립축구장.
  - `이름_순으로_정렬하고_페이지를_나눈다`: `?keyword=축구장&size=1&page=1` → 이름순 두 번째(은평구립축구장), `totalElements` 2.
  - `검색어의_퍼센트와_밑줄은_글자_그대로`: `?keyword=%25` → 빈 목록, `?keyword=A_B` → `A_B 구장`만.
  - `검색어_앞뒤_공백은_무시한다`: `" 잠실 "` → 잠실어울림축구장.
  - `검색어가_올바르지_않으면_400`(매개변수화): 파라미터 없음, `""`, `"   "`, 31자 → 400 `INVALID_INPUT`.
  - `페이지_값이_올바르지_않으면_400`(매개변수화): `page=-1`, `size=0`, `size=51`, `size=abc` → 400.
  - `상세를_본다`: `/api/v1/stadiums/{id}` → 위와 같은 모양의 `StadiumResponse` JSON.
  - `없는_구장은_404_숫자가_아닌_id는_400`.
  - `토큰_없이_조회된다`: 검색·상세 모두 200.
  - `깨진_토큰은_401`: `Authorization: Bearer broken`으로 검색 → 401 `UNAUTHORIZED`.
  - `하위_경로는_로그인이_필요하다`: `GET /api/v1/stadiums/1/anything` 토큰 없이 → 401.
- [ ] **Step 2: 실패 확인** — `.\gradlew.bat test --tests "com.kickoff.stadium.StadiumQueryTest"` → 컴파일 실패 또는 404/401.
- [ ] **Step 3: 구현한다.** `StadiumService.search`가 검색어를 `strip()`해 1~30자인지, `page ≥ 0`, `1 ≤ size ≤ 50`인지 확인하고(어기면 `BusinessException(ErrorCode.INVALID_INPUT)`), 검색어의 `\`, `%`, `_`를 `\`로 이스케이프한 뒤 `%…%`로 감싸 `StadiumRepository.search`에 넘긴다. 컨트롤러는 `keyword`를 필수, `page` 기본 0, `size` 기본 20으로 받고 `PagedResponse.from(page, StadiumResponse::from)`을 돌려준다(숫자가 아닌 값은 기존 `GlobalExceptionHandler`가 400으로 만든다). `SecurityConfig`에 `GET /api/v1/stadiums`와 `/api/v1/stadiums/*`를 `permitAll`로 추가하고 팀 상세와 같은 방식으로 "한 단계만 공개"임을 주석으로 남긴다. 트랜잭션 표기는 `TeamService`를 따른다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 통과.
- [ ] **Step 5: 전체 테스트** — `.\gradlew.bat test` → 이전 167개 + 새 테스트 모두 통과, 실패 0. `SecurityConfigTest` 등 기존 테스트가 깨지지 않아야 한다.

---

### Task 3: PR 문서와 설계서 순서 변경 기록

**Files:**
- Create: `docs/pr/06-1-stadium-api.md`
- Modify: `docs/superpowers/specs/2026-11-27-match-service-design.md` (7장 PR 순서)

- [ ] **Step 1: `docs/pr/06-1-stadium-api.md`를 쓴다.** `docs/pr/05-1-team-api.md`와 같은 구성: 브랜치 `feat/06-1-stadium-api`, 커밋 메시지 `feat: 구장 테이블과 조회 API 추가`, 무엇이 생기나(API 두 개, 공개 범위, 데이터는 06-2에서 들어옴), 읽는 순서(V3 → `domain/` → `repository/` → `StadiumSchemaTest` → `service/`·`controller/` → `StadiumQueryTest` → `SecurityConfig`), 문제 → 선택지 → 결정, 실행·확인 방법, 확인한 것, 남은 것. 결정에는 다음을 적는다.
  - 위치 컬럼: ① `hibernate-spatial`(JTS) 추가 ② 네이티브 쿼리로만 위치를 다룸 ③ **위도·경도 컬럼 + 저장 생성 `POINT` 컬럼(선택)**. 새 의존성이 없고 엔티티가 단순하며 공간 인덱스를 쓴다. 대신 위치를 바꾸려면 위도·경도를 고쳐야 한다.
  - 좌표 순서: `POINT(x, y)`는 (경도, 위도)이고 WKT 문자열은 SRID 4326에서 (위도 경도)다. 순서를 틀리면 위도 범위 오류가 나는 것을 실제로 확인했다.
  - 검색: `LIKE '%…%'`는 인덱스를 못 쓰지만 구장이 수십~수백 곳이라 허용하고, 이스케이프와 글자 수 제한을 둔다. 한글 부분 일치, 영문 대소문자는 DB 기본 정렬 규칙에 따라 무시한다.
  - 확인 항목에 `gradlew test` 결과 개수, 로컬 서버에서 `GET /api/v1/stadiums?keyword=a`가 빈 목록, 없는 id가 404인 것을 적는다.
- [ ] **Step 2: 설계서 7장에 순서 변경을 기록한다.** PR 표의 06을 `06-1`(구장 테이블·조회 API), `06-2`(공공 구장 수집·시드)로, 07을 `07-1`(반경 검색·성능 측정), `07-2`(카카오맵 화면), `07-3`(사설 구장 등록)으로 바꾸고, 7장 끝에 "**순서 변경 (2026-12-03):**" 문단으로 이유(구장 설계서 4.2, 적재를 마이그레이션 방식으로 선택, 사설 구장 등록 분리)와 링크를 남긴다.
- [ ] **Step 3: 확인** — 문서의 링크와 파일 경로가 실제로 있는지, 문서의 테스트 개수가 Task 2 Step 5의 출력과 같은지 대조한다. 코드는 더 고치지 않는다.
