package com.kickoff.stadium;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.TestcontainersConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 구장 이름·주소 검색과 상세 조회. 로그인 없이 열려 있다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfig.class)
class StadiumQueryTest {

    @Autowired
    MockMvcTester mvc;

    @Autowired
    StadiumRepository stadiums;

    Stadium jamsil;
    Stadium eunpyeong;
    Stadium underscore;
    Stadium plain;

    @AfterEach
    void 구장을_지운다() {
        stadiums.deleteAll();
    }

    @BeforeEach
    void 구장_네_곳을_준비한다() {
        stadiums.deleteAll();
        jamsil = stadiums.save(new Stadium("잠실어울림축구장", "서울특별시 송파구 탄천동로 211 (잠실동)", "서울 송파구",
                37.50293647245028, 127.07945987310832, Surface.UNKNOWN, StadiumSource.PUBLIC, "key-jamsil"));
        eunpyeong = stadiums.save(new Stadium("은평구립축구장", "서울특별시 은평구 진관1로 46 (진관동)", "서울 은평구",
                37.6304419867, 126.923581138, Surface.UNKNOWN, StadiumSource.PUBLIC, "key-eunpyeong"));
        underscore = stadiums.save(new Stadium("A_B 구장", "서울특별시 중구 세종대로 110", "서울 중구",
                37.5663, 126.9779, Surface.UNKNOWN, StadiumSource.USER, null));
        plain = stadiums.save(new Stadium("AxB 구장", "서울특별시 중구 세종대로 110", "서울 중구",
                37.5663, 126.9779, Surface.UNKNOWN, StadiumSource.USER, null));
    }

    @Test
    void 이름으로_검색한다() {
        var result = search("잠실");

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"items":[%s],"page":0,"size":20,"totalElements":1}
                """.formatted(jamsilJson()));
    }

    @Test
    void 주소로도_검색한다() {
        var result = search("진관동");

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.items[*].name").isEqualTo(
                java.util.List.of("은평구립축구장"));
    }

    @Test
    void 이름_순으로_정렬하고_페이지를_나눈다() {
        var first = mvc.get().uri("/api/v1/stadiums?keyword={k}&size=1&page=0", "축구장").exchange();
        var second = mvc.get().uri("/api/v1/stadiums?keyword={k}&size=1&page=1", "축구장").exchange();

        assertThat(first).hasStatusOk().bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(java.util.List.of("은평구립축구장"));
        assertThat(second).hasStatusOk().bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(java.util.List.of("잠실어울림축구장"));
        assertThat(second).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(second).bodyJson().extractingPath("$.page").isEqualTo(1);
        assertThat(second).bodyJson().extractingPath("$.size").isEqualTo(1);
    }

    @Test
    void 검색어의_퍼센트는_글자_그대로_찾는다() {
        assertThat(search("%")).hasStatusOk().bodyJson().extractingPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void 검색어의_밑줄은_글자_그대로_찾는다() {
        assertThat(search("A_B")).hasStatusOk().bodyJson().extractingPath("$.items[*].name")
                .isEqualTo(java.util.List.of("A_B 구장"));
    }

    @Test
    void 검색어_앞뒤_공백은_무시한다() {
        assertThat(search(" 잠실 ")).hasStatusOk().bodyJson().extractingPath("$.totalElements").isEqualTo(1);
    }

    @Test
    void 검색어가_30자면_검색한다() {
        assertThat(search("가".repeat(30))).hasStatusOk().bodyJson().extractingPath("$.totalElements").isEqualTo(0);
    }

    @Test
    void 검색어가_없으면_400() {
        assertError(mvc.get().uri("/api/v1/stadiums").exchange(), HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   "})
    void 검색어가_비었으면_400(String keyword) {
        assertError(search(keyword), HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @Test
    void 검색어가_30자를_넘으면_400() {
        assertError(search("가".repeat(31)), HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @ParameterizedTest
    @ValueSource(strings = {"page=-1", "size=0", "size=51", "size=abc", "page=abc"})
    void 페이지_값이_올바르지_않으면_400(String paging) {
        var result = mvc.get().uri("/api/v1/stadiums?keyword={k}&" + paging, "축구장").exchange();

        assertError(result, HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @Test
    void 상세를_본다() {
        var result = mvc.get().uri("/api/v1/stadiums/" + jamsil.getId()).exchange();

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo(jamsilJson());
    }

    @Test
    void 없는_구장은_404() {
        assertError(mvc.get().uri("/api/v1/stadiums/999999").exchange(), HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    @Test
    void 숫자가_아닌_id는_400() {
        assertError(mvc.get().uri("/api/v1/stadiums/abc").exchange(), HttpStatus.BAD_REQUEST, "INVALID_INPUT");
    }

    @Test
    void 토큰_없이_조회된다() {
        assertThat(search("잠실")).hasStatusOk();
        assertThat(mvc.get().uri("/api/v1/stadiums/" + jamsil.getId()).exchange()).hasStatusOk();
    }

    @Test
    void 깨진_토큰은_401() {
        var result = mvc.get().uri("/api/v1/stadiums?keyword={k}", "잠실")
                .header(HttpHeaders.AUTHORIZATION, "Bearer broken").exchange();

        assertError(result, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    @Test
    void 하위_경로는_로그인이_필요하다() {
        var result = mvc.get().uri("/api/v1/stadiums/" + jamsil.getId() + "/anything").exchange();

        assertError(result, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    private MvcTestResult search(String keyword) {
        return mvc.get().uri("/api/v1/stadiums?keyword={k}", keyword).exchange();
    }

    /** 외부 키(externalKey)는 응답에 없어야 한다. */
    private String jamsilJson() {
        return """
                {"id":%d,"name":"잠실어울림축구장","address":"서울특별시 송파구 탄천동로 211 (잠실동)","region":"서울 송파구",\
                "latitude":37.50293647245028,"longitude":127.07945987310832,"surface":"UNKNOWN","source":"PUBLIC"}"""
                .formatted(jamsil.getId());
    }

    private void assertError(MvcTestResult result, HttpStatus status, String code) {
        assertThat(result).hasStatus(status).bodyJson().extractingPath("$.code").isEqualTo(code);
        assertThat(result).bodyJson().extractingPath("$.message").asString().isNotBlank();
    }
}
