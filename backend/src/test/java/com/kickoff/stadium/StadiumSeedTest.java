package com.kickoff.stadium;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.stadium.service.StadiumService;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.domain.Regions;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * 공공 구장 시드(db/seed)가 도메인 규칙을 지키는지 확인한다.
 * 테스트 DB에는 시드가 적용되지 않으므로(src/test/resources/application.properties) 파일을 직접 실행해 확인한다.
 */
@SpringBootTest
@Import(TestcontainersConfig.class)
class StadiumSeedTest {

    private static final String SEED_FILE = "db/seed/V4__seed_public_stadiums.sql";

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    StadiumRepository stadiums;

    @Autowired
    StadiumService service;

    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        jdbc.update("DELETE FROM stadium");
    }

    private void 시드를_넣는다() throws IOException {
        jdbc.execute(new ClassPathResource(SEED_FILE).getContentAsString(StandardCharsets.UTF_8));
    }

    @Test
    void 테스트_DB에는_시드_마이그레이션이_적용되지_않는다() {
        var applied = jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE description = 'seed public stadiums'",
                Integer.class);
        var schema = jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE description = 'create stadium'", Integer.class);

        assertThat(schema).isEqualTo(1);
        assertThat(applied).isZero();
    }

    @Test
    void 시드를_넣으면_39곳이_들어간다() throws IOException {
        시드를_넣는다();

        assertThat(stadiums.count()).isEqualTo(39);
        assertThat(stadiums.findAll()).allSatisfy(stadium -> {
            assertThat(stadium.getSource()).isEqualTo(StadiumSource.PUBLIC);
            assertThat(stadium.getSurface()).isEqualTo(Surface.UNKNOWN);
        });
        var badKeys = jdbc.queryForObject(
                "SELECT COUNT(*) FROM stadium WHERE external_key IS NULL OR CHAR_LENGTH(external_key) <> 64",
                Integer.class);
        assertThat(badKeys).isZero();
    }

    @Test
    void 시드의_지역은_모두_서울_25개_구() throws IOException {
        시드를_넣는다();

        assertThat(stadiums.findAll()).extracting(Stadium::getRegion).allMatch(Regions::isSupported);
    }

    @Test
    void 시드의_좌표는_모두_서울_범위() throws IOException {
        시드를_넣는다();

        var outside = jdbc.queryForObject(
                "SELECT COUNT(*) FROM stadium WHERE latitude NOT BETWEEN 37.4 AND 37.72"
                        + " OR longitude NOT BETWEEN 126.75 AND 127.2",
                Integer.class);
        var fake = jdbc.queryForObject(
                "SELECT COUNT(*) FROM stadium WHERE ABS(latitude - 36.4979) < 0.001"
                        + " AND ABS(longitude - 127.2654) < 0.001",
                Integer.class);
        assertThat(outside).isZero();
        assertThat(fake).isZero();
    }

    @Test
    void 시드의_구장을_검색으로_찾는다() throws IOException {
        시드를_넣는다();

        var found = service.search("잠실", 0, 20).getContent();

        assertThat(found).anySatisfy(stadium -> {
            assertThat(stadium.getName()).isEqualTo("잠실어울림축구장");
            assertThat(stadium.getAddress()).isEqualTo("서울특별시 송파구 탄천동로 211 (잠실동)");
            assertThat(stadium.getRegion()).isEqualTo("서울 송파구");
            assertThat(stadium.getLatitude()).isEqualTo(37.50293647245028);
            assertThat(stadium.getLongitude()).isEqualTo(127.07945987310832);
        });
    }

    @Test
    void 시드를_두_번_넣으면_외부_키_중복으로_거부된다() throws IOException {
        시드를_넣는다();

        assertThatThrownBy(this::시드를_넣는다).isInstanceOf(DataIntegrityViolationException.class);
    }
}
