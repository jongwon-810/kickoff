CREATE TABLE stadium (
    id           BIGINT       NOT NULL AUTO_INCREMENT,
    name         VARCHAR(50)  NOT NULL,
    address      VARCHAR(100) NOT NULL,
    -- "서울 송파구"처럼 "시도 시군구" 형식
    region       VARCHAR(20)  NOT NULL,
    latitude     DOUBLE       NOT NULL,
    longitude    DOUBLE       NOT NULL,
    -- 코드는 위도·경도만 다루고, 위치 컬럼은 DB가 만든다(JTS 같은 공간 타입 매핑을 쓰지 않기 위해서).
    -- POINT(x, y)는 (경도, 위도) 순서다. 반대로 넣으면 "위도가 범위를 벗어났다"는 오류가 난다.
    -- SRID를 지정해야 공간 인덱스를 쓸 수 있다.
    location     POINT GENERATED ALWAYS AS (ST_SRID(POINT(longitude, latitude), 4326)) STORED NOT NULL SRID 4326,
    surface      VARCHAR(20)  NOT NULL,
    source       VARCHAR(20)  NOT NULL,
    -- 공공 데이터를 다시 넣을 때 같은 구장을 알아보는 값. 사설 구장은 NULL이고, NULL은 unique에 걸리지 않는다.
    external_key VARCHAR(64)  NULL,
    created_at   DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_stadium_external_key UNIQUE (external_key),
    SPATIAL INDEX sp_stadium_location (location)
);
