package com.kickoff.stadium;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/** 구장 테이블의 위치 컬럼: 좌표 순서, 거리, 공간 인덱스, 외부 키 제약. */
@SpringBootTest
@Import(TestcontainersConfig.class)
class StadiumSchemaTest {

    private static final double CITY_HALL_LAT = 37.5663;
    private static final double CITY_HALL_LNG = 126.9779;
    private static final double GANGNAM_LAT = 37.4979;
    private static final double GANGNAM_LNG = 127.0276;

    @Autowired
    StadiumRepository stadiums;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        jdbc.update("DELETE FROM stadium");
    }

    @Test
    void 위도와_경도가_위치_컬럼에_순서대로_들어간다() {
        var cityHall = save("서울시청", CITY_HALL_LAT, CITY_HALL_LNG, null);

        var latitude = jdbc.queryForObject(
                "SELECT ST_Latitude(location) FROM stadium WHERE id = ?", Double.class, cityHall.getId());
        var longitude = jdbc.queryForObject(
                "SELECT ST_Longitude(location) FROM stadium WHERE id = ?", Double.class, cityHall.getId());

        assertThat(latitude).isEqualTo(CITY_HALL_LAT);
        assertThat(longitude).isEqualTo(CITY_HALL_LNG);
    }

    @Test
    void 두_점의_거리가_실제와_맞다() {
        var cityHall = save("서울시청", CITY_HALL_LAT, CITY_HALL_LNG, null);
        var gangnam = save("강남역", GANGNAM_LAT, GANGNAM_LNG, null);

        var meters = jdbc.queryForObject(
                "SELECT ST_Distance_Sphere(a.location, b.location) FROM stadium a, stadium b WHERE a.id = ? AND b.id = ?",
                Double.class, cityHall.getId(), gangnam.getId());

        assertThat(meters).isCloseTo(8778.0, within(50.0));
    }

    /** 반경 검색은 사각형으로 먼저 거른다(MBRContains). 이 조회가 인덱스를 타지 못하면 전체를 훑는다. */
    @Test
    void 반경_사각형_조회가_공간_인덱스를_쓴다() {
        save("서울시청", CITY_HALL_LAT, CITY_HALL_LNG, null);
        // 사각형 밖에 흩어진 구장 5천 건. 행이 적으면 옵티마이저가 인덱스 없이 전체를 읽는 쪽을 고른다.
        // 한 건씩 보내면 느려서 한 문장으로 넣는다.
        var rows = new StringBuilder();
        for (int i = 0; i < 5000; i++) {
            rows.append(i == 0 ? "" : ",").append("('흩어진 구장 ").append(i).append("', '주소', '서울 중구', ")
                    .append(33.0 + i * 0.0004).append(", ").append(126.5 + i * 0.00004)
                    .append(", 'UNKNOWN', 'PUBLIC', NOW(6))");
        }
        jdbc.update("INSERT INTO stadium (name, address, region, latitude, longitude, surface, source, created_at) VALUES "
                + rows);
        // 방금 넣은 행이 통계에 반영되기 전에는 옵티마이저가 행이 거의 없다고 보고 전체를 읽는다.
        jdbc.queryForList("ANALYZE TABLE stadium");

        var plan = jdbc.queryForMap("EXPLAIN SELECT id FROM stadium WHERE MBRContains("
                + "ST_GeomFromText('POLYGON((37.5 126.9, 37.6 126.9, 37.6 127.0, 37.5 127.0, 37.5 126.9))', 4326), location)");

        assertThat(plan).containsEntry("key", "sp_stadium_location");
    }

    /** 위도는 -90~90이라, 경도 값(126.97…)이 위도 자리에 들어가면 DB가 거부한다. */
    @Test
    void 위도와_경도를_바꿔_저장하면_거부된다() {
        assertThatThrownBy(() -> save("뒤바뀐 구장", CITY_HALL_LNG, CITY_HALL_LAT, null))
                .isInstanceOf(RuntimeException.class);
        assertThat(stadiums.count()).isZero();
    }

    @Test
    void 외부_키는_중복될_수_없고_없는_값은_여러_개_가능하다() {
        save("사설 구장 1", CITY_HALL_LAT, CITY_HALL_LNG, null);
        save("사설 구장 2", GANGNAM_LAT, GANGNAM_LNG, null);
        save("공공 구장", CITY_HALL_LAT, CITY_HALL_LNG, "key-1");

        assertThatThrownBy(() -> save("같은 키의 구장", GANGNAM_LAT, GANGNAM_LNG, "key-1"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(stadiums.count()).isEqualTo(3);
    }

    private Stadium save(String name, double latitude, double longitude, String externalKey) {
        return stadiums.saveAndFlush(new Stadium(name, "서울특별시 중구 세종대로 110", "서울 중구", latitude, longitude,
                Surface.UNKNOWN, externalKey == null ? StadiumSource.USER : StadiumSource.PUBLIC, externalKey));
    }
}
