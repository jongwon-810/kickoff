package com.kickoff.stadium;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.TestcontainersConfig;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 구장 반경 검색: 반경 안의 구장만, 가까운 순으로. 서울시청이 기준점이다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class StadiumRadiusTest {

    private static final double LAT = 37.5663;
    private static final double LNG = 126.9779;
    /** 위도 1도의 길이(m). MySQL 지구 반지름(6,370,986m) 기준. */
    private static final double METERS_PER_DEGREE = 111_195.0;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    StadiumRepository stadiums;

    Stadium near;
    Stadium eunpyeong;
    Stadium gangnam;
    Stadium jamsil;

    @BeforeEach
    void 구장을_준비한다() {
        stadiums.deleteAll();
        near = save("시청 앞 구장", 37.5700, 126.9779);
        eunpyeong = save("은평구립축구장", 37.6304419867, 126.923581138);
        gangnam = save("강남 구장", 37.4979, 127.0276);
        jamsil = save("잠실어울림축구장", 37.50293647245028, 127.07945987310832);
        save("부산 구장", 35.1796, 129.0756);
    }

    @AfterEach
    void 구장을_지운다() {
        stadiums.deleteAll();
    }

    @Test
    void 반경_안의_구장만_가까운_순으로_돌려준다() {
        var result = nearby(LAT, LNG, 10_000);

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(List.of("시청 앞 구장", "은평구립축구장", "강남 구장"));
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
    }

    @Test
    void 거리는_미터로_실제와_맞다() {
        var result = nearby(LAT, LNG, 10_000);

        // 시청 앞 구장은 위도 0.0037도 차이(411m), 강남은 서울시청에서 약 8,778m다.
        assertThat(result).bodyJson().extractingPath("$.items[0].distanceMeters").asInstanceOf(
                org.assertj.core.api.InstanceOfAssertFactories.INTEGER).isBetween(405, 418);
        assertThat(result).bodyJson().extractingPath("$.items[2].distanceMeters").asInstanceOf(
                org.assertj.core.api.InstanceOfAssertFactories.INTEGER).isBetween(8_728, 8_828);
    }

    @Test
    void 반경이_거리보다_작으면_빠지고_크면_들어온다() {
        assertThat(nearby(LAT, LNG, 8_700)).bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(List.of("시청 앞 구장", "은평구립축구장"));
        assertThat(nearby(LAT, LNG, 8_800)).bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(List.of("시청 앞 구장", "은평구립축구장", "강남 구장"));
    }

    @Test
    void 중심과_같은_좌표의_구장은_거리_0이고_같은_거리면_id_순이다() {
        var first = save("같은 점 1", LAT, LNG);
        var second = save("같은 점 2", LAT, LNG);

        var result = nearby(LAT, LNG, 1_000);

        assertThat(result).bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(List.of("같은 점 1", "같은 점 2", "시청 앞 구장"));
        assertThat(result).bodyJson().extractingPath("$.items[0].distanceMeters").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(first.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(second.getId().intValue());
    }

    @Test
    void 사각형_끝의_구장도_빠지지_않는다() {
        stadiums.deleteAll();
        double d = 19_900;
        double dLat = d / METERS_PER_DEGREE;
        double dLng = d / (METERS_PER_DEGREE * Math.cos(Math.toRadians(LAT)));
        double diagLat = dLat / Math.sqrt(2);
        double diagLng = dLng / Math.sqrt(2);
        save("북", LAT + dLat, LNG);
        save("남", LAT - dLat, LNG);
        save("동", LAT, LNG + dLng);
        save("서", LAT, LNG - dLng);
        save("북동", LAT + diagLat, LNG + diagLng);
        save("남서", LAT - diagLat, LNG - diagLng);

        assertThat(nearby(LAT, LNG, 20_000)).bodyJson().extractingPath("$.totalElements").isEqualTo(6);
        assertThat(nearby(LAT, LNG, 19_000)).bodyJson().extractingPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void 페이지를_나누고_전체_수를_센다() {
        var second = mvc.get().uri("/api/v1/stadiums?lat={a}&lng={b}&radius=10000&size=1&page=1", LAT, LNG)
                .exchange();

        assertThat(second).hasStatusOk().bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(List.of("은평구립축구장"));
        assertThat(second).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(second).bodyJson().extractingPath("$.page").isEqualTo(1);
        assertThat(second).bodyJson().extractingPath("$.size").isEqualTo(1);
    }

    @Test
    void 반경_안에_없으면_빈_목록이다() {
        assertThat(nearby(35.0, 129.9, 1_000)).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"items":[],"page":0,"size":20,"totalElements":0}""");
    }

    @Test
    void 응답_모양을_고정한다() {
        stadiums.deleteAll();
        var spot = save("시청 앞 구장", LAT, LNG);

        assertThat(nearby(LAT, LNG, 500)).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"items":[{"id":%d,"name":"시청 앞 구장","address":"서울특별시 중구 세종대로 110","region":"서울 중구",\
                "latitude":37.5663,"longitude":126.9779,"surface":"UNKNOWN","source":"PUBLIC","distanceMeters":0}],\
                "page":0,"size":20,"totalElements":1}""".formatted(spot.getId()));
    }

    @ParameterizedTest
    @ValueSource(strings = {"lat=90&lng=180", "lat=-90&lng=-180", "lat=0&lng=0", "lat=89.99&lng=10"})
    void 극단_좌표도_오류_없이_처리한다(String center) {
        var result = mvc.get().uri("/api/v1/stadiums?" + center + "&radius=20000").exchange();

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void 반경_20000은_허용한다() {
        assertThat(nearby(LAT, LNG, 20_000)).hasStatusOk();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "lat=91&lng=127&radius=1000", "lat=-91&lng=127&radius=1000", "lat=37&lng=181&radius=1000",
            "lat=37&lng=-181&radius=1000", "lat=NaN&lng=127&radius=1000", "lat=37&lng=Infinity&radius=1000",
            "lat=abc&lng=127&radius=1000", "lat=37&lng=127&radius=0", "lat=37&lng=127&radius=-1",
            "lat=37&lng=127&radius=20001", "lat=37&lng=127&radius=abc", "lat=37&lng=127&radius=1.5",
            "lat=37&lng=127", "lat=37&radius=1000", "lng=127&radius=1000", "lat=37", "radius=1000",
            "keyword=잠실&lat=37&lng=127&radius=1000", "keyword=잠실&lat=37", "keyword=잠실&radius=1000",
            "lat=37&lng=127&radius=1000&page=-1", "lat=37&lng=127&radius=1000&size=0",
            "lat=37&lng=127&radius=1000&size=51", "lat=37&lng=127&radius=1000&page=abc"})
    void 조건이_올바르지_않으면_400(String query) {
        assertError(mvc.get().uri("/api/v1/stadiums?" + query).exchange());
    }

    @Test
    void 토큰_없이_조회된다() {
        assertThat(nearby(LAT, LNG, 1_000)).hasStatusOk();
    }

    private MvcTestResult nearby(double lat, double lng, int radius) {
        return mvc.get().uri("/api/v1/stadiums?lat={lat}&lng={lng}&radius={radius}", lat, lng, radius).exchange();
    }

    private Stadium save(String name, double latitude, double longitude) {
        return stadiums.save(new Stadium(name, "서울특별시 중구 세종대로 110", "서울 중구", latitude, longitude,
                Surface.UNKNOWN, StadiumSource.PUBLIC, null));
    }

    private void assertError(MvcTestResult result) {
        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST).bodyJson().extractingPath("$.code")
                .isEqualTo("INVALID_INPUT");
        assertThat(result).bodyJson().extractingPath("$.message").asString().isNotBlank();
    }
}
