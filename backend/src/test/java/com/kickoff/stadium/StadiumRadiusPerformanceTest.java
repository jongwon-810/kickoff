package com.kickoff.stadium;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.stadium.service.StadiumService;
import com.kickoff.support.TestcontainersConfig;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/**
 * 반경 검색의 인덱스 전후 측정. 서울 범위에 흩어진 더미 구장 1만·5만 건에서 세 방식을 비교한다.
 * 시간은 기계마다 달라 단언하지 않고 출력만 한다. 단언하는 것은 결과가 같은지와 인덱스를 쓰는지다.
 * 오래 걸려 기본 {@code test}에서는 빠지고, {@code gradlew performanceTest}로 돌린다.
 */
@Tag("performance")
@SpringBootTest
@Import(TestcontainersConfig.class)
class StadiumRadiusPerformanceTest {

    private static final double LAT = 37.5663;
    private static final double LNG = 126.9779;
    private static final String INDEX = "sp_stadium_location";

    /** 전(前): 모든 행의 거리를 계산한다. */
    private static final String FULL_SCAN = "select id from stadium"
            + " where ST_Distance_Sphere(location, ST_SRID(POINT(:lng, :lat), 4326)) <= :radius";
    /** 후(後): 서비스가 쓰는 조건 그대로. 사각형으로 인덱스를 쓰고 거리를 다시 확인한다. */
    private static final String WITH_INDEX = "select id" + StadiumRepository.NEARBY_FROM_WHERE;
    /** 사각형 조건은 같지만 인덱스를 못 쓰게 막았다. 속도 차이가 인덱스 덕인지 가려 낸다. */
    private static final String BOX_WITHOUT_INDEX = WITH_INDEX.replace(" from stadium ",
            " from stadium ignore index (" + INDEX + ") ");

    @Autowired
    NamedParameterJdbcTemplate named;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        jdbc.update("DELETE FROM stadium");
    }

    @Test
    void 인덱스_전후를_잰다() {
        var random = new Random(7);
        var report = new ArrayList<String>();
        int inserted = 0;
        for (int total : new int[] {10_000, 50_000}) {
            insertDummies(random, total - inserted);
            inserted = total;
            // 방금 넣은 행이 통계에 반영되기 전에는 옵티마이저가 행이 거의 없다고 본다.
            jdbc.queryForList("ANALYZE TABLE stadium");

            for (int radius : new int[] {1_000, 3_000, 20_000}) {
                var params = Map.<String, Object>of("box", StadiumService.boundingBox(LAT, LNG, radius),
                        "lat", LAT, "lng", LNG, "radius", radius);
                var expected = named.queryForList(FULL_SCAN, params, Long.class);
                // 사각형을 거른 결과가 전체 거리 계산과 같아야 한다(반경 안 구장이 빠지면 안 된다).
                assertThat(named.queryForList(WITH_INDEX, params, Long.class))
                        .containsExactlyInAnyOrderElementsOf(expected);
                assertThat(named.queryForList(BOX_WITHOUT_INDEX, params, Long.class))
                        .containsExactlyInAnyOrderElementsOf(expected);

                var plan = named.queryForMap("EXPLAIN " + WITH_INDEX, params);
                if (radius == 1_000) {
                    assertThat(plan).containsEntry("key", INDEX);
                    assertThat(((Number) plan.get("rows")).longValue()).isLessThan(total / 10);
                }
                report.add(String.format(Locale.ROOT, "| %,d | %,d | %,d | %.1f | %.1f | %.1f | %s | %s |", total, radius,
                        expected.size(), median(FULL_SCAN, params), median(BOX_WITHOUT_INDEX, params),
                        median(WITH_INDEX, params), plan.get("key"), plan.get("rows")));
            }
        }
        System.out.println("\n[반경 검색 측정] 중앙값(ms), 서울시청 중심");
        System.out.println("| 건수 | 반경(m) | 결과 | 전체 계산 | 사각형만 | 사각형+인덱스 | EXPLAIN key | EXPLAIN rows |");
        report.forEach(System.out::println);
    }

    /** 서울 범위(위도 37.4~37.72, 경도 126.75~127.2)에 고르게 흩어진 구장을 5,000건씩 한 문장으로 넣는다. */
    private void insertDummies(Random random, int count) {
        for (int done = 0; done < count; done += 5_000) {
            var rows = new StringBuilder();
            for (int i = 0; i < Math.min(5_000, count - done); i++) {
                rows.append(i == 0 ? "" : ",").append(String.format(Locale.ROOT,
                        "('더미 구장', '주소', '서울 중구', %.6f, %.6f, 'UNKNOWN', 'PUBLIC', NOW(6))",
                        37.4 + random.nextDouble() * 0.32, 126.75 + random.nextDouble() * 0.45));
            }
            jdbc.update("INSERT INTO stadium (name, address, region, latitude, longitude, surface, source, created_at)"
                    + " VALUES " + rows);
        }
    }

    /** 한 번 데운 뒤 5번 재어 중앙값(ms)을 돌려준다. */
    private double median(String sql, Map<String, Object> params) {
        named.queryForList(sql, params, Long.class);
        double[] millis = new double[5];
        for (int i = 0; i < millis.length; i++) {
            long start = System.nanoTime();
            named.queryForList(sql, params, Long.class);
            millis[i] = (System.nanoTime() - start) / 1_000_000.0;
        }
        Arrays.sort(millis);
        return millis[2];
    }
}
