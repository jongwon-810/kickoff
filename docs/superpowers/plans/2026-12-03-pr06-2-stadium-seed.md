# PR 06-2 공공 구장 수집 스크립트와 시드 마이그레이션 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공공데이터포털에서 서울 축구장을 받아 규칙대로 거른 뒤, 구장 39곳을 넣는 Flyway 시드 마이그레이션(`V4`)을 만든다. 반경 검색은 PR 07-1이다.

**Architecture:** 파이썬 표준 라이브러리만 쓰는 수집 스크립트(`tools/stadium-seed/`)가 API를 호출해 거르고 SQL 파일 하나를 만든다. 그 파일을 `backend/src/main/resources/db/seed/`에 커밋하고, 기본 설정에서만 `db/migration`과 함께 읽는다. 테스트는 `db/migration`만 읽어 시드가 섞이지 않는다. 운영 서버는 공공데이터 키를 모른다.

**Tech Stack:** Python 3.9(표준 라이브러리, `unittest`), Flyway, Spring Boot 4, JUnit 5, Testcontainers. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-03-stadium-design.md` (4.1, 4.2의 06-2, 5.1~5.3, 6.3, 6.4)

## Global Constraints

- **`git add`·commit·push·브랜치 생성·전환을 하지 않는다.** 시작 전에 현재 브랜치가 `feat/06-2-stadium-seed`인지 확인만 한다(다르면 멈추고 알린다).
- 키는 루트 `.env`의 `DATA_GO_KR_KEY`에서만 읽는다. 키와 키가 들어간 요청 주소를 출력·로그·문서·테스트에 남기지 않는다. 예외 메시지에도 주소를 넣지 않는다.
- 거르는 규칙(스펙 5.2), 순서대로: ① `del_yn=N` ② `faci_stat_cd=00` ③ 시도 `addr_ctpv_nm`이 `서울특별시`이고 시군구 `addr_cpb_nm`이 서울 25개 구 ④ 좌표가 위도 37.4~37.72, 경도 126.75~127.2 ⑤ 도로명주소(`faci_road_addr`)가 있음. 제외한 구장은 이름과 이유를 출력한다.
- 컬럼 매핑(스펙 5.3): `name`=`faci_nm`, `address`=`faci_road_addr`, `region`="서울 "+`addr_cpb_nm`, `latitude`=`faci_lat`, `longitude`=`faci_lot`, `surface`=`UNKNOWN`, `source`=`PUBLIC`, `external_key`=시설명과 도로명주소로 만든 64자 값. `location`은 DB가 만들므로 넣지 않는다.
- 시드는 `db/seed/V4__seed_public_stadiums.sql`. **한 번 적용된 시드 파일은 고치지 않는다**(Flyway 체크섬). 다시 받으려면 새 버전의 마이그레이션을 만든다. 같은 입력이면 같은 파일이 나와야 한다.
- 호출은 `https://apis.data.go.kr/B551014/SRVC_SFMS_FACIL_INFO/TODZ_SFMS_FACIL_INFO`에 `serviceKey, pageNo, numOfRows, resultType=JSON, fcob_nm=축구장, fmng_cp_nm=서울특별시`.
- 파일은 항상 UTF-8, 줄바꿈 LF, BOM 없음으로 쓴다. 이 PC의 Windows 콘솔과 파이프 출력은 cp949일 수 있으니 출력 인코딩에 기대지 않는다. 파이프로 읽을 때는 `$env:PYTHONIOENCODING='utf-8'`을 먼저 설정한다.
- 파이썬은 3.9 문법만 쓴다(`X | None`, `match` 금지). 명령은 저장소 루트에서 실행하고, `gradlew`는 `backend/`에서 실행한다. Docker Desktop이 켜져 있어야 한다.
- 이 PR에는 반경 검색, 구장 등록, 화면, CI 변경이 없다. 직접 작성한 제품 코드(파이썬 포함)는 약 250줄(상한 500줄). 생성된 SQL은 줄 수에 넣지 않는다.

## Review Focus

실제 응답을 확인해 보니 (2026-12-03) 아래 일이 일어난다.

1. 응답 코드는 `00`인데 항목이 0건이다(키를 두 번 인코딩했을 때 실제로 겪음) → 빈 시드로 덮어쓰지 않고 실패한다 (Task 1, 2)
2. 위도·경도·도로명주소·시군구의 **키 자체가 응답에서 빠진** 항목이 있다(68건 중 10~11건) → `KeyError` 없이 제외 사유로 남는다 (Task 1)
3. 항목이 한 건이면 `item`이 목록이 아닌 객체로 오거나 `items`가 빈 문자열일 수 있다 → 파싱이 깨지지 않는다 (Task 1)
4. 이름·주소에 `'`, `\`, `;`가 있으면 SQL이 깨지거나 문장이 새어 나간다 → 이스케이프하고 테스트가 고정한다 (Task 1)
5. 시드가 테스트 DB에 섞이거나, 시드 안의 구장이 도메인 규칙(서울 25개 구, 서울 좌표)을 어긴다 → 테스트가 막는다 (Task 3)

---

### Task 1: 거르는 규칙과 SQL 생성 (수집 스크립트의 순수 함수)

**Files:**
- Create: `tools/stadium-seed/stadium_seed.py`
- Test: `tools/stadium-seed/test_stadium_seed.py`

**Interfaces:**
- Produces:
  - `SEOUL_DISTRICTS: Tuple[str, ...]` — 서울 25개 구(`backend/.../team/domain/Regions.java`와 같은 목록)
  - `class StadiumRow(NamedTuple)`: `name: str, address: str, region: str, latitude: float, longitude: float, external_key: str`
  - `decode_body(raw: bytes) -> str` — UTF-8을 먼저 시도하고 실패하면 `cp949`
  - `parse_items(text: str) -> List[dict]` — `response.header.resultCode`가 `00`이 아니면 `ValueError`. `items`가 빈 문자열·없음이면 `[]`, `item`이 객체 하나면 그 하나짜리 목록
  - `external_key(name: str, address: str) -> str` — `sha256((name + "|" + address).encode("utf-8")).hexdigest()` (64자)
  - `classify(item: dict) -> Tuple[Optional[StadiumRow], Optional[str]]` — 통과하면 `(행, None)`, 아니면 `(None, 이유)`. 이유 문자열은 `삭제 표시`, `상태 코드 99`(실제 코드를 붙임), `서울 밖 주소`, `좌표 없음`, `좌표가 서울 범위 밖`, `도로명주소 없음`
  - `render_sql(rows: List[StadiumRow]) -> str`
  - `build_seed(items: List[dict]) -> Tuple[str, List[StadiumRow], List[Tuple[str, str]]]` — `(SQL, 적재 행, [(제외한 이름, 이유)])`. 적재 행이 하나도 없으면 `ValueError`

**`render_sql` 출력 모양:** `--` 주석 머리말(출처, 거르는 규칙 요약, 건수, "자동 생성 파일, 고치지 않는다"; 날짜·시각은 넣지 않는다) 다음에 한 문장의 `INSERT INTO stadium (name, address, region, latitude, longitude, surface, source, external_key, created_at) VALUES`와 행마다 한 줄 `('이름', '주소', '서울 송파구', 37.50293647245028, 127.07945987310832, 'UNKNOWN', 'PUBLIC', '<64자>', UTC_TIMESTAMP(6))`을 쉼표로 잇고 `;`와 줄바꿈으로 끝낸다. 행은 `(name, address)` 순으로 정렬한다. 숫자는 `repr(float)`로 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `test_stadium_seed.py`(`unittest`). 기본 항목을 만드는 도우미 `make_item(**overrides)`: `del_yn='N'`, `faci_stat_cd='00'`, `addr_ctpv_nm='서울특별시'`, `addr_cpb_nm='송파구'`, `faci_nm='잠실어울림축구장'`, `faci_road_addr='서울특별시 송파구 탄천동로 211 (잠실동)'`, `faci_lat='37.50293647245028'`, `faci_lot='127.07945987310832'`. 키 자체를 지운 항목은 도우미 `without(item, *keys)`로 만든다(값을 빈 문자열로 두는 것과 구분하기 위해서다).
  - `기본_항목은_행으로_바뀐다`: `classify(make_item())` → 이유 `None`, 행의 `region == '서울 송파구'`, `latitude == 37.50293647245028`, `longitude == 127.07945987310832`, `external_key` 길이 64.
  - `제외_이유`(`subTest` 반복): `del_yn='Y'` → `삭제 표시` / `faci_stat_cd='99'` → `상태 코드 99` / `addr_ctpv_nm='경기도'` → `서울 밖 주소` / `addr_ctpv_nm='서울특별시', addr_cpb_nm='고양시'`(서울에 없는 구) → `서울 밖 주소` / `faci_lat='36.49787652957536', faci_lot='127.26543401552541'` → `좌표가 서울 범위 밖` / `faci_road_addr=''` → `도로명주소 없음`.
  - `검사_순서는_삭제_상태_주소_좌표_도로명주소`: `del_yn='Y'`와 `faci_stat_cd='99'`가 함께면 `삭제 표시`, 상태 99와 경기도가 함께면 `상태 코드 99`, 경기도와 범위 밖 좌표가 함께면 `서울 밖 주소`, 범위 밖 좌표와 빈 도로명주소가 함께면 `좌표가 서울 범위 밖`.
  - `키가_빠진_항목도_이유로_남는다`: `faci_lat`·`faci_lot` 키 제거 → `좌표 없음`, `faci_road_addr` 키 제거 → `도로명주소 없음`, `addr_cpb_nm` 키 제거 → `서울 밖 주소`. 모두 예외 없이. `faci_lat='abc'`도 `좌표 없음`.
  - `서울_범위_경계`: 위도 37.4·37.72, 경도 126.75·127.2는 통과, 각각 바깥쪽 0.0001은 제외.
  - `응답을_해석한다`: `decode_body`는 `'한강'.encode('utf-8')`과 `'한강'.encode('cp949')` 모두 `'한강'`. `parse_items`는 `{"response":{"header":{"resultCode":"00"},"body":{"items":{"item":[{...},{...}]}}}}`에서 2건, `item`이 객체 하나면 1건, `items`가 `""`이거나 `item`이 없으면 `[]`, `resultCode`가 `30`이면 `ValueError`.
  - `외부_키는_이름과_주소로_정해진다`: 같은 입력은 같은 값, 이름이나 주소가 다르면 다른 값, 길이 64.
  - `SQL_글자_이스케이프`: 이름이 `O'Brien`이면 SQL에 `'O''Brien'`, 주소에 `a\b`가 있으면 `'a\\b'`, 이름이 `x'); DROP TABLE stadium; --`여도 이스케이프된 문자열 안에 머물러 `INSERT` 문장이 하나뿐이다(문장 끝 `;`는 마지막 한 번).
  - `SQL은_입력_순서와_상관없이_같다`: 행 세 개를 두 가지 순서로 `render_sql` → 같은 문자열. `UNKNOWN`, `PUBLIC`, `UTC_TIMESTAMP(6)`, 머리말 주석을 포함하고 `\r`이 없다.
  - `적재할_행이_없으면_실패한다`: `build_seed([])`와 모두 제외되는 입력 → `ValueError`(빈 시드를 만들지 않는다).
  - `제외_목록을_돌려준다`: 통과 1건, 삭제 1건, 상태 99 1건을 `build_seed`에 → 행 1개, 제외 `[(이름, '삭제 표시'), (이름, '상태 코드 99')]`.
- [ ] **Step 2: 실패 확인** — `python -m unittest discover -s tools/stadium-seed -v` → `ModuleNotFoundError: stadium_seed`.
- [ ] **Step 3: `stadium_seed.py`를 구현한다.** 위 인터페이스 그대로. 범위 상수(`LAT_MIN` 등)와 이유 문자열은 모듈 상수로 두고, SQL 문자열 이스케이프는 `\`를 `\\`로, `'`를 `''`로 바꾼다(MySQL 기본 모드에서 `\`가 이스케이프 문자이기 때문). `build_seed`는 적재 행을 `render_sql`에 넘긴다. 파이썬 3.9 문법만 쓴다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → 전부 통과.

---

### Task 2: 호출 스크립트와 시드 파일 생성

**Files:**
- Create: `tools/stadium-seed/collect.py`
- Test: `tools/stadium-seed/test_collect.py`
- Create(생성물): `backend/src/main/resources/db/seed/V4__seed_public_stadiums.sql`

**Interfaces:**
- Consumes: Task 1의 `decode_body`, `parse_items`, `build_seed`
- Produces:
  - `read_key(env_path: str) -> str` — `utf-8-sig`로 읽어(이 PC의 `.env`는 BOM이 있다) `DATA_GO_KR_KEY=` 줄의 값을 앞뒤 공백·줄바꿈을 지워 돌려준다. 값에 `%`가 있으면 한 번 풀어(`urllib.parse.unquote`) 돌려준다(인코딩된 키를 한 번 더 인코딩하면 응답이 0건이 된다). 줄이 없거나 값이 비면 `ValueError`(메시지에 값을 넣지 않는다)
  - `fetch_all(key: str) -> List[dict]` — `numOfRows=100`으로 `pageNo`를 1부터 올려 `totalCount`만큼 받는다. `totalCount`와 받은 건수가 다르면, 또는 0건이면 `ValueError`
  - `main() -> int` — 스크립트 실행 진입점. 성공하면 0, 실패하면 이유만 출력하고 1(파일을 쓰지 않는다)
  - 실행: `python tools/stadium-seed/collect.py` (저장소 루트에서)

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `test_collect.py`, 임시 폴더(`tempfile`)에 만든 `.env`로:
  - `키를_읽는다`: BOM과 CRLF가 있는 `DATA_GO_KR_KEY=abc123`을 읽으면 `abc123`.
  - `인코딩된_키는_한_번_푼다`: `DATA_GO_KR_KEY=a%2Bb%3D`을 읽으면 `a+b=`.
  - `키가_없으면_실패한다`: 줄이 없거나 값이 비면 `ValueError`이고 예외 메시지에 `.env`의 다른 값이 들어 있지 않다.
- [ ] **Step 2: 실패 확인** — `python -m unittest discover -s tools/stadium-seed -v` → `ModuleNotFoundError: collect`.
- [ ] **Step 3: `collect.py`를 구현한다.** `urllib.request`와 `urllib.parse.urlencode`로 호출하고(30초 시간 제한), 오류는 예외 종류와 HTTP 상태 코드만 출력하며 요청 주소는 절대 출력하지 않는다. `main`은 `.env`를 저장소 루트(스크립트 위치 기준 상위 폴더 두 단계)에서 읽고, 받은 항목을 `build_seed`에 넘겨 SQL을 `backend/src/main/resources/db/seed/V4__seed_public_stadiums.sql`에 `encoding='utf-8', newline='\n'`으로 쓴다. 쓰기 전에 폴더를 만들고, 실패하면 기존 파일을 건드리지 않는다. 끝나면 받은 건수, 적재 건수, 이유별 제외 건수 표, 제외한 구장의 이름과 이유를 출력한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 → Task 1과 Task 2의 테스트 모두 통과.
- [ ] **Step 5: 실제로 실행해 시드를 만든다** — `$env:PYTHONIOENCODING='utf-8'; python tools/stadium-seed/collect.py`. 기대 출력: 받은 68건, 적재 39건, 제외 29건(삭제 표시 14, 좌표가 서울 범위 밖 6, 상태 코드 99 4, 서울 밖 주소 3, 좌표 없음 2). 숫자가 다르면 규칙이나 API가 달라진 것이니 멈추고 알린다(숫자를 맞추려고 규칙을 바꾸지 않는다). 두 번 실행해 파일이 바이트까지 같은지 확인한다(`Get-FileHash`).
- [ ] **Step 6: 생성된 파일을 확인한다** — 39행, UTF-8(BOM 없음), `\r` 없음, 키·주소(URL)가 어디에도 없음, `잠실어울림축구장`이 `'서울특별시 송파구 탄천동로 211 (잠실동)'`, `'서울 송파구'`, `37.50293647245028`, `127.07945987310832`로 들어 있음.

---

### Task 3: Flyway 설정과 시드 검증 테스트

**Files:**
- Modify: `backend/src/main/resources/application.yml` (`spring.flyway.locations`)
- Create: `backend/src/test/resources/application.properties`
- Test: `backend/src/test/java/com/kickoff/stadium/StadiumSeedTest.java`

**Interfaces:**
- Consumes: Task 2의 `db/seed/V4__seed_public_stadiums.sql`, 06-1의 `Stadium`, `StadiumRepository`, `StadiumService.search(String, int, int)`, `Regions.isSupported(String)`

**설정:**
- `application.yml`: `spring.flyway.locations: classpath:db/migration,classpath:db/seed`. 시드를 따로 두는 이유(테스트 제외, 이후 스키마 마이그레이션은 `db/migration`에 `V5`부터)와 "적용된 시드 파일은 고치지 않는다"를 주석으로 남긴다.
- `src/test/resources/application.properties`: `spring.flyway.locations=classpath:db/migration`. 같은 폴더에 `application.yml`이 없으므로 메인의 `application.yml`을 가리지 않고, 같은 이름의 `.properties`가 `.yml`보다 우선하는 규칙을 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `StadiumSeedTest`(`@SpringBootTest`, `@Import(TestcontainersConfig.class)`, `JdbcTemplate`·`StadiumRepository`·`StadiumService` 주입, 테스트 앞뒤로 `stadiums.deleteAll()`). 시드 SQL은 `ClassPathResource("db/seed/V4__seed_public_stadiums.sql")`을 UTF-8 문자열로 읽어 `jdbcTemplate.execute(sql)`로 넣는 도우미를 쓴다.
  - `테스트_DB에는_시드_마이그레이션이_적용되지_않는다`: `select count(*) from flyway_schema_history where description = 'seed public stadiums'`가 0. 시드를 넣지 않은 상태에서 `select count(*) from stadium`이 0.
  - `시드를_넣으면_39곳이_들어간다`: 도우미 실행 후 `stadiums.count()`가 39, `source`가 `PUBLIC`이 아닌 행 0, `surface`가 `UNKNOWN`이 아닌 행 0, `external_key`가 NULL이거나 길이 64가 아닌 행 0.
  - `시드의_지역은_모두_서울_25개_구`: 모든 구장의 `region`이 `Regions.isSupported`.
  - `시드의_좌표는_모두_서울_범위`: `latitude not between 37.4 and 37.72 or longitude not between 126.75 and 127.2`인 행 0. 가짜 좌표(36.4979, 127.2654)인 행 0.
  - `시드의_구장을_검색으로_찾는다`: 도우미 실행 후 `stadiums.search("잠실", 0, 20)`의 내용에 `잠실어울림축구장`이 있고 그 구장의 `address == "서울특별시 송파구 탄천동로 211 (잠실동)"`, `region == "서울 송파구"`, `latitude == 37.50293647245028`, `longitude == 127.07945987310832`(한글이 깨지지 않았다는 확인을 겸한다).
  - `시드를_두_번_넣으면_외부_키_중복으로_거부된다`: 도우미를 두 번 실행하면 두 번째에 `DataIntegrityViolationException`(체크섬이 아니라 DB 제약이 마지막 방어선임을 고정).
- [ ] **Step 2: 실패 확인** — 먼저 `application.yml`의 `locations`만 고치고 `cd backend; .\gradlew.bat test --tests "com.kickoff.stadium.StadiumSeedTest"`를 실행한다. 시드 파일은 이미 있어 대부분 통과하지만, 테스트 DB에도 시드가 적용되므로 `테스트_DB에는_시드_마이그레이션이_적용되지_않는다`는 실패해야 한다.
- [ ] **Step 3: `application.yml`과 `src/test/resources/application.properties`를 위 설정대로 만든다.**
- [ ] **Step 4: 통과 확인** — 같은 명령 → 6개 통과. 테스트용 `application.properties`가 기본 설정과 합쳐지지 않아 `테스트_DB에는…`이 계속 실패하면, `.properties`를 지우고 대신 `TestcontainersConfig`에 `DynamicPropertyRegistrar` 빈으로 `spring.flyway.locations`를 `classpath:db/migration`으로 등록한다(모든 DB 테스트가 이 설정을 불러온다).
- [ ] **Step 5: 전체 테스트** — `.\gradlew.bat test` → 기존 194개 + 새 6개, 실패 0.
- [ ] **Step 6: 로컬 서버에서 확인한다** — Docker Desktop을 켜고 `.\gradlew.bat bootRun`. 기존 로컬 DB에 `V4`가 적용되어 `flyway_schema_history`에 1~4가 성공으로 남는지(서버 시작 로그 또는 `docker exec`로 MySQL 조회), `GET http://localhost:8080/api/v1/stadiums?keyword=잠실`이 200이고 `잠실어울림축구장`이 들어 있으며 응답에 `externalKey`가 없는지, 서버를 한 번 더 켜도 구장이 39곳 그대로인지 확인한다(MySQL 컨테이너에서 `select count(*) from stadium`). 확인이 끝나면 서버를 끄고 `docker compose -f infra/compose.local.yaml down`으로 컨테이너를 내린다.

---

### Task 4: PR 문서와 README

**Files:**
- Create: `docs/pr/06-2-stadium-seed.md`
- Modify: `README.md`

- [ ] **Step 1: `docs/pr/06-2-stadium-seed.md`를 쓴다.** `docs/pr/06-1-stadium-api.md`와 같은 구성: 브랜치 `feat/06-2-stadium-seed`, 커밋 메시지 `feat: 공공 구장 수집 스크립트와 시드 마이그레이션 추가`, 무엇이 생기나(구장 39곳, 운영 서버는 키가 필요 없음, 배포하면 Railway에서 `V4`가 자동 적용됨), 읽는 순서(`stadium_seed.py` → `test_stadium_seed.py` → `collect.py` → 시드 SQL 머리말 → `application.yml` → `StadiumSeedTest`), 문제 → 선택지 → 결정, 실행·확인 방법, 확인 결과, 남은 항목. 결정에는 다음을 적는다.
  - 적재 방식: ① 앱 안의 적재 러너 ② **로컬에서 수집해 마이그레이션에 포함(선택)** ③ `@Scheduled`. 운영에 키가 없어도 되고 배포 결과가 항상 같다. 대신 갱신하려면 새 마이그레이션이 필요하다.
  - 거르는 규칙과 제외 내역 표: 받은 68건 → 적재 39건, 이유별 건수(삭제 14, 좌표가 서울 범위 밖 6, 상태 코드 99 4, 서울 밖 주소 3, 좌표 없음 2)와 제외한 구장 이름. 가짜 좌표(세종 부근 한 점) 6곳은 주소를 좌표로 바꾸는 API가 하나 더 필요해 건너뛴 것을 적고(종원 결정, 2026-12-03), 상태 코드 99는 의미를 확인하지 못해 제외했다고 `[제안]`으로 적는다.
  - 시드 위치: `db/seed`를 따로 두고 테스트에서는 읽지 않는다. 이후 스키마 마이그레이션은 `db/migration`의 `V5`부터. 적용된 시드 파일은 체크섬 때문에 고치지 않는다.
  - `external_key`는 시설명과 도로명주소의 SHA-256. 공공 데이터에 시설 식별자가 없어 이름과 주소로 정했다. 이름이나 주소가 바뀌면 다른 구장으로 본다.
  - 응답의 함정: 키가 두 번 인코딩되면 코드 `00`에 0건이 오는 것, 위도·경도·도로명주소 키가 빠지는 항목이 있는 것, 응답 인코딩이 UTF-8 또는 `cp949`일 수 있어 둘 다 받는 것.
  - 실행 방법: `python tools/stadium-seed/collect.py`(저장소 루트, 키는 `.env`), 테스트 `python -m unittest discover -s tools/stadium-seed -v`. 이 스크립트는 구장을 새로 받을 때만 쓰고 CI에는 넣지 않았다.
  - 확인 결과에 Python 테스트 개수, `gradlew test` 개수, Task 2 Step 5의 제외 표, Task 3 Step 6의 로컬 서버 확인 결과를 실제 출력대로 적는다. 남은 항목에는 서울 밖 구장 없음, 풋살장 제외, 공공 구장 갱신은 수동, 상태 코드 99의 의미 미확인, 같은 공원의 구장이 같은 좌표로 겹치는 것(허용)을 적는다.
- [ ] **Step 2: `README.md`를 고친다.** 준비물에 "Python 3.9 이상 (구장 시드를 다시 받을 때만)"을 더하고, 문서 위쪽 적당한 곳에 "구장 시드 다시 받기" 한 절을 추가해 위 두 명령을 각각 `powershell` 코드 블록으로 적는다. 서버를 켜면 서울 구장 39곳이 자동으로 들어간다는 점과, 다시 받을 때만 `.env`의 `DATA_GO_KR_KEY`가 필요하다는 점을 한 줄로 쓴다.
- [ ] **Step 3: 확인** — 문서의 링크와 파일 경로가 실제로 있는지, 문서의 테스트 개수와 제외 건수가 Task 2 Step 5, Task 3 Step 5의 출력과 같은지 대조한다. 코드는 더 고치지 않는다.
